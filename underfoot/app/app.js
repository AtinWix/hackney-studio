// ids: scans on mapwarper.net. nls: National Library of Scotland layers (free for non-commercial use).
// bbox = [west, south, east, north]
const NLS = 'https://mapseries-tilesets.s3.amazonaws.com/';
const MAPS = [
  { year: '1746', title: "John Rocque's London", ids: [107905], bbox: [-0.1706, 51.4832, -0.0059, 51.5357] },
  { year: '1799', title: 'London at the turn of the century', ids: [51856], bbox: [-0.1339, 51.4967, -0.0646, 51.5266] },
  { year: '1830', title: "Greenwoods' London", ids: [44862, 44861, 44858, 44843, 44836, 44798], bbox: [-0.1975, 51.4637, 0.0128, 51.5502] },
  { year: '1850', title: 'Ordnance Survey, 1848 to 1851', nls: 'os/town-england/London-5280', maxzoom: 18, bbox: [-0.3766, 51.3745, 0.1239, 51.6130] },
  { year: '1870', title: 'Ordnance Survey, some areas missing', nls: 'os/town-england/London-1870s', maxzoom: 20, bbox: [-0.2596, 51.4407, 0.0491, 51.5752] },
  { year: '1888', title: "Stanford's London", ids: [95353], bbox: [-0.3131, 51.3975, 0.1658, 51.5968] },
  { year: '1895', title: 'Ordnance Survey, every building', nls: 'london_1890s', maxzoom: 21, bbox: [-0.3707, 51.3480, 0.1046, 51.6159] },
  { year: '1899', title: "Charles Booth's poverty map", ids: [105588, 105593, 105585], bbox: [-0.1458, 51.4980, -0.0151, 51.5688] },
  { year: '1914', title: 'Ordnance Survey, about 1914', nls: '25_inch/london', maxzoom: 18, bbox: [-0.3719, 51.3469, 0.1197, 51.6397] },
  { year: '1940s', title: 'From the air, some gaps', nls: 'air-photos-1250', maxzoom: 19, bbox: [-0.5709, 51.3000, 0.2300, 51.6913] },
  { year: '1950s', title: 'Ordnance Survey, after the Blitz', nls: 'os/london_2500', maxzoom: 19, bbox: [-0.5709, 51.3000, 0.2300, 51.6913] },
];
const START = [-0.0984, 51.5128]; // beside St Paul's

const sources = {
  today: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], attribution: '© OpenStreetMap contributors' },
};
const layers = [
  { id: 'paper', type: 'background', paint: { 'background-color': '#d9ccae' } },
];
MAPS.forEach(m => {
  const scans = m.nls
    ? [{ id: 'nls' + m.year, url: `${NLS}${m.nls}/{z}/{x}/{y}.png`, maxzoom: m.maxzoom, bounds: m.bbox, attribution: '<a href="https://maps.nls.uk/">National Library of Scotland</a>' }]
    : m.ids.map(id => ({ id: 'w' + id, url: `https://mapwarper.net/maps/tile/${id}/{z}/{x}/{y}.png`, maxzoom: 18, attribution: 'Map Warper' }));
  m.layers = scans.map(({ id, url, ...rest }) => {
    sources[id] = { type: 'raster', tileSize: 256, tiles: [url], ...rest };
    layers.push({ id, type: 'raster', source: id, layout: { visibility: 'none' } });
    return id;
  });
});
layers.push({ id: 'today', type: 'raster', source: 'today', paint: { 'raster-opacity': 0 } });

const map = new maplibregl.Map({
  container: 'map', style: { version: 8, sources, layers },
  center: START, zoom: 15.5, minZoom: 11, maxZoom: 21, maxPitch: 70,
  attributionControl: false,
});
map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

const $ = id => document.getElementById(id);
let current = MAPS[0], here = null, marker = null, watch = null, heading = null, wakeLock = null;

const covers = (m, [lng, lat]) => lng >= m.bbox[0] && lng <= m.bbox[2] && lat >= m.bbox[1] && lat <= m.bbox[3];

function choose(m) {
  current = m;
  MAPS.forEach(other => other.layers.forEach(id => map.setLayoutProperty(id, 'visibility', other === m ? 'visible' : 'none')));
  $('year').textContent = m.year;
  $('title').textContent = m.title;
  [...$('maps').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.year === m.year));
  document.querySelector('#maps [aria-pressed="true"]').scrollIntoView({ inline: 'center', block: 'nearest' });
  if (here) describe();
}

function describe() {
  $('status').textContent = covers(current, here)
    ? `You are standing in ${current.year}`
    : `You are beyond the edge of the ${current.year} map`;
}

MAPS.forEach(m => {
  const b = document.createElement('button');
  b.dataset.year = m.year;
  b.innerHTML = `<b>${m.year}</b>`;
  b.title = m.title;
  b.onclick = () => { choose(m); if (!watch && !covers(m, map.getCenter().toArray())) map.easeTo({ center: START }); };
  $('maps').append(b);
});

function follow() {
  if (!watch || !here || document.body.classList.contains('framing')) return; // hold still while a wallpaper is framed
  const view = { center: here, duration: 600 };
  if (!turning) Object.assign(view, UPRIGHT);
  else if (heading !== null) view.bearing = heading;
  map.easeTo(view);
}

// "Turn with me": on, the map swings round with the phone; off, it lies flat with north at the top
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
  // Without a compass, use the direction of travel
  if (!compassSeen && coords.heading !== null && !Number.isNaN(coords.heading) && coords.speed > 0.5) heading = coords.heading;
  describe(); follow();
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
  watch = null; heading = null; compassSeen = false;
  removeEventListener('deviceorientationabsolute', onCompass);
  wakeLock?.release(); wakeLock = null;
  $('walk').textContent = 'Walk'; $('walk').setAttribute('aria-pressed', false);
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
  $('walk').textContent = 'Stop'; $('walk').setAttribute('aria-pressed', true);
  addEventListener('deviceorientationabsolute', onCompass);
  map.easeTo({ zoom: 17.2, pitch: turning ? 60 : 0 });
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
};

const setToday = v => map.setPaintProperty('today', 'raster-opacity', v);
$('fade').oninput = e => setToday(e.target.value / 100);
const peek = $('peek');
peek.onpointerdown = () => setToday(1);
peek.onpointerup = peek.onpointerleave = peek.onpointercancel = () => setToday($('fade').value / 100);
peek.oncontextmenu = e => e.preventDefault();

map.on('load', () => choose(current));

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
map.on('idle', () => { if (!here) $('status').textContent = 'Tap “Walk” to find yourself'; });
