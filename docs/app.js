/* D&D Rarity Atlas. Plain JavaScript and d3, no build step. */
(async () => {
  const P1 = '2017', P2 = '2018-2022';
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  let D;
  try {
    const csv = n => d3.csv(`data/${n}.csv`);
    const [combos, races, multi, yearly, editions, rules, sources, summary] = await Promise.all([
      csv('combos'), csv('races'), csv('multiclass'), csv('yearly'), csv('editions'),
      csv('race_class_rules'), csv('sources'), d3.json('data/summary.json')]);
    D = {
      combos: combos.map(r => ({ period: r.period, race: r.race, cls: r.class, n: +r.count, s: +r.share })),
      races: races.map(r => ({ race: r.race, s: +r.share })),
      multi: multi.map(r => ({ race: r.race, pair: [r.class1, r.class2].sort().join('|'), n: +r.count })),
      yearly: yearly.map(r => ({ kind: r.kind, name: r.name, y: +r.year, s: +r.share })),
      editions, rules, sources, summary };
  } catch (err) {
    $('facts').append(el('p', '', 'The data files did not load. Serve the docs folder over HTTP, for example with: python -m http.server -d docs'));
    return;
  }

  // ---------- state ----------
  const period = p => D.combos.filter(r => r.period === p);
  const ranked = p => period(p).sort((a, b) => b.n - a.n);
  const RACES = D.races.map(r => r.race);
  const CLASSES = [...new Set(D.combos.map(r => r.cls))];
  const S = { race: 'Human', c1: 'Barbarian', c2: 'Bard', mode: 'share', period: P1, edition: '1989' };
  const q = new URLSearchParams(location.search);
  if (RACES.includes(q.get('race'))) S.race = q.get('race');
  if (CLASSES.includes(q.get('class'))) { S.c1 = q.get('class'); S.c2 = ''; }
  if (CLASSES.includes(q.get('with')) && q.get('with') !== S.c1) S.c2 = q.get('with');
  const link = () => {
    const p = new URLSearchParams({ race: S.race, class: S.c1 });
    if (S.c2) p.set('with', S.c2);
    return `${location.pathname}?${p}`;
  };
  const pick = change => {
    Object.assign(S, change);
    if (S.c2 === S.c1) S.c2 = '';
    try { history.replaceState(null, '', link() + location.hash); } catch { /* file preview */ }
    render();
  };

  // ---------- words and numbers ----------
  const num = (x, d = 0) => x.toLocaleString('en-US', { maximumFractionDigits: d });
  const pct = x => num(x, x < 0.1 ? 3 : x < 10 ? 2 : 1) + '%';
  const oneIn = s => { const n = 100 / s; return `1 in ${num(n, n < 10 ? 1 : 0)}`; };
  const tier = s => s >= 2 ? 'Common' : s >= 1 ? 'Uncommon' : s >= 0.4 ? 'Rare' : s >= 0.15 ? 'Very rare' : 'Legendary';
  const label = r => `${r.race} ${r.cls.toLowerCase()}`;
  const mix = (amount, color) => `color-mix(in oklab, var(${color}) ${Math.round(amount)}%, transparent)`;
  const N = D.summary.sheets_2018_2022;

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
    box.onpointerover = on; box.onfocusin = on; box.onpointerleave = hide; box.onfocusout = hide;
    return { show, hide };
  }
  const tipped = (node, text) => { node.dataset.tip = text; node.setAttribute('aria-label', text.replaceAll('\n', ', ')); return node; };
  function scroller(box, table) {
    const left = box.querySelector('.sc')?.scrollLeft || 0, s = el('div', 'sc');
    s.append(table); box.replaceChildren(s); s.scrollLeft = left; return tooltip(box);
  }
  function tableOf(corner, heads) {
    const t = el('table'), h = t.createTHead().insertRow();
    h.append(el('th', '', corner), ...heads.map(c => el('th', '', c)));
    return [t, t.createTBody()];
  }

  // ---------- hero ----------
  const baseFor = cls => period(P1).some(r => r.race === S.race && r.cls === cls) ? P1 : P2;
  const find = (cls, p) => period(p).find(r => r.race === S.race && r.cls === cls);
  function result() {
    if (S.c2) {
      const pair = [S.c1, S.c2].sort().join('|');
      const n = d3.sum(D.multi.filter(r => r.pair === pair && r.race === S.race), r => r.n);
      return { n, s: n / N * 100, any: d3.sum(D.multi.filter(r => r.pair === pair), r => r.n) };
    }
    return find(S.c1, baseFor(S.c1));
  }
  function drawDie(r) {
    const big = r.n ? num(100 / r.s, 100 / r.s < 10 ? 1 : 0) : 'None';
    const svg = d3.create('svg').attr('viewBox', '-112 -112 224 224').attr('role', 'img')
      .attr('aria-label', r.n ? `${oneIn(r.s)}, ${tier(r.s)}` : `None of ${num(N)}, Legendary`);
    const g = svg.append('g').attr('class', 'roll').style('transform-origin', '0 0');
    const o = d3.range(6).map(i => [104 * Math.sin(i * Math.PI / 3), -104 * Math.cos(i * Math.PI / 3)]);
    const [t, rr, l] = [[0, -70], [66, 42], [-66, 42]];
    const faces = [[t, o[0], o[1], 'd5446c'], [t, o[1], rr, 'b8305a'], [rr, o[1], o[2], '9c2148'], [rr, o[2], o[3], '7a1636'],
      [rr, o[3], l, '8c1c40'], [l, o[3], o[4], '6b1230'], [l, o[4], o[5], '8c1c40'], [l, o[5], t, 'c43a63'], [t, o[5], o[0], 'e65c81'], [t, rr, l, 'ffd9d2']];
    g.selectAll('path').data(faces).join('path').attr('d', f => `M${f.slice(0, 3).map(p => p.join()).join('L')}Z`)
      .attr('fill', f => '#' + f[3]).attr('stroke', '#ffd9d2').attr('stroke-width', 1.2).attr('stroke-linejoin', 'round');
    const text = (s, y, size, font) => g.append('text').attr('text-anchor', 'middle').attr('y', y).text(s)
      .style('font', `${size}px ${font}`).style('fill', '#6b1230');
    if (r.n) text('1 in', -16, 14, '"Alegreya Sans",sans-serif');
    text(big, 20, [0, 46, 46, 42, 34, 29][Math.min(5, big.length)], 'Grenze,Georgia,serif').style('font-weight', 600);
    text(tier(r.s), 36, 12, '"Alegreya Sans",sans-serif').style('font-weight', 700);
    $('die').replaceChildren(svg.node());
  }
  function ruleLine() {
    const out = [];
    for (const [ed, name] of [['1978', 'AD&D, 1978'], ['1989', 'AD&D 2e, 1989']]) {
      const said = [S.c1, S.c2].filter(Boolean).map(c => {
        const r = D.rules.find(x => x.edition === ed && x.race === S.race && x.class === c);
        return `${c.toLowerCase()} ${r ? { yes: 'allowed', npc: 'for NPCs only', no: 'forbidden' }[r.status] : 'not in the core book'}`;
      });
      if (D.rules.some(x => x.edition === ed && x.race === S.race)) out.push(`${name}: ${said.join(', ')}`);
    }
    return out.length ? out.join('. ') + '.' : `${S.race} was not a core race in AD&D.`;
  }
  function drawFacts(r) {
    const lines = [];
    const single = (cls, p) => {
      const x = find(cls, p); if (!x) return null;
      const all = period(p);
      return x.n ? `${pct(x.s)}, ${oneIn(x.s)}, rank ${d3.sum(all, y => y.n > x.n) + 1} of ${all.length}` : `none of ${num(N)}`;
    };
    if (S.c2) {
      lines.push(`${S.race} ${S.c1.toLowerCase()} and ${S.c2.toLowerCase()}: ${r.n ? num(r.n) : 'none'} in ${num(N)} sheets. Any race: ${num(r.any)}.`);
      for (const c of [S.c1, S.c2]) lines.push(`${S.race} ${c.toLowerCase()} alone, ${baseFor(c).replace('-', '–')}: ${single(c, baseFor(c))}.`);
    } else for (const p of [P1, P2]) lines.push(`${p.replace('-', '–')}: ${single(S.c1, p) || 'not in the table'}.`);
    lines.push(ruleLine());
    $('facts').replaceChildren(...lines.map(t => el('p', '', t)));
  }
  function drawControls() {
    $('race').replaceChildren(...[...RACES].sort().map(r => new Option(r))); $('race').value = S.race;
    const cs = [...CLASSES].sort();
    $('c1').replaceChildren(...cs.map(c => new Option(c))); $('c1').value = S.c1;
    $('c2').replaceChildren(new Option('None', ''), ...cs.filter(c => c !== S.c1).map(c => new Option(c))); $('c2').value = S.c2;
    document.querySelectorAll('[data-set]').forEach(b => b.setAttribute('aria-pressed', String(S[b.dataset.set] === b.dataset.v)));
    document.querySelectorAll('[data-mode]').forEach(p => { p.hidden = p.dataset.mode !== S.mode; });
  }

  // ---------- charts ----------
  function drawHeat() {
    const L = period(S.period), size = () => g => -d3.sum(g, r => r.n);
    const cls = d3.groupSort(L, size(), r => r.cls), races = d3.groupSort(L, size(), r => r.race);
    const rt = d3.rollup(L, g => d3.sum(g, r => r.n), r => r.race), ct = d3.rollup(L, g => d3.sum(g, r => r.n), r => r.cls);
    const total = d3.sum(L, r => r.n), max = d3.max(L, r => r.s), at = new Map(L.map(r => [r.race + '|' + r.cls, r]));
    const [t, body] = tableOf('', cls);
    for (const race of races) {
      const tr = body.insertRow(); tr.append(el('th', '', race)); if (race === S.race) tr.className = 'on';
      for (const c of cls) {
        const r = at.get(race + '|' + c), expected = rt.get(race) * ct.get(c) / total, f = r.n / expected, b = el('button');
        b.type = 'button';
        if (S.mode === 'share') { b.textContent = r.n ? r.s.toFixed(2) : '0'; b.style.background = mix(3 + 62 * Math.sqrt(r.s / max), '--a'); }
        else if (expected < 5) b.textContent = '–';
        else {
          b.textContent = '×' + num(f, f < 1 ? 2 : 1);
          const z = Math.max(-2, Math.min(2, Math.log2(f || 0.01)));
          b.style.background = mix(Math.abs(z) * 29, z > 0 ? '--a' : '--b');
        }
        tipped(b, `${label(r)}\n${r.n ? `${pct(r.s)}, ${oneIn(r.s)}` : 'none found'}${expected >= 5 ? `\n×${num(f, 2)} the expected rate` : ''}`);
        if (race === S.race && (c === S.c1 || c === S.c2)) b.className = 'on';
        b.onclick = () => pick({ race, c1: c, c2: '' });
        tr.insertCell().append(b);
      }
    }
    scroller($('heat'), t);
  }
  function bar(text, s, max, onclick) {
    const b = el('button', 'bar'), w = el('span'), i = el('i'); b.type = 'button';
    i.style.width = s / max * 100 + '%'; w.append(i);
    b.append(el('span', '', text), w, el('span', '', oneIn(s))); b.onclick = onclick; return b;
  }
  function drawLists() {
    const L = ranked(P1), make = r => bar(label(r), r.s, L[0].s, () => pick({ race: r.race, c1: r.cls, c2: '' }));
    $('top').replaceChildren(...L.slice(0, 10).map(make));
    $('low').replaceChildren(...L.slice(-10).reverse().map(make));
    const grid = el('div', 'two'), half = Math.ceil(D.races.length / 2);
    for (const part of [D.races.slice(0, half), D.races.slice(half)]) {
      const c = el('div'); c.append(...part.map(r => bar(r.race, r.s, D.races[0].s, () => pick({ race: r.race })))); grid.append(c);
    }
    $('all').replaceChildren(grid);
  }
  function drawLegal() {
    const R = D.rules.filter(r => r.edition === S.edition), cls = [...new Set(R.map(r => r.class))];
    const [t, body] = tableOf('', cls);
    for (const [race, cells] of d3.group(R, r => r.race)) {
      const tr = body.insertRow(); tr.append(el('th', '', race)); if (race === S.race) tr.className = 'on';
      for (const r of cells) {
        const mark = el('span', 'c ' + r.status + (r.race === S.race && [S.c1, S.c2].includes(r.class) ? ' on' : ''), { yes: '✓', npc: 'NPC', no: '✕' }[r.status]);
        mark.tabIndex = 0; mark.setAttribute('role', 'img');
        tipped(mark, `${race} ${r.class.toLowerCase()}, ${r.edition}\n${{ yes: 'Allowed', npc: 'Non-player characters only', no: 'Not allowed' }[r.status]}${r.note ? `\n${r.note}` : ''}`);
        tr.insertCell().append(mark);
      }
    }
    scroller($('legal'), t);
  }
  function drawPairs() {
    const sum = d3.rollup(D.multi, g => d3.sum(g, r => r.n), r => r.pair), tot = new Map(CLASSES.map(c => [c, 0]));
    for (const [k, n] of sum) k.split('|').forEach(c => tot.set(c, tot.get(c) + n));
    const cls = [...CLASSES].sort((a, b) => tot.get(b) - tot.get(a)), max = d3.max(sum.values());
    const [t, body] = tableOf('', cls.slice(0, -1));
    cls.forEach((row, i) => {
      if (!i) return;
      const tr = body.insertRow(); tr.append(el('th', '', row));
      cls.slice(0, -1).forEach((col, j) => {
        const td = tr.insertCell(); if (j >= i) return;
        const n = sum.get([row, col].sort().join('|')) || 0, b = el('button', '', num(n)); b.type = 'button';
        b.style.background = mix(3 + 60 * n / max, '--a');
        tipped(b, `${col} and ${row.toLowerCase()}\n${num(n)} characters`);
        if (S.c2 && [S.c1, S.c2].includes(row) && [S.c1, S.c2].includes(col)) b.className = 'on';
        b.onclick = () => pick({ c1: col, c2: row }); td.append(b);
      });
    });
    scroller($('pairs'), t);
  }
  function drawTrend(box, kind) {
    const sel = kind === 'race' ? [S.race] : [S.c1, S.c2].filter(Boolean);
    const keep = new Set([...D.yearly.filter(r => r.kind === kind && r.y === 2017).map(r => r.name), ...sel, ...(kind === 'class' ? ['Artificer'] : [])]);
    const L = D.yearly.filter(r => r.kind === kind && keep.has(r.name));
    box.replaceChildren();
    const W = box.clientWidth || 320, H = 300, x = d3.scaleLinear([2017, 2022], [42, W - 18]), y = d3.scaleLinear([0, d3.max(L, r => r.s) * 1.08], [H - 28, 12]);
    const svg = d3.select(box).append('svg').attr('height', H).attr('role', 'img').attr('aria-label', `Share by year, highlighted: ${sel.join(', ')}`);
    for (const t of y.ticks(5)) {
      svg.append('line').attr('x1', 42).attr('x2', W).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)');
      svg.append('text').attr('y', y(t) + 5).text(t + '%');
    }
    for (const k of d3.range(2017, 2023)) svg.append('text').attr('x', x(k)).attr('y', H - 6).attr('text-anchor', 'middle').text(k);
    const line = d3.line(r => x(r.y), r => y(r.s)), labels = [];
    for (const [name, v] of [...d3.group(L, r => r.name)].sort((a, b) => sel.includes(a[0]) - sel.includes(b[0]))) {
      const i = sel.indexOf(name), color = i < 0 ? 'var(--grey)' : i ? 'var(--b)' : 'var(--a)';
      svg.append('path').attr('d', line(v.filter(r => r.y > 2017))).style('fill', 'none').style('stroke', color).style('stroke-width', i < 0 ? 1.5 : 3.5).style('opacity', i < 0 ? 0.6 : 1);
      for (const r of v.filter(r => r.y === 2017)) svg.append('circle').attr('cx', x(2017)).attr('cy', y(r.s)).attr('r', i < 0 ? 3 : 5.5).style('fill', 'var(--bg)').style('stroke', color).style('stroke-width', 2);
      if (i >= 0) labels.push({ name, y: y(v.find(r => r.y === 2018).s) - 11 });
    }
    labels.sort((a, b) => a.y - b.y);
    if (labels[1] && labels[1].y - labels[0].y < 20) labels[1].y = labels[0].y + 36;
    for (const l of labels) svg.append('text').attr('class', 'hi').attr('x', x(2018) + 4).attr('y', Math.max(14, l.y)).text(l.name).style('paint-order', 'stroke').style('stroke', 'var(--bg)').style('stroke-width', 5);
    const tip = tooltip(box), near = e => { const [a, b] = d3.pointer(e, svg.node()); return d3.least(L, r => Math.hypot(x(r.y) - a, y(r.s) - b)); };
    box.onpointerover = null;
    svg.on('pointermove', e => { const r = near(e); tip.show(`${r.name}, ${r.y}\n${pct(r.s)}`, x(r.y), y(r.s)); }).on('pointerleave', tip.hide)
      .on('click', e => { const r = near(e); pick(kind === 'race' ? { race: r.name } : { c1: r.name, c2: '' }); });
  }
  function drawHistory(box, kind) {
    const R = D.editions.filter(r => r.kind === kind), eds = [...new Set(R.map(r => r.edition))];
    const names = { 1974: 'Original', 1978: 'AD&D', 1989: 'AD&D 2e', 2000: '3e', 2008: '4e', 2014: '5e', 2024: '5.5e' };
    const [t, body] = tableOf('', eds.map(e => names[e]));
    t.tHead.rows[0].querySelectorAll('th').forEach((h, i) => { if (i) h.append(el('br'), eds[i - 1]); });
    for (const [name, cells] of d3.group(R, r => r.name)) {
      const tr = body.insertRow(); tr.append(el('th', '', name)); if ([S.race, S.c1, S.c2].includes(name)) tr.className = 'on';
      for (const r of cells) {
        const td = tr.insertCell(); td.style.cssText = 'height:30px;min-width:46px'; if (r.status === 'none') continue;
        const dot = el('span', 'dot ' + (r.status === 'core' ? 'core' : '')); dot.tabIndex = 0; dot.setAttribute('role', 'img');
        tipped(dot, `${name}, ${names[r.edition]}\n${r.book}`); td.append(dot);
      }
    }
    scroller(box, t);
  }
  function drawStatic() {
    const s = D.summary, set = (id, v) => { $(id).textContent = v; };
    set('fit', '×' + s.lift_when_bonus_fits.toFixed(1)); set('nofit', '×' + s.lift_when_bonus_does_not.toFixed(1));
    set('fitn', s.pairs_bonus_fits + s.pairs_bonus_does_not);
    set('r78', s.refused_pct['1978'] + '%'); set('r89', s.refused_pct['1989'] + '%');
    set('n1', num(N)); set('n2', num(N)); set('bb', s.any_barbarian_bard); set('hbb', s.human_barbarian_bard || 'no');
    $('refs').replaceChildren(...D.sources.map(r => { const li = el('li'), a = el('a', '', r.title); a.href = r.url; li.append(a, r.type === 'official' ? ' (official)' : ''); return li; }));
  }

  function render() {
    const r = result();
    drawControls(); drawDie(r); drawFacts(r); drawHeat(); drawLegal(); drawPairs();
    drawTrend($('trendR'), 'race'); drawTrend($('trendC'), 'class');
    drawHistory($('edR'), 'race'); drawHistory($('edC'), 'class');
  }

  // ---------- events ----------
  for (const k of ['race', 'c1', 'c2']) $(k).onchange = e => pick({ [k]: e.target.value });
  $('common').onclick = () => { const r = ranked(P1)[0]; pick({ race: r.race, c1: r.cls, c2: '' }); };
  $('rare').onclick = () => { const L = ranked(P1).slice(-20), r = L[Math.floor(Math.random() * L.length)]; pick({ race: r.race, c1: r.cls, c2: '' }); };
  $('copy').onclick = async e => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(location.origin + link()); b.textContent = 'Copied'; } catch { b.textContent = 'Copy the address bar'; }
    setTimeout(() => { b.textContent = 'Copy link'; }, 1800);
  };
  document.querySelectorAll('[data-set]').forEach(b => { b.onclick = () => pick({ [b.dataset.set]: b.dataset.v }); });
  let width = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; drawTrend($('trendR'), 'race'); drawTrend($('trendC'), 'class'); } });

  drawStatic(); drawLists(); render();
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
})();
