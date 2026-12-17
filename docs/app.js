/* The atlas uses local D3 and static data. No bundler is required. */
import {
  P1, P2, periodName, pairKey, num, pct, label, frequency, odds, tier, lift,
  createAtlas, readState, queryFor, changeState
} from './model.mjs';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

async function load() {
  const csv = n => d3.csv('data/' + n + '.csv');
  const [combos, races, multi, yearly, editions, rules, sources, summary] = await Promise.all([
    csv('combos'), csv('races'), csv('multiclass'), csv('yearly'), csv('editions'),
    csv('race_class_rules'), csv('sources'), d3.json('data/summary.json')
  ]);
  const yearlyRows = yearly.map(r => ({
    kind: r.kind, name: r.name, y: +r.year, ...frequency(+r.count, +r.total)
  }));
  return { ...createAtlas(combos, races, multi, summary), yearly: yearlyRows, editions, rules, sources, summary };
}

function start(D) {
  const N = D.summary.sheets_2018_2022;
  const CLASSES = D.classes;
  const RACES = D.races.map(r => r.race).sort();
  let S = readState(location.search, D);
  function pick(patch) {
    const previous = S;
    S = changeState(previous, patch);
    history.replaceState(null, '', location.pathname + queryFor(S) + location.hash);
    render(previous);
  }

  const mix = (amount, color) => 'color-mix(in oklab, var(' + color + ') ' + Math.round(amount) + '%, transparent)';
  const oneIn = r => '1 in ' + odds(r);
  const source = p => p === P1 ? '2017 · D&D Beyond' : '2018–2022 · dnddata';
  const countLabel = r => r.period === P1 ? num(r.n) + ' per 100,000' : num(r.n) + ' of ' + num(r.base) + ' sheets';
  const describe = r => r.n ? [countLabel(r), pct(r.s), oneIn(r)].join(' · ') : countLabel(r);

  // ---------- tooltip ----------
  function tooltip(box) {
    const t = el('div', 'tip'); t.hidden = true; box.append(t);
    const show = (text, x, y) => {
      t.textContent = text; t.hidden = false;
      t.style.left = Math.max(0, Math.min(box.clientWidth - t.offsetWidth, x - t.offsetWidth / 2)) + 'px';
      t.style.top = (y - t.offsetHeight < 8 ? y + 40 : y - t.offsetHeight - 8) + 'px';
    };
    const hide = () => { t.hidden = true; };
    const on = e => {
      const c = e.target.closest?.('[data-tip]');
      if (!c) return hide();
      const a = c.getBoundingClientRect(), b = box.getBoundingClientRect();
      show(c.dataset.tip, a.left - b.left + a.width / 2, a.top - b.top);
    };
    box.onpointerover = on; box.onclick = on; box.onfocusin = on; box.onpointerleave = hide; box.onfocusout = hide;
    box.querySelector('.sc')?.addEventListener('scroll', hide);
    return { show, hide };
  }
  const tipped = (node, text) => { node.dataset.tip = text; node.setAttribute('aria-label', text.replaceAll('\n', ', ')); return node; };
  function scroller(box, table) {
    table.setAttribute('aria-label', box.closest('section').querySelector('h2').textContent);
    const left = box.querySelector('.sc')?.scrollLeft || 0, s = el('div', 'sc');
    s.append(table); box.replaceChildren(s); s.scrollLeft = left; return tooltip(box);
  }
  function tableOf(corner, heads) {
    const t = el('table'), h = t.createTHead().insertRow();
    h.append(el('th', '', corner), ...heads.map(c => el('th', '', c)));
    return [t, t.createTBody()];
  }

  function drawDie(r) {
    const big = r ? odds(r) ?? '0' : 'N/A';
    const svg = d3.create('svg').attr('viewBox', '-112 -112 224 224').attr('role', 'img')
      .attr('aria-label', [source(S.period), r?.n ? oneIn(r) : big, tier(r)].join(', '));
    const g = svg.append('g').attr('class', 'roll').style('transform-origin', '0 0');
    const o = d3.range(6).map(i => [104 * Math.sin(i * Math.PI / 3), -104 * Math.cos(i * Math.PI / 3)]);
    const [t, rr, l] = [[0, -70], [66, 42], [-66, 42]];
    const faces = [[t, o[0], o[1], 'd5446c'], [t, o[1], rr, 'b8305a'], [rr, o[1], o[2], '9c2148'], [rr, o[2], o[3], '7a1636'],
      [rr, o[3], l, '8c1c40'], [l, o[3], o[4], '6b1230'], [l, o[4], o[5], '8c1c40'], [l, o[5], t, 'c43a63'], [t, o[5], o[0], 'e65c81'], [t, rr, l, 'ffd9d2']];
    g.selectAll('path').data(faces).join('path').attr('d', f => `M${f.slice(0, 3).map(p => p.join()).join('L')}Z`)
      .attr('fill', f => '#' + f[3]).attr('stroke', '#ffd9d2').attr('stroke-width', 1.2).attr('stroke-linejoin', 'round');
    const text = (s, y, size, font) => g.append('text').attr('text-anchor', 'middle').attr('y', y).text(s)
      .style('font', `${size}px ${font}`).style('fill', '#6b1230');
    if (r?.n) text('1 in', -16, 14, '"Alegreya Sans",sans-serif');
    text(big, 20, [0, 46, 46, 42, 34, 29][Math.min(5, big.length)], 'Grenze,Georgia,serif').style('font-weight', 600);
    text(tier(r), 36, r?.n ? 12 : 10, '"Alegreya Sans",sans-serif').style('font-weight', 700);
    $('die').replaceChildren(svg.node());
    $('sample').textContent = source(S.period);
  }
  function ruleLine() {
    const names = {1974: '1974 + Greyhawk', 1978: 'AD&D 1978', 1989: 'AD&D 2e 1989'};
    const rows = D.rules.filter(r => r.edition === S.edition && r.race === S.race);
    if (!rows.length) return names[S.edition] + ' · ' + S.race + ' is outside this table.';
    const status = { yes: 'allowed', npc: 'NPCs only', no: 'restricted' };
    const rules = [S.c1, S.c2].filter(Boolean).map(cls => {
      const match = rows.find(r => r.class === cls);
      if (!match) return cls + ' outside this table';
      const note = match.note ? ' (' + match.note + ')' : '';
      return cls + ' ' + status[match.status] + note;
    });
    return names[S.edition] + ' · ' + rules.join(' · ') + '.';
  }

  function drawFacts(r) {
    const table = D.tables.get(S.period);
    const build = S.race + ' ' + [S.c1, S.c2].filter(Boolean).join(' + ');
    const lines = [];
    if (!r) {
      lines.push(build + ' · No data in 2017.');
      lines.push(S.c2 ? 'Only the 2018–2022 sheets identify class pairs.' : 'This option is in the 2018–2022 sample.');
    } else if (S.c2) {
      lines.push(build + ' · ' + describe(r) + '. Any race · ' + num(r.any) + ' sheets.');
      for (const c of [S.c1, S.c2]) {
        lines.push(S.race + ' with ' + c + ' levels · ' + describe(table.find(S.race, c)));
      }
    } else {
      const rank = r.rank ? ' · rank ' + r.rank + ' of ' + table.rows.length : '';
      lines.push(build + ' · ' + describe(r) + rank);
      const other = S.period === P1 ? P2 : P1;
      const comparison = D.result({ ...S, period: other });
      if (comparison) lines.push('Also in ' + periodName(other) + ' · ' + describe(comparison));
    }
    lines.push(ruleLine());
    $('facts').replaceChildren(...lines.map(t => el('p', '', t)));
    $('map-pick').textContent = !r ? lines[0] : S.c2
      ? 'Highlighted separately · ' + S.race + ' ' + S.c1 + ' and ' + S.c2 + '. See Multiclass for the pair.'
      : lines[0];
    $('pair-pick').textContent = S.c2
      ? build + ' · ' + describe(D.result({ ...S, period: P2 })) + ' in 2018–2022'
      : 'Select a pair to check it for ' + S.race + '.';
  }

  function drawControls(previous) {
    if (!previous) {
      $('race').replaceChildren(...RACES.map(r => new Option(r)));
      $('c1').replaceChildren(...CLASSES.map(c => new Option(c)));
    }
    if (previous?.c1 !== S.c1) {
      $('c2').replaceChildren(new Option('None', ''), ...CLASSES.filter(c => c !== S.c1).map(c => new Option(c)));
    }
    for (const k of ['race', 'c1', 'c2']) $(k).value = S[k];
    document.querySelectorAll('[data-set]').forEach(b => b.setAttribute('aria-pressed', String(S[b.dataset.set] === b.dataset.v)));
    document.querySelectorAll('[data-mode]').forEach(p => { p.hidden = p.dataset.mode !== S.mode; });
    $('lift-note').textContent = S.period === P1
      ? '2017 uses class entries. A multiclass character contributes to each of its classes.'
      : '2018–2022 uses sheets. A dash marks fewer than five expected sheets.';
  }

  // Keep each matrix to one Tab stop. A click leaves the focused button in place.
  function matrixKeys(table) {
    const rows = [...table.tBodies[0].rows].map(tr => [...tr.querySelectorAll('[data-tip]')]);
    let current = table.querySelector('button.on') || rows.flat()[0];
    for (const b of rows.flat()) b.tabIndex = b === current ? 0 : -1;
    table.onfocusin = e => {
      if (!e.target.matches('[data-tip]')) return;
      current.tabIndex = -1;
      current = e.target;
      current.tabIndex = 0;
    };
    table.onkeydown = e => {
      const c = e.target.closest('td');
      if (!c || e.altKey || e.metaKey || e.ctrlKey) return;
      const i = c.parentNode.sectionRowIndex, row = rows[i], j = row.indexOf(e.target);
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const step = e.key === 'ArrowUp' ? -1 : 1;
        for (let k = i + step; rows[k]; k += step) {
          const target = rows[k].find(node => node.closest('td').cellIndex === c.cellIndex);
          if (target) return target.focus();
        }
        return;
      }
      const index = { ArrowLeft: j - 1, ArrowRight: j + 1, Home: 0, End: row.length - 1 }[e.key];
      if (typeof index !== 'number') return;
      e.preventDefault();
      row[index]?.focus();
    };
  }

  function drawHeat() {
    const { rows, find, observed } = D.tables.get(S.period);
    const orderByTotal = field => d3.groupSort(rows, g => -d3.sum(g, r => r.n), r => r[field]);
    const classes = orderByTotal('cls');
    const races = S.period === P2 ? D.races.map(r => r.race) : orderByTotal('race');
    const [table, body] = tableOf('', classes);
    const max = observed[0].s;
    for (const race of races) {
      const tr = body.insertRow();
      tr.dataset.race = race;
      tr.append(el('th', '', race));
      for (const c of classes) {
        const r = find(race, c), f = lift(r), b = el('button');
        b.type = 'button';
        b.dataset.cls = c;
        if (S.mode === 'share') {
          b.textContent = r.n ? r.s.toFixed(r.s < 0.1 ? 3 : 2) : '0';
          b.style.background = mix(3 + 55 * Math.sqrt(r.s / max), '--a');
        } else if (f == null) {
          b.textContent = '–';
        } else {
          b.textContent = '×' + num(f, 2);
          const z = Math.max(-2, Math.min(2, Math.log2(f || 0.01)));
          b.style.background = mix(Math.abs(z) * 26, z > 0 ? '--a' : '--b');
        }
        const note = f == null ? 'Fewer than 5 expected sheets' : '×' + num(f, 2) + ' the expected rate';
        tipped(b, [label(r), describe(r), note].join('\n'));
        b.onclick = () => pick({ race, c1: c, c2: '' });
        tr.insertCell().append(b);
      }
    }
    highlightRows(table);
    matrixKeys(table);
    scroller($('heat'), table);
  }

  function highlightRows(box) {
    for (const row of box.querySelectorAll('tr[data-race]')) {
      const active = row.dataset.race === S.race;
      row.classList.toggle('on', active);
      for (const node of row.querySelectorAll('[data-cls]')) {
        const match = active && [S.c1, S.c2].includes(node.dataset.cls);
        node.classList.toggle('on', match);
        if (node.matches('button')) node.setAttribute('aria-pressed', String(match));
      }
    }
  }

  function bar(text, r, max, onclick) {
    const b = el('button', 'bar'), w = el('span'), i = el('i');
    b.type = 'button';
    i.style.width = r.s / max * 100 + '%';
    w.append(i);
    b.append(el('span', '', text), w, el('span', '', oneIn(r)));
    b.onclick = onclick;
    return b;
  }
  function drawLists() {
    const { observed } = D.tables.get(S.period);
    const low = [...observed].sort((a, b) => a.n - b.n);
    const make = r => bar(label(r), r, observed[0].s, () => pick({ race: r.race, c1: r.cls, c2: '' }));
    $('top-title').textContent = 'Ten most common, ' + periodName(S.period);
    $('low-title').textContent = 'Ten rarest observed, ' + periodName(S.period);
    $('top').replaceChildren(...observed.slice(0, 10).map(make));
    $('low').replaceChildren(...low.slice(0, 10).map(make));
    const ties = low.filter(r => r.n === low[0].n).length;
    $('ties').textContent = ties > 10 ? ties + ' pairings tie for rarest. Showing ten alphabetically.' : '';
  }
  function drawRaces() {
    const grid = el('div', 'two'), half = Math.ceil(D.races.length / 2);
    for (const part of [D.races.slice(0, half), D.races.slice(half)]) {
      const c = el('div');
      c.append(...part.map(r => bar(r.race, r, D.races[0].s, () => pick({ race: r.race, period: P2 }))));
      grid.append(c);
    }
    $('all').replaceChildren(grid);
  }
  function drawLegal() {
    const R = D.rules.filter(r => r.edition === S.edition), cls = [...new Set(R.map(r => r.class))];
    const [t, body] = tableOf('', cls);
    for (const [race, cells] of d3.group(R, r => r.race)) {
      const tr = body.insertRow(); tr.append(el('th', '', race)); tr.dataset.race = race;
      for (const r of cells) {
        const mark = el('span', 'c ' + r.status, { yes: '✓', npc: 'NPC', no: '✕' }[r.status]);
        mark.dataset.cls = r.class;
        mark.tabIndex = 0; mark.setAttribute('role', 'img');
        tipped(mark, `${race} ${r.class.toLowerCase()}, ${r.edition}\n${{ yes: 'Allowed', npc: 'Non-player characters only', no: 'Not allowed' }[r.status]}${r.note ? `\n${r.note}` : ''}`);
        tr.insertCell().append(mark);
      }
    }
    matrixKeys(t);
    scroller($('legal'), t);
  }
  function drawPairs() {
    const sum = D.byPair, tot = new Map(CLASSES.map(c => [c, 0]));
    for (const [k, n] of sum) k.split('|').forEach(c => tot.set(c, tot.get(c) + n));
    const cls = [...CLASSES].sort((a, b) => tot.get(b) - tot.get(a)), max = d3.max(sum.values());
    const [t, body] = tableOf('', cls.slice(0, -1));
    cls.forEach((row, i) => {
      if (!i) return;
      const tr = body.insertRow(); tr.append(el('th', '', row));
      cls.slice(0, -1).forEach((col, j) => {
        const td = tr.insertCell(); if (j >= i) return;
        const n = sum.get(pairKey(row, col)) || 0, b = el('button', '', num(n)); b.type = 'button';
        b.style.background = mix(3 + 60 * n / max, '--a');
        tipped(b, `${col} and ${row.toLowerCase()}\n${num(n)} ${n === 1 ? 'sheet' : 'sheets'}`);
        b.dataset.pair = pairKey(row, col);
        b.onclick = () => pick({ c1: col, c2: row }); td.append(b);
      });
    });
    matrixKeys(t);
    scroller($('pairs'), t);
  }
  function drawTrend(box, kind) {
    const sel = kind === 'race' ? [S.race] : [S.c1, S.c2].filter(Boolean);
    const L = D.yearly.filter(r => r.kind === kind);
    const first = kind === 'race' ? 2018 : 2017;
    box.replaceChildren();
    const W = box.clientWidth || 320, H = 300, x = d3.scaleLinear([first, 2022], [42, W - 22]), y = d3.scaleLinear([0, d3.max(L, r => r.s) * 1.08], [H - 28, 12]);
    const svg = d3.select(box).append('svg').attr('height', H).attr('role', 'img').attr('aria-label', `Share by year, highlighted: ${sel.join(', ')}`);
    for (const t of y.ticks(5)) {
      svg.append('line').attr('x1', 42).attr('x2', W).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)');
      svg.append('text').attr('y', y(t) + 5).text(t + '%');
    }
    for (const k of d3.range(first, 2023)) svg.append('text').attr('x', x(k)).attr('y', H - 6).attr('text-anchor', 'middle').text(k);
    const line = d3.line(r => x(r.y), r => y(r.s)), labels = [];
    for (const [name, v] of [...d3.group(L, r => r.name)].sort((a, b) => sel.includes(a[0]) - sel.includes(b[0]))) {
      const i = sel.indexOf(name), color = i < 0 ? 'var(--grey)' : i ? 'var(--b)' : 'var(--a)';
      svg.append('path').attr('d', line(v.filter(r => r.y > 2017))).style('fill', 'none').style('stroke', color).style('stroke-width', i < 0 ? 1.5 : 3.5).style('opacity', i < 0 ? 0.6 : 1);
      for (const r of v.filter(r => r.y === 2017)) svg.append('circle').attr('cx', x(2017)).attr('cy', y(r.s)).attr('r', i < 0 ? 3 : 5.5).style('fill', 'var(--bg)').style('stroke', color).style('stroke-width', 2);
      if (i >= 0) labels.push({ name, color, y: y(v.find(r => r.y === 2018).s) - 11 });
    }
    labels.sort((a, b) => a.y - b.y);
    if (labels[1] && labels[1].y - labels[0].y < 20) {
      labels[0].y = Math.min(H - 50, Math.max(14, labels[0].y));
      labels[1].y = labels[0].y + 22;
    }
    for (const l of labels) svg.append('text').attr('class', 'hi').style('fill', l.color).attr('x', x(2018) + 4).attr('y', Math.max(14, Math.min(H - 28, l.y))).text(l.name).style('paint-order', 'stroke').style('stroke', 'var(--bg)').style('stroke-width', 5);
    const tip = tooltip(box);
    box.onpointerover = box.onclick = null;
    const near = event => {
      const [a, b] = d3.pointer(event, svg.node());
      const distance = r => Math.hypot(x(r.y) - a, y(r.s) - b);
      const r = d3.least(L, distance);
      return distance(r) <= 20 ? r : null;
    };
    svg.on('pointermove', e => {
      const r = near(e);
      if (!r) return tip.hide();
      tip.show(r.name + ', ' + r.y + '\n' + pct(r.s), x(r.y), y(r.s));
    }).on('pointerleave', tip.hide).on('click', e => {
      const r = near(e);
      if (r) pick(kind === 'race' ? { race: r.name } : { c1: r.name, c2: '' });
    });
  }
  function drawAnnual() {
    const names = [S.race, S.c1, S.c2].filter(Boolean);
    const [t, body] = tableOf('Year', names);
    for (const [year, rows] of d3.group(D.yearly, r => r.y)) {
      const tr = body.insertRow();
      tr.append(el('th', '', year));
      for (const name of names) {
        const r = rows.find(v => v.name === name);
        const base = year === 2017 ? ' per 100,000' : ' / ' + num(rows[0].base);
        tr.insertCell().textContent = r ? pct(r.s) + ' (' + num(r.n) + base + ')' : 'Unavailable';
      }
    }
    scroller($('annual'), t);
  }
  function drawHistory(box, kind) {
    const R = D.editions.filter(r => r.kind === kind), eds = [...new Set(R.map(r => r.edition))];
    const names = { 1974: 'Original', 1978: 'AD&D', 1989: 'AD&D 2e', 2000: '3e', 2008: '4e', 2014: '5e', 2024: '5.5e' };
    const [t, body] = tableOf('', eds.map(e => names[e]));
    t.tHead.rows[0].querySelectorAll('th').forEach((h, i) => { if (i) h.append(el('br'), eds[i - 1]); });
    for (const [name, cells] of d3.group(R, r => r.name)) {
      const tr = body.insertRow(); tr.append(el('th', '', name)); tr.dataset.name = name;
      for (const r of cells) {
        const td = tr.insertCell(); td.style.cssText = 'height:30px;min-width:46px'; if (r.status === 'none') continue;
        const dot = el('span', 'dot ' + (r.status === 'core' ? 'core' : '')); dot.tabIndex = 0; dot.setAttribute('role', 'img');
        tipped(dot, `${name}, ${names[r.edition]}\n${r.book}`); td.append(dot);
      }
    }
    matrixKeys(t);
    scroller(box, t);
  }
  function drawStatic() {
    const s = D.summary;
    const set = (id, v) => { $(id).textContent = v; };
    set('fit', '×' + s.lift_when_bonus_fits.toFixed(2));
    set('nofit', '×' + s.lift_when_bonus_does_not.toFixed(2));
    set('fitn', s.pairs_bonus_fits);
    set('restn', s.pairs_bonus_does_not);
    for (const [year, stats] of Object.entries(s.rule_entry_rates_per_100k)) {
      set('r' + year.slice(2), stats.pct + '%');
      set('matched' + year.slice(2), num(stats.restricted) + ' / ' + num(stats.matched) + ' entries per 100,000');
    }
    for (const id of ['n1', 'n2', 'retained']) set(id, num(N));
    set('bb', s.any_barbarian_bard);
    set('hbb', s.human_barbarian_bard || 'no');
    set('pair-sheets', s.sheets_with_tracked_pairs);
    set('no-race', s.sheets_without_listed_race);
    set('no-class', s.sheets_without_tracked_classes);
    set('uncertain', s.trend_excluded);
    $('refs').replaceChildren(...D.sources.map(r => {
      const li = el('li'), a = el('a', '', r.title);
      a.href = r.url;
      li.append(a, r.type === 'official' ? ' (official)' : '');
      return li;
    }));
    drawRaces();
    drawPairs();
    drawHistory($('edR'), 'race');
    drawHistory($('edC'), 'class');
  }

  function render(previous) {
    const selection = ['race', 'c1', 'c2'].some(k => previous?.[k] !== S[k]);
    const period = previous?.period !== S.period;
    const edition = previous?.edition !== S.edition;
    drawControls(previous);
    if (selection || period) drawDie(D.result(S));
    if (selection || period || edition) drawFacts(D.result(S));
    if (period || previous?.mode !== S.mode) drawHeat();
    else if (selection) highlightRows($('heat'));
    if (period) drawLists();
    if (edition) drawLegal();
    if (selection || edition) highlightRows($('legal'));
    if (selection) {
      for (const b of $('pairs').querySelectorAll('[data-pair]')) {
        const match = b.dataset.pair === pairKey(S.c1, S.c2);
        b.classList.toggle('on', match);
        b.setAttribute('aria-pressed', String(match));
      }
      for (const row of document.querySelectorAll('tr[data-name]')) {
        row.classList.toggle('on', [S.race, S.c1, S.c2].includes(row.dataset.name));
      }
      drawTrend($('trendR'), 'race');
      drawTrend($('trendC'), 'class');
      drawAnnual();
    }
  }

  for (const k of ['race', 'c1', 'c2']) $(k).onchange = e => pick({ [k]: e.target.value });
  const selectRow = r => pick({ race: r.race, c1: r.cls, c2: '' });
  $('common').onclick = () => selectRow(D.tables.get(S.period).observed[0]);
  $('rare').onclick = () => {
    const pool = D.tables.get(S.period).observed.filter(r => tier(r) === 'Legendary');
    selectRow(pool[Math.floor(Math.random() * pool.length)]);
  };
  $('copy').onclick = async e => {
    const b = e.currentTarget;
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname + queryFor(S));
      b.textContent = 'Copied';
    } catch {
      b.textContent = 'Copy the address bar';
    }
    $('copy-status').textContent = b.textContent;
    setTimeout(() => { b.textContent = 'Copy link'; }, 1800);
  };
  for (const b of document.querySelectorAll('[data-set]')) {
    b.onclick = () => pick({ [b.dataset.set]: b.dataset.v });
  }
  let width = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth === width) return;
    width = innerWidth;
    drawTrend($('trendR'), 'race');
    drawTrend($('trendC'), 'class');
  });
  drawStatic();
  render();
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

load().then(start).catch(error => {
  console.error(error);
  const retry = el('button', 'btn', 'Try again');
  retry.onclick = () => location.reload();
  document.querySelectorAll('select, button').forEach(b => { b.disabled = true; });
  $('facts').replaceChildren(el('p', '', 'The atlas could not load its data.'), retry);
  document.querySelectorAll('main > section:not(#sources)').forEach(section => { section.hidden = true; });
  $('sources').querySelectorAll('p:has(span), h3').forEach(row => { row.hidden = true; });
});
