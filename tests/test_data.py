"""Checks on the published data. Run: python -m unittest discover tests"""
import csv
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "docs" / "data"


def rows(name):
    with open(DATA / name, encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh))


class DataTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.combos = rows("combos.csv")
        cls.summary = json.loads((DATA / "summary.json").read_text(encoding="utf-8"))

    def test_grids_are_complete(self):
        for period, size in (("2017", 13 * 12), ("2018-2022", 39 * 13)):
            keys = [(r["race"], r["class"]) for r in self.combos if r["period"] == period]
            self.assertEqual(len(keys), size)
            self.assertEqual(len(set(keys)), size)

    def test_2017_class_totals_match_the_published_row(self):
        for total in (r for r in rows("yearly.csv") if r["year"] == "2017" and r["kind"] == "class"):
            got = sum(int(r["count"]) for r in self.combos if r["period"] == "2017" and r["class"] == total["name"])
            self.assertAlmostEqual(got, int(total["count"]), delta=10, msg=total["name"])

    def test_sheet_count(self):
        years = {r["year"]: int(r["total"]) for r in rows("yearly.csv") if r["year"] != "2017"}
        self.assertEqual(sum(years.values()), self.summary["sheets_2018_2022"])

    def test_every_reference_resolves(self):
        known = {r["id"] for r in rows("sources.csv")}
        cells = [r for r in rows("editions.csv") if r["status"] != "none"] + rows("race_class_rules.csv")
        for r in cells:
            self.assertIn(r["source"], known, r)
        self.assertLessEqual({r["source"] for r in cells}, known)

    def test_humans_were_never_restricted(self):
        self.assertEqual({r["status"] for r in rows("race_class_rules.csv") if r["race"] == "Human"}, {"yes"})

    def test_rules_agree_with_publication_history(self):
        core = {(r["name"], r["edition"]) for r in rows("editions.csv") if r["status"] == "core"}
        for r in rows("race_class_rules.csv"):
            if r["edition"] != "1974":
                self.assertIn((r["race"], r["edition"]), core)
                self.assertIn((r["class"], r["edition"]), core)

    def test_readme_numbers_are_current(self):
        text = (ROOT / "README.md").read_text(encoding="utf-8")
        s = self.summary
        for value in (f"{s['refused_pct']['1978']}%", f"{s['refused_pct']['1989']}%", f"×{s['lift_when_bonus_fits']}",
                      f"×{s['lift_when_bonus_does_not']}", f"{s['sheets_2018_2022']:,}"):
            self.assertTrue(re.search(re.escape(value), text), value)


if __name__ == "__main__":
    unittest.main()
