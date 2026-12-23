// ids: scans on mapwarper.net. nls: National Library of Scotland layers (free for non-commercial use).
// bbox = [west, south, east, north]
const NLS = 'https://mapseries-tilesets.s3.amazonaws.com/';
const MAPS = [
  { year: '1746', title: "John Rocque's London", ids: [107905], bbox: [-0.1706, 51.4832, -0.0059, 51.5357] },
  { year: '1799', title: 'London at the turn of the century', ids: [51856], bbox: [-0.1339, 51.4967, -0.0646, 51.5266] },
  { year: '1830', title: "Greenwoods' London", ids: [44862, 44861, 44858, 44843, 44836, 44798], bbox: [-0.1975, 51.4637, 0.0128, 51.5502] },
  { year: '1850', title: 'Ordnance Survey, 1848 to 1851', nls: 'os/town-england/London-5280', maxzoom: 18, bbox: [-0.3766, 51.3745, 0.1239, 51.6130] },
  { year: '1870', title: 'Ordnance Survey, some areas missing', nls: 'os/town-england/London-1870s', maxzoom: 20, bbox: [-0.2596, 51.4407, 0.0491, 51.5752] },
  { year: '1895', title: 'Ordnance Survey, every building', nls: 'london_1890s', maxzoom: 21, bbox: [-0.3707, 51.3480, 0.1046, 51.6159] },
  { year: '1899', title: "Charles Booth's poverty map", ids: [105588, 105593, 105585], bbox: [-0.1458, 51.4980, -0.0151, 51.5688] },
  { year: '1914', title: 'Ordnance Survey, about 1914', nls: '25_inch/london', maxzoom: 18, bbox: [-0.3719, 51.3469, 0.1197, 51.6397] },
  { year: '1940s', title: 'From the air, some gaps', nls: 'air-photos-1250', maxzoom: 19, bbox: [-0.5709, 51.3000, 0.2300, 51.6913] },
  { year: '1950s', title: 'Ordnance Survey, after the Blitz', nls: 'os/london_2500', maxzoom: 19, bbox: [-0.5709, 51.3000, 0.2300, 51.6913] },
];
MAPS.forEach(m => { m.key = m.year; m.london = true; });
// Ordnance Survey maps of the whole of Britain, offered wherever the detailed London ones stop
const BRITAIN = { bbox: [-8.7, 49.85, 1.8, 60.9], not: ([x, y]) => (x < -5.3 && y > 51 && y < 55.35) || (x > 0.95 && y < 50.88) };
MAPS.push(
  { ...BRITAIN, key: 'gb1890s', year: '1890s', title: 'Ordnance Survey six-inch, 1888 to 1913', nls: 'os/6inchsecond', maxzoom: 17 },
  { ...BRITAIN, key: 'gb1950s', year: '1950s', title: 'Ordnance Survey, 1949 to 1970', nls: 'os/britain10knatgrid', maxzoom: 16 },
);
const store1 = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const LONDON = [-0.0984, 51.5128]; // beside St Paul's
const START = store1.get('lastplace', LONDON); // open where the walker last was

const sources = {
  today: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], attribution: '© OpenStreetMap contributors' },
};
const layers = [
  { id: 'paper', type: 'background', paint: { 'background-color': '#d9ccae' } },
  // Faint modern streets, seen only where an old map has a gap or stops
  { id: 'ground', type: 'raster', source: 'today', paint: { 'raster-opacity': .5, 'raster-saturation': -.8 } },
];
// The tile sources a map is made of
function scansOf(m) {
  if (m.nls) return [{ id: 'nls' + m.key, tiles: [`${NLS}${m.nls}/{z}/{x}/{y}.png`], maxzoom: m.maxzoom, bounds: m.bbox, attribution: '<a href="https://maps.nls.uk/">National Library of Scotland</a>' }];
  if (m.tiles) return [{ id: m.key, tiles: [m.tiles], maxzoom: 19, bounds: m.bbox, attribution: m.credit }];
  return m.ids.map(id => ({ id: 'w' + id, tiles: [`https://mapwarper.net/maps/tile/${id}/{z}/{x}/{y}.png`], maxzoom: 18, attribution: 'Map Warper' }));
}
MAPS.forEach(m => {
  m.layers = scansOf(m).map(({ id, ...rest }) => {
    sources[id] = { type: 'raster', tileSize: 256, ...rest };
    layers.push({ id, type: 'raster', source: id, layout: { visibility: 'none' } });
    return id;
  });
});
layers.push({ id: 'today', type: 'raster', source: 'today', paint: { 'raster-opacity': 0 } });

