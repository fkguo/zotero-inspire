// Refresh public identifiers before packaging. Run from the repository root:
// node scripts/scan-academic-family-tree.mjs keys.txt checkpoint-directory results.tsv
// node scripts/scan-academic-family-tree.mjs --education numeric-keys.txt checkpoint-directory education.tsv
// Use a fresh checkpoint directory for a new snapshot. No names are sent as search terms.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const args = globalThis.process.argv.slice(2);
const relations = args[0] === "--relations";
const education = args[0] === "--education";
const [input, directory, output] =
  relations || education ? args.slice(1) : args;
if (!input || !directory || !output)
  throw Error("Expected keys.txt, checkpoint directory and output.tsv");
await mkdir(directory, { recursive: true });
const bundled = resolve(directory, "inspire-fetch.cjs");
await build({
  entryPoints: ["src/modules/inspire/rateLimiter.ts"],
  bundle: true,
  platform: "node",
  outfile: bundled,
});
globalThis.Zotero = { debug: () => {} };
const { inspireFetch } = (await import(pathToFileURL(bundled))).default;
const ids = new Set(),
  recids = new Set(),
  wiki = new Set();
const mentors = new Set();
const data = (await readFile(input, "utf8")).trimEnd().split(/\r?\n/);
if (relations) {
  // The generator supplies only the branches eligible in this round.
  const people = new Map();
  if (data[1] !== "pid\tfamily\tgiven\tbai\torcid\tadvisors\trecid")
    throw Error("Expected an academic tree index");
  for (const line of data.slice(2)) {
    const [pid, , , , , parents, recid] = line.split("\t");
    if (!/^(?:[1-9]\d*|-)$/.test(recid) || people.has(pid))
      throw Error("Invalid seed record");
    people.set(pid, { recid, parents });
  }
  for (const { recid, parents } of people.values()) {
    if (parents === "-") continue;
    for (const pid of parents.split(",")) {
      const advisor = people.get(pid).recid;
      if (recid === "-" && advisor !== "-") mentors.add(advisor);
      if (recid !== "-" && advisor === "-") recids.add(recid);
    }
  }
} else if (education) {
  for (const key of data) {
    if (!/^[1-9]\d*$/.test(key)) throw Error("Invalid author number: " + key);
    recids.add(key);
  }
} else {
  for (const key of data) {
    if (/^INSPIRE-\d+$/.test(key)) ids.add(key);
    else if (/^\d+$/.test(key)) recids.add(key);
    else if (
      /^[\p{L}\d.'-]+\.\d+$/u.test(key) ||
      /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(key)
    )
      ids.add(key);
    else if (key.startsWith("wiki:")) wiki.add(key);
    else throw Error("Invalid lookup key: " + key);
  }
}
const queries = [];
function addQueries(field, values) {
  const terms = Array.from(values).sort();
  for (let i = 0; i < terms.length; i += 42) {
    const batch = terms.slice(i, i + 42);
    const escaped = batch.map((value) =>
      field !== "ids.value" ? value : '"' + value + '"',
    );
    queries.push({
      q: field + ":(" + escaped.join(" OR ") + ")",
      field,
      batch,
    });
  }
}
addQueries("ids.value", ids);
addQueries("control_number", recids);
addQueries("advisors.record.$ref", mentors);
if (wiki.size)
  queries.push({ q: "ids.schema:WIKIPEDIA", field: "wiki", batch: [...wiki] });
const results = new Map();
let complete = 0;

// Match the Academic Tree's year, month and day precision without accepting
// the rollover dates that JavaScript's Date constructor permits.
function educationDate(value) {
  if (
    typeof value !== "string" ||
    !/^[1-9]\d{3}(?:-\d{2}(?:-\d{2})?)?$/.test(value)
  )
    return;
  const [year, month = "01", day = "01"] = value.split("-");
  const iso = year + "-" + month + "-" + day;
  const date = new Date(iso);
  if (Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso))
    return date;
}

function completedDegrees(positions) {
  const degrees = [];
  for (const p of positions ?? []) {
    if (p?.hidden || p?.current || !["PHD", "MASTER"].includes(p?.rank))
      continue;
    const end = educationDate(p.end_date);
    const start = educationDate(p.start_date);
    if (
      !end ||
      end.getTime() > Date.now() ||
      (p.start_date != null && (!start || start > end))
    )
      continue;
    const ref = p.record?.$ref;
    const id =
      typeof ref === "string" && ref.match(/\/institutions\/([1-9]\d*)$/)?.[1];
    const name =
      typeof p.institution === "string" &&
      p.institution.trim().replace(/\s+/g, " ");
    if (id && name) degrees.push([p.rank, id, name, end.getUTCFullYear()]);
  }
  return degrees;
}

