// Raises the buildings drawn on an old map into 3D, wherever the map is.
// Old maps shade or hatch their buildings and leave open ground plain. So: find the open ground, and what is
// left is buildings. Shapes and streets come from the map; heights and house fronts are guesses.
// Uses MAPS, covers and scansOf from app.js.
const REACH = 220; // metres raised in each direction

const toWorld = ([lng, lat]) => [(lng + 180) / 360, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2];
const picture = async url => { const r = await fetch(url); if (!r.ok) throw 0; return createImageBitmap(await r.blob()); };

// The old map as one picture centred on `at`, with metres per dot
async function mosaic(m, at) {
  const round = 40075017 * Math.cos(at[1] * Math.PI / 180), [wx, wy] = toWorld(at);
  let scale; // dots across the whole world
  if (m.own) { const a = toWorld(m.corners[0]), b = toWorld(m.corners[1]); scale = Math.hypot(b[0] - a[0], b[1] - a[1]); scale = m.pixels / scale; }
  else scale = 256 * 2 ** Math.min(18, m.maxzoom || 18);
  const mpp = Math.min(1.6, Math.max(.33, round / scale)); if (m.own) scale = round / mpp;
  const size = Math.round(2 * REACH / mpp), left = wx * scale - size / 2, top = wy * scale - size / 2;
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size }), x = c.getContext('2d', { willReadFrequently: true });
  let drawn = 0;
  if (m.own) {
    const im = await picture(m.url), p = m.corners.map(q => { const [a, b] = toWorld(q); return [a * scale - left, b * scale - top]; });
    x.setTransform((p[1][0] - p[0][0]) / im.width, (p[1][1] - p[0][1]) / im.width, (p[3][0] - p[0][0]) / im.height, (p[3][1] - p[0][1]) / im.height, p[0][0], p[0][1]);
    x.drawImage(im, 0, 0); x.setTransform(1, 0, 0, 1, 0, 0); drawn = 1;
  } else {
    const z = Math.min(18, m.maxzoom || 18), jobs = [];
    for (const s of scansOf(m)) for (let i = Math.floor(left / 256); i * 256 < left + size; i++) for (let j = Math.floor(top / 256); j * 256 < top + size; j++)
      jobs.push(picture(s.tiles[0].replace('{z}', z).replace('{x}', i).replace('{y}', j)).then(im => { x.drawImage(im, Math.round(i * 256 - left), Math.round(j * 256 - top), 256, 256); drawn++; }, () => {}));
    await Promise.all(jobs);
  }
  if (!drawn) throw new Error('no picture');
  return { canvas: c, size, mpp };
}