const map = new maplibregl.Map({
  container: 'map', style: { version: 8, sources, layers },
  center: START, zoom: 15.5, minZoom: 3, maxZoom: 21, maxPitch: 70,
  attributionControl: false,
});
map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

const $ = id => document.getElementById(id);
let settled = false, current = MAPS[0], here = null, marker = null, watch = null, heading = null, wakeLock = null;

const covers = (m, p) => p[0] >= m.bbox[0] && p[0] <= m.bbox[2] && p[1] >= m.bbox[1] && p[1] <= m.bbox[3] && !m.not?.(p);
const spot = () => watch !== null && here ? here : map.getCenter().toArray();

function choose(m) {
  current = m;
  MAPS.forEach(other => other.layers.forEach(id => map.setLayoutProperty(id, 'visibility', other === m ? 'visible' : 'none')));
  $('year').textContent = m.year || 'Old map';
  $('title').textContent = m.title;
  $('editmap').hidden = !m.own && !m.found;
  $('sendmap').hidden = !m.own;
  $('editmap').children[0].textContent = m.own ? 'Edit this map' : 'Remove this map';
  $('editmap').children[1].textContent = m.own ? 'Rename it, line it up again or delete it' : 'Take it off your list';
  listMaps();
  document.querySelector('#maps [aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  if (here) describe();
}

// Is there really any map drawn at a point? Outlines are only rough boxes, and libraries lose pictures,
// so look at the tile itself: 'yes', 'edge' (nothing drawn there), 'broken' (picture lost) or 'unknown' (no signal).
const tileLooks = new Map();
function tileLook(url) {
  if (!tileLooks.has(url)) {
    if (tileLooks.size > 80) tileLooks.clear();
    const look = fetch(url, { signal: AbortSignal.timeout?.(20000) }).then(async r => {
      if (!r.ok) return r.status >= 500 ? 'broken' : 'edge';
      const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(await createImageBitmap(await r.blob()), 0, 0, 256, 256); return x.getImageData(0, 0, 256, 256).data;
    });
    tileLooks.set(url, look); look.catch(() => tileLooks.delete(url)); // try again next time
  }
  return tileLooks.get(url);
}
async function drawnAt(m, p) {
  if (!covers(m, p)) return 'edge';
  if (m.own) { // inside the four corners of the picture
    const c = m.corners, side = c.map((a, i) => { const b = c[(i + 1) % 4]; return Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])); });
    return side.every(v => v === side[0]) ? 'yes' : 'edge';
  }
  const z = Math.min(15, m.maxzoom || 15), { x, y } = maplibregl.MercatorCoordinate.fromLngLat({ lng: p[0], lat: p[1] }), X = x * 2 ** z, Y = y * 2 ** z;
  const all = await Promise.all(scansOf(m).map(async s => {
    try {
      const t = await tileLook(s.tiles[0].replace('{z}', z).replace('{x}', Math.floor(X)).replace('{y}', Math.floor(Y)));
      return typeof t === 'string' ? t : t[(Math.floor(Y % 1 * 256) * 256 + Math.floor(X % 1 * 256)) * 4 + 3] > 20 ? 'yes' : 'edge';
    } catch { return 'unknown'; }
  }));
  return ['yes', 'unknown', 'edge', 'broken'].find(k => all.includes(k)) || 'edge';
}

let describing = 0;
async function describe() {
  const mine = ++describing, m = current, state = await drawnAt(m, here);
  if (mine !== describing || !here) return;
  $('status').textContent = {
    yes: m.year ? `You are standing in ${m.year}` : 'You are standing on this map',
    edge: `You are beyond the edge of ${m.year ? `the ${m.year}` : 'this'} map`,
    broken: 'This map will not load, so you are seeing today’s streets',
    unknown: 'This map is not loading. Check your signal',
  }[state];
}

