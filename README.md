# D&D Rarity Atlas

[![CI](https://github.com/BuhaAutilla/dnd-rarity-atlas/actions/workflows/ci.yml/badge.svg)](https://github.com/BuhaAutilla/dnd-rarity-atlas/actions/workflows/ci.yml)
[![Live page](https://img.shields.io/badge/live-GitHub%20Pages-8f1d3f)](https://buhaautilla.github.io/dnd-rarity-atlas/)
[![License: MIT](https://img.shields.io/badge/code-MIT-137a83)](LICENSE)

How rare is your Dungeons & Dragons character? Pick a race and a class and see how many characters share them, and whether older rules would have allowed the combination at all.

**[Open the atlas](https://buhaautilla.github.io/dnd-rarity-atlas/)**

[![The atlas showing a tiefling warlock](docs/assets/social.png)](https://buhaautilla.github.io/dnd-rarity-atlas/)

## What the data says

- **Human fighter is the most common character**, 1 in 20. Aasimar ranger is the rarest of the 156 main combinations, 1 in 1,667.
- **Rules feed stereotypes.** When a race's +2 ability bonus fits the class, the pairing appears at ×1.52 the expected rate. When it does not, ×0.66.
- **Much of this used to be illegal.** The 1978 *Players Handbook* would have refused 33.3% of the 2017 characters it had a race and class for. The 1989 edition would have refused 17.5%. Third edition dropped the bans in 2000.
- **Human barbarian-bards are nearly mythical.** There were none in 7,941 sheets, and 8 barbarian-bards of any race.

## What is on the page

- A picker with a shareable link, such as [`?race=Tiefling&class=Warlock`](https://buhaautilla.github.io/dnd-rarity-atlas/?race=Tiefling&class=Warlock)
- A race × class map, by frequency or by distance from chance
- The race and class bans of 1974, 1978 and 1989
- Multiclass pairs, popularity by year, and the book that introduced each option

## Data

| File in `docs/data` | Content |
|---|---|
| `combos.csv` | race × class counts and shares, 2017 and 2018–2022 |
| `races.csv` | all 39 races, 2018–2022 |
| `multiclass.csv` | class pairs by race |
| `yearly.csv` | race and class shares by year |
| `editions.csv` | first core or supplement book per edition, with a source id |
| `race_class_rules.csv` | which race could take which class, with a source id |
| `sources.csv` | the references behind those ids |
| `summary.json` | the headline numbers |

Frequencies come from two places:

1. **2017:** FiveThirtyEight's table of D&D Beyond characters made from August 15 to September 15, 2017, per 100,000 characters, from a [copy in dndstats](https://github.com/oganm/dndstats).
2. **2018–2022:** [dnddata](https://github.com/oganm/dnddata), unique sheets submitted to Ogan Mancarci's apps.

### How the numbers are made

- A multiclass character counts once for each of its classes.
- Sheets with five or more classes are dropped as tests.
- The expected rate is race total × class total ÷ grand total. Group figures are geometric means over eight SRD 5.1 races. Humans are excluded because they get +1 to every ability.
- Rarity tiers are this project's own: common from 2%, uncommon from 1%, rare from 0.4%, very rare from 0.15%, legendary below.

### Limits

- Both samples describe people who used certain websites, not all players. The second is small and self-selected.
- They cover fifth edition before the 2024 rules. No public combination counts were found for other editions.
- The link between ability bonuses and class choice is a correlation. Fantasy tropes point the same way.
- The 1978 and 1989 tables were checked against reader transcriptions, not the printed books. Corrections with a page number are welcome.

## Run it

Python 3.10 or later. There is nothing to install.

```bash
git clone https://github.com/BuhaAutilla/dnd-rarity-atlas.git
cd dnd-rarity-atlas
python scripts/build_data.py            # download the sources, rebuild docs/data
python -m unittest discover tests
python -m http.server -d docs           # open http://localhost:8000
```

CI rebuilds the data from pinned commits on every push and fails if the published files differ. Raw files stay out of the repository because dnddata includes hashed visitor ids.

```
data/reference/   sources, publication history, race and class rules
scripts/          build_data.py, reference.py
docs/             the page: HTML, CSS, JavaScript and D3, no build step
tests/            data checks
```

## License

Code is under the [MIT license](LICENSE). Data, fonts and libraries are credited in [NOTICE.md](NOTICE.md).

An unofficial fan project, not affiliated with or endorsed by Wizards of the Coast.
