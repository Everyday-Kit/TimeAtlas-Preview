"""Focused build-time safety checks. Run with the calendar generator environment."""

import unittest
from holiday_names import normalize, source_names
from holiday_inventory import Inventory
from holidays_build import check_names_only, review, generate


class HolidayNames(unittest.TestCase):
    def test_independent_components(self):
        source = ("Christmas Day; New Year's Day (observed, estimated)", "", "public")
        label = normalize("SG", "2027-01-01", source)
        self.assertEqual(
            label[1:], ["圣诞节 · 元旦（补假，推定）", "observed", {"en": source[0], "flags": "pb"}]
        )
        self.assertEqual(source_names(label), source[:2])

    def test_no_guessing(self):
        inventory = Inventory()
        inventory.record(
            "KR", "2030-01-01", ("Christmas Day; New Unreviewed Event", "", "public"), "en_US"
        )
        with self.assertRaisesRegex(ValueError, "New Unreviewed Event"):
            inventory.finish(None)
        label = normalize("CN", "2020-01-24", ("Day off (substituted from 01/19/2020)", "", "public"))
        self.assertEqual(label[1:3], ["调休休息日", "observed"])
        self.assertIn("01/19/2020", source_names(label)[0])

    def test_confirmed_replacement_protection(self):
        import json
        files = generate()
        hk = json.loads(files["HK.json"])
        hk["years"]["2027"]["days"].pop("2027-12-25")
        with self.assertRaisesRegex(ValueError, "confirmed correction"):
            review(files, {**files, "HK.json": json.dumps(hk).encode()}, False)

    def test_confirmed_guard(self):
        files = {"index.json": b"{}", "HK.json": b"{}"}
        key = ("HK", "2027-01-01")
        old = {key: ["New Year's Day", "一月一日", "public"]}
        new = {key: normalize(*key, old[key])}
        coverage = {("HK", "2027"): ("confirmed", "https://example.org")}
        check_names_only(files, files, old, new, coverage, coverage)
        for dates, years in [
            ({}, coverage),
            (new, {}),
            (new, {("HK", "2027"): ("confirmed", "https://other.org")}),
            ({key: ["Changed", "元旦", "public"]}, coverage),
            ({key: [*new[key][:2], "work", new[key][3]]}, coverage),
        ]:
            with self.assertRaises(ValueError):
                check_names_only(files, files, old, dates, coverage, years)


if __name__ == "__main__":
    unittest.main()
