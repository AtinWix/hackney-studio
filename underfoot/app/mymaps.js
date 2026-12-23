// Old maps from anywhere: photographed or uploaded by the walker, or found in online map libraries.
// Shares map, MAPS, choose, covers, spot, scansOf, store1 and $ with app.js.
(() => {
  const Merc = maplibregl.MercatorCoordinate;
  const toMerc = ([lng, lat]) => { const m = Merc.fromLngLat({ lng, lat }); return [m.x, m.y]; };
  const toGeo = ([x, y]) => { const l = new Merc(x, y).toLngLat(); return [l.lng, l.lat]; };
  const loaded = new Promise(done => map.loaded() ? done() : map.once('load', done));
  const say = text => { $('status').textContent = text; };

  // ---------- Storage: own pictures stay on this device ----------
  const db = new Promise((done, fail) => {
    const r = indexedDB.open('underfoot-maps', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('maps', { keyPath: 'id' });
    r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error);
  });
  const store = async (mode, act) => {
    const tx = (await db).transaction('maps', mode), q = act(tx.objectStore('maps'));
    return new Promise((done, fail) => { tx.oncomplete = () => done(q.result); tx.onerror = tx.onabort = () => fail(tx.error); });
  };

  // ---------- Geometry ----------
  function solve(A, b) { // Gaussian elimination; null when there is no single answer
    const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let i = 0; i < n; i++) {
      let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
      if (Math.abs(M[p][i]) < 1e-10) return null;
      [M[i], M[p]] = [M[p], M[i]];
      for (let j = 0; j < n; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k]; }
    }
    return M.map((r, i) => r[n] / r[i]);
  }
  function least(rows, vals) { // least squares by the normal equations
    const n = rows[0].length, A = [...Array(n)].map(() => Array(n).fill(0)), b = Array(n).fill(0);
    rows.forEach((r, i) => { for (let j = 0; j < n; j++) { b[j] += r[j] * vals[i]; for (let k = 0; k < n; k++) A[j][k] += r[j] * r[k]; } });
    return solve(A, b);
  }
  const centred = pts => {
    const c = [0, 1].map(k => pts.reduce((s, p) => s + p[k], 0) / pts.length);
    const s = Math.max(1e-12, Math.sqrt(pts.reduce((t, p) => t + (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2, 0) / pts.length));
    return { on: p => [(p[0] - c[0]) / s, (p[1] - c[1]) / s], off: p => [p[0] * s + c[0], p[1] * s + c[1]] };
  };
  // How far from lying in one line the points are: 0 is a line, 1 is evenly spread
  const spread = pts => {
    const n = centred(pts), q = pts.map(n.on);
    const xx = q.reduce((s, p) => s + p[0] * p[0], 0), yy = q.reduce((s, p) => s + p[1] * p[1], 0), xy = q.reduce((s, p) => s + p[0] * p[1], 0);
    const d = Math.sqrt((xx - yy) ** 2 + 4 * xy * xy);
    return Math.sqrt(Math.max(0, (xx + yy - d) / (xx + yy + d)));
  };
  // Picture point -> mercator. Two matches turn and scale it; more also allow stretch; "tilt" corrects a slanted photo.
  function fit(matches, tilt) {
    if (matches.length < 2) return null;
    const from = matches.map(m => m.img), to = matches.map(m => toMerc(m.geo));
    const f = centred(from), t = centred(to), P = from.map(f.on), Q = to.map(t.on), rows = [], vals = [];
    let go;
    if (tilt && P.length >= 4) {
      P.forEach(([x, y], i) => { const [u, v] = Q[i]; rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]); vals.push(u, v); });
      const h = least(rows, vals); if (!h) return null;
      go = ([x, y]) => { const w = h[6] * x + h[7] * y + 1; return w > .05 ? [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w] : null; };
    } else if (P.length >= 3 && spread(from) > .25) {
      const a = least(P.map(([x, y]) => [x, y, 1]), Q.map(q => q[0])), b = least(P.map(([x, y]) => [x, y, 1]), Q.map(q => q[1]));
      if (!a || !b) return null;
      go = ([x, y]) => [a[0] * x + a[1] * y + a[2], b[0] * x + b[1] * y + b[2]];
    } else {
      P.forEach(([x, y], i) => { rows.push([x, -y, 1, 0], [y, x, 0, 1]); vals.push(...Q[i]); });
      const s = least(rows, vals); if (!s) return null;
      go = ([x, y]) => [s[0] * x - s[1] * y + s[2], s[1] * x + s[0] * y + s[3]];
    }
    return p => { const q = go(f.on(p)); return q && t.off(q); };
  }
  const metresPerMerc = lat => 40075017 * Math.cos(lat * Math.PI / 180);
  const errors = (matches, F) => matches.map(m => { const p = F(m.img), q = toMerc(m.geo); return p ? Math.hypot(p[0] - q[0], p[1] - q[1]) * metresPerMerc(m.geo[1]) : Infinity; });
  const cornersOf = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
  // Would the picture land the right way round, whole, and at a believable size?
  function sane(F, w, h, lat) {
    const c = cornersOf(w, h).map(F); if (c.some(p => !p)) return false;
    const turn = c.map((p, i) => { const q = c[(i + 1) % 4], r = c[(i + 2) % 4]; return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]); });
    const size = Math.max(...c.map((p, i) => Math.hypot(p[0] - c[(i + 1) % 4][0], p[1] - c[(i + 1) % 4][1]))) * metresPerMerc(lat);
    return turn.every(t => t > 0) && size > 20 && size < 3e6;
  }

  // ---------- Putting maps on the map ----------
  async function show(m, layer) {
    await loaded;
    m.layers = [m.key];
    map.addSource(m.key, layer);
    map.addLayer({ id: m.key, type: 'raster', source: m.key, layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0 } }, 'today');
    MAPS.push(m); listMaps();
    return m;
  }
  function hide(m) {
    MAPS.splice(MAPS.indexOf(m), 1);
    m.layers.forEach(id => { map.removeLayer(id); map.removeSource(id); });
    if (m.url) URL.revokeObjectURL(m.url);
    if (current === m) choose(mapsAt(spot())[0] || MAPS[0]); else listMaps();
  }
  const boxOf = pts => [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];

  // A slanted photo is redrawn flat, seen from straight above
  async function flatten(rec, F) {
    const box = boxOf(cornersOf(rec.w, rec.h).map(F)), bw = box[2] - box[0], bh = box[3] - box[1];
    const k = Math.min(Math.sqrt(rec.w * rec.h / (bw * bh)), 3000 / Math.max(bw, bh)), W = Math.max(1, Math.round(bw * k)), H = Math.max(1, Math.round(bh * k));
    // The way back, from flat to photo, found from a grid of points sent through F
    const grid = []; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const p = [rec.w * i / 4, rec.h * j / 4], q = F(p); grid.push([[(q[0] - box[0]) * k, (q[1] - box[1]) * k], p]); }
    const a = centred(grid.map(g => g[0])), b = centred(grid.map(g => g[1])), rows = [], vals = [];
    grid.forEach(([p, q]) => { const [x, y] = a.on(p), [u, v] = b.on(q); rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]); vals.push(u, v); });
    const h = least(rows, vals), image = await createImageBitmap(rec.blob);
    const c = Object.assign(document.createElement('canvas'), { width: rec.w, height: rec.h }), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(image, 0, 0); const src = new Uint32Array(x.getImageData(0, 0, rec.w, rec.h).data.buffer);
    c.width = W; c.height = H; const out = x.createImageData(W, H), dst = new Uint32Array(out.data.buffer);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const [px, py] = a.on([i + .5, j + .5]), w = h[6] * px + h[7] * py + 1;
      const [sx, sy] = b.off([(h[0] * px + h[1] * py + h[2]) / w, (h[3] * px + h[4] * py + h[5]) / w]);
      if (sx >= 0 && sy >= 0 && sx < rec.w && sy < rec.h) dst[j * W + i] = src[(sy | 0) * rec.w + (sx | 0)];
    }
    x.putImageData(out, 0, 0);
    return { blob: await new Promise(d => c.toBlob(d, 'image/png')), corners: [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]].map(toGeo) };
  }

  async function place(rec) {
    const F = fit(rec.matches, rec.tilt);
    const flat = rec.tilt ? await flatten(rec, F) : { blob: rec.blob, corners: cornersOf(rec.w, rec.h).map(p => toGeo(F(p))) };
    const url = URL.createObjectURL(flat.blob), box = boxOf(flat.corners);
    return show({ key: 'own' + rec.id, own: true, rec, year: rec.year, title: rec.title, bbox: box, url, corners: flat.corners, pixels: rec.w }, { type: 'image', url, coordinates: flat.corners });
  }

  // ---------- The "+ Map" sheet ----------
  const sheet = $('sheet');
  $('addmap').onclick = () => { sheet.hidden = false; sheet.scrollTop = 0; find(); };
  $('sheetclose').onclick = () => { sheet.hidden = true; };
  $('snap').onclick = () => $('snapfile').click();
  $('pickmap').onclick = () => $('mapfile').click();
  $('snapfile').onchange = $('mapfile').onchange = async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    $('foundnote').textContent = 'Opening your picture…';
    try {
      const rec = { id: Date.now(), title: '', year: '', tilt: false, matches: [], ...await shrink(file) };
      sheet.hidden = true; lineUp(rec, true);
    } catch { $('foundnote').textContent = 'That picture could not be opened. Try a photo or screenshot of the map.'; }
  };
  // Phones can only draw pictures up to about 4,000 dots across
  async function shrink(file) {
    const image = await createImageBitmap(file), k = Math.min(1, 4000 / Math.max(image.width, image.height), Math.sqrt(12e6 / (image.width * image.height)));
    const w = Math.round(image.width * k), h = Math.round(image.height * k), c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    c.getContext('2d').drawImage(image, 0, 0, w, h);
    return { w, h, blob: await new Promise((d, no) => c.toBlob(b => b ? d(b) : no(), 'image/jpeg', .88)) };
  }

  // ---------- Finding maps online ----------
  const LIBRARIES = [
    { site: 'https://mapwarper.net', name: 'Map Warper', credit: '<a href="https://mapwarper.net/">Map Warper</a>' },
    { site: 'https://warper.wmflabs.org', name: 'Wikimedia Commons', credit: '<a href="https://warper.wmflabs.org/">Wikimaps Warper</a>' },
  ];
  const yearIn = text => (text.match(/(?<!\d)(1[4-9]\d\d)(?!\d)/g) || []).map(Number).find(y => y <= 1975);
  const tidy = t => t.replace(/^File:/, '').replace(/\.(jpe?g|png|tiff?|gif|webp)$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Untitled map';
  // Is it a map you could walk by? Not one of drains, railways or boundaries, not a modern one, and with streets
  // drawn finely enough: a dot on the scan may cover 4 metres of ground at most.
  const NOT_STREETS = /sewer|drain|railway|\btrain|\btrams?\b|tramway|transit|transportation|underground|\btube\b|metro\b|bahn\b|boundar|\bcable|voltage|housing|toll ?gate|playhouse|\bbomb|damage|illustrated|stadium|location map|openstreetmap|\bosm\b|londinium|roman |before ?houses|geolog|admiralty|\bchart\b|germania|akzise|stadtviertel|old gates|\b(19(7[6-9]|[89]\d)|20[0-3]\d)\b/i;
  const groundPerDot = (b, w, h) => w && h ? Math.sqrt((b[2] - b[0]) * 111320 * Math.cos((b[1] + b[3]) / 2 * Math.PI / 180) * (b[3] - b[1]) * 111270 / (w * h)) : 0;
  const walkable = (title, about, b, w, h) => !NOT_STREETS.test(title.replace(/[_-]+/g, ' ')) && !/sewer|drainage/i.test(about || '') && groundPerDot(b, w, h) <= 4;
  let search = 0;
  async function find() {
    const mine = ++search, at = spot(), note = $('foundnote'), d = .35;
    $('found').replaceChildren(); $('undated').hidden = true; note.textContent = 'Looking for old maps of this area…';
    const look = async lib => {
      const box = [at[0] - d, at[1] - d, at[0] + d, at[1] + d].map(n => n.toFixed(4)).join(',');
      const page = async n => (await fetch(`${lib.site}/api/v1/maps?bbox=${box}&show_warped=1&operation=within&per_page=100&page=${n}`, { signal: AbortSignal.timeout?.(25000) })).json();
      const first = await page(1), more = Math.min(first.meta?.total_pages || 1, 5);
      const rest = await Promise.all([...Array(Math.max(0, more - 1))].map((_, i) => page(i + 2).catch(() => ({ data: [] }))));
      return [first, ...rest].flatMap(j => j.data).map(({ id, attributes: a }) => {
        const bbox = (a.bbox || '').split(',').map(Number), year = yearIn(a.date_depicted || '') || yearIn(a.title || '');
        return { key: `lib${LIBRARIES.indexOf(lib)}-${id}`, found: true, year: year ? String(year) : '', title: tidy(a.title || ''), ok: +id !== 95353 && walkable(a.title || '', a.description, bbox, a.width, a.height), bbox, credit: lib.credit, from: lib.name, tiles: `${lib.site}/maps/tile/${id}/{z}/{x}/{y}.png` };
      }).filter(m => m.bbox.length === 4 && m.bbox.every(Number.isFinite) && m.ok && covers(m, at));
    };
    const got = await Promise.allSettled(LIBRARIES.map(look));
    if (mine !== search) return;
    const all = got.flatMap(g => g.value || []).filter((m, i, l) => l.findIndex(o => o.key === m.key) === i);
    // Listings outlive their pictures, so only offer maps that really draw at this spot
    if (all.length) note.textContent = 'Checking which ones still work…';
    const works = await Promise.all(all.map(async m => (await drawnAt(m, at)) === 'yes'));
    if (mine !== search) return;
    const good = all.filter((_, i) => works[i]), dated = good.filter(m => m.year).sort((a, b) => a.year - b.year), rest = good.filter(m => !m.year);
    if (got.every(g => g.status === 'rejected')) note.textContent = 'Could not reach the map libraries. Check your connection and try again.';
    else if (!good.length) note.textContent = 'Nothing online for this exact spot yet, so yours could be the first.';
    else note.textContent = dated.length ? `${dated.length} dated ${dated.length === 1 ? 'map' : 'maps'}. They were lined up by volunteers, so some fit better than others.` : 'No dated maps here, but there are some without a year.';
    dated.forEach(row);
    if (rest.length) {
      const b = $('undated'); b.hidden = false; b.textContent = `Show ${rest.length} without a year`;
      b.onclick = () => { b.hidden = true; rest.forEach(row); };
    }
  }
  function row(m) {
    const li = document.createElement('li'), text = document.createElement('span'), b = document.createElement('button');
    text.append(m.title, Object.assign(document.createElement('small'), { textContent: m.from }));
    const have = () => MAPS.find(o => o.key === m.key);
    b.textContent = have() ? 'Open' : 'Add'; b.setAttribute('aria-label', `${b.textContent} ${m.title}`);
    b.onclick = async () => {
      if (!have()) { await showFound(m); store1.set('found', [...store1.get('found', []), m]); }
      sheet.hidden = true; choose(have());
      if (map.getZoom() < 13) map.easeTo({ zoom: 14 });
    };
    li.append(Object.assign(document.createElement('b'), { textContent: m.year || '?' }), text, b);
    $('found').append(li);
  }
  const showFound = m => { const [{ id, ...source }] = scansOf(m); return show({ ...m }, { type: 'raster', tileSize: 256, ...source }); };

  // ---------- Lining a picture up with today's streets ----------
  // The picture is shown as a small map of its own near the equator, so it pans and pinches like the real one.
  let job = null;
  const SIZE = .002; // width of the picture in mercator units
  function lineUp(rec, isNew) {
    const k = SIZE / Math.max(rec.w, rec.h), off = [.5 - rec.w * k / 2, .5 - rec.h * k / 2];
    const url = URL.createObjectURL(rec.blob), imgToGeo = p => toGeo([p[0] * k + off[0], p[1] * k + off[1]]), geoToImg = g => { const m = toMerc(g); return [(m[0] - off[0]) / k, (m[1] - off[1]) / k]; };
    $('lineup').hidden = false;
    const corners = cornersOf(rec.w, rec.h).map(imgToGeo);
    const old = new maplibregl.Map({ container: 'oldpane', attributionControl: false, maxZoom: 22, maxPitch: 0, renderWorldCopies: false,
      bounds: [corners[3], corners[1]], fitBoundsOptions: { padding: 8 },
      style: { version: 8, sources: { old: { type: 'image', url, coordinates: corners } }, layers: [{ id: 'old', type: 'raster', source: 'old', paint: { 'raster-fade-duration': 0 } }] } });
    const now = new maplibregl.Map({ container: 'newpane', attributionControl: { compact: true }, maxZoom: 20, maxPitch: 0,
      center: rec.matches[0]?.geo || spot(), zoom: Math.max(14, Math.min(17, map.getZoom())),
      style: { version: 8, sources: { today: { ...sources.today } }, layers: [{ id: 'today', type: 'raster', source: 'today' }] } });
    now.dragRotate.disable(); now.touchZoomRotate.disableRotation();
    job = { rec, isNew, old, now, url, matches: rec.matches.map(m => ({ ...m })), dots: [], geoToImg, imgToGeo };
    // Once two spots are matched the app can guess the third, so moving the old map moves today's too
    old.on('moveend', e => {
      if (!e.originalEvent || job.matches.length < 2) return;
      const F = fit(job.matches), p = F?.(geoToImg(old.getCenter().toArray()));
      if (p && p[1] > 0 && p[1] < 1) now.easeTo({ center: toGeo(p), duration: 400 });
    });
    drawDots();
  }
  function drawDots() {
    const { matches, old, now, rec } = job;
    job.dots.forEach(d => d.remove());
    const dot = (n, at, on) => new maplibregl.Marker({ element: Object.assign(document.createElement('div'), { className: 'dot', textContent: n }) }).setLngLat(at).addTo(on);
    job.dots = matches.flatMap((m, i) => [dot(i + 1, job.imgToGeo(m.img), old), dot(i + 1, m.geo, now)]);
    $('lineundo').disabled = !matches.length; $('linedone').disabled = matches.length < 2;
    let hint = ['Find a corner, church or bridge that is still there. Put it under the cross on both maps, then tap “Same spot”.',
      'Good. Now a second spot, as far from the first as you can.'][matches.length];
    if (!hint) {
      const F = fit(matches), ok = F && sane(F, rec.w, rec.h, matches[0].geo[1]);
      if (!ok) hint = 'Those spots do not agree with each other. Undo the last one and try again.';
      else if (matches.length === 2) hint = 'That is enough to walk on. A third and fourth spot, spread out, will make it fit better.';
      else { const G = matches.length > 4 && fit(matches, true), e = [F, G && sane(G, rec.w, rec.h, matches[0].geo[1]) ? G : F].map(f => errors(matches, f)).sort((a, b) => Math.max(...a) - Math.max(...b))[0], worst = Math.max(...e); hint = `Fits to within about ${worst < 10 ? 10 : Math.round(worst / 10) * 10} metres.` + (matches.length > 3 && worst > 60 ? ` Spot ${e.indexOf(worst) + 1} is the furthest out.` : ''); }
      $('linedone').disabled = !ok;
    }
    $('linehint').textContent = hint;
  }
  $('linematch').onclick = () => {
    const img = job.geoToImg(job.old.getCenter().toArray()), geo = job.now.getCenter().toArray();
    if (img[0] < 0 || img[1] < 0 || img[0] > job.rec.w || img[1] > job.rec.h) return void ($('linehint').textContent = 'The cross is off the edge of the old map.');
    if (job.matches.some(m => Math.hypot(m.img[0] - img[0], m.img[1] - img[1]) < job.rec.w * .02)) return void ($('linehint').textContent = 'You have already matched that spot. Move both maps somewhere else.');
    job.matches.push({ img, geo }); drawDots();
  };
  $('lineundo').onclick = () => { job.matches.pop(); drawDots(); };
  $('linehere').onclick = () => {
    const go = p => job?.now.easeTo({ center: p, zoom: Math.max(16, job.now.getZoom()) });
    if (watch !== null && here) return go(here);
    $('linehint').textContent = 'Finding you…';
    navigator.geolocation?.getCurrentPosition(({ coords }) => { if (!job) return; go([coords.longitude, coords.latitude]); drawDots(); },
      () => { if (job) $('linehint').textContent = 'Could not find your location. Drag the map there instead.'; }, { enableHighAccuracy: true, timeout: 15000 });
  };
  function endLineUp() { job.old.remove(); job.now.remove(); URL.revokeObjectURL(job.url); job = null; $('lineup').hidden = true; }
  $('linecancel').onclick = endLineUp;
  $('linedone').onclick = () => { const rec = { ...job.rec, matches: job.matches }, isNew = job.isNew; endLineUp(); name(rec, isNew); };

  // ---------- Naming, editing, deleting ----------
  let naming = null, sure = 0;
  function name(rec, isNew) {
    naming = { rec, isNew };
    // A photo taken at a slant fits badly until it is straightened, so offer that ready ticked
    if (isNew && rec.matches.length >= 4) {
      const plain = fit(rec.matches), flat = fit(rec.matches, true), lat = rec.matches[0].geo[1];
      rec.tilt = Math.max(...errors(rec.matches, plain)) > 20 && !!flat && sane(flat, rec.w, rec.h, lat);
    }
    $('mapname').value = rec.title; $('mapyear').value = rec.year; $('maptilt').checked = rec.tilt; $('tiltrow').hidden = rec.matches.length < 4;
    $('mapdelete').hidden = isNew; $('mapdelete').textContent = 'Delete'; $('namenote').textContent = 'Kept on this phone, unless you send it to someone.';
    $('naming').hidden = false;
  }
  const read = () => ({ ...naming.rec, title: $('mapname').value.trim() || 'My old map', year: $('mapyear').value.trim(), tilt: naming.rec.matches.length >= 4 && $('maptilt').checked });
  $('mapcancel').onclick = () => { $('naming').hidden = true; };
  $('mapalign').onclick = () => { const { isNew } = naming, rec = { ...read(), title: $('mapname').value.trim() }; $('naming').hidden = true; lineUp(rec, isNew); };
  $('mapsave').onclick = async () => {
    const rec = read(), F = fit(rec.matches, rec.tilt);
    if (!F || !sane(F, rec.w, rec.h, rec.matches[0].geo[1])) return void ($('namenote').textContent = rec.tilt ? 'It cannot be straightened from those spots. Untick the box, or line it up again.' : 'Those spots do not agree. Tap “Line up” and try again.');
    $('mapsave').disabled = true; $('namenote').textContent = 'Laying your map…';
    try {
      await store('readwrite', s => s.put(rec)); navigator.storage?.persist?.();
      const before = MAPS.find(m => m.key === 'own' + rec.id); if (before) hide(before);
      const m = await place(rec); $('naming').hidden = true; choose(m);
      if (watch === null || !covers(m, here || [0, 0])) { if (watch !== null) stopWalking(); map.fitBounds(m.bbox, { padding: { top: 130, bottom: Math.min(360, innerHeight * .42), left: 20, right: 20 }, maxZoom: 17, duration: 800 }); }
    } catch { $('namenote').textContent = 'There is no room to save this map on your phone.'; }
    $('mapsave').disabled = false;
  };
  $('mapdelete').onclick = async () => { // two taps
    if (Date.now() - sure > 4000) { sure = Date.now(); $('mapdelete').textContent = 'Tap again to delete'; return; }
    sure = 0; const key = 'own' + naming.rec.id; await store('readwrite', s => s.delete(naming.rec.id));
    $('naming').hidden = true; hide(MAPS.find(m => m.key === key)); say('Map deleted');
  };
  $('editmap').onclick = () => {
    if (current.own) return name(current.rec, false);
    store1.set('found', store1.get('found', []).filter(f => f.key !== current.key)); hide(current);
  };

  // ---------- Sending a lined-up map to a friend ----------
  // The picture and its matched spots travel as one text file, which WhatsApp passes on untouched.
  const MARK = 'underfoot-map', LINK = 'https://studio.atin.co.uk/underfoot';
  const asText = blob => new Promise((d, no) => { const r = new FileReader(); r.onload = () => d(r.result); r.onerror = no; r.readAsDataURL(blob); });
  let parcel = null; // made ahead, because phones only allow sharing straight after a tap
  async function pack(rec) {
    const name = `Underfoot map - ${(rec.title || 'old map').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 40) || 'old map'}.txt`;
    const { title, year, tilt, matches, w, h } = rec;
    return { rec, file: new File([JSON.stringify({ [MARK]: 1, title, year, tilt, matches, w, h, picture: await asText(rec.blob) })], name, { type: 'text/plain' }) };
  }
  $('sendmap').onclick = async () => {
    const rec = current.rec;
    if (parcel?.rec !== rec) { say('Getting your map ready…'); parcel = await pack(rec); }
    const { file } = parcel, text = `“${rec.title}”, an old map to walk on. Save the file, open ${LINK}/app/ then tap + Map and “Open a map from a friend”.`;
    if (window.Capacitor?.isNativePlatform?.()) { // the Android app hands the file over itself
      try { await Capacitor.nativePromise('Sharing', 'send', { name: file.name, contents: await file.text(), text }); say(''); }
      catch { say('The map could not be sent'); }
      return;
    }
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], text }); say('Sent'); return; }
      catch (e) { if (e.name === 'AbortError') return say(''); if (e.name === 'NotAllowedError') return say('Ready. Tap “Send this map” again'); }
    }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); say('Saved to your downloads. Attach it to a message as a document');
  };

  // Files can come from anyone, so everything in them is checked and the picture is redrawn
  async function receive(file) {
    if (file.size > 40e6) throw 0;
    const j = JSON.parse(await file.text()), num = Number.isFinite;
    if (j[MARK] !== 1 || !/^data:image\/(jpeg|png|webp);base64,/.test(j.picture) || !(j.w > 0 && j.h > 0)) throw 0;
    const pic = await shrink(await (await fetch(j.picture)).blob()), kx = pic.w / j.w, ky = pic.h / j.h;
    const matches = j.matches.slice(0, 50).map(m => ({ img: [m.img[0] * kx, m.img[1] * ky], geo: [m.geo[0], m.geo[1]] }));
    if (!matches.every(m => m.img.every(num) && m.geo.every(num) && Math.abs(m.geo[0]) <= 180 && Math.abs(m.geo[1]) < 85)) throw 0;
    const rec = { id: Date.now(), title: String(j.title || 'Old map').slice(0, 60), year: String(j.year || '').slice(0, 12), tilt: j.tilt === true && matches.length >= 4, matches, ...pic };
    const F = fit(matches, rec.tilt); if (!F || !sane(F, rec.w, rec.h, matches[0].geo[1])) throw 0;
    await store('readwrite', s => s.put(rec)); navigator.storage?.persist?.();
    const m = await place(rec); sheet.hidden = true; if (watch !== null) stopWalking();
    choose(m); map.fitBounds(m.bbox, { padding: { top: 130, bottom: Math.min(360, innerHeight * .42), left: 20, right: 20 }, maxZoom: 17, duration: 800 }); say(`“${rec.title}” is added`);
  }
  $('openmap').onclick = () => $('friendfile').click();
  $('friendfile').onchange = async e => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    $('foundnote').textContent = 'Opening the map…'; search++;
    try { await receive(file); } catch { $('foundnote').textContent = 'That is not an Underfoot map. Its name starts “Underfoot map” and ends “.txt”.'; }
  };
  // Shared straight into the installed app (Android): the service worker has left the file for us
  async function collect() {
    if (!new URLSearchParams(location.search).has('shared')) return;
    history.replaceState(null, '', './');
    const box = await caches.open('underfoot-shared'), got = await box.match('map'); if (!got) return;
    await box.delete('map');
    try { await receive(await got.blob()); } catch { say('That file is not an Underfoot map'); }
  }

  // ---------- Bring back what was added before ----------
  (async () => {
    await loaded;
    // Maps saved before unsuitable ones were left out: look each up once and drop those
    const kept = await Promise.all(store1.get('found', []).map(async m => {
      if (m.ok) return m;
      try {
        const [, site, id] = m.tiles.match(/^(https:\/\/[^/]+)\/maps\/tile\/(\d+)/);
        const a = (await (await fetch(`${site}/api/v1/maps/${id}`, { signal: AbortSignal.timeout?.(12000) })).json()).data.attributes;
        return walkable(a.title || '', a.description, m.bbox, a.width, a.height) ? { ...m, ok: true } : null;
      } catch { return NOT_STREETS.test(m.title.replace(/[_-]+/g, ' ')) ? null : m; }
    }));
    store1.set('found', kept.filter(Boolean));
    await Promise.all(kept.filter(Boolean).map(async m => { // leave out any whose picture the library has lost
      const middle = [(m.bbox[0] + m.bbox[2]) / 2, (m.bbox[1] + m.bbox[3]) / 2];
      if (await drawnAt(m, middle) !== 'broken') try { await showFound(m); } catch {}
    }));
    try { for (const rec of await store('readonly', s => s.getAll())) try { await place(rec); } catch {} } catch {}
    collect();
  })();
})();
