"""Reconcile the published tables with the pinned sources independently of the builder."""
import csv
import unittest
from collections import defaultdict
from itertools import combinations, product
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA, RAW = ROOT / "docs" / "data", ROOT / "data" / "raw"


def read(folder, name):
    with (folder / name).open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f, delimiter="\t" if name.endswith(".tsv") else ","))


@unittest.skipUnless((RAW / "dnd_chars_unique.tsv").exists() and (RAW / "fivethirtyeight_2017.tsv").exists(),
                     "Run python scripts/build_data.py to enable source reconciliation")
class SourceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.grid = read(DATA, "combos.csv")
        cls.annual = read(DATA, "yearly.csv")
        cls.old = read(RAW, "fivethirtyeight_2017.tsv")
        cls.classes = {name.title() for name in cls.old[0]} - {"Race", "Total"}
        cls.classes.add("Artificer")
        cls.races, cls.members, cls.years = defaultdict(set), defaultdict(set), defaultdict(set)
        cls.ids = set()
        aliases = {"Turtle": "Tortle", "Simic hybrid": "Simic Hybrid", "Yaun-Ti": "Yuan-ti"}
        for i, row in enumerate(read(RAW, "dnd_chars_unique.tsv")):
            names = {s.strip().removeprefix("Revised ") for s in row["justClass"].split("|")}
            if len(names) >= 5:
                continue
            cls.ids.add(i)
            race = row["processedRace"].strip() or "Unlisted"
            cls.races[aliases.get(race, race)].add(i)
            for name in names & cls.classes:
                cls.members[name].add(i)
            if row["date"][:10] >= "2018-04-16":
                cls.years[row["date"][:4]].add(i)

    def test_2017_rates_and_expected_entries(self):
        rates = {(r["Race"].title(), key.title()): int(value.replace(",", ""))
                 for r in self.old for key, value in r.items() if key not in ("Race", "TOTAL")}
        total = sum(v for (race, _), v in rates.items() if race != "Total")
        self.assertEqual(total, 109185)
        for r in self.grid:
            if r["period"] == "2017":
                race, name = r["race"], r["class"]
                self.assertEqual(int(r["count"]), rates[race, name])
                row_sum = sum(v for (a, _), v in rates.items() if a == race)
                col_sum = sum(v for (a, b), v in rates.items() if a != "Total" and b == name)
                self.assertAlmostEqual(float(r["expected"]), row_sum * col_sum / total, places=8)
        for r in self.annual:
            if r["year"] == "2017":
                self.assertEqual(int(r["count"]), rates["Total", r["name"]])

    def test_sheet_intersections_and_margins(self):
        self.assertEqual(len(self.ids), 7941)
        totals = {r["race"]: int(r["count"]) for r in read(DATA, "races.csv")}
        self.assertEqual(totals, {k: len(v) for k, v in self.races.items() if k != "Unlisted"})
        grid = {(r["race"], r["class"]): r for r in self.grid if r["period"] == "2018-2022"}
        self.assertEqual(set(grid), set(product(totals, self.classes)))
        for (race, name), r in grid.items():
            a, b = self.races[race], self.members[name]
            self.assertEqual(int(r["count"]), len(a & b), (race, name))
            self.assertAlmostEqual(float(r["expected"]), len(a) * len(b) / len(self.ids), places=8)

    def test_all_pairs_including_unlisted_races(self):
        pairs = {(r["race"], r["class1"], r["class2"]): int(r["count"])
                 for r in read(DATA, "multiclass.csv")}
        expected = {}
        for race, ids in self.races.items():
            for a, b in combinations(sorted(self.classes), 2):
                both = ids & self.members[a] & self.members[b]
                if both:
                    expected[race, a, b] = len(both)
        self.assertEqual(pairs, expected)

    def test_every_yearly_count_and_denominator(self):
        series = {(r["year"], r["kind"], r["name"]): (int(r["count"]), int(r["total"]))
                  for r in self.annual if r["year"] != "2017"}
        expected = {(y, kind, name): (len(members & year), len(year))
                    for y, year in self.years.items()
                    for kind, groups in (("race", self.races), ("class", self.members))
                    for name, members in groups.items() if name != "Unlisted"}
        self.assertEqual(series, expected)
