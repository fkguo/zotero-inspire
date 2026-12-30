"""Regression tests for linking AFT people through known INSPIRE neighbors."""

from collections import defaultdict
import importlib.util
import sys
from pathlib import Path
import unittest


SCRIPT = (
    Path(__file__).resolve().parents[1] / "scripts" / "enrich-academic-family-tree.py"
)
sys.path.insert(0, str(SCRIPT.parent))
from academic_tree_iterations import IterationData  # noqa: E402

spec = importlib.util.spec_from_file_location("aft_enrichment", SCRIPT)
enrichment = importlib.util.module_from_spec(spec)
spec.loader.exec_module(enrichment)


def relation(student, student_name, advisor, advisor_name):
    return dict(
        student=student,
        student_name=student_name,
        advisor=advisor,
        advisor_name=advisor_name,
    )


def record(recid, bai, name):
    return dict(key=recid, recid=recid, bai=bai, orcid="", name=name)


class RelationMatchesTest(unittest.TestCase):
    def setUp(self):
        self.people = {
            "1": ["1", "Stone", "Iris", "", "", "-"],
            "2": ["2", "Finch", "Theo Marcus", "", "", "1"],
        }
        self.linked = {"1": ("101", "I.Stone.1", "")}
        self.evidence = {"1": {"I.Stone.1"}}
        self.ambiguous = set()
        self.relations = [relation("202", "Finch, Theo", "101", "Stone, Iris")]
        self.hits = {"202": [record("202", "T.Finch.1", "Finch, Theo")]}

    def matches(self):
        return enrichment.relation_matches(
            self.people,
            self.linked,
            self.evidence,
            self.ambiguous,
            self.relations,
            self.hits,
        )

    def test_direct_neighbors_in_both_directions_and_missing_middle_names(self):
        self.people["1"][5] = "3"
        self.people["3"] = ["3", "Reed", "Alice", "", "", "-"]
        self.relations.append(relation("101", "Stone, Iris", "303", "Reed, Alice Mae"))
        self.hits["303"] = [record("303", "A.Reed.1", "Reed, Alice Mae")]
        self.assertEqual(
            self.matches(),
            {"2": ("202", "T.Finch.1", ""), "3": ("303", "A.Reed.1", "")},
        )

    def test_same_record_seen_through_two_advisors_is_one_match(self):
        self.people["2"][5] = "1,3"
        self.people["3"] = ["3", "Reed", "Alice", "", "", "-"]
        self.linked["3"] = ("303", "A.Reed.1", "")
        self.evidence["3"] = {"A.Reed.1"}
        self.relations.append(relation("202", "Finch, Theo", "303", "Reed, Alice"))
        self.assertEqual(self.matches(), {"2": ("202", "T.Finch.1", "")})

    def test_reversed_direction_is_not_evidence(self):
        self.relations = [relation("101", "Stone, Iris", "202", "Finch, Theo")]
        self.assertEqual(self.matches(), {})

    def test_two_aft_students_competing_for_one_record_are_both_excluded(self):
        self.people["3"] = ["3", "Finch", "Theo Marcus", "", "", "1"]
        self.assertEqual(self.matches(), {})

    def test_two_matching_inspire_students_leave_the_identity_unresolved(self):
        self.relations.append(relation("303", "Finch, Theo", "101", "Stone, Iris"))
        self.hits["303"] = [record("303", "T.Finch.2", "Finch, Theo")]
        self.assertEqual(self.matches(), {})

    def test_initial_only_competitor_blocks_an_otherwise_unique_match(self):
        self.relations.append(relation("303", "Finch, T.", "101", "Stone, Iris"))
        self.assertEqual(self.matches(), {})

    def test_existing_aft_identifier_cannot_be_replaced_by_a_relationship(self):
        for bai, orcid in [("T.Finch.9", ""), ("", "0000-0003-4135-3104")]:
            with self.subTest(bai=bai, orcid=orcid):
                self.people["2"][3:5] = [bai, orcid]
                self.assertEqual(self.matches(), {})

    def test_direct_identifier_evidence_takes_precedence_even_without_a_hit(self):
        self.evidence["2"] = {"T.Finch.9"}
        self.assertEqual(self.matches(), {})

    def test_previously_ambiguous_person_stays_unresolved(self):
        self.ambiguous.add("2")
        self.assertEqual(self.matches(), {})

    def test_record_already_assigned_to_another_pid_is_not_reused(self):
        self.people["3"] = ["3", "Finch", "Theo", "", "", "-"]
        self.linked["3"] = ("202", "T.Finch.1", "")
        self.evidence["3"] = {"T.Finch.1"}
        self.assertEqual(self.matches(), {})

    def test_first_name_must_be_complete_on_both_sides(self):
        for aft, inspire in [("T. Marcus", "Theo"), ("Theo", "T."), ("T.", "T.")]:
            with self.subTest(aft=aft, inspire=inspire):
                self.people["2"][2] = aft
                self.relations[0]["student_name"] = "Finch, " + inspire
                self.hits["202"][0]["name"] = "Finch, " + inspire
                self.assertEqual(self.matches(), {})

    def test_conflicting_names_do_not_match_even_with_the_same_initial(self):
        for name in ["Finch, Tobias", "Finch, Theo James", "Frost, Theo"]:
            with self.subTest(name=name):
                self.relations[0]["student_name"] = name
                self.hits["202"][0]["name"] = name
                self.assertEqual(self.matches(), {})

    def test_candidate_record_must_agree_with_the_relationship(self):
        self.hits["202"][0]["name"] = "Finch, Tobias"
        self.assertEqual(self.matches(), {})

    def test_missing_aft_middle_name_cannot_mask_conflicting_inspire_names(self):
        self.people["2"][2] = "Theo"
        self.relations[0]["student_name"] = "Finch, Theo John"
        self.hits["202"][0]["name"] = "Finch, Theo James"
        self.assertEqual(self.matches(), {})

    def test_record_lookup_must_be_unique_and_confirm_the_candidate_id(self):
        original = self.hits["202"][0]
        for responses in [[original, original], [dict(original, recid="303")]]:
            with self.subTest(responses=responses):
                self.hits["202"] = responses
                self.assertEqual(self.matches(), {})

    def test_two_new_people_cannot_share_a_bai(self):
        self.people["3"] = ["3", "Finch", "Tobias", "", "", "1"]
        self.relations.append(relation("303", "Finch, Tobias", "101", "Stone, Iris"))
        self.hits["303"] = [record("303", "T.Finch.1", "Finch, Tobias")]
        self.assertEqual(self.matches(), {})

    def test_known_advisor_needs_matching_name_and_id(self):
        for recid, name in [("101", "Stone, Ida"), ("999", "Stone, Iris")]:
            with self.subTest(recid=recid, name=name):
                self.relations = [relation("202", "Finch, Theo", recid, name)]
                self.assertEqual(self.matches(), {})

    def test_new_match_cannot_seed_another_generation_in_the_same_round(self):
        self.people["3"] = ["3", "Reed", "Alice", "", "", "2"]
        self.relations.append(relation("303", "Reed, Alice", "202", "Finch, Theo"))
        self.hits["303"] = [record("303", "A.Reed.1", "Reed, Alice")]
        self.assertEqual(self.matches(), {"2": ("202", "T.Finch.1", "")})


