"""Build every CSV the page reads. Standard library only.

    python scripts/build_data.py

Raw files are downloaded from pinned commits, verified by SHA-256
and cached in data/raw (git-ignored, since the second one holds hashed visitor ids).
"""
from __future__ import annotations

import csv
import hashlib
import itertools
import json
import shutil
import urllib.request
from collections import Counter
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from statistics import geometric_mean
from tempfile import NamedTemporaryFile
from typing import NamedTuple

if __package__:
    from . import reference
else:
    import reference

ROOT = Path(__file__).resolve().parents[1]
RAW, REF, OUT = ROOT / "data" / "raw", ROOT / "data" / "reference", ROOT / "docs" / "data"
BASE = "https://raw.githubusercontent.com/oganm"
FILES = {
    "fivethirtyeight_2017.tsv": f"{BASE}/dndstats/e28a27087f1495d4dfa65d9886a7ee75342fc6b2/docs/538.tsv",
    "dnd_chars_unique.tsv": f"{BASE}/dnddata/68cbb7f177025edd564929c5d26f15f976ffcf0e/data-raw/dnd_chars_unique.tsv",
}
CHECKSUMS = {
    "fivethirtyeight_2017.tsv": "ac1c5022a038ccdb6b346bbae25022a40eef395371153ad4c05b0df44958b274",
    "dnd_chars_unique.tsv": "780e444b3d01f4fc1edeed69f5a2f39789f0c0edf763371208c2f1db13631446",
}
PER_100K = 100_000
RELIABLE_FROM = date(2018, 4, 16)
P1, P2 = "2017", "2018-2022"
CLASSES = "Fighter Rogue Wizard Barbarian Cleric Ranger Paladin Warlock Monk Bard Sorcerer Druid Artificer".split()
RENAME = {"Turtle": "Tortle", "Yaun-Ti": "Yuan-ti", "Simic hybrid": "Simic Hybrid"}
MAX_CLASSES = 4  # Heuristic to exclude unusually broad builds.

# SRD 5.1: the +2 ability of each race (humans get +1 to everything and are left out).
BONUS = {"Dwarf": "CON", "Elf": "DEX", "Halfling": "DEX", "Dragonborn": "STR", "Gnome": "INT",
         "Half-Elf": "CHA", "Half-Orc": "STR", "Tiefling": "CHA"}
# Basic Rules, multiclassing prerequisites: proxy for ability alignment.
NEEDS = {"Barbarian": "STR", "Bard": "CHA", "Cleric": "WIS", "Druid": "WIS", "Fighter": "STR DEX", "Monk": "DEX WIS",
         "Paladin": "STR CHA", "Ranger": "DEX WIS", "Rogue": "DEX", "Sorcerer": "CHA", "Warlock": "CHA", "Wizard": "INT"}


def fetch() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    for name, url in FILES.items():
        path = RAW / name
        if path.is_file() and hashlib.sha256(path.read_bytes()).hexdigest() == CHECKSUMS[name]:
            continue
        with urllib.request.urlopen(url, timeout=30) as src:
            data = src.read()
        if hashlib.sha256(data).hexdigest() != CHECKSUMS[name]:
            raise ValueError(f"Unexpected content for {name}. Check the pinned source.")
        with NamedTemporaryFile(dir=RAW, delete=False) as tmp:
            tmp.write(data)
        Path(tmp.name).replace(path)


def read(path: Path, delimiter: str = ",") -> list[dict]:
    with open(path, encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh, delimiter=delimiter))


def write(name: str, header: list[str], rows: list[tuple]) -> None:
    with open(OUT / name, "w", newline="", encoding="utf-8") as fh:
        out = csv.writer(fh, lineterminator="\n")
        out.writerow(header)
        out.writerows(rows)


def load_2017() -> tuple[dict, dict]:
    """Return {(race, class): per 100,000} and the published class totals."""
    cells, totals = {}, {}
    for row in read(RAW / "fivethirtyeight_2017.tsv", "\t"):
        for cls in CLASSES:
            if cls.upper() in row:
                n = int(row[cls.upper()].replace(",", ""))
                if row["Race"] == "TOTAL":
                    totals[cls] = n
                else:
                    cells[row["Race"].title(), cls] = n
    return cells, totals


@dataclass(frozen=True)
class Sheet:
    submitted: date
    race: str
    classes: frozenset[str]


def load_sheets() -> list[Sheet]:
    sheets = []
    for row in read(RAW / "dnd_chars_unique.tsv", "\t"):
        names = frozenset(n.strip().removeprefix("Revised ") for n in row["justClass"].split("|") if n.strip())
        if not names:
            raise ValueError("Missing class in a submitted sheet")
        if len(names) > MAX_CLASSES:
            continue
        race = row["processedRace"].strip()
        sheets.append(Sheet(date.fromisoformat(row["date"][:10]), RENAME.get(race, race), names))
    return sheets


class Counts(NamedTuple):
    races: Counter
    classes: Counter
    cells: Counter
    pairs: Counter
    years: Counter
    yearly: Counter


def count_sheets(sheets: list[Sheet]) -> Counts:
    """Include every retained sheet in N, even when one of its labels is outside the grid."""
    races, classes, cells, pairs = Counter(), Counter(), Counter(), Counter()
    years, yearly = Counter(), Counter()
    for s in sheets:
        tracked = s.classes.intersection(CLASSES)
        if s.race:
            races[s.race] += 1
            cells.update((s.race, c) for c in tracked)
        classes.update(tracked)
        for a, b in itertools.combinations(sorted(tracked), 2):
            pairs[s.race or "Unlisted", a, b] += 1
        if s.submitted >= RELIABLE_FROM:
            year = str(s.submitted.year)
            years[year] += 1
            if s.race:
                yearly[year, "race", s.race] += 1
            yearly.update((year, "class", c) for c in tracked)
    return Counts(races, classes, cells, pairs, years, yearly)


