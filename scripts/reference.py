"""Hand-checked publication history and race/class rules.

Writes data/reference/editions.csv and data/reference/race_class_rules.csv.
Every row names an id from data/reference/sources.csv.
"""
from __future__ import annotations

import csv
from pathlib import Path

REF = Path(__file__).resolve().parents[1] / "data" / "reference"
EDITIONS = ["1974", "1978", "1989", "2000", "2008", "2014", "2024"]

CORE, NONE = "core", ""
LEGACY = ("Older version, usable with the 2024 rules", "species_2024")
CBH = ("The Complete Book of Humanoids (1993)", "wiki_books")
PW = ("Planewalker's Handbook (1996)", "project_races")
FRCS = ("Forgotten Realms Campaign Setting (2001)", "project_races")
PHB2 = ("Player's Handbook 2 (2009)", "wiki_classes")
PHB2R = ("Player's Handbook 2 (2009)", "project_races")
EE = ("Elemental Evil Player's Companion (2015)", "ee_companion")
VOLO = ("Volo's Guide to Monsters (2016)", "project_races")

RACES = {
    "Human": [CORE] * 7,
    "Elf": [CORE] * 7,
    "Dwarf": [CORE] * 7,
    "Halfling": [CORE] * 7,
    "Half-Elf": [("Supplement I: Greyhawk (1975)", "project_races"), CORE, CORE, CORE, CORE, CORE, LEGACY],
    "Gnome": [NONE, CORE, CORE, CORE, PHB2R, CORE, CORE],
    "Half-Orc": [NONE, CORE, ("The Complete Book of Humanoids (1993)", "project_races"), CORE, PHB2R, CORE, LEGACY],
    "Tiefling": [NONE, NONE, ("Planescape Campaign Setting (1994)", "wiki_tiefling"),
                 ("Forgotten Realms Campaign Setting (2001)", "wiki_tiefling"), CORE, CORE, CORE],
    "Dragonborn": [NONE, NONE, NONE, ("Races of the Dragon (2006), as a template", "project_races"), CORE, CORE, CORE],
    "Orc": [NONE, NONE, ("The Complete Book of Humanoids (1993)", "wiki_orc"),
            ("Monster Manual (3.5), as a monster entry", "project_races"),
            ("Monster Manual (2008)", "wiki_orc"), ("Volo's Guide to Monsters (2016)", "wiki_orc"), CORE],
    "Goliath": [NONE, NONE, NONE, ("Races of Stone (2004)", "lore_goliath"), ("Player's Handbook 2 (2009)", "lore_goliath"), EE, CORE],
    "Aasimar": [NONE, NONE, PW, FRCS, ("Player's Handbook 2 (2009), reworked as the deva", "project_races"), VOLO, CORE],
    "Genasi": [NONE, NONE, ("Planewalker's Handbook (1996)", "genasi"), ("Forgotten Realms Campaign Setting (2001)", "genasi"),
               ("Forgotten Realms Player's Guide (2008)", "project_races"), EE, LEGACY],
    "Aarakocra": [NONE, NONE, ("The Complete Book of Humanoids (1993)", "project_races"), ("Races of Faerûn (2003)", "project_races"), NONE, EE, LEGACY],
}
CLASSES = {
    "Fighter": [CORE] * 7,
    "Wizard": [CORE] * 7,
    "Cleric": [CORE] * 7,
    "Rogue": [("Supplement I: Greyhawk (1975), as the thief", "wiki_classes")] + [CORE] * 6,
    "Paladin": [("Supplement I: Greyhawk (1975)", "wiki_classes")] + [CORE] * 6,
    "Ranger": [("The Strategic Review vol. 1 no. 2 (1975)", "grognardia")] + [CORE] * 6,
    "Druid": [("Supplement III: Eldritch Wizardry (1976)", "wiki_classes"), CORE, CORE, CORE, PHB2, CORE, CORE],
    "Bard": [("The Strategic Review vol. 2 no. 1 (1976)", "grognardia"), CORE, CORE, CORE, PHB2, CORE, CORE],
    "Monk": [("Supplement II: Blackmoor (1975)", "wiki_classes"), CORE, ("Player's Option: Spells & Magic (1996)", "wiki_monk"), CORE,
             ("Player's Handbook 3 (2010)", "wiki_classes"), CORE, CORE],
    "Barbarian": [NONE, ("Unearthed Arcana (1985)", "wiki_classes"), ("The Complete Barbarian's Handbook (1995)", "wiki_books"), CORE, PHB2, CORE, CORE],
    "Sorcerer": [NONE, NONE, NONE, CORE, PHB2, CORE, CORE],
    "Warlock": [NONE, NONE, NONE, ("Complete Arcane (2004)", "wiki_classes"), CORE, CORE, CORE],
    "Artificer": [NONE, NONE, ("Player's Option: Spells & Magic (1996), as a wizard specialist", "wiki_artificer"),
                  ("Eberron Campaign Setting (2004)", "wiki_artificer"), ("Eberron Player's Guide (2009)", "wiki_classes"),
                  ("Eberron: Rising from the Last War (2019)", "wiki_classes"), ("Eberron: Forge of the Artificer (2025)", "forge")],
}
CORE_RACE = {"1974": "lore_races", "1978": "lore_races", "1989": "lore_races", "2000": "lore_races", "2008": "lore_races", "2014": "lore_races", "2024": "species_2024"}