// Maps worth offering at a place: people's own and found ones first, then London in detail or Britain in general
function mapsAt(p) {
  const all = MAPS.filter(m => covers(m, p)), london = all.some(m => m.london);
  return all.filter(m => !(london && m.not));
}
// Take maps with nothing drawn at this spot off the strip (outlines are only rough boxes)
let sifting = 0;
async function sift() {
  const mine = ++sifting, p = spot();
  if (map.getZoom() < 14) return;
  const near = MAPS.filter(m => !m.own && covers(m, p)), looks = await Promise.all(near.map(m => drawnAt(m, p)));
  if (mine !== sifting) return;
  near.forEach((m, i) => { m.blank = looks[i] === 'edge' || looks[i] === 'broken'; });
  listMaps();
}
let listed = '';
function listMaps() {
  const local = mapsAt(spot()).filter(m => !m.blank);
  if (!local.includes(current)) local.push(current);
  const when = m => parseInt(m.year) || 9999;
  local.sort((a, b) => when(a) - when(b));
  const far = !local.some(m => m.london), sign = local.map(m => m.key + m.year + m.title).join('|') + far + current.key;
  if (sign === listed) return; // nothing new to show, so keep the strip where it was scrolled
  listed = sign;
  $('maps').replaceChildren($('addmap'), ...local.map(m => {
    const b = document.createElement('button');
    b.append(Object.assign(document.createElement('b'), { textContent: m.year || 'Old map' }));
    if (m.own || m.found) b.append(Object.assign(document.createElement('small'), { textContent: m.title }));
    b.title = m.title; b.setAttribute('aria-pressed', m === current);
    b.onclick = () => choose(m);
    return b;
  }));
  if (far) {
    const b = Object.assign(document.createElement('button'), { innerHTML: '<b>London</b><small>1746 to 1950s</small>' });
    b.onclick = () => { if (watch !== null) stopWalking(); here = null; map.jumpTo({ center: LONDON, zoom: 15.5 }); choose(MAPS[0]); };
    $('maps').append(b);
  }
}
let siftSoon = 0;
map.on('moveend', () => { listMaps(); store1.set('lastplace', spot()); clearTimeout(siftSoon); siftSoon = setTimeout(sift, 700); });

// On arriving somewhere the current map does not reach, open one that does
async function settle() {
  const p = here, first = current, others = mapsAt(p).filter(m => m !== first).sort((a, b) => !!(b.own || b.found) - !!(a.own || a.found));
  for (const m of [first, ...others]) {
    const state = await drawnAt(m, p);
    if (current !== first || watch === null) return; // the walker has chosen for themselves
    if (state === 'yes') { if (m !== current) choose(m); return; }
    if (state === 'unknown') return; // no signal, so leave things be
  }
  describing++; $('status').textContent = 'No old map here yet. Tap “+ Map” to add one';
  listMaps();
}

function follow() {
  if (!watch || !here || document.body.classList.contains('framing')) return; // hold still while a wallpaper is framed
  const view = { center: here, duration: 600 };
  if (!turning) Object.assign(view, UPRIGHT);
  else if (heading !== null) view.bearing = heading;
  map.easeTo(view);
}

// "Turn the map as I turn": on, the map swings round with the phone; off, it lies flat with north at the top
const UPRIGHT = { bearing: 0, pitch: 0 };
let turning = localStorage.getItem('turning') !== 'no';
function setTurning(on) {
  turning = on;
  localStorage.setItem('turning', on ? 'yes' : 'no');
  $('turn').setAttribute('aria-pressed', on);
  for (const gesture of [map.dragRotate, map.touchPitch]) gesture[on ? 'enable' : 'disable']();
  map.touchZoomRotate[on ? 'enableRotation' : 'disableRotation']();
  if (!on) map.easeTo(UPRIGHT);
  else if (watch !== null) map.easeTo({ pitch: 60, bearing: heading ?? 0 });
}
$('turn').onclick = () => setTurning(!turning);
setTurning(turning);

function onPosition({ coords }) {
  here = [coords.longitude, coords.latitude];
  if (!marker) {
    const el = document.createElement('div'); el.className = 'me';
    marker = new maplibregl.Marker({ element: el }).setLngLat(here).addTo(map);
  }
  marker.setLngLat(here);
  const arrived = !settled; settled = true;
  // Without a compass, use the direction of travel
  if (!compassSeen && coords.heading !== null && !Number.isNaN(coords.heading) && coords.speed > 0.5) heading = coords.heading;
  describe(); follow();
  if (arrived) settle();
}

let compassSeen = false, lastTurn = 0;
function onCompass(e) {
  const h = e.webkitCompassHeading ?? (e.absolute && e.alpha !== null ? 360 - e.alpha : null);
  if (h === null) return;
  compassSeen = true;
  const next = (h + (screen.orientation?.angle || 0)) % 360;
  const turned = Math.abs(((next - (heading ?? next + 180)) + 540) % 360 - 180);
  if (turned < 4 || Date.now() - lastTurn < 250) return; // ignore jitter
  heading = next; lastTurn = Date.now(); if (turning) follow();
}