def expected_entries(cells: dict) -> dict:
    """2017 has rates for class entries. Race counts for unique characters are unavailable."""
    by_race, by_class = Counter(), Counter()
    for (race, cls), n in cells.items():
        by_race[race] += n
        by_class[cls] += n
    total = sum(cells.values())
    return {k: by_race[k[0]] * by_class[k[1]] / total for k in cells}


def grid_rows(cells: dict, size: int, counts: Counts):
    # Store the denominator and unit with every row. Display rounding must never feed back into odds.
    for (r, c), expected in expected_entries(cells).items():
        n = cells[r, c]
        yield P1, r, c, n, round(n / 1000, 3), PER_100K, "per_100k", round(expected, 9)
    for r in counts.races:
        for c in CLASSES:
            n = counts.cells[r, c]
            expected = counts.races[r] * counts.classes[c] / size
            yield P2, r, c, n, round(n / size * 100, 3), size, "sheets", round(expected, 9)


def restricted(cells: dict, rules: list[dict]) -> dict:
    """Weight each matched race/class entry by the published rate. NPC-only counts as restricted."""
    result = {}
    for edition in ("1978", "1989"):
        known = {(r["race"], r["class"]): r["status"] for r in rules if r["edition"] == edition}
        seen = sum(n for k, n in cells.items() if k in known)
        bad = sum(n for k, n in cells.items() if k in known and known[k] != "yes")
        result[edition] = {"restricted": bad, "matched": seen, "pct": round(bad / seen * 100, 1)}
    return result


def main() -> None:
    fetch()
    reference.main()
    OUT.mkdir(parents=True, exist_ok=True)
    cells, totals = load_2017()
    sheets = load_sheets()
    size = len(sheets)
    counts = count_sheets(sheets)
    races, pairs, years = counts.races, counts.pairs, counts.years
    write("combos.csv", ["period", "race", "class", "count", "share", "base", "unit", "expected"],
          list(grid_rows(cells, size, counts)))
    write("races.csv", ["race", "count", "share"], [(r, n, round(n / size * 100, 2)) for r, n in races.most_common()])
    write("multiclass.csv", ["race", "class1", "class2", "count"],
          [(*k, n) for k, n in sorted(pairs.items(), key=lambda kv: (-kv[1], kv[0]))])

    # The 2017 class totals are published separately, rounded independently of the cells.
    rows = [(P1, "class", c, n, PER_100K, round(n / 1000, 3), "per_100k") for c, n in totals.items()]
    for year, total in sorted(years.items()):
        for kind, names in (("race", races), ("class", CLASSES)):
            for name in names:
                n = counts.yearly[year, kind, name]
                rows.append((year, kind, name, n, total, round(n / total * 100, 3), "sheets"))
    write("yearly.csv", ["year", "kind", "name", "count", "total", "share", "unit"], rows)

    restrictions = restricted(cells, read(REF / "race_class_rules.csv"))
    ratio = {k: cells[k] / e for k, e in expected_entries(cells).items()}
    fit = [v for (r, c), v in ratio.items() if r in BONUS and BONUS[r] in NEEDS[c].split()]
    rest = [v for (r, c), v in ratio.items() if r in BONUS and BONUS[r] not in NEEDS[c].split()]
    ranked = sorted(cells.items(), key=lambda kv: -kv[1])
    summary = {
        "sheets_2018_2022": size,
        "combos_2017": len(cells),
        "most_common_2017": [*ranked[0][0], ranked[0][1]],
        "rarest_2017": [*ranked[-1][0], ranked[-1][1]],
        "human_barbarian_bard": pairs["Human", "Barbarian", "Bard"],
        "any_barbarian_bard": sum(n for (_, a, b), n in pairs.items() if (a, b) == ("Barbarian", "Bard")),
        "multiclass_share_pct": round(sum(len(s.classes) > 1 for s in sheets) / size * 100, 1),
        "multiclass_sheets": sum(len(s.classes) > 1 for s in sheets),
        "sheets_with_tracked_pairs": sum(len(s.classes.intersection(CLASSES)) > 1 for s in sheets),
        "sheets_with_unlisted_classes": sum(bool(s.classes.difference(CLASSES)) for s in sheets),
        "sheets_without_tracked_classes": sum(s.classes.isdisjoint(CLASSES) for s in sheets),
        "sheets_without_listed_race": size - sum(races.values()),
        "trend_excluded": size - sum(years.values()),
        "trend_first": RELIABLE_FROM.isoformat(),
        "trend_last": max(s.submitted for s in sheets).isoformat(),
        "rule_entry_rates_per_100k": restrictions,
        "refused_pct": {key: record["pct"] for key, record in restrictions.items()},
        "lift_when_bonus_fits": round(geometric_mean(fit), 2),
        "lift_when_bonus_does_not": round(geometric_mean(rest), 2),
        "pairs_bonus_fits": len(fit),
        "pairs_bonus_does_not": len(rest),
    }
    (OUT / "summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8", newline="\n")
    for name in ("editions.csv", "race_class_rules.csv", "sources.csv"):
        shutil.copy(REF / name, OUT / name)
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
