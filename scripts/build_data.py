"""Build every CSV the page reads. Standard library only.

    python scripts/build_data.py

Raw files are downloaded from pinned commits of two MIT-licensed repositories
and cached in data/raw (git-ignored, since the second one holds hashed visitor ids).
"""
from __future__ import annotations

import csv
import itertools
import json
import math
import shutil
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

import reference

ROOT = Path(__file__).resolve().parents[1]
RAW, REF, OUT = ROOT / "data" / "raw", ROOT / "data" / "reference", ROOT / "docs" / "data"
BASE = "https://raw.githubusercontent.com/oganm"
FILES = {
    "fivethirtyeight_2017.tsv": f"{BASE}/dndstats/e28a27087f1495d4dfa65d9886a7ee75342fc6b2/docs/538.tsv",
    "dnd_chars_unique.tsv": f"{BASE}/dnddata/68cbb7f177025edd564929c5d26f15f976ffcf0e/data-raw/dnd_chars_unique.tsv",
}
P1, P2 = "2017", "2018-2022"
CLASSES = "Fighter Rogue Wizard Barbarian Cleric Ranger Paladin Warlock Monk Bard Sorcerer Druid Artificer".split()
RENAME = {"Turtle": "Tortle", "Yaun-Ti": "Yuan-ti", "Custom": "Custom lineage", "Simic hybrid": "Simic Hybrid"}
MAX_CLASSES = 4  # sheets with five or more classes are test sheets

# SRD 5.1: the +2 ability of each race (humans get +1 to everything and are left out).
BONUS = {"Dwarf": "CON", "Elf": "DEX", "Halfling": "DEX", "Dragonborn": "STR", "Gnome": "INT",
         "Half-Elf": "CHA", "Half-Orc": "STR", "Tiefling": "CHA"}
# Basic Rules, multiclassing prerequisites: the abilities each class demands.
NEEDS = {"Barbarian": "STR", "Bard": "CHA", "Cleric": "WIS", "Druid": "WIS", "Fighter": "STR DEX", "Monk": "DEX WIS",
         "Paladin": "STR CHA", "Ranger": "DEX WIS", "Rogue": "DEX", "Sorcerer": "CHA", "Warlock": "CHA", "Wizard": "INT"}


def fetch() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    for name, url in FILES.items():
        if not (RAW / name).exists():
            with urllib.request.urlopen(url) as src, open(RAW / name, "wb") as dst:
                shutil.copyfileobj(src, dst)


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


def load_sheets() -> list[dict]:
    sheets = []
    for row in read(RAW / "dnd_chars_unique.tsv", "\t"):
        names = row["justClass"].split("|")
        if len(names) > MAX_CLASSES:
            continue
        race = row["processedRace"]
        sheets.append({"year": row["date"][:4], "race": RENAME.get(race, race),
                       "classes": {n.replace("Revised ", "") for n in names} & set(CLASSES)})
    return sheets


def lift(cells: dict) -> dict:
    """Observed count over the count expected if class ignored race."""
    by_race, by_class = Counter(), Counter()
    for (race, cls), n in cells.items():
        by_race[race] += n
        by_class[cls] += n
    total = sum(cells.values())
    return {k: n * total / (by_race[k[0]] * by_class[k[1]]) for k, n in cells.items()}


def geomean(values: list[float]) -> float:
    return math.exp(sum(map(math.log, values)) / len(values))


def main() -> None:
    fetch()
    reference.main()
    OUT.mkdir(parents=True, exist_ok=True)
    cells, totals = load_2017()
    sheets = load_sheets()
    size = len(sheets)

    races = Counter(s["race"] for s in sheets if s["race"])
    pairs, trios = Counter(), Counter()
    yearly, per_year = Counter(), Counter(s["year"] for s in sheets)
    for s in sheets:
        if s["race"]:
            yearly[s["year"], "race", s["race"]] += 1
        for cls in s["classes"]:
            yearly[s["year"], "class", cls] += 1
            if s["race"]:
                pairs[s["race"], cls] += 1
        for a, b in itertools.combinations(sorted(s["classes"]), 2):
            trios[s["race"] or "Homebrew", a, b] += 1

    rows = [(P1, r, c, n, round(n / 1000, 3)) for (r, c), n in cells.items()]
    rows += [(P2, r, c, pairs[r, c], round(pairs[r, c] / size * 100, 3)) for r in races for c in CLASSES]
    write("combos.csv", ["period", "race", "class", "count", "share"], rows)
    write("races.csv", ["race", "count", "share"], [(r, n, round(n / size * 100, 2)) for r, n in races.most_common()])
    write("multiclass.csv", ["race", "class1", "class2", "count"],
          [(*k, n) for k, n in sorted(trios.items(), key=lambda kv: (-kv[1], kv[0]))])

    picks = sum(cells.values())
    by_race = defaultdict(int)
    for (r, _), n in cells.items():
        by_race[r] += n
    rows = [(P1, "race", r, n, picks, round(n / picks * 100, 2)) for r, n in by_race.items()]
    rows += [(P1, "class", c, n, 100000, round(n / 1000, 2)) for c, n in totals.items()]
    for year in sorted(per_year):
        for kind, names in (("race", races), ("class", CLASSES)):
            rows += [(year, kind, q, yearly[year, kind, q], per_year[year],
                      round(yearly[year, kind, q] / per_year[year] * 100, 2)) for q in names]
    write("yearly.csv", ["year", "kind", "name", "count", "total", "share"], rows)

    # How much of 2017 would older core rules have refused?
    refused = {}
    rules = read(REF / "race_class_rules.csv")
    for edition in ("1978", "1989"):
        known = {(r["race"], r["class"]): r["status"] for r in rules if r["edition"] == edition}
        seen = sum(n for k, n in cells.items() if k in known)
        bad = sum(n for k, n in cells.items() if k in known and known[k] != "yes")
        refused[edition] = round(bad / seen * 100, 1)

    ratio = lift(cells)
    fit = [v for (r, c), v in ratio.items() if r in BONUS and BONUS[r] in NEEDS[c].split()]
    rest = [v for (r, c), v in ratio.items() if r in BONUS and BONUS[r] not in NEEDS[c].split()]
    ranked = sorted(cells.items(), key=lambda kv: -kv[1])
    summary = {
        "sheets_2018_2022": size,
        "combos_2017": len(cells),
        "most_common_2017": [*ranked[0][0], ranked[0][1]],
        "rarest_2017": [*ranked[-1][0], ranked[-1][1]],
        "human_barbarian_bard": trios["Human", "Barbarian", "Bard"],
        "any_barbarian_bard": sum(n for (_, a, b), n in trios.items() if (a, b) == ("Barbarian", "Bard")),
        "multiclass_share_pct": round(sum(len(s["classes"]) > 1 for s in sheets) / size * 100, 1),
        "refused_pct": refused,
        "lift_when_bonus_fits": round(geomean(fit), 2),
        "lift_when_bonus_does_not": round(geomean(rest), 2),
        "pairs_bonus_fits": len(fit),
        "pairs_bonus_does_not": len(rest),
    }
    (OUT / "summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    for name in ("editions.csv", "race_class_rules.csv", "sources.csv"):
        shutil.copy(REF / name, OUT / name)
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