function stopWalking() {
  navigator.geolocation.clearWatch(watch);
  watch = null; heading = null; compassSeen = false; settled = false;
  removeEventListener('deviceorientationabsolute', onCompass);
  wakeLock?.release(); wakeLock = null;
  $('walk').textContent = 'Find me'; $('walk').setAttribute('aria-pressed', false);
  map.easeTo({ pitch: 0, bearing: 0 });
}

$('walk').onclick = async () => {
  if (watch !== null) return stopWalking();
  if (!navigator.geolocation) return void ($('status').textContent = 'This device cannot report its location');
  $('status').textContent = 'Finding you…';
  watch = navigator.geolocation.watchPosition(onPosition, err => {
    stopWalking();
    $('status').textContent = err.code === 1 ? 'Allow location access to walk the map' : 'Could not find your location';
  }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  $('walk').textContent = 'Stop following'; $('walk').setAttribute('aria-pressed', true);
  addEventListener('deviceorientationabsolute', onCompass);
  map.easeTo({ zoom: 17.2, pitch: turning ? 60 : 0 });
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
};

const setToday = v => map.setPaintProperty('today', 'raster-opacity', v);
$('fade').oninput = e => setToday(e.target.value / 100);
// Everything used now and then lives behind one button
const more = $('more'), shutMore = () => { more.hidden = true; };
$('morebtn').onclick = () => { more.hidden = false; };
more.addEventListener('click', e => { if (!e.target.closest('.toggle')) shutMore(); });
map.on('click', shutMore); map.on('dragstart', shutMore);

map.on('load', () => { choose(mapsAt(map.getCenter().toArray())[0] || current); sift(); });

// Lost streets drawn over whichever map is showing, with names that appear when close in
const toLngLat = (a, [x, z]) => [a.at[0] + x / (111320 * Math.cos(a.at[1] * Math.PI / 180)), a.at[1] - z / 111270];
map.on('load', () => {
  const features = LOST.flatMap(a => a.streets.map(s => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: s.line.map(p => toLngLat(a, p)) } })));
  map.addSource('lost', { type: 'geojson', data: { type: 'FeatureCollection', features } });
  map.addLayer({ id: 'lost', type: 'line', source: 'lost', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#9b3022', 'line-opacity': .5, 'line-width': ['interpolate', ['exponential', 2], ['zoom'], 13, 1, 18, 10] } });
});
let openLost = null;
function pin(name, at, kind, go) {
  const b = document.createElement('button');
  b.className = 'pin ' + kind; b.setAttribute('aria-label', `See ${name}`);
  b.append(Object.assign(document.createElement('span'), { textContent: name }));
  b.onclick = e => { e.stopPropagation(); go ? go() : openLost?.(name); };
  return new maplibregl.Marker({ element: b, anchor: kind === 'street' ? 'center' : 'left' }).setLngLat(at).addTo(map);
}
LOST.forEach(a => a.streets.forEach(s => {
  const i = Math.floor((s.line.length - 1) / 2), p = s.line[i], q = s.line[i + 1] || s.line[i - 1];
  pin(s.name, toLngLat(a, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]), 'street');
}));
// Where the 3D view should start: the walker's position, or the middle of the map when not walking
window.viewpoint = () => watch !== null && here ? { at: here, walking: true, known: true } : { at: map.getCenter().toArray(), walking: watch !== null };
window.currentMap = () => current;
window.addLostPins = (sites, open) => { openLost = open; sites.forEach(s => pin(s.name, s.at, 'site')); };
const sizePins = () => { $('map').classList.toggle('near', map.getZoom() >= 16); $('map').classList.toggle('close', map.getZoom() >= 18); };
map.on('zoom', sizePins); sizePins();
$('pins').onclick = () => {
  const off = $('map').classList.toggle('nopins');
  $('pins').setAttribute('aria-pressed', !off);
  map.setLayoutProperty('lost', 'visibility', off ? 'none' : 'visible');
};


// The old-map tiles are rendered on demand and can be slow, so say so
map.on('dataloading', () => { if (!here) $('status').textContent = 'Unrolling the map…'; });
map.on('idle', () => { if (!here) $('status').textContent = 'Tap “Find me” to see where you are'; });
