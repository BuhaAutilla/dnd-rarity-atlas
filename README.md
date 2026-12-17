# D&D Rarity Atlas

[![CI](https://github.com/BuhaAutilla/dnd-rarity-atlas/actions/workflows/ci.yml/badge.svg)](https://github.com/BuhaAutilla/dnd-rarity-atlas/actions/workflows/ci.yml)
[![Live page](https://img.shields.io/badge/live-GitHub%20Pages-8f1d3f)](https://buhaautilla.github.io/dnd-rarity-atlas/)
[![License: MIT](https://img.shields.io/badge/code-MIT-137a83)](LICENSE)

How often does your Dungeons & Dragons character show up in two fifth-edition samples? Pick a race, one or two classes and a sample. Then check how earlier rulebooks treated each pairing.

**[Open the atlas](https://buhaautilla.github.io/dnd-rarity-atlas/)**

[![The atlas showing a tiefling warlock](docs/assets/social.png)](https://buhaautilla.github.io/dnd-rarity-atlas/)

## A fighter in two samples

A human fighter appears **4,888 times per 100,000** in the 2017 table, roughly 1 in 20. Among the 7,941 retained sheets submitted in 2018–2022, **354** include a human with fighter levels, roughly 1 in 22. The two sources recruited different groups of players. The difference alone cannot establish a change in popularity.

[Try Human Fighter in 2018–2022](https://buhaautilla.github.io/dnd-rarity-atlas/?race=Human&class=Fighter&period=2018-2022&mode=share&edition=1978). Copy link keeps the race, class, optional second class (`with`), period, map mode and rules edition. Older links with just a race and class still work.

## How to read the data

| | 2017 | 2018–2022 |
|---|---|---|
| Source | [FiveThirtyEight table](https://github.com/oganm/dndstats/blob/e28a27087f1495d4dfa65d9886a7ee75342fc6b2/docs/538.tsv) from D&D Beyond, Aug 15 – Sep 15 | [dnddata](https://github.com/oganm/dnddata/tree/68cbb7f177025edd564929c5d26f15f976ffcf0e), deduplicated submissions to Ogan Mancarci’s apps |
| Grid | 13 races × 12 classes | 39 race labels × 13 classes |
| Frequency | Published rate per 100,000 characters. The original sample size is unavailable in this table. | Count divided by all 7,941 retained sheets |
| Expected value | Row sum × column sum ÷ 109,185, the sum of the published grid entries | Sheets of that race × sheets with that class ÷ 7,941 |
| Yearly charts | Separately published class totals, plotted as isolated markers. Unique race shares cannot be recovered. | 7,928 submissions from Apr 16, 2018 to Aug 23, 2022. Both end years are partial. |

Each character contributes once to each distinct class. This explains why the 2017 cells sum to more than 100,000. A class lookup includes multiclass characters. The 2017 table cannot identify which classes appear on the same sheet.

**Sheet selection.** The source favors higher-level copies when deduplicating. Of 7,946 sheets, five have at least five distinct classes and are excluded as a heuristic. Another 13 predate the source’s [reliable timestamps](https://github.com/oganm/dnddata/blob/68cbb7f177025edd564929c5d26f15f976ffcf0e/README.md) and count only in the overall results. Dates refer to submission. Both datasets are self-selected.

**Coverage.** The denominator includes 181 sheets without a recognized race and 31 without any tracked class. The groups may overlap. The source label `Custom` stays separate from `Unlisted`, which groups missing race labels in the pair table only. Of 466 multiclass sheets, 465 have two or more tracked classes. Three tracked classes produce three distinct pairs. In all, 516 pair occurrences include eight barbarian–bard sheets, none human.

**Association.** The Stereotypes map shows observed ÷ expected. A dash suppresses ratios below five expected sheets in the later sample. This display threshold carries no significance claim. For eight SRD 5.1 races with a +2 bonus, the geometric mean of 2017 ratios is **×1.52** across 23 pairings where that bonus matches an ability in the class’s multiclass prerequisites, and **×0.66** across the other 73. Each pairing has equal weight. Mechanics, character tropes and selection may all contribute.

**Earlier rules.** For each edition, divide the summed rates of restricted entries by the summed rates of all matched entries. The result is **33.3%** for 1978 (20,747 / 62,394) and **17.5%** for 1989 (9,526 / 54,554). Coverage differs by edition. These are shares of race–class entries. A single person’s character can contribute several entries. NPC-only counts as restricted and conditional options count as allowed. The [reference tables](data/reference/) rely on reader transcriptions for these editions and omit level limits and multiclass eligibility.

## Acceptance checks

| Scenario | Expected behavior |
|---|---|
| Change the sample for Human Fighter | The die, result, selected map cell and lists follow the same sample. The die changes from 1 in 20 to 1 in 22. |
| Choose Kenku Barbarian in 2018–2022 | One observation gives 1 in 7,941. Rounding happens only when displaying the percentage. |
| Choose Vedalken Barbarian | 2018–2022 shows zero observations. 2017 shows no coverage. Neither receives a rarity tier. |
| Switch to Stereotypes in 2018–2022 | Dwarf Fighter shows ×1.19. Vedalken Fighter shows a dash. |
| Choose Human Fighter + Rogue | The pair occurs on 11 sheets. Reversing the classes keeps the result. Only the later sample has pairs. |
| Share or reload a selection | Both classes, sample, map mode and rules edition survive. Keyboard selection keeps focus in the matrix. |

The project’s tiers start at 2% for common, 1% for uncommon, 0.4% for rare and 0.15% for very rare. Positive values below 0.15% are legendary. Tied values share a rank. Zero observations are excluded from the rarest list.

## Reproduce the results

The data build uses Python 3.10+ and the standard library. The model tests use Node.js 24 and the copy of D3 included with the site. The browser checks use Chrome or Chromium. Set `CHROME_BIN` if the executable is outside your PATH.

```bash
git clone https://github.com/BuhaAutilla/dnd-rarity-atlas.git
cd dnd-rarity-atlas
python scripts/build_data.py
python -m unittest discover tests
node --check docs/app.js
node --test tests/model.test.mjs
python tests/browser.py
python -m http.server --bind 127.0.0.1 -d docs 8000
```

Open [localhost:8000](http://localhost:8000/). To inspect the browser checks manually, run `python tests/browser.py --serve` and open the printed URL.

The build verifies the SHA-256 of both pinned files, including cached copies. Raw files stay in the ignored `data/raw/` directory because the sheet source includes hashed visitor IDs. CI checks for a clean rebuild. The source reconciliation tests use sets of row numbers to independently verify counts, denominators, expected values and pairs. They skip if the raw files are absent.

In [docs/data](docs/data/), `combos.csv` stores counts, units, bases and expected values. `yearly.csv` identifies each series and its denominator. `races.csv` and `multiclass.csv` cover the later sample. `summary.json` holds the headline statistics. `editions.csv` and `race_class_rules.csv` link back to `sources.csv` by source ID.

## License

Code is under the [MIT license](LICENSE). Data, fonts and libraries are credited in [NOTICE.md](NOTICE.md).

An unofficial fan project, not affiliated with or endorsed by Wizards of the Coast.