class IterationTest(unittest.TestCase):
    def setUp(self):
        self.people = {
            "1": ["1", "Stone", "Iris", "", "", "-"],
            "2": ["2", "Finch", "Theo", "", "", "1"],
            "3": ["3", "Reed", "Alice", "", "", "2"],
            "4": ["4", "Pine", "James", "", "", "3"],
        }
        self.linked = {"1": ("101", "I.Stone.1", ""), "2": ("202", "T.Finch.1", "")}
        self.data = data = IterationData.__new__(IterationData)
        data.refresh = False
        data.edges = defaultdict(
            list,
            {
                2: [relation("303", "Reed, Alice", "202", "Finch, Theo")],
                3: [relation("404", "Pine, James", "303", "Reed, Alice")],
            },
        )
        data.campuses = {("5", "West University", "7", "West U.")}
        data.degrees = {}
        data.training = {}
        data.hits = {}
        for pid, row in self.people.items():
            recid = str(101 * int(pid))
            bai = row[2][0] + "." + row[1] + ".1"
            name = row[1] + ", " + row[2]
            for key in (recid, bai):
                data.hits[key] = [dict(record(recid, bai, name), key=key)]
            year = str(1900 + 20 * int(pid))
            data.training[pid] = {(row[5], "5", "West University", year)}
            data.degrees[recid] = {("PHD", "7", "West U.", year)}

    def expand(self, frontier=("2",), earlier=(), evidence=None, aliases=()):
        enrichment.iterate(
            self.data,
            self.people,
            self.linked,
            set(frontier),
            evidence or {},
            set(evidence or {}),
            earlier,
            set(),
            aliases,
        )
        return set(self.linked)

    def alias_evidence(self):
        oid = "0000-0002-1825-0097"
        for key in ("303", "A.Reed.1", oid):
            self.data.hits[key] = [
                dict(record("303", "A.Reed.1", "Reed, Alice"), key=key, orcid=oid)
            ]
        self.data.hits["A.Reed.2"] = [record("-", "-", "-")]
        return {"3": {"A.Reed.1", "A.Reed.2", oid}}

    def test_only_a_corroborated_single_item_can_clear_a_missing_bai(self):
        evidence = self.alias_evidence()
        self.assertEqual(self.expand(evidence=evidence), {"1", "2"})
        self.assertEqual(
            self.expand(evidence=evidence, aliases={"3"}), {"1", "2", "3", "4"}
        )

    def test_second_active_bai_or_disagreeing_orcid_stops_the_branch(self):
        for key in ("A.Reed.2", "0000-0002-1825-0097"):
            with self.subTest(key=key):
                evidence = self.alias_evidence()
                self.data.hits[key] = [record("333", "A.Reed.2", "Reed, Alice")]
                self.assertEqual(
                    self.expand(evidence=evidence, aliases={"3"}), {"1", "2"}
                )

    def test_alias_needs_education_and_unique_results_for_all_keys(self):
        evidence = self.alias_evidence()
        old = self.data.hits.pop("A.Reed.2")
        self.assertEqual(self.expand(evidence=evidence, aliases={"3"}), {"1", "2"})
        self.data.hits["A.Reed.2"] = old * 2
        self.assertEqual(self.expand(evidence=evidence, aliases={"3"}), {"1", "2"})
        self.data.hits["A.Reed.2"] = old
        self.data.degrees.pop("303")
        with self.assertRaisesRegex(ValueError, "Incomplete education evidence"):
            self.expand(evidence=evidence, aliases={"3"})
        self.data.degrees["303"] = {("-", "-", "-", "-")}
        self.assertEqual(self.expand(evidence=evidence, aliases={"3"}), {"1", "2"})

    def test_later_generations_are_unlocked_one_at_a_time(self):
        self.assertEqual(self.expand(), {"1", "2", "3", "4"})
        self.assertEqual(self.linked["4"][0], "404")

    def test_missing_seed_training_or_candidate_training_blocks_descendants(self):
        for pid in ("2", "3"):
            with self.subTest(pid=pid):
                old = self.data.training.pop(pid)
                self.assertEqual(self.expand(), {"1", "2"})
                self.data.training[pid] = old

    def test_edges_from_the_same_round_cannot_bootstrap_one_another(self):
        self.data.edges[2].extend(self.data.edges.pop(3))
        self.assertEqual(self.expand(), {"1", "2", "3"})

    def test_records_cannot_start_from_an_unrelated_previous_round(self):
        self.assertEqual(self.expand(("1",)), {"1", "2"})

    def test_rival_with_just_an_initial_from_earlier_round_blocks_the_chain(self):
        self.people["3"][5] = "2,1"
        rival = relation("333", "Reed, A.", "101", "Stone, Iris")
        self.assertEqual(self.expand(earlier=[rival]), {"1", "2"})

    def test_reverse_lookup_is_checked_before_advancing(self):
        self.data.hits["A.Reed.1"][0]["recid"] = "333"
        with self.assertRaises(ValueError):
            self.expand()
        self.assertEqual(set(self.linked), {"1", "2"})

    def test_an_orcid_discovered_on_the_profile_must_reverse_uniquely(self):
        oid = "0000-0002-1825-0097"
        self.alias_evidence()
        self.data.hits[oid].append(record("333", "A.Reed.2", "Reed, Alice"))
        with self.assertRaisesRegex(ValueError, "reverse lookup"):
            self.expand()
        self.assertEqual(set(self.linked), {"1", "2"})

    def test_reverse_traversal_checks_the_students_specific_advisor(self):
        self.linked = {"3": ("303", "A.Reed.1", "")}
        self.assertEqual(self.expand(("3",)), {"2", "3"})


if __name__ == "__main__":
    unittest.main()
