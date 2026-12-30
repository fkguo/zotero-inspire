# Academic Family Tree identifiers

Only `addon/content/academic-family-tree.tsv` is distributed with the plugin. The tables here are build inputs for maintainers. Normal plugin builds use the existing index and make no author lookups.

## Recreate the packaged index offline

Put `people.csv.gz` and `connect.csv.gz` from Stephen V. David’s [23 April 2026 Academic Family Tree export](https://doi.org/10.5281/zenodo.19739198) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) in a working directory. Set `dir` to that directory and run these commands from the repository root with Python 3.10 or later.

```sh
python3 scripts/generate-academic-family-tree.py "$dir"
python3 scripts/enrich-academic-family-tree.py "$dir"
```

The first script verifies the source checksums and writes `base.tsv`. It selects graduate training links (relation 1), retaining up to ten generations of advisors and direct students around the initial set of authors with identifiers. Reused AFT person IDs (PIDs) are excluded. The second script preserves these people and connections, checks the public identifiers and writes the packaged index. The last column is the numeric INSPIRE author ID or `-` for an unresolved person. A unique ORCID may still match an INSPIRE record encountered later.

## Public identifiers

The tables freeze the 30 December 2026 lookups. [Wikidata](https://query.wikidata.org/) identifiers are CC0. The queries below use the standard Wikidata Query Service prefixes. Store entity IDs as QIDs and English Wikipedia titles without the URL prefix, percent-decoded once with underscores retained.

- `academic-tree-wikidata.tsv` contains the AFT PID and INSPIRE identifier pairs, including ambiguities.
- `academic-tree-exclusions.tsv` lists documented erroneous PID, Wikidata item and BAI combinations. An exclusion removes only that claim from consideration. It supplies no replacement ID. AFT 398817 lists Michael Luke as the advisor of Christian W. Bauer, in agreement with the [Berkeley Lab biography](https://www-theory.lbl.gov/?page_id=6745) and [INSPIRE 1017103](https://inspirehep.net/authors/1017103). The [other Christian Bauer](https://inspirehep.net/authors/1017102) has a Heidelberg affiliation.
- `academic-tree-wikidata-orcid.tsv` and `academic-tree-enwiki.tsv` retain the rows for the selected PIDs and rows sharing their identifiers, including transitive overlaps.
- `academic-tree-s2.tsv` joins positive, unique Semantic Scholar IDs from the people export to Wikidata. Keep the AFT PID and the Wikidata AFT claim in separate columns.
- `academic-tree-wikipedia.tsv` uses Wikipedia homepages from the people export. Resolve redirects with MediaWiki `action=query&redirects=1&prop=pageprops`. Match the canonical article to its Wikidata item, require a human (P31 Q5), and retain P2930, P496, P2381 and the English sitelink where present.
- `academic-tree-relations.tsv` retains public INSPIRE student and advisor numbers and names for plausible overlaps with AFT. It includes ambiguous and initial-only candidates so they can rule out other matches. The original AFT edges and their sources are unchanged.
- `academic-tree-iteration-relations.tsv` records the same information for subsequent rounds, including the round in which the pair was considered.
- `academic-tree-education.tsv` contains the completed graduate positions used to check these pairs. A row of dashes after the author ID indicates no eligible position. An absent row for a required author means the scan is incomplete and stops the build.
- `academic-tree-institutions.tsv` maps AFT location IDs and names to INSPIRE institution IDs and names. Check campus, department and historical names when updating this table. Examples include [Dorpat and Tartu](https://ut.ee/en/content/history-university-tartu), [Berlin](https://www2.hu-berlin.de/architekturen-der-wissenschaft/english.html) and [Rutgers](https://grad.rutgers.edu/academics/programs/physics-astronomy). A shared city alone is insufficient.
- `academic-tree-inspire.tsv` records the result for each exact identifier in the [INSPIRE Authors API](https://github.com/inspirehep/rest-api-doc#search-query). A row with `-` in the record column means no exact hit. Separate rows for a key retain ambiguous hits.

```sparql
# academic-tree-wikidata.tsv
SELECT ?item ?bai ?pid WHERE { ?item wdt:P2930 ?bai ; wdt:P2381 ?pid . }
```

```sparql
# academic-tree-wikidata-orcid.tsv
SELECT ?item ?pid ?orcid WHERE { ?item wdt:P2381 ?pid ; wdt:P496 ?orcid . }
```

```sparql
# academic-tree-enwiki.tsv
SELECT ?pid ?item ?article WHERE {
  ?item wdt:P2381 ?pid .
  ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> .
}
```

```sparql
# academic-tree-s2.tsv
SELECT ?item ?s2id ?bai ?orcid ?aft WHERE {
  ?item wdt:P2930 ?bai ; wdt:P4012 ?s2id .
  OPTIONAL { ?item wdt:P496 ?orcid . }
  OPTIONAL { ?item wdt:P2381 ?aft . }
}
```

## Refresh INSPIRE records

Use a fresh working directory for each snapshot. Generate `base.tsv` first. With the project dependencies installed, run the following commands. A failed scan can resume with the same checkpoint directory.

```sh
table=scripts/data/academic-tree-inspire.tsv
python3 scripts/enrich-academic-family-tree.py "$dir" --keys
node scripts/scan-academic-family-tree.mjs "$dir/keys.txt" "$dir/scan" "$table"
python3 scripts/enrich-academic-family-tree.py "$dir" --direct
node scripts/scan-academic-family-tree.mjs --relations "$dir/direct.tsv" "$dir/branches" "$dir/relations.tsv"
python3 scripts/enrich-academic-family-tree.py "$dir" --relation-keys
node scripts/scan-academic-family-tree.mjs "$dir/relation-keys.txt" "$dir/scan" "$table"
python3 scripts/enrich-academic-family-tree.py "$dir" --verify-keys
node scripts/scan-academic-family-tree.mjs "$dir/verify-keys.txt" "$dir/check" "$table"
python3 scripts/enrich-academic-family-tree.py "$dir" --refresh-iterations
python3 -B test/academicFamilyTreeRelations.test.py
python3 -B test/academicTreeEducation.test.py
npm test -- --run test/academicFamilyTree.test.ts
```

The scanner uses `inspireFetch` to batch identifier and record-number queries. It compares Wikipedia titles locally with public INSPIRE Wikipedia identifiers. It rejects truncated responses. The direct index contains only first-pass matches from public identifiers. For each unresolved AFT person with a direct neighbor in that index, the relationship scan retrieves the known student's advisors or the known advisor's students. It reads the visible advisor references from each student's record and checks the name at both ends of the directed edge.

The generator compares surnames and full first names, allowing accents and compatible middle names. It skips competing candidates, conflicts with existing identifiers, and matches based on initials alone. It checks the candidate's own INSPIRE profile. For example, AFT person 211 matches [Emilio G. Segre](https://inspirehep.net/authors/1023895) through the shared advisor [Enrico Fermi](https://inspirehep.net/authors/1020970).

The refresh then follows the newly linked people one generation at a time until a round adds no one. Each round keeps earlier competing candidates and uses only the previous round's additions to support new matches. The scanner retrieves visible, completed master's and doctoral positions with `--education`. For each person, one graduate record must agree with the AFT training institution and end year. The student's AFT training record must refer to the advisor being checked. The AFT [field description](https://zenodo.org/records/6897394) defines `stopdate` as the end of training, which may differ from the degree award date. Current employers do not establish a training match. If both records are doctoral, the advisor’s end year must be no later than the student’s.

When a single Wikidata item lists several BAIs, the later rounds can accept a match only if one BAI and one ORCID each resolve uniquely to the same profile and all other BAIs return no exact hit. Shared identifiers, conflicting records and ambiguous Wikidata items still block the match. The same name, relationship and graduate training checks apply.

Every accepted BAI and numeric ID must resolve uniquely to the same pair before the next round begins. For subsequent matches, any ORCID found on the profile must also resolve uniquely to that profile. The generator rejects conflicting identifiers and incompatible names. Names alone never establish a match. These checks cannot rule out every error in the upstream databases.

When refreshing, update the source dates and checksums for any changed inputs, review additions and removals, and keep the regenerated index and its evidence tables together.
