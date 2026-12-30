"""Regression tests for matching both people on an AFT training relationship."""

from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from academic_tree_iterations import education_support  # noqa: E402


STUDENT = ("1", "101")
ADVISOR = ("2", "202")
NORTH = ("10", "Harbor North University", "510", "Harbor North U.")
SOUTH = ("20", "Harbor South University", "520", "Harbor South U.")
WEST = ("30", "West University", "530", "West U.")


class EducationSupportTest(unittest.TestCase):
    def setUp(self):
        self.campuses = {NORTH, SOUTH, WEST}
        self.training = {
            "1": {("2", *NORTH[:2], "2010")},
            "2": {("3", *WEST[:2], "1980")},
        }
        self.degrees = {
            "101": {("PHD", *NORTH[2:], "2010")},
            "202": {("MASTER", *WEST[2:], "1980")},
        }

    def supported(self, student=STUDENT, advisor=ADVISOR):
        return education_support(
            student, advisor, self.training, self.degrees, self.campuses
        )

    def test_each_person_has_their_own_training_and_degree(self):
        self.assertIs(self.supported(), True)
        self.training["2"].add(("4", *SOUTH[:2], "1976"))
        self.assertIs(self.supported(), True)

    def test_year_bounds_are_inclusive_for_both_ranks(self):
        self.training["1"] = {("2", *NORTH[:2], "2026")}
        self.training["2"] = {("3", *WEST[:2], "1000")}
        self.degrees["101"] = {("MASTER", *NORTH[2:], "2026")}
        self.degrees["202"] = {("PHD", *WEST[2:], "1000")}
        self.assertIs(self.supported(), True)

    def test_one_verified_person_is_insufficient(self):
        for pid, recid in (STUDENT, ADVISOR):
            for records, key in ((self.training, pid), (self.degrees, recid)):
                with self.subTest(missing=key):
                    original = records.pop(key)
                    self.assertIs(self.supported(), False)
                    records[key] = original

    def test_student_training_must_be_with_this_advisor(self):
        self.training["1"] = {("4", *NORTH[:2], "2010")}
        self.assertIs(self.supported(), False)

    def test_reversing_the_pair_is_not_evidence(self):
        self.assertIs(self.supported(ADVISOR, STUDENT), False)

    def test_only_graduate_degrees_qualify(self):
        for rank in ("", "BACHELOR", "POSTDOC"):
            with self.subTest(rank=rank):
                self.degrees["101"] = {(rank, *NORTH[2:], "2010")}
                self.assertIs(self.supported(), False)

    def test_institution_and_year_cannot_come_from_separate_degrees(self):
        self.degrees["101"] = {
            ("MASTER", *NORTH[2:], "2008"),
            ("PHD", *SOUTH[2:], "2010"),
        }
        self.assertIs(self.supported(), False)

    def test_same_city_does_not_establish_the_same_institution(self):
        self.degrees["101"] = {("PHD", *SOUTH[2:], "2010")}
        self.assertIs(self.supported(), False)

    def test_missing_institution_on_either_side_is_insufficient(self):
        self.degrees["101"] = {("PHD", "", "", "2010")}
        self.assertIs(self.supported(), False)
        self.degrees["101"] = {("PHD", *NORTH[2:], "2010")}
        self.training["1"] = {("2", "", "", "2010")}
        self.assertIs(self.supported(), False)

    def test_degree_year_must_match_exactly(self):
        for year in ("1979", "1981", ""):
            with self.subTest(year=year):
                self.degrees["202"] = {("MASTER", *WEST[2:], year)}
                self.assertIs(self.supported(), False)

    def test_later_doctorate_for_the_advisor_blocks_the_match(self):
        self.training["2"] = {("3", *WEST[:2], "2011")}
        self.degrees["202"] = {("PHD", *WEST[2:], "2011")}
        self.assertIs(self.supported(), False)

    def test_degree_rank_must_be_unambiguous(self):
        self.degrees["101"].add(("MASTER", *NORTH[2:], "2010"))
        self.assertIs(self.supported(), False)

    def test_equal_invalid_years_do_not_match(self):
        for year in ("", "0000", "0999", "2027", "unknown"):
            with self.subTest(year=year):
                self.training["1"] = {("2", *NORTH[:2], year)}
                self.degrees["101"] = {("PHD", *NORTH[2:], year)}
                self.assertIs(self.supported(), False)

    def test_conflicting_years_for_the_same_training_pair_are_ambiguous(self):
        self.training["1"].add(("2", *NORTH[:2], "2009"))
        self.assertIs(self.supported(), False)

    def test_two_distinct_matches_for_the_advisor_are_ambiguous(self):
        self.training["2"].add(("4", *SOUTH[:2], "1985"))
        self.degrees["202"].add(("PHD", *SOUTH[2:], "1985"))
        self.assertIs(self.supported(), False)

    def test_conflicting_degrees_of_the_same_rank_are_ambiguous(self):
        for recid, rank, campus, year in (
            ("101", "PHD", NORTH, "2010"),
            ("202", "MASTER", WEST, "1980"),
        ):
            for other in ((rank, *SOUTH[2:], year), (rank, *campus[2:], "1991")):
                with self.subTest(recid=recid, other=other):
                    self.degrees[recid].add(other)
                    self.assertIs(self.supported(), False)
                    self.degrees[recid].remove(other)


if __name__ == "__main__":
    unittest.main()
