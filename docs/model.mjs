// All displayed odds and tiers use counts and their source base. CSV percentages are rounded.
export const P1 = '2017', P2 = '2018-2022';
export const periodName = p => p === P1 ? P1 : '2018–2022';
export const pairKey = (a, b) => [a, b].sort().join('|');
export const num = (x, d = 0) => x.toLocaleString('en-US', { maximumFractionDigits: d });
export const pct = x => num(x, x < 0.1 ? 3 : x < 10 ? 2 : 1) + '%';
export const label = r => r.race + ' ' + r.cls.toLowerCase();

export function frequency(n, base) {
  if (!Number.isInteger(n) || !Number.isInteger(base) || base <= 0 || n < 0 || n > base) {
    throw new Error('Invalid frequency');
  }
  return { n, base, s: 100 * n / base };
}

export function odds(r) {
  if (!r?.n) return null;
  const ratio = r.base / r.n;
  return num(ratio, ratio < 10 ? 1 : 0);
}

export function tier(r) {
  if (!r) return 'No coverage';
  if (!r.n) return 'Not observed';
  const s = r.s;
  return s >= 2 ? 'Common' : s >= 1 ? 'Uncommon' : s >= 0.4 ? 'Rare' : s >= 0.15 ? 'Very rare' : 'Legendary';
}

export function lift(r) {
  if (!(r.expected > 0) || (r.period === P2 && r.expected < 5)) return null;
  return r.n / r.expected;
}

export function createAtlas(combos, races, multi, summary) {
  const n = summary.sheets_2018_2022;
  const tables = new Map();
  const listed = new Set(races.map(r => r.race));
  if (listed.size !== races.length || combos.some(d => ![P1, P2].includes(d.period))) {
    throw new Error('Inconsistent grid data');
  }
  for (const period of [P1, P2]) {
    const rows = combos.filter(d => d.period === period).map(d => {
      const base = +d.base, expected = +d.expected;
      if (!d.race || !d.class || !d.count?.trim() || !d.expected?.trim() || !Number.isFinite(expected) || expected < 0 ||
          (period === P1 ? base !== 100000 || d.unit !== 'per_100k' : base !== n || d.unit !== 'sheets')) {
        throw new Error('Inconsistent grid data');
      }
      return { race: d.race, cls: d.class, period, expected, ...frequency(+d.count, base) };
    });
    const cells = new Map(rows.map(r => [r.race + '|' + r.cls, r]));
    const names = key => [...new Set(rows.map(r => r[key]))];
    const raceNames = names('race'), classes = names('cls');
    const complete = period === P1
      ? rows.length === summary.combos_2017
      : raceNames.length === listed.size && raceNames.every(r => listed.has(r)) &&
        [...tables.get(P1).classes, 'Artificer'].every(c => classes.includes(c));
    if (!complete || !rows.length || cells.size !== rows.length || rows.length !== raceNames.length * classes.length) {
      throw new Error('Incomplete grid');
    }
    const observed = rows.filter(r => r.n).sort((a, b) => b.n - a.n || label(a).localeCompare(label(b), 'en'));
    let rank = 0;
    for (const [i, r] of observed.entries()) {
      if (r.n !== observed[i - 1]?.n) rank = i + 1;
      r.rank = rank;
    }
    tables.set(period, {
      rows, raceNames, classes, observed,
      find: (race, cls) => cells.get(race + '|' + cls)
    });
  }
  const byRace = new Map(), byPair = new Map();
  for (const r of multi) {
    const key = pairKey(r.class1, r.class2);
    const id = r.race + '|' + key;
    const known = tables.get(P2).classes;
    if (byRace.has(id) || r.class1 === r.class2 || !known.includes(r.class1) || !known.includes(r.class2) ||
        (!listed.has(r.race) && r.race !== 'Unlisted') || !Number.isInteger(+r.count) || +r.count <= 0 || +r.count > n) {
      throw new Error('Invalid multiclass data');
    }
    byRace.set(id, +r.count);
    byPair.set(key, (byPair.get(key) || 0) + +r.count);
  }
  const result = ({ race, c1, c2, period }) => {
    if (!c2) return tables.get(period).find(race, c1);
    if (period === P1) return undefined;
    const key = pairKey(c1, c2);
    return { ...frequency(byRace.get(race + '|' + key) || 0, n), period, any: byPair.get(key) || 0 };
  };
  return {
    tables, result, byPair, classes: [...tables.get(P2).classes].sort(),
    races: races.map(r => ({ race: r.race, ...frequency(+r.count, n) }))
  };
}

export function readState(search, atlas) {
  const q = new URLSearchParams(search);
  const race = q.get('race') === 'Custom lineage' ? 'Custom' : q.get('race');
  const validClass = atlas.classes.includes(q.get('class'));
  const c1 = validClass ? q.get('class') : 'Barbarian';
  const second = q.get('with') ?? (validClass ? '' : 'Bard');
  const state = {
    race: atlas.races.some(r => r.race === race) ? race : 'Human',
    c1, c2: atlas.classes.includes(second) && second !== c1 ? second : '',
    mode: q.get('mode') === 'lift' ? 'lift' : 'share',
    edition: ['1974', '1978', '1989'].includes(q.get('edition')) ? q.get('edition') : '1989',
    period: q.get('period')
  };
  if (![P1, P2].includes(state.period)) {
    state.period = state.c2 || !atlas.tables.get(P1).find(state.race, c1) ? P2 : P1;
  }
  return state;
}

export function queryFor({ race, c1, c2, period, mode, edition }) {
  const q = new URLSearchParams({ race, class: c1 });
  if (c2) q.set('with', c2);
  q.set('period', period);
  q.set('mode', mode);
  q.set('edition', edition);
  return '?' + q;
}

export function changeState(previous, patch) {
  const next = { ...previous, ...patch };
  if (next.c1 === next.c2) next.c2 = '';
  if (patch.c2 && next.c2) next.period = P2;
  return next;
}
