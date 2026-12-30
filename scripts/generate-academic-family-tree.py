"""Build base.tsv for enrich-academic-family-tree.py using Python 3.10+.

Run with a directory containing people.csv.gz and connect.csv.gz from
https://doi.org/10.5281/zenodo.19739198 (S. V. David, 2026, CC BY 4.0).
The accompanying Wikidata TSV (CC0, 2026-12-30) freezes the result of
SELECT ?item ?bai ?pid WHERE { ?item wdt:P2930 ?bai ; wdt:P2381 ?pid . }
with entity URIs shortened to QIDs, sorted by row.
"""

from collections import Counter, defaultdict
import csv
import gzip
import hashlib
from pathlib import Path
import re
import sys

BASE = Path(__file__).resolve().parent
CHECKSUMS = {
    "people": "35f4e4c23c44aaebcd8dae4d0b7ce19a",
    "connect": "73919e076469994831829b7bf4d2430a",
}


def records(directory, key):
    path = directory / (key + ".csv.gz")
    if (
        hashlib.md5(path.read_bytes(), usedforsecurity=False).hexdigest()
        != CHECKSUMS[key]
    ):
        raise ValueError(f"Unexpected Zenodo snapshot or incomplete download: {path}")
    with gzip.open(path, "rt", encoding="utf-8-sig", newline="") as stream:
        rows = csv.reader(stream)
        header = next(rows)
        for row in rows:
            if len(row) != len(header):
                raise ValueError(f"Malformed {key} row {rows.line_num}")
            yield row


def wikidata():
    with (BASE / "data/academic-tree-wikidata.tsv").open(encoding="utf-8") as f:
        rows = list(csv.reader(f, delimiter="\t"))[1:]
    counts = [Counter(col) for col in zip(*rows)]
    # Exclude every ambiguous item, BAI or PID, even if one match looks plausible.
    return {
        pid: bai
        for qid, bai, pid in rows
        if counts[0][qid] == counts[1][bai] == counts[2][pid] == 1
        and pid.isdecimal()
        and bai
    }


def orcid(value):
    if not re.fullmatch(r"[0-9]{4}-[0-9]{4}-[0-9]{4}-[0-9]{3}[0-9X]", value):
        return ""
    digits = value.replace("-", "")
    total = 0
    for digit in digits[:-1]:
        total = (total + int(digit)) * 2
    return value if "0123456789X"[(12 - total % 11) % 11] == digits[-1] else ""


def main(directory, output):
    bai = wikidata()
    orcids = {}
    counts = Counter()
    pid_count = Counter()
    for p in records(directory, "people"):
        pid_count[p[0]] += 1
        oid = orcid(p[11].strip())
        if oid:
            counts[oid] += 1
            if "physics" in p[8].split(",") or p[0] in bai:
                orcids[p[0]] = oid
    orcids = {pid: oid for pid, oid in orcids.items() if counts[oid] == 1}
    # The export can assign one PID to several distinct people. In that
    # case even a relationship to an otherwise unambiguous anchor is unsafe.
    eligible = {pid for pid, count in pid_count.items() if count == 1 and pid != "0"}
    del pid_count
    anchors = (set(bai) | set(orcids)) & eligible
    # pid1 is the trainee. Only relation 1 means graduate training.
    # In particular, a record with pid2=0 can be an employment affiliation.
    parents = defaultdict(set)
    for row in records(directory, "connect"):
        student, mentor, relation = row[1:4]
        if (
            relation == "1"
            and student != mentor
            and student in eligible
            and mentor in eligible
        ):
            parents[student].add(mentor)
    # Direct students and up to ten generations of advisors of the anchors.
    keep = set()
    frontier = anchors
    for _ in range(10):
        keep.update(frontier)
        frontier = {p for s in frontier for p in parents.get(s, ())} - keep
    keep.update(frontier)
    keep.update(s for s, mentors in parents.items() if mentors & anchors)
    names = {}
    for p in records(directory, "people"):
        if p[0] not in keep:
            continue
        given = " ".join(" ".join(p[1:3]).split())
        family = " ".join(p[3].split())
        if given and family and given.lower() != "unknown" and p[0].isdecimal():
            names[p[0]] = (family, given)
    edges = {
        s: sorted(mentors.intersection(names), key=int)
        for s, mentors in parents.items()
        if s in names
    }
    people = {pid for s, mentors in edges.items() for m in mentors for pid in (s, m)}
    with output.open("w", encoding="utf-8", newline="\n") as f:
        f.write(
            "# Academic Family Tree, Stephen V. David, 2026-04-23. Graduate training subset. "
            "https://doi.org/10.5281/zenodo.19739198 | https://creativecommons.org/licenses/by/4.0/ | Wikidata (CC0)\n"
        )
        f.write("pid\tfamily\tgiven\tbai\torcid\tadvisors\n")
        for pid in sorted(people, key=int):
            fields = [
                pid,
                *names[pid],
                bai.get(pid, ""),
                orcids.get(pid, ""),
                ",".join(edges.get(pid, [])) or "-",
            ]
            f.write("\t".join(fields) + "\n")
    print(
        len(people),
        "people,",
        sum(map(len, edges.values())),
        "relationships,",
        len(people & anchors),
        "anchors",
    )


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[1]) / "base.tsv")
