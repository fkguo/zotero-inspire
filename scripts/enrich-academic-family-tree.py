"""Connect the generated AFT subset to verified public INSPIRE author records.

See data/README.md for input tables, source queries and snapshot refresh.
"""

from collections import Counter, defaultdict
import csv
import gzip
import hashlib
from pathlib import Path
import re
import sys
import unicodedata

DATA = Path(__file__).parent / "data"
OUTPUT = DATA.parents[1] / "addon/content/academic-family-tree.tsv"


def rows(name):
    with (DATA / f"academic-tree-{name}.tsv").open(encoding="utf-8") as stream:
        yield from csv.DictReader(stream, delimiter="\t", quoting=csv.QUOTE_NONE)


def normalize_orcid(value):
    value = re.sub(r"^https?://(?:www\.)?orcid\.org/", "", value.strip(), flags=re.I)
    value = value.rstrip("/").upper()
    if re.fullmatch(r"\d{15}[\dX]", value):
        value = "-".join(value[i : i + 4] for i in range(0, 16, 4))
    if not re.fullmatch(r"\d{4}-\d{4}-\d{4}-\d{3}[\dX]", value):
        return ""
    total = 0
    for digit in value.replace("-", "")[:-1]:
        total = (total + int(digit)) * 2
    return value if "0123456789X"[(12 - total % 11) % 11] == value[-1] else ""


def direct_ids(directory, people):
    path = directory / "people.csv.gz"
    if (
        hashlib.md5(path.read_bytes(), usedforsecurity=False).hexdigest()
        != "35f4e4c23c44aaebcd8dae4d0b7ce19a"
    ):
        raise ValueError("Unexpected AFT people export")
    counts = Counter()
    entries = []
    with gzip.open(path, "rt", encoding="utf-8-sig", newline="") as f:
        for r in csv.reader(f):
            pid = r[0]
            oid = normalize_orcid(r[11])
            url = re.fullmatch(
                r"https?://(?:www\.)?inspirehep\.net/authors/([1-9]\d*)/?",
                r[14].strip(),
                flags=re.I,
            )
            for key in (oid, url and url[1]):
                if key:
                    counts[key] += 1
                    if pid in people:
                        entries.append((pid, key))
    return [(pid, key) for pid, key in entries if counts[key] == 1]


def candidates(directory, people):
    evidence = defaultdict(set)
    owners = defaultdict(set)
    qids = defaultdict(set)
    ambiguous = set()
    excluded = {(r["pid"], r["item"], r["bai"]) for r in rows("exclusions")}
    rejected_bais = set()
    alias_only = set()

    def add(pid, key):
        if key:
            evidence[pid].add(key)
            owners[key].add(pid)

    for pid, key in direct_ids(directory, people):
        add(pid, key)
    for table in ("wikidata", "wikidata-orcid", "enwiki", "s2", "wikipedia"):
        for r in rows(table):
            pid = r["pid"]
            if r.get("aft") and r["aft"] != pid:
                ambiguous.add(pid)
                continue
            qid = r.get("qid") or r["item"]
            qids[pid].add(qid)
            owners[qid].add(pid)
            # Preserve the raw export and graph. A documented wrong Wikidata
            # link cannot seed a branch or force a replacement identity.
            if (pid, qid, r.get("bai")) not in excluded:
                add(pid, r.get("bai"))
            elif table == "wikidata":
                rejected_bais.add((pid, r["bai"]))
            add(pid, normalize_orcid(r.get("orcid", "")))
            if r.get("title"):
                add(pid, "wiki:" + r["title"])
    for pids in owners.values():
        if len(pids) > 1:
            ambiguous.update(pids)
    for pid, keys in evidence.items():
        # One Wikipedia page, ORCID, BAI and record ID at most per person.
        kinds = Counter(
            "wiki"
            if k.startswith("wiki:")
            else "record"
            if k.isdecimal()
            else "orcid"
            if normalize_orcid(k)
            else "bai"
            for k in keys
        )
        if (
            pid not in ambiguous
            and len(qids[pid]) == 1
            and kinds["bai"] > 1
            and kinds["orcid"] == 1
            and not kinds["record"]
            and kinds["wiki"] <= 1
        ):
            alias_only.add(pid)
        if max(kinds.values()) > 1 or len(qids[pid]) > 1:
            ambiguous.add(pid)
    return (
        {pid: keys for pid, keys in evidence.items() if pid in people},
        ambiguous,
        rejected_bais,
        alias_only.intersection(people),
    )


