import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import d3 from '../docs/vendor/d3.min.js';
import {
  P1, P2, createAtlas, frequency, lift, odds, tier, readState, queryFor, changeState
} from '../docs/model.mjs';

const data = name => readFileSync(new URL('../docs/data/' + name, import.meta.url), 'utf8');
const csv = name => d3.csvParse(data(name + '.csv'));
const combos = csv('combos'), races = csv('races'), pairs = csv('multiclass');
const summary = JSON.parse(data('summary.json'));
const atlas = createAtlas(combos, races, pairs, summary);
const state = query => readState(query, atlas);

test('Human Fighter follows the active period and survives a shared URL', () => {
  const first = state('?race=Human&class=Fighter');
  assert.equal(odds(atlas.result(first)), '20');
  const later = changeState(first, { period: P2, mode: 'lift', edition: '1978' });
  assert.equal(atlas.result(later).n, 354);
  assert.equal(odds(atlas.result(later)), '22');
  assert.deepEqual(state(queryFor(later)), later);
});

test('all published odds use the source denominator, including one-match rows', () => {
  for (const raw of combos) {
    const selection = { race: raw.race, c1: raw.class, c2: '', period: raw.period };
    const result = atlas.result(selection);
    assert.equal(result.n, +raw.count);
    const base = raw.period === P1 ? 100000 : 7941;
    if (result.n > 0 && base / result.n >= 10) {
      assert.equal(Number(odds(result).replaceAll(',', '')), Math.round(base / result.n));
    }
    assert.equal(result.s, 100 * result.n / base);
  }
  const rare = atlas.result(state('?race=Kenku&class=Barbarian'));
  assert.equal(odds(rare), '7,941');
  assert.equal(tier(rare), 'Legendary');
});

test('no coverage, zero observations and small positive rates are different', () => {
  const zero = state('?race=Vedalken&class=Barbarian');
  assert.equal(zero.period, P2);
  assert.equal(tier(atlas.result(zero)), 'Not observed');
  assert.equal(odds(atlas.result(zero)), null);
  assert.equal(tier(atlas.result(changeState(zero, { period: P1 }))), 'No coverage');
  assert.equal(atlas.result(state('?class=Artificer&period=2017')), undefined);
  assert.equal(tier(frequency(1499, 1000000)), 'Legendary');
  assert.equal(tier(frequency(1500, 1000000)), 'Very rare');
});

test('all listed pairs are symmetric and confined to submitted sheets', () => {
  for (const row of pairs) {
    const a = { race: row.race, c1: row.class1, c2: row.class2, period: P2 };
    assert.equal(atlas.result(a).n, +row.count);
    assert.equal(atlas.result({ ...a, c1: a.c2, c2: a.c1 }).n, +row.count);
    assert.equal(atlas.result({ ...a, period: P1 }), undefined);
  }
  assert.equal(atlas.result(state('')).any, 8);
  assert.equal(atlas.result(state('')).n, 0);
  assert.equal(atlas.result(state('?class=Fighter&with=Rogue')).n, 11);
});

test('old links, duplicate classes and unsupported query values have safe defaults', () => {
  assert.equal(state('?race=Custom+lineage&class=Wizard').race, 'Custom');
  assert.equal(state('?race=Elf&class=Wizard&with=Wizard').c2, '');
  const bad = state('?race=unknown&class=invalid&edition=bad&mode=bad&period=0');
  assert.deepEqual(bad, state(''));
  const multi = changeState(state('?class=Barbarian&period=2017'), { c2: 'Bard' });
  assert.equal(multi.period, P2);
  assert.deepEqual(state(queryFor(multi)), multi);
  assert.equal(changeState(multi, { c1: 'Bard' }).c2, '');
});

test('only sheet counts use the expected-count cutoff', () => {
  assert.equal(lift({ period: P1, expected: 2, n: 3 }), 1.5);
  assert.equal(lift({ period: P2, expected: 2, n: 3 }), null);
  assert.equal(lift({ period: P2, expected: 5, n: 0 }), 0);
  assert.equal(lift(atlas.tables.get(P2).find('Dwarf', 'Fighter')).toFixed(3), '1.192');
  assert.equal(lift(atlas.tables.get(P2).find('Dwarf', 'Bard')).toFixed(3), '0.592');
});

test('a truncated grid or mismatched base fails before rendering', () => {
  assert.throws(() => createAtlas(combos.slice(1), races, pairs, summary), /Incomplete grid/);
  assert.throws(() => createAtlas(combos, races, pairs, { ...summary, sheets_2018_2022: 1 }), /Inconsistent/);
  assert.throws(() => createAtlas(combos.filter(c => c.race !== 'Kenku'), races, pairs, summary), /Incomplete/);
  assert.throws(() => createAtlas(combos.filter(c => c.class !== 'Artificer'), races, pairs, summary), /Incomplete/);
  assert.throws(() => createAtlas(combos, races, pairs.concat(pairs[0]), summary), /Invalid multiclass/);
});

test('tiers use exact boundaries and all 63 singletons share the last observed rank', () => {
  for (const [cutoff, below, at] of [
    [150, 'Legendary', 'Very rare'], [400, 'Very rare', 'Rare'],
    [1000, 'Rare', 'Uncommon'], [2000, 'Uncommon', 'Common']
  ]) {
    assert.equal(tier(frequency(cutoff - 1, 100000)), below);
    assert.equal(tier(frequency(cutoff, 100000)), at);
  }
  const { rows, observed } = atlas.tables.get(P2);
  const singles = observed.filter(r => r.n === 1);
  assert.equal(rows.length - observed.length, 47);
  assert.equal(singles.length, 63);
  assert.ok(singles.every(r => r.rank === observed.length - singles.length + 1));
  assert.ok(rows.every(r => (r.n > 0) === Boolean(r.rank)));
});
