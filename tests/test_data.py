"""Checks on the published data. Run: python -m unittest discover tests"""
import csv
import json
import re
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from scripts import build_data as build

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
            self.assertAlmostEqual(got, int(total["count"]), delta=2, msg=total["name"])

    def test_sheet_count(self):
        years = {r["year"]: int(r["total"]) for r in rows("yearly.csv") if r["year"] != "2017"}
        self.assertEqual(years, {"2018": 1346, "2019": 2679, "2020": 1795, "2021": 1328, "2022": 780})
        self.assertEqual(sum(years.values()) + self.summary["trend_excluded"], self.summary["sheets_2018_2022"])

    def test_no_estimated_race_shares_in_2017(self):
        old = [r for r in rows("yearly.csv") if r["year"] == "2017"]
        self.assertEqual(len(old), 12)
        self.assertEqual({(r["kind"], r["unit"], r["total"]) for r in old}, {("class", "per_100k", "100000")})

    def test_units_and_denominators(self):
        for r in self.combos:
            base, unit = (100000, "per_100k") if r["period"] == "2017" else (7941, "sheets")
            self.assertEqual((int(r["base"]), r["unit"]), (base, unit))
            self.assertAlmostEqual(float(r["share"]), int(r["count"]) * 100 / base, delta=0.000501)
        self.assertEqual(7941 - sum(int(r["count"]) for r in rows("races.csv")), 181)
        self.assertEqual(self.summary["sheets_without_tracked_classes"], 31)
        self.assertEqual(self.summary["sheets_with_unlisted_classes"], 32)

    def test_restricted_entry_rates(self):
        rates = self.summary["rule_entry_rates_per_100k"]
        self.assertEqual(rates["1978"], {"matched": 62394, "restricted": 20747, "pct": 33.3})
        self.assertEqual(rates["1989"], {"matched": 54554, "restricted": 9526, "pct": 17.5})

    def test_pair_counts(self):
        pairs = rows("multiclass.csv")
        keys = {(r["race"], r["class1"], r["class2"]) for r in pairs}
        self.assertEqual(len(keys), len(pairs))
        self.assertTrue(all(a < b for _, a, b in keys))
        self.assertEqual(sum(int(r["count"]) for r in pairs), 516)
        self.assertEqual(self.summary["sheets_with_tracked_pairs"], 465)
        self.assertEqual(self.summary["multiclass_sheets"], 466)
        self.assertEqual(self.summary["any_barbarian_bard"], 8)
        self.assertEqual(self.summary["human_barbarian_bard"], 0)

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


class CountingTest(unittest.TestCase):
    def test_sheet_denominator_includes_unmapped_values_and_multiclass_once(self):
        day = date(2019, 5, 1)
        data = [
            build.Sheet(day, "Dwarf", frozenset(["Fighter", "Wizard"])),
            build.Sheet(day, "Dwarf", frozenset(["Fighter"])),
            build.Sheet(day, "Elf", frozenset(["Other"])),
            build.Sheet(day, "", frozenset(["Wizard"])),
        ]
        counts = build.count_sheets(data)
        self.assertEqual(counts.races["Dwarf"], 2)
        self.assertEqual(counts.classes["Wizard"], 2)
        self.assertEqual(counts.cells["Dwarf", "Wizard"], 1)
        self.assertEqual(counts.pairs["Dwarf", "Fighter", "Wizard"], 1)
        grid = {(r[1], r[2]): r for r in build.grid_rows({}, 4, counts)}
        self.assertEqual(grid["Dwarf", "Wizard"][3:], (1, 25, 4, "sheets", 1))
        self.assertEqual(grid["Dwarf", "Fighter"][3:], (2, 50, 4, "sheets", 1))

    def test_date_cutoff_applies_only_to_trends(self):
        counts = build.count_sheets([
            build.Sheet(date(2018, 4, day), "Human", frozenset(["Fighter"])) for day in (15, 16)
        ])
        self.assertEqual(counts.cells["Human", "Fighter"], 2)
        self.assertEqual(counts.years, {"2018": 1})
        self.assertEqual(counts.yearly["2018", "race", "Human"], 1)

    def test_pairs_include_larger_builds(self):
        counts = build.count_sheets([
            build.Sheet(date(2020, 1, 1), "Elf", frozenset(["Rogue", "Fighter", "Bard"]))
        ])
        self.assertEqual(counts.pairs, {("Elf", "Bard", "Fighter"): 1, ("Elf", "Bard", "Rogue"): 1,
                                        ("Elf", "Fighter", "Rogue"): 1})

    def test_npc_and_unknown_rules_are_distinct(self):
        cells = {("Elf", "Cleric"): 10, ("Elf", "Fighter"): 90, ("Other", "Cleric"): 500}
        rules = [dict(edition=ed, race="Elf", **{"class": cls}, status=status)
                 for ed in ("1978", "1989") for cls, status in [("Cleric", "npc"), ("Fighter", "yes")]]
        self.assertEqual(build.restricted(cells, rules)["1978"]["pct"], 10)

    def test_bad_download_never_replaces_cache(self):
        with TemporaryDirectory() as tmp, patch.object(build, "RAW", Path(tmp)), \
                patch.object(build.urllib.request, "urlopen") as get:
            path = Path(tmp) / next(iter(build.FILES))
            path.write_bytes(b"partial")
            get.return_value.__enter__.return_value.read.return_value = b"bad response"
            with self.assertRaisesRegex(ValueError, "Unexpected content"):
                build.fetch()
            self.assertEqual(path.read_bytes(), b"partial")


if __name__ == "__main__":
    unittest.main()