def letters(text):
    folded = unicodedata.normalize("NFKD", text.casefold())
    return "".join(c for c in folded if c.isalpha()).translate(
        str.maketrans(
            {"æ": "ae", "œ": "oe", "ø": "o", "ł": "l", "ð": "d", "đ": "d", "þ": "th"}
        )
    )


def surname_keys(value):
    # AFT sometimes appends a second spelling in parentheses.
    value = re.sub(r"\s*\([^()]+\)\s*$", "", value)
    expanded = value.casefold().translate(
        str.maketrans({"ä": "ae", "ü": "ue", "ö": "oe"})
    )
    return {letters(value), letters(expanded)} - {""}


def given_names(value):
    value = re.sub(r"<[^>]+>|\([^()]+\)", " ", value)
    return [word for word in re.split(r"[\s.\-]+", value) if letters(word)]


def matches_name(row, name):
    # Names can reject an ID match, never establish it.
    parts = name.split(",")
    if len(parts) < 2 or not surname_keys(row[1]) & surname_keys(parts[0]):
        return False
    left, right = given_names(row[2]), given_names(parts[1])
    if not left or not right:
        return False
    if surname_keys("".join(left)) & surname_keys("".join(right)):
        return True
    # Missing middle names and initials are common. If both sources supply a
    # full given name, matching initials alone cannot resolve a disagreement.
    for a, b in zip(left, right):
        if min(len(letters(a)), len(letters(b))) == 1:
            if letters(a)[0] != letters(b)[0]:
                return False
        elif not surname_keys(a) & surname_keys(b):
            return False
    return True


def full_given_match(row, name):
    """An initial can veto a conflict but cannot identify an unknown person."""
    if not matches_name(row, name):
        return False
    a, b = (given_names(v)[0] for v in (row[2], name.split(",")[1]))
    return min(len(letters(a)), len(letters(b))) > 1 and bool(
        surname_keys(a) & surname_keys(b)
    )


def relation_pairs(people, linked, relations):
    # Keep both directions distinct. Only previously resolved IDs can anchor a pair.
    anchors = {ids[0]: pid for pid, ids in linked.items()}
    neighbors = defaultdict(set)
    for student, row in people.items():
        if row[5] == "-":
            continue
        for advisor in row[5].split(","):
            neighbors["advisor", advisor].add(student)
            neighbors["student", student].add(advisor)
    for edge in relations:
        for side, other in (("advisor", "student"), ("student", "advisor")):
            anchor = anchors.get(edge[side])
            if not anchor or not matches_name(people[anchor], edge[side + "_name"]):
                continue
            for pid in neighbors[side, anchor]:
                if pid not in linked and matches_name(
                    people[pid], edge[other + "_name"]
                ):
                    yield pid, edge[other], edge[other + "_name"], edge


def relation_matches(
    people, linked, evidence, ambiguous, relations, hits, rejected_bais=(), aliases=None
):
    options = defaultdict(set)
    owners = defaultdict(set)
    names = defaultdict(set)
    supported = set()
    for pid, recid, name, _ in relation_pairs(people, linked, relations):
        # Retain weaker initial-only matches as competitors, never as proof.
        options[pid].add(recid)
        owners[recid].add(pid)
        names[recid].add(name)
        if full_given_match(people[pid], name):
            supported.add((pid, recid))

    occupied = {v for ids in linked.values() for v in ids if v}
    taken = occupied | {key for keys in evidence.values() for key in keys}
    proposed = {}
    for pid, recid in sorted(supported):
        keys = evidence.get(pid, set())
        alias = (aliases or {}).get(pid)
        old_bai, old_orcid = people[pid][3:5]
        if (
            len(options[pid]) != 1
            or len(owners[recid]) != 1
            or (pid in ambiguous and not alias)
            or recid in taken
            or old_orcid
            or (old_bai and (pid, old_bai) not in rejected_bais)
            or (
                not alias
                and any(
                    not k.startswith("wiki:")
                    or not hits.get(k)
                    or any(h["recid"] != "-" for h in hits[k])
                    for k in keys
                )
            )
        ):
            continue
        if recid not in hits:
            raise ValueError(f"Missing candidate lookup for {recid}")
        if len(hits[recid]) != 1:
            continue
        hit = hits[recid][0]
        bai, oid = hit["bai"], hit["orcid"]
        reserved = occupied if alias else taken
        if (
            hit["recid"] != recid
            or (alias and alias != (recid, bai, oid, hit["name"]))
            or not re.fullmatch(r"[1-9]\d*", recid)
            or not re.fullmatch(r"[\w.'-]+\.\d+", bai)
            or bai in reserved
            or (oid and (normalize_orcid(oid) != oid or oid in reserved))
            or not full_given_match(people[pid], hit["name"])
            or any(
                not matches_name([recid, *name.split(",")[:2]], hit["name"])
                for name in names[recid]
            )
        ):
            continue
        proposed[pid] = (recid, bai, oid)
    counts = Counter(v for ids in proposed.values() for v in ids if v)
    return {
        pid: ids
        for pid, ids in proposed.items()
        if all(counts[v] == 1 for v in ids if v)
    }