// Distance in dots from every dot to the nearest one where `solid` is 0
function distances(solid, n) {
  const d = new Float32Array(n * n), D = 1.4142;
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) d[i] = !solid[i] ? 0 : Math.min(9999, k ? d[i - 1] + 1 : 9999, j ? d[i - n] + 1 : 9999, j && k ? d[i - n - 1] + D : 9999, j && k < n - 1 ? d[i - n + 1] + D : 9999);
  for (let j = n - 1, i = n * n - 1; j >= 0; j--) for (let k = n - 1; k >= 0; k--, i--) if (d[i]) d[i] = Math.min(d[i], k < n - 1 ? d[i + 1] + 1 : 9999, j < n - 1 ? d[i + n] + 1 : 9999, j < n - 1 && k < n - 1 ? d[i + n + 1] + D : 9999, j < n - 1 && k ? d[i + n - 1] + D : 9999);
  return d;
}
function regions(on, n) { // joined-up patches, numbered from 1
  const lab = new Int32Array(n * n), stack = new Int32Array(n * n); let count = 0;
  for (let s = 0; s < n * n; s++) {
    if (!on[s] || lab[s]) continue;
    lab[s] = ++count; let top = 0; stack[top++] = s;
    while (top) {
      const i = stack[--top], k = i % n;
      const go = q => { if (on[q] && !lab[q]) { lab[q] = count; stack[top++] = q; } };
      if (k) go(i - 1); if (k < n - 1) go(i + 1); if (i >= n) go(i - n); if (i < n * (n - 1)) go(i + n);
    }
  }
  return [lab, count];
}
function simplify(p, tol) { // drop points that hardly bend the outline
  const keep = new Uint8Array(p.length), far = p.reduce((b, q, i) => Math.hypot(q[0] - p[0][0], q[1] - p[0][1]) > Math.hypot(p[b][0] - p[0][0], p[b][1] - p[0][1]) ? i : b, 0);
  const pts = [...p, p[0]], work = [[0, far], [far, p.length]]; keep[0] = keep[far] = 1;
  while (work.length) {
    const [a, b] = work.pop(), [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, L = Math.hypot(dx, dy) || 1; let worst = tol, at = -1;
    for (let i = a + 1; i < b; i++) { const e = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L; if (e > worst) { worst = e; at = i; } }
    if (at > 0) { keep[at] = 1; work.push([a, at], [at, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
const areaOf = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

function readBuildings({ canvas, size: n, mpp }, m) {
  const px = canvas.getContext('2d').getImageData(0, 0, n, n).data, L = new Uint8Array(n * n), water = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) { const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2]; L[i] = px[i * 4 + 3] < 128 ? 255 : Math.min(r, g, b); water[i] = b > r + 22; }
  // Paper colour, judged in squares because sheets differ
  const c = 96, w = Math.max(1, Math.floor(n / c)), tone = [];
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const h = new Uint32Array(256); for (let y = 0; y < c; y += 2) for (let x = 0; x < c; x += 2) h[L[Math.min(n - 1, j * c + y) * n + Math.min(n - 1, i * c + x)]]++; let t = 0, v = 255; const goal = c * c / 4 * .12; while (v > 0 && (t += h[v]) < goal) v--; tone.push(v); }
  const mid = [...tone].filter(t => t < 254).sort((a, b) => a - b), usual = mid[mid.length >> 1] || 230, paper = tone.map(t => Math.max(usual - 10, Math.min(usual + 14, t)));
  const plain = new Uint8Array(n * n);
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) plain[i] = water[i] || L[i] >= paper[Math.min(w - 1, j / c | 0) * w + Math.min(w - 1, k / c | 0)] - 13 ? 1 : 0;
  // Plain patches wide enough to stand in are open ground; slivers between hatching are not
  const wide = distances(plain, n), [lab, count] = regions(plain, n), open = new Uint8Array(count + 1);
  for (let i = 0; i < n * n; i++) if (wide[i] > 3.4 || water[i]) open[lab[i]] = 1;
  let solid = new Uint8Array(n * n); for (let i = 0; i < n * n; i++) solid[i] = lab[i] && open[lab[i]] ? 0 : 1;
  // Rub out thin things: walls, kerbs and lettering
  const rub = Math.max(2, Math.round((mpp > .6 ? 2.1 : 1.6) / mpp)), inside = distances(solid, n), away = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) away[i] = inside[i] > rub ? 0 : 1;
  const back = distances(away, n); for (let i = 0; i < n * n; i++) solid[i] = back[i] <= rub ? 1 : 0;

  const [name, blocks] = regions(solid, n), info = [...Array(blocks + 1)].map(() => ({ n: 0, ink: 0, deep: 0, rings: [] }));
  for (let i = 0; i < n * n; i++) if (name[i]) { const q = info[name[i]]; q.n++; q.ink += Math.max(0, usual - L[i]); }
  // Walk round the edge of every block
  const next = new Map(), at = (x, y) => y * (n + 1) + x, get = (x, y) => x < 0 || y < 0 || x >= n || y >= n ? 0 : name[y * n + x];
  const edge = (x0, y0, x1, y1, id) => { const k = at(x0, y0); (next.get(k) || next.set(k, []).get(k)).push([x1, y1, id]); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const id = get(x, y); if (!id) continue;
    if (get(x, y - 1) !== id) edge(x, y, x + 1, y, id); if (get(x + 1, y) !== id) edge(x + 1, y, x + 1, y + 1, id); if (get(x, y + 1) !== id) edge(x + 1, y + 1, x, y + 1, id); if (get(x - 1, y) !== id) edge(x, y + 1, x, y, id); }
  for (const [k, outs] of next) while (outs.length) {
    let [x, y, id] = outs.pop(), px0 = k % (n + 1), py0 = Math.floor(k / (n + 1)); const ring = [[px0, py0]];
    while (at(x, y) !== k) {
      const dx = x - px0, dy = y - py0, list = next.get(at(x, y)); ring.push([x, y]);
      let pickd = -1, best = -2; list.forEach((e, i) => { if (e[2] !== id) return; const turn = dx * (e[1] - y) - dy * (e[0] - x); if (turn > best) { best = turn; pickd = i; } });
      if (pickd < 0) break;
      const e = list.splice(pickd, 1)[0]; px0 = x; py0 = y; x = e[0]; y = e[1];
    }
    info[id].rings.push(ring);
  }
  const out = [], heights = [], mm = mpp * mpp, least = mpp > .6 ? 75 : 26; let ground = 0;
  for (const q of info.slice(1)) {
    const ink = q.ink / q.n, dark = ink > usual * .62;
    q.rings = q.rings.map(r => simplify(r, mpp > .6 ? 1.3 : 1.5)).filter(r => r.length > 2).map(r => ({ r, a: areaOf(r) }));
    const outer = q.rings.filter(r => r.a > 0).sort((a, b) => b.a - a.a)[0]; if (!outer) continue;
    const area = q.n * mm, round = outer.r.reduce((s, p, i) => { const o = outer.r[(i + 1) % outer.r.length]; return s + Math.hypot(p[0] - o[0], p[1] - o[1]); }, 0) * mpp;
    if (area < least) continue;
    if (!dark && 2 * area / round < (mpp > .6 ? 4.4 : 3) && round > (mpp > .6 ? 55 : 70)) continue; // tram lines, hedges, long names
    if (mpp > .6 && !dark && area > 2500 && ink < usual * .2) continue; // stippled parkland
    const holes = q.rings.filter(r => r.a < 0 && -r.a * mm > 18);
    out.push([outer, ...holes].map(({ r }) => r.flatMap(([x, y]) => [x * mpp * 10, y * mpp * 10])));
    const [hx, hy] = outer.r[0], vary = Math.abs(Math.sin(hx * 12.9898 + hy * 78.233) * 43758.5) % 1;
    heights.push(area < 60 ? 3.4 : dark ? 13 + vary * 3 : area < 110 ? 5.5 : 7 + vary * 3); ground += area;
  }
  return { blocks: out, heights, share: ground / (n * n * mm), solid, n, mpp };
}

// Somewhere in the open near the middle, looking down the longest view
function standing({ solid, n, mpp }) {
  const free = new Uint8Array(n * n); for (let i = 0; i < n * n; i++) free[i] = solid[i] ? 0 : 1;
  const d = distances(free, n), mid = n / 2; let best = [mid, mid], score = -1e9;
  for (let y = n >> 2; y < n * .75; y += 3) for (let x = n >> 2; x < n * .75; x += 3) { const s = Math.min(d[y * n + x] * mpp, 5) * 9 - Math.hypot(x - mid, y - mid) * mpp; if (d[y * n + x] * mpp > 2.2 && s > score) { score = s; best = [x, y]; } }
  let yaw = 0, far = 0;
  for (let a = 0; a < 64; a++) { const t = a * Math.PI / 32; let r = 0; while (r < 130 / mpp) { const x = best[0] - Math.sin(t) * r | 0, y = best[1] - Math.cos(t) * r | 0; if (x < 0 || y < 0 || x >= n || y >= n || solid[y * n + x]) break; r++; } if (r > far) { far = r; yaw = t; } }
  return { x: best[0] * mpp, z: best[1] * mpp, yaw };
}

// Which maps can be read: the one on screen if possible, otherwise the closest in date that can
function candidates(m, at) {
  const good = o => o.nls && !['gb1900', '1940s', '1850'].includes(o.key), year = parseInt(m.year) || 1890;
  const near = MAPS.filter(o => o !== m && good(o) && covers(o, at)).sort((a, b) => (!!a.not - !!b.not) || Math.abs(parseInt(a.year) - year) - Math.abs(parseInt(b.year) - year));
  return [...(good(m) || !m.nls) && covers(m, at) ? [m] : [], ...near.slice(0, 2)];
}

export async function raise(m, at) {
  for (const o of candidates(m, at)) {
    try {
      const pic = await mosaic(o, at), read = readBuildings(pic, o);
      if (read.blocks.length < 3 || read.share < .015 || read.share > .85) continue;
      const x = pic.canvas.getContext('2d'); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#d9ccae'; x.fillRect(0, 0, pic.size, pic.size); // bare paper where the map stops
      return { ...read, map: o, canvas: pic.canvas, span: pic.size * pic.mpp, stand: standing(read) };
    } catch {}
  }
  return null;
}

// ---------- What records say stood here: names, dates, and shapes of bridges and buildings ----------
const year = t => { const y = parseInt((t || '').match(/-?\d{3,4}/)?.[0]); return Number.isFinite(y) ? y : null; };
export async function records(at) {
  const [lng, lat] = at, wait = { signal: AbortSignal.timeout?.(20000) };
  const ohm = async () => {
    const q = `[out:json][timeout:20];(way["building"]["end_date"](around:250,${lat},${lng});way["bridge"]["end_date"](around:300,${lat},${lng});way["highway"]["name"]["end_date"](around:200,${lat},${lng}););out tags geom 250;`;
    const j = await (await fetch('https://overpass-api.openhistoricalmap.org/api/interpreter?data=' + encodeURIComponent(q), wait)).json();
    return j.elements.filter(e => e.geometry?.length > 1).map(e => ({ name: e.tags.name || '', kind: e.tags.bridge ? 'bridge' : e.tags.building ? 'building' : 'road', rail: !!e.tags.railway, from: year(e.tags.start_date), to: year(e.tags.end_date), line: e.geometry.map(p => [p.lon, p.lat]), height: parseFloat(e.tags.height) || null }));
  };
  const wiki = async () => {
    const q = `SELECT ?i ?iLabel ?loc (GROUP_CONCAT(DISTINCT ?kl;separator=",") AS ?kind) (MIN(?s) AS ?start) (MAX(?e) AS ?end) WHERE { SERVICE wikibase:around { ?i wdt:P625 ?loc. bd:serviceParam wikibase:center "Point(${lng} ${lat})"^^geo:wktLiteral; wikibase:radius "0.25". } { ?i wdt:P576 ?x } UNION { ?i wdt:P31 wd:Q19860854 } UNION { ?i wdt:P5816 wd:Q56556915 } ?i wdt:P31 ?k. ?k wdt:P279* wd:Q811979. ?k rdfs:label ?kl. FILTER(LANG(?kl)="en") OPTIONAL{?i wdt:P571 ?s} OPTIONAL{?i wdt:P576 ?e} SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,de,it,fr,es". } } GROUP BY ?i ?iLabel ?loc LIMIT 40`;
    const ask = () => fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), wait);
    const j = await (await ask().catch(() => new Promise(d => setTimeout(d, 3000)).then(ask))).json(); // it is sometimes busy, so ask twice
    return j.results.bindings.map(b => ({ name: b.iLabel.value, kind: /church|chapel|cathedral|minster/.test(b.kind.value) ? 'church' : 'place', from: year(b.start?.value), to: year(b.end?.value), at: b.loc.value.match(/-?[\d.]+/g).map(Number) })).filter(r => r.at.length === 2 && !/^Q\d+$/.test(r.name));
  };
  const got = (await Promise.allSettled([ohm(), wiki()])).flatMap(r => r.value || []);
  return got.filter((r, i) => !r.name || got.findIndex(o => o.name.toLowerCase() === r.name.toLowerCase()) === i);
}