# Player characters only. "npc" = the table allowed the class to non-player characters alone.
F, W, C, R, P, RA, D, M, B = "Fighter Wizard Cleric Rogue Paladin Ranger Druid Monk Bard".split()
RULES = {
    "1974": {"classes": [F, W, C, R], "source": "wiki_classes", "yes": {
        "Human": [F, W, C, R], "Dwarf": [F, R], "Halfling": [F, R], "Elf": [F, W, R], "Half-Elf": [F, W, C, R]},
        "npc": {"Dwarf": [C], "Elf": [C]}},
    "1978": {"classes": [F, W, C, R, P, RA, D, M, B], "source": "rules_1e", "yes": {
        "Human": [F, W, C, R, P, RA, D, M, B], "Dwarf": [F, R], "Elf": [F, W, R], "Gnome": [F, W, R],
        "Half-Elf": [F, W, C, R, RA, D, B], "Halfling": [F, R], "Half-Orc": [F, C, R]},
        "npc": {"Dwarf": [C], "Elf": [C], "Gnome": [C], "Halfling": [D]}},
    "1989": {"classes": [F, W, C, R, P, RA, D, B], "source": "rules_2e", "yes": {
        "Human": [F, W, C, R, P, RA, D, B], "Dwarf": [F, C, R], "Elf": [F, W, C, R, RA], "Gnome": [F, W, C, R],
        "Half-Elf": [F, W, C, R, RA, D, B], "Halfling": [F, C, R]}, "npc": {}},
}


def write(name: str, header: list[str], rows: list[tuple]) -> None:
    with open(REF / name, "w", newline="", encoding="utf-8") as fh:
        out = csv.writer(fh, lineterminator="\n")
        out.writerow(header)
        out.writerows(rows)


def main() -> None:
    rows = []
    for kind, table in (("race", RACES), ("class", CLASSES)):
        for name, cells in table.items():
            assert len(cells) == len(EDITIONS), name
            for edition, cell in zip(EDITIONS, cells):
                if cell == CORE:
                    rows.append((kind, name, edition, "core", "Core rules", CORE_RACE[edition] if kind == "race" else "wiki_classes"))
                elif cell:
                    rows.append((kind, name, edition, "supplement", *cell))
                else:
                    rows.append((kind, name, edition, "none", "", ""))
    write("editions.csv", ["kind", "name", "edition", "status", "book", "source"], rows)

    rows = []
    for edition, rule in RULES.items():
        for race, allowed in rule["yes"].items():
            for cls in rule["classes"]:
                status = "yes" if cls in allowed else "npc" if cls in rule["npc"].get(race, []) else "no"
                note, source = "", rule["source"]
                if race == "Gnome" and cls == W:
                    note = "Illusionist only"
                if edition == "1974" and race == "Half-Elf" and cls in (F, W, C):
                    note = "Only as a combined class"
                if edition == "1974" and race == "Elf" and cls in (F, W):
                    note = "Only as a combined class"
                if edition == "1978" and cls == B:
                    source = "bard_1e"
                    note = "Not a starting class: reached after fighter and thief levels" if status == "yes" else ""
                rows.append((edition, race, cls, status, note, source))
    write("race_class_rules.csv", ["edition", "race", "class", "status", "note", "source"], rows)


if __name__ == "__main__":
    main()