def select_relations(directory, people, linked):
    # Retain only overlapping names, including ambiguous candidates, for replay.
    subset = set()
    with (directory / "relations.tsv").open(encoding="utf-8") as stream:
        source = csv.DictReader(stream, delimiter="\t", quoting=csv.QUOTE_NONE)
        for _, _, _, edge in relation_pairs(people, linked, source):
            subset.add(tuple(edge.values()))
    with (DATA / "academic-tree-relations.tsv").open(
        "w", encoding="utf-8", newline="\n"
    ) as out:
        out.write("student\tstudent_name\tadvisor\tadvisor_name\n")
        for row in sorted(subset):
            out.write("\t".join(row) + "\n")


def verified(people, evidence, ambiguous, hits):
    proposed = {}
    orcid_only = {}
    rejected = Counter()
    for pid, keys in evidence.items():
        if not all(key in hits for key in keys):
            raise ValueError(f"Incomplete INSPIRE scan for {pid}: {keys - hits.keys()}")
        if pid in ambiguous or any(len(hits[key]) != 1 for key in keys):
            rejected["ambiguous"] += 1
            continue
        matches = [hits[key][0] for key in keys if hits[key][0]["recid"] != "-"]
        if not matches:
            # This ORCID can still identify a future INSPIRE record locally.
            # Never carry over an obsolete, unverified BAI.
            for key in keys:
                if normalize_orcid(key):
                    orcid_only[pid] = key
            rejected["no_hit"] += 1
            continue
        identities = {(r["recid"], r["bai"], r["orcid"], r["name"]) for r in matches}
        if len(identities) != 1:
            rejected["different_records"] += 1
            continue
        recid, bai, oid, name = identities.pop()
        supplied = {key for key in keys if normalize_orcid(key)}
        if (
            not re.fullmatch(r"[1-9]\d*", recid)
            or not re.fullmatch(r"[\w.'-]+\.\d+", bai)
            or (
                oid
                and (oid != normalize_orcid(oid) or (supplied and oid not in supplied))
            )
            or any(k.isdecimal() and k != recid for k in keys)
        ):
            rejected["conflicting_ids"] += 1
            continue
        if not matches_name(people[pid], name):
            rejected["name_veto"] += 1
            continue
        proposed[pid] = (recid, bai, oid or next(iter(supplied), ""))
    counts = Counter(value for ids in proposed.values() for value in ids if value)
    unique = {
        pid: ids
        for pid, ids in proposed.items()
        if all(counts[v] == 1 for v in ids if v)
    }
    rejected["duplicate"] = len(proposed) - len(unique)
    print("verified", len(unique), "excluded", dict(rejected))
    return unique, {p: v for p, v in orcid_only.items() if v not in counts}