async function download(q, batch) {
  const file = resolve(
    directory,
    createHash("sha256")
      .update(education ? "education:" + q : relations ? "relations:" + q : q)
      .digest("hex") + ".json",
  );
  const saved = await readFile(file, "utf8").catch((e) => {
    if (e.code !== "ENOENT") throw e;
  });
  if (saved) {
    const data = JSON.parse(saved);
    if (data.q !== q) throw Error("Mismatched checkpoint");
    return data.records;
  }
  const fields = education
    ? "control_number,deleted,positions"
    : "control_number,name,deleted," + (relations ? "advisors" : "ids");
  const url =
    "https://inspirehep.net/api/authors?fields=" +
    fields +
    "&size=" +
    (relations || q === "ids.schema:WIKIPEDIA" ? "1000" : "100") +
    "&q=" +
    encodeURIComponent(q);
  let records;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await inspireFetch(url, {
        signal: globalThis.AbortSignal.timeout(60000),
      });
      if (!response.ok) throw Error("INSPIRE HTTP " + response.status);
      const data = await response.json();
      const { hits, total } = data.hits;
      const n =
        typeof total === "number"
          ? total
          : total.relation === "eq"
            ? total.value
            : undefined;
      if (
        !Array.isArray(hits) ||
        hits.length !== n ||
        data.timed_out ||
        data._shards?.failed
      )
        throw Error("Incomplete response");
      const seen = new Set();
      records = hits.map(({ id, metadata: m }) => {
        const recid = String(id ?? m.control_number);
        if (
          !/^\d+$/.test(recid) ||
          String(m.control_number) !== recid ||
          (!education && !m.name?.value) ||
          m.deleted
        )
          throw Error("Invalid INSPIRE record");
        if (education) {
          if (!batch.includes(recid) || seen.has(recid))
            throw Error("Unexpected or duplicate author number: " + recid);
          seen.add(recid);
          return { recid, degrees: completedDegrees(m.positions) };
        }
        if (relations) {
          const advisors = [];
          for (const a of m.advisors ?? []) {
            if (a.hidden || !a.name) continue;
            const id = a.record?.$ref?.match(/\/authors\/([1-9]\d*)$/)?.[1];
            if (id) advisors.push([id, a.name]);
          }
          return { recid, name: m.name.value, advisors };
        }
        const values = (schema) =>
          [
            ...new Set(
              (m.ids || [])
                .filter((x) => x.schema === schema)
                .map((x) => x.value),
            ),
          ].sort();
        return {
          recid,
          name: m.name.value,
          bai: values("INSPIRE BAI"),
          orcid: values("ORCID"),
          inspire: values("INSPIRE ID"),
          wiki: values("WIKIPEDIA").map((v) => "wiki:" + v.replace(/ /g, "_")),
        };
      });
      break;
    } catch (error) {
      if (attempt === 2 || /HTTP 4/.test(String(error))) throw error;
      await delay(1500 * (attempt + 1));
    }
  }
  await writeFile(file + ".tmp", JSON.stringify({ q, records }));
  await rename(file + ".tmp", file);
  return records;
}
const rows = new Set();
async function worker() {
  while (queries.length) {
    const { q, field, batch } = queries.shift();
    const records = await download(q, batch);
    if (education) {
      const degrees = new Map(records.map((r) => [r.recid, r.degrees]));
      for (const recid of batch) {
        const entries = degrees.get(recid);
        if (!entries?.length) rows.add([recid, "-", "-", "-", "-"].join("\t"));
        else
          for (const entry of entries) rows.add([recid, ...entry].join("\t"));
      }
    } else if (relations) {
      if (
        field === "control_number" &&
        batch.some((id) => !records.some((r) => r.recid === id))
      )
        throw Error("Missing anchor in " + q);
      for (const r of records) {
        for (const [id, name] of r.advisors) {
          if (
            field === "control_number"
              ? !batch.includes(r.recid)
              : !batch.includes(id)
          )
            continue;
          const row = [r.recid, r.name, id, name];
          if (row.some((v) => /[\t\r\n]/.test(v)))
            throw Error("Invalid relation");
          rows.add(row.join("\t"));
        }
      }
    } else
      for (const value of batch) {
        const hits = records.filter((r) =>
          field === "wiki"
            ? r.wiki.includes(value)
            : field === "control_number"
              ? r.recid === value
              : (value.startsWith("INSPIRE-")
                  ? r.inspire
                  : value.includes(".")
                    ? r.bai
                    : r.orcid
                ).includes(value),
        );
        results.set(value, hits);
      }
    complete += batch.length;
    globalThis.console.log(
      complete,
      "of",
      ids.size + recids.size + wiki.size + mentors.size,
      "keys,",
      records.length,
      "records in batch",
    );
  }
}
await Promise.all([worker(), worker(), worker()]);
const lines =
  relations || education
    ? [
        education
          ? "recid\trank\tinstitution_id\tinstitution\tend_year"
          : "student\tstudent_name\tadvisor\tadvisor_name",
        ...Array.from(rows).sort(),
      ]
    : ["key\trecid\tbai\torcid\tname"];
for (const key of Array.from(results.keys()).sort()) {
  const rows = results.get(key);
  if (!rows.length) lines.push([key, "-", "-", "-", "-"].join("\t"));
  for (const r of rows.sort((a, b) => Number(a.recid) - Number(b.recid))) {
    const fields = [key, r.recid, r.bai.join("|"), r.orcid.join("|"), r.name];
    if (fields.some((v) => /[\t\r\n]/.test(v)))
      throw Error("Invalid TSV field");
    lines.push(fields.join("\t"));
  }
}
await writeFile(output + ".tmp", lines.join("\n") + "\n");
await rename(output + ".tmp", output);
