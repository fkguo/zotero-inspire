"""Cross-check successive AFT matches against both people's graduate training."""

from collections import defaultdict
import csv
import gzip
import hashlib
from pathlib import Path
import re
import subprocess

HERE = Path(__file__).resolve().parent
SNAPSHOT_YEAR = 2026
DATA = HERE / "data"
EDGES = DATA / "academic-tree-iteration-relations.tsv"
EDUCATION = DATA / "academic-tree-education.tsv"
IDENTIFIERS = DATA / "academic-tree-inspire.tsv"
EDGE_FIELDS = ("student", "student_name", "advisor", "advisor_name")
DEGREE_FIELDS = ("rank", "institution_id", "institution", "end_year")


def records(path):
    with path.open(encoding="utf-8") as f:
        yield from csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE)


def training_records(directory, people):
    """AFT stopdate is the end of training, not a degree award date."""
    path = directory / "connect.csv.gz"
    if (
        hashlib.md5(path.read_bytes(), usedforsecurity=False).hexdigest()
        != "73919e076469994831829b7bf4d2430a"
    ):
        raise ValueError("Unexpected AFT connections export")
    result = defaultdict(set)
    with gzip.open(path, "rt", encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            pid = r["pid1"]
            if pid not in people or r["relation"] != "1" or r["pid2"] not in people:
                continue
            if r["pid2"] not in people[pid][5].split(","):
                continue
            year = r["stopdate"].partition("-")[0]
            result[pid].add((r["pid2"], r["locid"], r["location"].strip(), year))
    return result


def education_support(student, advisor, training, degrees, campuses):
    def checked(person, required_mentor=None):
        pid, recid = person
        schools = defaultdict(set)
        for mentor, locid, location, year in training.get(pid, ()):
            if required_mentor is not None and mentor != required_mentor:
                continue
            if (
                locid not in ("", "0", "1")
                and location
                and re.fullmatch(r"[1-9]\d{3}", year)
                and int(year) <= SNAPSHOT_YEAR
            ):
                schools[mentor].add((locid, location, year))
        studies = defaultdict(set)
        for rank, number, name, year in degrees.get(recid, ()):
            if rank in {"PHD", "MASTER"}:
                studies[rank].add((number, name, year))
        confirmed = set()
        for rank, entries in studies.items():
            if len(entries) != 1:
                continue
            number, name, year = next(iter(entries))
            for values in schools.values():
                if len(values) != 1:
                    continue
                locid, location, stop = next(iter(values))
                if stop == year and (locid, location, number, name) in campuses:
                    confirmed.add((rank, number, name, year))
        return confirmed.pop() if len(confirmed) == 1 else None

    trainee = checked(student, advisor[0])
    mentor = checked(advisor)
    if not trainee or not mentor:
        return False
    # Only compare like degrees. A master's end year and a doctoral end
    # year need not describe the same stage of a career.
    return not (trainee[0] == mentor[0] == "PHD" and mentor[3] > trainee[3])


def check_pairs(linked, hits, *, verify_orcid=False):
    for recid, bai, oid in linked.values():
        keys = [recid, bai]
        if verify_orcid and oid:
            keys.append(oid)
        for key in keys:
            rows = hits.get(key, ())
            if len(rows) != 1 or (
                (rows[0]["recid"], rows[0]["bai"]) != (recid, bai)
                or (verify_orcid and rows[0]["orcid"] != oid)
            ):
                raise ValueError(f"Missing or ambiguous reverse lookup for {key}")


def save_table(path, fields, rows):
    temp = path.with_suffix(".tsv.tmp")
    with temp.open("w", encoding="utf-8", newline="\n") as f:
        f.write("\t".join(fields) + "\n")
        for row in sorted(rows):
            f.write("\t".join(row) + "\n")
    temp.replace(path)


class IterationData:
    """Replay frozen evidence by default. Only explicit refreshes call INSPIRE."""

    def __init__(self, directory, people, hits, refresh):
        self.directory = directory
        self.hits = hits
        self.refresh = refresh
        self.training = training_records(directory, people)
        self.campuses = {
            tuple(r.values()) for r in records(DATA / "academic-tree-institutions.tsv")
        }
        self.degrees = defaultdict(set)
        self.edges = defaultdict(list)
        if not refresh:
            self.add_degrees(records(EDUCATION))
            for row in records(EDGES):
                self.edges[int(row.pop("round"))].append(row)

    def scan(self, kind, lines):
        checkpoint = self.directory / "iteration-scan"
        checkpoint.mkdir(exist_ok=True)
        source = checkpoint / "batch.txt"
        output = checkpoint / "batch.tsv"
        source.write_text("\n".join(lines) + "\n", encoding="utf-8")
        subprocess.run(
            [
                "node",
                HERE / "scan-academic-family-tree.mjs",
                *([kind] if kind else []),
                source,
                checkpoint,
                output,
            ],
            cwd=HERE.parent,
            check=True,
        )
        return list(records(output))

    def branches(self, step, people, linked, frontier):
        if not self.refresh:
            return self.edges[step]
        # Query only edges from the preceding wave into still-unidentified people.
        lines = ["# Frontier", "pid\tfamily\tgiven\tbai\torcid\tadvisors\trecid"]
        for pid, row in people.items():
            parents = [
                m
                for m in row[5].split(",")
                if m != "-"
                and (
                    (m in frontier and pid not in linked)
                    or (pid in frontier and m not in linked)
                )
            ]
            recid = linked[pid][0] if pid in linked else "-"
            lines.append("\t".join([*row[:5], ",".join(parents) or "-", recid]))
        return self.scan("--relations", lines)

    def add_degrees(self, rows):
        for r in rows:
            self.degrees[r["recid"]].add(tuple(r[k] for k in DEGREE_FIELDS))

    def lookup(self, keys):
        missing = keys - self.hits.keys()
        if missing and self.refresh:
            for row in self.scan("", sorted(missing)):
                self.hits[row["key"]].append(row)
        if not keys <= self.hits.keys():
            raise ValueError("Incomplete INSPIRE identifier evidence")

    def prepare(self, step, pairs):
        ids = set()
        recids = set()
        edges = set()
        for _, recid, _, edge in pairs:
            ids.update((edge["student"], edge["advisor"]))
            recids.add(recid)
            edges.add(tuple(edge[k] for k in EDGE_FIELDS))
        if self.refresh:
            self.edges[step] = [dict(zip(EDGE_FIELDS, row)) for row in sorted(edges)]
            missing = ids - self.degrees.keys()
            if missing:
                self.add_degrees(self.scan("--education", sorted(missing)))
        if not ids <= self.degrees.keys():
            raise ValueError("Incomplete education evidence")
        self.lookup(recids)

    def save(self):
        if not self.refresh:
            return
        save_table(
            EDGES,
            ["round", *EDGE_FIELDS],
            (
                (str(step), *(edge[k] for k in EDGE_FIELDS))
                for step, edges in self.edges.items()
                for edge in edges
            ),
        )
        save_table(
            EDUCATION,
            ["recid", *DEGREE_FIELDS],
            (
                (id_, *entry)
                for id_, entries in self.degrees.items()
                for entry in entries
            ),
        )
        fields = ("key", "recid", "bai", "orcid", "name")
        save_table(
            IDENTIFIERS,
            fields,
            (
                tuple(hit[k] for k in fields)
                for group in self.hits.values()
                for hit in group
            ),
        )


def corroborated_aliases(alias_only, evidence, hits):
    """One Wikidata item, no shared keys, and one active BAI confirmed by ORCID.

    Only for the rounds that also check both people's training. Never treat
    two active author records as interchangeable.
    """
    result = {}
    for pid in alias_only:
        keys = evidence[pid]
        if any(len(hits.get(k, ())) != 1 for k in keys):
            continue
        found = {k: hits[k][0] for k in keys if hits[k][0]["recid"] != "-"}
        profiles = {
            (h["recid"], h["bai"], h["orcid"], h["name"]) for h in found.values()
        }
        if len(profiles) != 1:
            continue
        profile = profiles.pop()
        _, bai, oid, _ = profile
        if (
            bai in found
            and oid in found
            and all(k in {bai, oid} or k.startswith("wiki:") for k in found)
        ):
            result[pid] = profile
    return result