def iterate(
    data,
    people,
    linked,
    frontier,
    evidence,
    ambiguous,
    relations,
    rejected_bais,
    alias_only=(),
):
    from academic_tree_iterations import (
        check_pairs,
        corroborated_aliases,
        education_support,
    )

    aliases = corroborated_aliases(alias_only, evidence, data.hits)

    all_edges = list(relations)
    step = 1
    while frontier:
        step += 1
        raw = data.branches(step, people, linked, frontier)
        pairs = list(relation_pairs(people, linked, raw))
        data.prepare(step, pairs)
        # Keep weaker rivals from previous rounds. No new match can become an
        # anchor before the whole current round has passed the same checks.
        all_edges.extend(data.edges[step])
        options = relation_matches(
            people,
            linked,
            evidence,
            ambiguous,
            all_edges,
            data.hits,
            rejected_bais,
            aliases,
        )
        anchors = {linked[pid][0]: pid for pid in frontier}
        accepted = {}
        for pid, recid, name, edge in pairs:
            if (
                pid not in options
                or options[pid][0] != recid
                or not full_given_match(people[pid], name)
            ):
                continue
            person = (pid, recid)
            if edge["student"] == recid:
                other = edge["advisor"]
                if other not in anchors:
                    continue
                student, advisor = person, (anchors[other], other)
            else:
                other = edge["student"]
                if other not in anchors:
                    continue
                student, advisor = (anchors[other], other), person
            if education_support(
                student, advisor, data.training, data.degrees, data.campuses
            ):
                accepted[pid] = options[pid]
        data.lookup({k for _, bai, oid in accepted.values() for k in (bai, oid) if k})
        check_pairs(accepted, data.hits, verify_orcid=True)
        print(
            "round",
            step,
            "plausible people",
            len({pid for pid, *_ in pairs}),
            "accepted",
            len(accepted),
            flush=True,
        )
        linked.update(accepted)
        frontier = set(accepted)


def main(directory):
    lines = (directory / "base.tsv").read_text(encoding="utf-8").splitlines()
    people = {row[0]: row for row in (line.split("\t") for line in lines[2:])}
    if len(people) != len(lines) - 2 or any(len(r) != 6 for r in people.values()):
        raise ValueError("Expected original six-column AFT subset")
    evidence, ambiguous, rejected_bais, alias_only = candidates(directory, people)
    print(len(people), "people,", len(evidence), "with candidate identifiers")
    keys = {key for values in evidence.values() for key in values}
    if "--keys" in sys.argv:
        (directory / "keys.txt").write_text(
            "\n".join(sorted(keys)) + "\n", encoding="utf-8"
        )
        return
    hits = defaultdict(list)
    for row in rows("inspire"):
        hits[row["key"]].append(row)
    linked, orcid_only = verified(people, evidence, ambiguous, hits)
    if "--direct" in sys.argv:
        write_index(directory / "direct.tsv", lines, people, linked, orcid_only)
        return
    if "--relation-keys" in sys.argv:
        select_relations(directory, people, linked)
    relations = list(rows("relations"))
    keys.update(recid for _, recid, _, _ in relation_pairs(people, linked, relations))
    if "--relation-keys" in sys.argv:
        (directory / "relation-keys.txt").write_text(
            "\n".join(sorted(keys)) + "\n", encoding="utf-8"
        )
        return
    extra = relation_matches(
        people, linked, evidence, ambiguous, relations, hits, rejected_bais
    )
    print("matched by name and direct relationship", len(extra))
    linked.update(extra)
    keys.update(key for recid, bai, _ in linked.values() for key in (recid, bai))
    if "--verify-keys" in sys.argv:
        (directory / "verify-keys.txt").write_text(
            "\n".join(sorted(keys)) + "\n", encoding="utf-8"
        )
        return
    from academic_tree_iterations import IterationData, check_pairs

    check_pairs(linked, hits)
    refresh = "--refresh-iterations" in sys.argv
    if refresh:
        # Rebuild later rounds from the first-pass evidence. Stale matches
        # from a previous refresh must never become seeds or cached hits.
        for key in hits.keys() - keys:
            del hits[key]
    data = IterationData(directory, people, hits, refresh)
    iterate(
        data,
        people,
        linked,
        set(extra),
        evidence,
        ambiguous,
        relations,
        rejected_bais,
        alias_only,
    )
    data.save()
    print("total linked", len(linked))
    print(
        "BAI added",
        sum(not people[p][3] for p in linked),
        "updated",
        sum(bool(people[p][3]) and people[p][3] != v[1] for p, v in linked.items()),
    )
    write_index(OUTPUT, lines, people, linked, orcid_only)


def write_index(output, lines, people, linked, orcid_only):
    out = [lines[0] + " | INSPIRE-HEP author IDs (2026-12-30)", lines[1] + "\trecid"]
    for pid, row in people.items():
        recid, bai, oid = linked.get(pid, ("-", "", orcid_only.get(pid, "")))
        out.append("\t".join([*row[:3], bai, oid, row[5], recid]))
    output.write_text("\n".join(out) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve())
