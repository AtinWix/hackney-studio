// Local stories: Old Bailey trials and newspaper reports, listed by how near they are and pinned to their streets.
// Trials come from the Old Bailey Online XML data (Howard 2017, University of Sheffield, CC BY-NC 4.0).
// The files in stories/ each cover a square of 1/50 of a degree. Shares map, spot, pin, watch, here and $ with app.js.
(() => {
  const page = $('stories'), body = $('storybody'), list = $('storylist'), article = $('story');
  const cells = new Map(), pins = new Map(), SIDE = 50;
  const index = fetch('stories/index.json').then(r => r.json()).catch(() => null);
  const make = (tag, text, more) => Object.assign(document.createElement(tag), { textContent: text }, more);
  function cell(key) {
    if (!cells.has(key)) {
      const got = fetch(`stories/${key}.json`).then(r => { if (!r.ok) throw 0; return r.json(); });
      cells.set(key, got); got.catch(() => cells.delete(key));
    }
    return cells.get(key);
  }
  // Every story in the squares that touch a box
  async function within([w, s, e, n]) {
    const all = await index; if (!all) throw 0;
    const want = all.filter(k => { const [x, y] = k.split('_').map(Number); return x >= Math.floor(w * SIDE) && x <= Math.floor(e * SIDE) && y >= Math.floor(s * SIDE) && y <= Math.floor(n * SIDE); });
    return (await Promise.all(want.map(cell))).flat();
  }
  const metres = (a, b) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos(a[1] * Math.PI / 180), (a[1] - b[1]) * 111270);
  const far = d => d < 75 ? 'here' : d < 950 ? `${Math.round(d / 50) * 50} m away` : `${(d / 1000).toFixed(1)} km away`;

  // ---------- The list ----------
  let found = [], kind = '', shown = 0, street = '', opening = 0, scrolled = 0, from = null;
  async function open(only) {
    const mine = ++opening; street = only || ''; from = spot();
    page.hidden = false; showList(); body.scrollTop = 0;
    $('storytitle').textContent = street || 'Local stories'; $('storytitle').focus();
    $('storyitems').replaceChildren(); $('storymore').hidden = true; $('storyfoot').textContent = ''; $('storynote').textContent = 'Looking for stories…'; $('storykinds').hidden = true;
    const dx = .025, dy = .016;
    try { found = await within([from[0] - dx, from[1] - dy, from[0] + dx, from[1] + dy]); }
    catch { if (mine === opening) $('storynote').textContent = 'The stories could not be loaded. Check your signal and try again.'; return; }
    if (mine !== opening) return;
    found = found.map(s => ({ ...s, far: metres(from, [s.g[1], s.g[2]]) })).filter(s => street ? s.g[0] === street : s.far < 1800);
    // Nearest streets first; on each street the fullest stories lead, as they do in the files
    if (!street) found.sort((a, b) => Math.floor(a.far / 150) - Math.floor(b.far / 150) || !!b.s - !!a.s);
    kind = ''; draw();
  }
  function draw() {
    document.querySelectorAll('#storykinds button').forEach(b => b.setAttribute('aria-pressed', b.dataset.kind === kind));
    const some = found.filter(s => !kind || s.k === kind), both = found.some(s => s.k === 'court') && found.some(s => s.k === 'paper');
    $('storykinds').hidden = !both; $('storyitems').replaceChildren(); shown = 0;
    $('storynote').textContent = !found.length ? 'No stories collected for this spot yet. They cover inner London, and Hackney has the most.'
      : street ? 'True stories from this street.' : `True stories within a mile or so of ${watch !== null && here ? 'you' : 'the middle of the map'}, nearest first.`;
    more(some);
    const q = encodeURIComponent(street || some[0]?.g[0] || '');
    $('storyfoot').replaceChildren('Court cases: ', make('a', 'Old Bailey Online', { href: 'https://www.oldbaileyonline.org/', target: '_blank', rel: 'noopener' }), ', 1674 to 1913. Newspapers: ', make('a', 'Papers Past', { href: 'https://paperspast.natlib.govt.nz/', target: '_blank', rel: 'noopener' }), ', New Zealand papers that reprinted London news.');
    if (q) $('storyfoot').append(' ', make('a', `Search British newspapers for ${decodeURIComponent(q)}`, { href: `https://www.britishnewspaperarchive.co.uk/search/results?basicsearch=${q}`, target: '_blank', rel: 'noopener' }), ' (free to search, pay to read).');
  }
  function more(some = found.filter(s => !kind || s.k === kind)) {
    some.slice(shown, shown + 25).forEach(s => {
      const li = make('li', ''), b = make('button', ''), text = make('span', s.t);
      text.append(make('small', `${s.g[0]}${street ? '' : ', ' + far(s.far)} · ${s.k === 'paper' ? 'Newspaper' : 'Old Bailey'}`));
      b.append(make('b', s.y), text); b.onclick = () => read(s);
      li.append(b); $('storyitems').append(li);
    });
    shown += 25; $('storymore').hidden = shown >= some.length;
  }
  $('storymore').onclick = () => more();
  $('storykinds').onclick = e => { const b = e.target.closest('button'); if (b) { kind = b.dataset.kind; draw(); } };

  // ---------- One story ----------
  function read(s) {
    scrolled = body.scrollTop;
    const part = (title, text, tag = 'p') => text ? [make('h4', title), make(tag, text)] : [];
    const old = +s.y < 1840 && /death/i.test(s.p || '');
    const link = s.k === 'paper' ? make('a', 'Read the cutting', { href: s.u }) : make('a', 'Read the whole trial', { href: `https://www.oldbaileyonline.org/record/${s.id}` });
    Object.assign(link, { target: '_blank', rel: 'noopener', className: 'go' });
    article.replaceChildren(make('h3', s.t), make('p', `${s.g[0]}. ${s.k === 'paper' ? `${s.pub}, ${s.d}` : `Tried at the Old Bailey, ${s.d}`}`, { className: 'when' }),
      ...(s.s ? [make('p', s.s)] : []),
      ...(s.k === 'court' ? [
        ...part('Accused', s.who), ...part('Verdict', s.v),
        ...part('Sentence', s.p && s.p + (old ? '. Many death sentences at this time were later reduced.' : '')),
        ...part('The charge', s.c), ...part('Told in court', s.x, 'blockquote'), ...part('Where the street comes in', s.q, 'blockquote')] : []));
    const row = make('div', '', { className: 'row' }), see = make('button', 'See it on the map');
    see.onclick = () => { shut(); if (watch !== null) stopWalking(); map.easeTo({ center: [s.g[1], s.g[2]], zoom: 18, duration: 800 }); };
    row.append(link, see); article.append(row);
    if (s.k === 'court') article.append(make('p', 'Placed by the street named in court, not the exact house. Street names have changed over the years, so a few may be in the wrong spot.', { className: 'when' }));
    list.hidden = true; article.hidden = false; $('storyback').hidden = false; $('storytitle').textContent = s.k === 'paper' ? 'Newspaper' : 'Court case'; body.scrollTop = 0; $('storytitle').focus();
  }
  function showList() { article.hidden = true; list.hidden = false; $('storyback').hidden = true; }
  const shut = () => { page.hidden = true; opening++; };
  $('storyback').onclick = () => { showList(); $('storytitle').textContent = street || 'Local stories'; body.scrollTop = scrolled; };
  $('storyclose').onclick = shut;
  $('storybtn').onclick = () => open();
  addEventListener('keydown', e => { if (e.key === 'Escape' && !page.hidden) article.hidden ? shut() : $('storyback').click(); });

  // ---------- Pins, one for each street, once close in ----------
  async function pinUp() {
    if (map.getZoom() < 15.5) return;
    const b = map.getBounds();
    let all; try { all = await within([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]); } catch { return; }
    const streets = new Map();
    all.forEach(s => { const k = s.g.join(); streets.set(k, [...streets.get(k) || [], s]); });
    for (const [k, l] of streets) if (!pins.has(k) && b.contains([l[0].g[1], l[0].g[2]])) {
      const m = pin(l[0].g[0], [l[0].g[1], l[0].g[2]], 'story', () => l.length === 1 ? openOne(l[0]) : open(l[0].g[0]));
      m.getElement().dataset.n = l.length; m.getElement().setAttribute('aria-label', `${l.length} ${l.length === 1 ? 'story' : 'stories'} from ${l[0].g[0]}`);
      pins.set(k, m);
    }
    for (const [k, m] of pins) if (!b.contains(m.getLngLat())) { m.remove(); pins.delete(k); }
  }
  async function openOne(s) { await open(s.g[0]); read(s); }
  map.on('moveend', pinUp); map.on('load', pinUp);
})();
