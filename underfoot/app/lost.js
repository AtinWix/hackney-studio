// "Look" mode: camera feed with massing models of vanished buildings.
// World units are metres: +x east, -z north. Positions and sizes are approximate.
import * as THREE from './three.module.js';
import buildArea from './streets.js';
import cinemas from './cinemas.js';
import photos from './photos.js';
import SPOTS from './spots.js';
import { raise, records } from './raise.js';

const mat = c => new THREE.MeshLambertMaterial({ color: c });
const stone = mat(0xd8cfb8), dark = mat(0x8d8371), brick = mat(0x9a5a41), roof = mat(0x4a4f57), timber = mat(0x4b3424), plaster = mat(0xe4d7b4), stock = mat(0xb3a184), glass = mat(0x39424a), cream = mat(0xe9e1cd), iron = mat(0x5b6a6b);

function painted(w, h, draw, repeat) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return new THREE.MeshLambertMaterial({ map: t });
}
// Stone blocks 1.2 m x 0.5 m, laid in alternating courses
const ashlar = painted(256, 256, c => {
  c.fillStyle = '#d8cfb8'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#a89d84'; c.lineWidth = 3;
  c.beginPath(); for (const [x, y] of [[64, 0], [192, 128]]) { c.moveTo(0, y + 1); c.lineTo(256, y + 1); c.moveTo(x, y); c.lineTo(x, y + 128); } c.stroke();
}, [1 / 1.2, 1]);
const panel = painted(512, 194, c => {
  c.fillStyle = '#8d8371'; c.fillRect(0, 0, 512, 194); c.fillStyle = '#f1ead8'; c.textAlign = 'center'; c.font = 'bold 76px Georgia, serif';
  c.fillText('TRINITY', 256, 84, 480); c.fillText('CHAPEL', 256, 164, 480);
});
function sign(text, w, h, bg, fg, size) {
  return painted(w, h, c => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    const lines = text.split('|'), row = h / lines.length;
    c.font = `bold ${size || Math.round(row * .7)}px Georgia, serif`; lines.forEach((t, i) => c.fillText(t, w / 2, row * (i + .5), w * .94));
  });
}
function add(g, geo, m, x, y, z, ry = 0) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z); mesh.rotation.y = ry; mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  return mesh;
}
const box = (g, w, h, d, m, x, y, z) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z);
const column = (g, r, h, x, z, y = 0, m = stone) => add(g, new THREE.CylinderGeometry(r * .85, r, h, 16), m, x, y + h / 2, z);
function gable(g, w, h, d, x, y, z, m = roof) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h);
  const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); geo.translate(0, 0, -d / 2);
  add(g, geo, m, x, y, z);
}

// back: viewing distance in metres. from: viewer's direction in radians (0 = south, PI/2 = east).
const SITES = [
  { name: 'Euston Arch', dates: '1837 to 1962', at: [-0.1340, 51.5275], build(g) {
    for (const x of [-10, -4, 4, 10]) column(g, 1.3, 13, x, 0);
    box(g, 24, 3, 5, stone, 0, 13, 0); gable(g, 24, 4, 5, 0, 16, 0, stone);
  } },
  { name: 'Northumberland House', dates: 'about 1605 to 1874', at: [-0.1270, 51.5073], build(g) {
    box(g, 50, 15, 12, brick, 0, 0, 0); box(g, 10, 20, 14, stone, 0, 0, 0);
    for (const x of [-25, 25]) { box(g, 9, 20, 14, brick, x, 0, 0); add(g, new THREE.ConeGeometry(6, 8, 4), roof, x, 24, 0, Math.PI / 4); }
    box(g, 2, 5, 2, dark, 0, 20, 0);
  } },
  { name: 'Newgate Prison', dates: '1782 to 1902', at: [-0.1019, 51.5156], build(g) {
    box(g, 60, 12, 20, dark, 0, 0, 0); box(g, 16, 17, 22, stone, 0, 0, 0);
    for (let x = -26; x <= 26; x += 5) box(g, 1.5, 3, .5, timber, x, 4, 11.2);
  } },
  { name: 'Houses on Old London Bridge', dates: 'medieval to about 1760', at: [-0.0868, 51.5084], back: 190, from: Math.PI / 2, build(g) {
    // The bridge ran roughly north to south
    box(g, 9, 6, 270, dark, 0, -2, 0);
    for (let z = -125, i = 0; z <= 125; z += 9, i++) {
      const h = 10 + (i * 7) % 6;
      box(g, 11, h, 8, i % 3 ? plaster : brick, 0, 4, z); gable(g, 11, 4, 8, 0, 4 + h, z);
      for (const y of [7, 11]) box(g, 11.3, .4, 8.1, timber, 0, y, z);
    }
  } },
  { name: "Old St Paul's", dates: 'burned in 1666', at: [-0.0984, 51.5138], back: 220, build(g) {
    box(g, 170, 28, 32, stone, 0, 0, 0); gable2(g);
    box(g, 30, 30, 80, stone, 0, 0, 0);
    box(g, 22, 70, 22, stone, 0, 0, 0); add(g, new THREE.ConeGeometry(12, 60, 8), roof, 0, 100, 0);
  } },
  // Footprint and angle measured from the OS 1:1,056 sheets of the 1870s and 1890s. Front follows the lithograph of
  // about 1832 (RIBA 85344); heights are scaled from its figures. Depth details at the rear are estimated.
  { name: 'Trinity Chapel, Hackney', dates: '1832 to early 1900s', at: [-0.052598, 51.543525], back: 32, from: 0.68, build(site) {
    const g = new THREE.Group(); g.rotation.y = 0.19; site.add(g);
    // Hall and the taller range behind it
    box(g, 15, 10, 23, stock, 0, 0, -13); gable(g, 16, 3.5, 23.5, 0, 10, -12.8);
    box(g, 20, 8, 9.4, stock, 0.5, 0, -29.2); gable(g, 20.4, 2, 9.4, 0.5, 8, -29.2);
    for (const x of [8.4, 9.7]) for (const y of [3.2, 5.8]) box(g, .8, 1.4, .1, glass, x, y, -24.48);
    for (let z = -4; z > -23; z -= 2.6) for (const x of [-7.5, 7.5]) { box(g, .1, 1.9, 1, glass, x, 2, z); box(g, .1, 2.6, 1, glass, x, 6, z); }

    // Ashlar front wall with the arched entrance cut through it
    const wall = new THREE.Shape(); wall.moveTo(-8.2, 0); wall.lineTo(-8.2, 10); wall.lineTo(8.2, 10); wall.lineTo(8.2, 0);
    wall.lineTo(1.8, 0); wall.lineTo(1.8, 4.3); wall.absarc(0, 4.3, 1.8, 0, Math.PI, false); wall.lineTo(-1.8, 0); wall.closePath();
    add(g, new THREE.ExtrudeGeometry(wall, { depth: 1.5, bevelEnabled: false, curveSegments: 24 }), ashlar, 0, 0, -1.5);
    const ring = new THREE.Shape(); ring.absarc(0, 0, 2.25, 0, Math.PI, false); ring.absarc(0, 0, 1.8, Math.PI, 0, true);
    add(g, new THREE.ExtrudeGeometry(ring, { depth: .2, bevelEnabled: false, curveSegments: 24 }), stone, 0, 4.3, 0);
    for (const x of [-2.05, 2.05]) { box(g, .5, 4.1, .22, stone, x, .2, .11); box(g, .7, .25, .4, stone, x, 4.15, .12); }
    // Recessed doorway, fanlight and steps
    box(g, 3.6, 6.2, .1, dark, 0, 0, -1.42); box(g, 2.5, .35, .4, stone, 0, 3.75, -1.2);
    for (const x of [-1.1, 1.1]) box(g, .3, 3.4, .3, stone, x, .35, -1.2);
    box(g, 1.8, 3.3, .1, plaster, 0, .4, -1.3); box(g, .05, 3.3, .04, timber, 0, .4, -1.23);
    for (const x of [-.45, .45]) for (const y of [.65, 2.1]) box(g, .55, 1.2, .04, stone, x, y, -1.24);
    box(g, 4, .2, 2.6, stone, 0, 0, .1); box(g, 3.4, .2, 1.6, stone, 0, .2, -.6);

    // Plinths either side of the arch
    for (const x of [-5.35, 5.35]) { box(g, 5.9, 1.5, .55, stone, x, 0, .27); box(g, 6.1, .2, .75, stone, x, 1.5, .3); }
    // Ionic pilasters
    for (const x of [-7, -3.2, 3.2, 7]) {
      box(g, 1.3, .25, .6, stone, x, 1.7, .25); box(g, 1.15, .2, .5, stone, x, 1.95, .22);
      box(g, .95, 6.1, .35, stone, x, 2.15, .17);
      box(g, 1.1, .12, .42, dark, x, 8, .2);
      for (const v of [-.55, .55]) { const s = add(g, new THREE.CylinderGeometry(.24, .24, .5, 16), stone, x + v, 8.25, .25); s.rotation.x = Math.PI / 2;
        const eye = add(g, new THREE.CylinderGeometry(.08, .08, .52, 10), dark, x + v, 8.25, .25); eye.rotation.x = Math.PI / 2; }
      box(g, 1.3, .15, .55, stone, x, 8.42, .22);
    }
    // Windows between the pilasters: small above, taller with a hood below
    for (const x of [-5.1, 5.1]) {
      for (const [y, h] of [[2.1, 2.3], [6.5, 1.15]]) {
        box(g, 1.45, h + .35, .12, stone, x, y - .15, .06); box(g, 1.05, h, .1, glass, x, y, .1);
        box(g, .05, h, .04, plaster, x, y, .16); for (let i = 1; i < 3; i++) box(g, 1.05, .05, .04, plaster, x, y + h * i / 3, .16);
        box(g, 1.7, .15, .3, stone, x, y - .25, .12);
      }
      box(g, 2.1, .22, .5, stone, x, 4.85, .2);
    }
    // Name panel
    box(g, 3.3, 1.45, .14, stone, 0, 6.75, .07);
    add(g, new THREE.PlaneGeometry(2.9, 1.1), panel, 0, 7.47, .16);

    // Entablature, toothed cornice and the full-width pediment
    box(g, 16.6, .5, .5, stone, 0, 8.57, .1); box(g, 16.7, .12, .7, stone, 0, 9.07, .1);
    box(g, 17.6, .35, 2.6, stone, 0, 10, -.3);
    for (let x = -8.3; x <= 8.31; x += .72) box(g, .34, .28, .6, dark, x, 9.72, .4);
    gable(g, 16.2, 3.3, .6, 0, 10.35, -.2, ashlar);
    box(g, .5, .5, 2.6, stone, 0, 13.7, -.3); // apex
    const len = Math.hypot(8.9, 3.65), tilt = Math.atan2(3.65, 8.9);
    for (const s of [-1, 1]) {
      const rake = add(g, new THREE.BoxGeometry(len, .5, 2.6), stone, s * 4.45, 12.3, -.3); rake.rotation.z = -s * tilt;
      for (let i = 1; i < 12; i++) { const t = i / 12, d = box(g, .34, .28, .6, dark, s * 8.4 * (1 - t), 10.13 + 3.45 * t, .4); d.rotation.z = -s * tilt; }
      box(g, 1, 1.5, 1.6, stone, s * 8.2, 10.3, -.9); // blocks at the corners
    }
  } },
];
const CINEMAS = cinemas(THREE, { add, box, sign, stone, dark, brick, glass, cream, roof, iron });
const CHAPEL = SITES.length - 1; // last of the sites above
SITES.push(...CINEMAS);
function gable2(g) { // nave roof runs east to west
  const r = new THREE.Group(); gable(r, 32, 12, 170, 0, 28, 0); r.rotation.y = Math.PI / 2; g.add(r);
}

const metres = ([lng, lat], [lng0, lat0]) => [(lng - lng0) * 111320 * Math.cos(lat0 * Math.PI / 180), -(lat - lat0) * 111270];
const offset = ([lng, lat], x, z) => [lng + x / (111320 * Math.cos(lat * Math.PI / 180)), lat - z / 111270];

const root = document.getElementById('look'), video = document.getElementById('cam'), info = document.getElementById('lookinfo'), pick = document.getElementById('site');
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.5));
const sun = new THREE.DirectionalLight(0xfff2dc, 2.4); sun.position.set(90, 110, 70); scene.add(sun);
// Shadows cover the area around the viewer, who is always at the origin
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .05;
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 320 });
const camera = new THREE.PerspectiveCamera(65, 1, 1, 3000);
camera.position.y = 1.7;
camera.rotation.order = 'YXZ';

const groups = SITES.map((s, i) => {
  const g = new THREE.Group(); s.build(g); scene.add(g);
  return g;
});

const AREAS = window.LOST;
const areaGroups = AREAS.map(a => { const g = buildArea(THREE, { painted, sign, add, box, roof, brick: stock, dark, iron }, a); scene.add(g); return g; });

// Everything that can be picked from the list
const VIEWS = [standHere], PLACES = [];
pick.add(new Option('Where I am', 0));
pick.add(new Option('Raised from the old map', 1)); VIEWS.push(() => raiseHere(false));
function listed(label, entries) {
  const og = document.createElement('optgroup'); og.label = label;
  for (const [text, go, place] of entries) { og.append(new Option(text, VIEWS.length)); PLACES.push({ ...place, view: VIEWS.length }); VIEWS.push(go); }
  pick.append(og);
  return og;
}
const siteEntry = i => [`${SITES[i].name} (${SITES[i].dates})`, () => visit(i), { name: SITES[i].name, far: pos => Math.hypot(...metres(SITES[i].at, pos)) }];
AREAS.forEach(a => listed(`Lost streets: ${a.name}`, a.streets.map(s => [s.name, () => stand(a, s), { name: s.name, street: true, now: s.now || 'now gone', far: pos => streetDistance(a, s, pos) }])));
listed('Lost cinemas', CINEMAS.map((_, i) => siteEntry(CHAPEL + 1 + i)));
listed('Lost buildings', [CHAPEL, ...Array(CHAPEL).keys()].map(siteEntry));

let renderer, stream, origin, visiting = true, sensors = false, yaw = 0, pitch = 0.1;

// The user's own old photographs, listed and pinned like everything else
const ownPhotos = document.createElement('optgroup'); ownPhotos.label = 'My old photos';
const adjust = document.getElementById('adjust');
let shown = null;
function visitPhoto(p) {
  visiting = true; place(p.at); display(false, false); album.move(p);
  yaw = p.yaw; pitch = .08; shown = p; adjust.hidden = false;
  info.textContent = p.item ? `${p.name}. Seen from about where it was taken. Picture: London Picture Archive.` : `Visiting your photo “${p.name}”, from where you placed it.`;
}

// Archive photographs: a spot links to the picture until the user has fetched their own copy
const spotbar = document.getElementById('spotbar');
let spotHere = null;
function visitSpot(s) {
  if (s.photo) return visitPhoto(s.photo);
  visiting = true; place(s.at); display(false, false);
  yaw = s.yaw; pitch = .08; spotHere = s; spotbar.hidden = false;
  document.getElementById('spotlink').href = s.url;
  info.textContent = `${s.name}. First open its page in the London Picture Archive and tap “Download a Free Preview Image”. Then come back and tap “Put it here”.`;
}
document.getElementById('spotadd').onclick = () => album.choose(spotHere);
listed('Old photos of Mare Street', SPOTS.map(s => [s.name, () => visitSpot(s), { name: s.name, photo: s, far: pos => s.photo ? Math.hypot(...metres(s.at, pos)) : Infinity }]));
SPOTS.forEach((s, i) => {
  s.option = pick.options[pick.options.length - SPOTS.length + i];
  window.pin(s.name, s.at, 'photo', () => { pick.value = s.option.value; open(); });
});
function photoChanged(p, what) {
  const s = SPOTS.find(q => q.item === p.item);
  if (s) {
    s.photo = what === 'remove' ? null : p; s.option.textContent = (s.photo ? '✓ ' : '') + s.name;
    if (!root.hidden && spotHere === s || what === 'remove') visitSpot(s);
    return;
  }
  const open1 = () => { pick.value = p.option.value; open(); };
  p.marker?.remove(); p.marker = null;
  if (what === 'remove') {
    PLACES.splice(PLACES.findIndex(q => q.photo === p), 1); p.option.remove(); if (!ownPhotos.children.length) ownPhotos.remove();
    adjust.hidden = true; pick.value = 0; return;
  }
  if (what === 'add') {
    p.option = new Option(p.name, VIEWS.length); PLACES.push({ photo: p, get name() { return p.name; }, view: VIEWS.length, far: pos => Math.hypot(...metres(p.at, pos)) });
    VIEWS.push(() => visitPhoto(p)); ownPhotos.append(p.option); if (!ownPhotos.isConnected) pick.options[0].after(ownPhotos);
  }
  p.option.textContent = p.name;
  p.marker = window.pin(p.name, p.at, 'site', open1);
}
const album = photos(THREE, {
  scene, metres, offset, origin: () => origin, changed: photoChanged, say: t => { info.textContent = t; },
  heading: () => { if (!sensors) return yaw; const d = camera.getWorldDirection(new THREE.Vector3()); return Math.atan2(-d.x, -d.z); },
});
adjust.onclick = () => album.edit(shown);

// Which models to show: the 1890s streets, and the lost buildings
function display(streets, buildings) {
  endRaise();
  areaGroups.forEach(g => { g.visible = streets; }); groups.forEach(g => { g.visible = buildings; });
  adjust.hidden = true; spotbar.hidden = true; spotHere = null; album.cancel();
}

// Stand back from the chosen site, facing it
function visit(i) {
  visiting = true;
  const s = SITES[i], from = s.from || 0;
  const back = Math.round((s.back || 60) * (innerWidth < innerHeight * .7 ? 1.45 : 1)); // step back on narrow screens
  sun.position.set(Math.sin(from + .7) * 110, 110, Math.cos(from + .7) * 110); // light the side being looked at
  place([s.at[0] + back * Math.sin(from) / (111320 * Math.cos(s.at[1] * Math.PI / 180)), s.at[1] - back * Math.cos(from) / 111270]);
  display(false, true); // the 1890s streets belong to another time
  yaw = from; pitch = 0.1;
  const side = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'][(Math.round(from / (Math.PI / 4)) + 8) % 8];
  info.textContent = `Visiting ${s.name}, ${s.dates}. Seen from about ${back} m ${side}.`;
}

// Stand in a lost street, looking along it
function stand(area, street) {
  visiting = true;
  display(true, true);
  const [a, b] = street.line, L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.min(.15, 8 / L);
  place(offset(area.at, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t));
  yaw = Math.atan2(a[0] - b[0], a[1] - b[1]); pitch = .08;
  sun.position.set(Math.sin(yaw + .5) * 90, 130, Math.cos(yaw + .5) * 90);
  info.textContent = `Visiting ${street.name} as mapped in the 1890s, ${street.now || 'now gone'}. Near today's ${area.name}.`;
}

function place(pos) {
  origin = pos;
  SITES.forEach((s, i) => { const [x, z] = metres(s.at, origin); groups[i].position.set(x, 0, z); });
  AREAS.forEach((a, i) => { const [x, z] = metres(a.at, origin); areaGroups[i].position.set(x, 0, z); });
  album.move();
  if (lifted) { const [x, z] = metres(lifted.corner, origin); lifted.group.position.set(x, 0, z); }
}

// ---------- Raising the old map ----------
let lifted = null, raising = 0, above = false, real = false;
const raisebar = document.getElementById('raisebar'), aboveBtn = document.getElementById('above');
function endRaise() {
  raising++; raisebar.hidden = true; setAbove(false); video.style.visibility = ''; real = false;
  if (lifted) { scene.remove(lifted.group); lifted.group.traverse(o => { o.geometry?.dispose(); if (o.userData.own) { o.material.map?.dispose(); o.material.dispose(); } }); lifted = null; }
  shade(60, 1);
}
function shade(reach, k) {
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, far: 320 * k }); sun.shadow.camera.updateProjectionMatrix();
  if (k > 1) sun.position.set(140, 190, 110).multiplyScalar(k / 2.2);
}
function setAbove(on) {
  above = on; aboveBtn.setAttribute('aria-pressed', on); aboveBtn.textContent = on ? 'Back to the street' : 'From above';
  camera.position.y = 1.7; if (!on) { camera.position.x = camera.position.z = 0; }
  if (lifted) shade(on ? 230 : 90, on ? 3 : 2.2);
}
aboveBtn.onclick = () => setAbove(!above);
// Walk through it on screen, stopping at walls
document.getElementById('step').onclick = () => {
  if (!lifted) return;
  setAbove(false); real = false;
  const dir = camera.getWorldDirection(new THREE.Vector3()), k = 6 / (Math.hypot(dir.x, dir.z) || 1), { solid, n, mpp } = lifted;
  const [cx, cz] = metres(origin, lifted.corner); let go = 0;
  for (let t = .1; t <= 1; t += .1) { const x = Math.round((cx + dir.x * k * t) / mpp), z = Math.round((cz + dir.z * k * t) / mpp); if (x < 0 || z < 0 || x >= n || z >= n || solid[z * n + x]) break; go = t; }
  if (go > .15) place(offset(origin, dir.x * k * (go - .05), dir.z * k * (go - .05))); else info.textContent = 'There is a wall in the way. Turn and try again.';
};
async function raiseHere(again) {
  const v = window.viewpoint(), at = again && origin ? origin : v.at;
  visiting = true; display(false, false); const mine = ++raising;
  place(at); real = v.walking; video.style.visibility = real ? '' : 'hidden'; info.textContent = 'Reading the buildings off the old map…';
  const got = await raise(window.currentMap(), at);
  if (mine !== raising || root.hidden) return;
  if (!got) { info.textContent = 'No buildings could be read off the old maps here. It works best on Ordnance Survey maps, in towns and villages.'; return; }
  const corner = offset(at, -got.span / 2, -got.span / 2), texture = new THREE.CanvasTexture(got.canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  const paper = new THREE.MeshLambertMaterial({ map: texture });
  const group = buildArea(THREE, { painted, sign, add, box, roof: paper, brick: stock, dark, iron }, { blocks: got.blocks, heights: got.heights, span: got.span, tall: [], streets: [] });
  const floor = add(group, new THREE.PlaneGeometry(got.span, got.span), paper, got.span / 2, 0, got.span / 2); floor.rotation.x = -Math.PI / 2; floor.castShadow = false; floor.userData.own = true;
  lifted = { ...got, corner, group }; scene.add(group); raisebar.hidden = false; shade(90, 2.2);
  if (real) place(at); else { place(offset(corner, got.stand.x, got.stand.z)); yaw = got.stand.yaw; pitch = .05; }
  const m = got.map, title = `${got.blocks.length} buildings raised from the ${m.year ? m.year + ' map' : 'map “' + m.title + '”'}${m === window.currentMap() ? '' : ', the nearest one clear enough to read'}. Shapes are from the map; heights and fronts are guesses.`;
  info.textContent = title;
  const known = await records(at).catch(() => []);
  if (mine !== raising || !lifted) return;
  const y = parseInt(m.year) || null, here1 = known.filter(r => !y || (r.from ?? r.to) === null || ((r.from ?? 0) <= y + 12 && (r.to ?? 9999) >= y - 12));
  // Only what is known to be of the map's time is built; undated places are just mentioned
  const dated = here1.filter(r => (r.from ?? r.to) !== null), names = dated.filter(r => r.name).map(r => r.name), others = here1.filter(r => r.name && !dated.includes(r)).map(r => r.name);
  dated.forEach(r => mark(r, group, corner));
  if (names.length) info.textContent = `${title} Since gone: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` and ${names.length - 4} more` : ''}.`;
  if (others.length) info.textContent += ` Also stood near here at some time: ${others.slice(0, 3).join(', ')}.`;
}
// A recorded lost place: a bridge or building where its shape is known, and a name board above it
function mark(r, group, corner) {
  const pts = (r.line || [r.at]).map(p => metres(p, corner)), { solid, n, mpp } = lifted;
  const mid = r.kind === 'building' ? [0, 1].map(k => pts.reduce((s, p) => s + p[k], 0) / pts.length) : pts[pts.length >> 1];
  if (mid.some(c => c < 5 || c > lifted.span - 5)) return;
  let top = 11; const built = solid[Math.round(mid[1] / mpp) * n + Math.round(mid[0] / mpp)];
  if (r.kind === 'bridge') {
    top = 8; const wide = r.rail ? 9 : 11;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(b[0] - a[0], b[1] - a[1]), at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], [x, z] = at(.5);
      add(group, new THREE.BoxGeometry(wide, .9, L + 1), stone, x, 4.6, z, ry);
      for (const s of [-1, 1]) add(group, new THREE.BoxGeometry(.5, 1.2, L + 1), dark, x + Math.cos(ry) * s * wide / 2, 5.6, z - Math.sin(ry) * s * wide / 2, ry);
      for (let k = 1, c = Math.max(2, Math.round(L / 16)); k < c; k++) { const [px, pz] = at(k / c); add(group, new THREE.BoxGeometry(wide, 4.2, 2), stone, px, 2.1, pz, ry); }
    }
  } else if (r.kind === 'building' && !built && pts.length > 3) {
    top = r.height || 9; const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const mesh = add(group, new THREE.ExtrudeGeometry(shape, { depth: top, bevelEnabled: false }), stock, 0, 0, 0); mesh.rotation.x = -Math.PI / 2;
  } else if (r.kind === 'church') {
    box(group, 6, 19, 6, stone, mid[0], 0, mid[1]); add(group, new THREE.ConeGeometry(4.2, 14, 4), roof, mid[0], 26, mid[1], Math.PI / 4); top = 20;
  } else if (r.kind === 'road') top = 3.5;
  if (!r.name) return;
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 200 }), x = c.getContext('2d'), when = r.from && r.to ? `${r.from} to ${r.to}` : r.to ? `gone by ${r.to}` : 'now gone';
  x.fillStyle = '#f4ecd6'; x.fillRect(0, 0, 1024, 200); x.strokeStyle = '#9b3022'; x.lineWidth = 8; x.strokeRect(8, 8, 1008, 184); x.textAlign = 'center';
  x.fillStyle = '#1f1a14'; x.font = 'bold 84px Georgia, serif'; x.fillText(r.name, 512, 100, 960); x.font = 'italic 52px Georgia, serif'; x.fillText(when, 512, 166, 960);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t })); s.scale.set(17, 3.3, 1); s.position.set(mid[0], top + 4, mid[1]); s.userData.own = true; group.add(s);
}
document.getElementById('raisebtn').onclick = () => { pick.value = 1; open(); };

// Metres from a position to the nearest point of a lost street
function streetDistance(area, street, pos) {
  const [ox, oz] = metres(area.at, pos), x = -ox, z = -oz;
  let best = Infinity;
  for (let i = 1; i < street.line.length; i++) {
    const p = street.line[i - 1], q = street.line[i], dx = q[0] - p[0], dz = q[1] - p[1];
    const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t));
  }
  return best;
}
const nearest = pos => PLACES.map(p => ({ ...p, name: p.name, d: p.far(pos) })).reduce((a, b) => b.d < a.d ? b : a);
const distance = d => d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`;

// Show what stood around the viewer's real position
function standHere() {
  visiting = false; info.textContent = 'Finding you…';
  display(true, true);
  const v = window.viewpoint();
  if (v.walking && v.known) onPosition({ coords: { longitude: v.at[0], latitude: v.at[1] } });
  navigator.geolocation?.getCurrentPosition(onPosition, () => { if (!visiting) info.textContent = 'Could not find your location. Pick a place above to visit it.'; }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
}

function onPosition({ coords }) {
  if (lifted && real) { // walking for real through the raised streets; raise the next stretch near the edge
    place([coords.longitude, coords.latitude]);
    if (Math.max(...metres(origin, lifted.corner).map(c => Math.abs(c - lifted.span / 2))) > lifted.span * .32) raiseHere(false);
    return;
  }
  if (visiting) return;
  sun.position.set(90, 110, 70);
  const pos = [coords.longitude, coords.latitude];
  place(pos);
  const near = nearest(pos);
  if (near.d > 400) info.textContent = `Nothing rebuilt here yet. The nearest is ${near.name}, ${distance(near.d)} away. Pick a place above to visit it.`;
  else if (near.photo) info.textContent = `Your photo “${near.name}” was placed ${distance(near.d)} from where you are`;
  else if (near.street) info.textContent = near.d < 9 ? `You are standing in ${near.name}, ${near.now}` : `${near.name}, ${near.now}, was ${distance(near.d)} from where you are`;
  else info.textContent = `${near.name} stood ${distance(near.d)} from where you are`;
  const taken = SPOTS.filter(s => !s.photo).map(s => ({ s, d: Math.hypot(...metres(s.at, pos)) })).sort((a, b) => a.d - b.d)[0];
  if (taken?.d < 60) info.textContent = info.textContent.replace(/\.?$/, '.') + ` An old photo was taken ${distance(taken.d)} away: “${taken.s.name}”. Pick it above.`;
}

// Device orientation to camera rotation (same maths as three's old DeviceOrientationControls)
const zee = new THREE.Vector3(0, 0, 1), euler = new THREE.Euler(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
function onOrient(e) {
  if (e.alpha === null || !e.absolute) return;
  sensors = true;
  const d = THREE.MathUtils.degToRad;
  euler.set(d(e.beta), d(e.alpha), -d(e.gamma), 'YXZ');
  camera.quaternion.setFromEuler(euler).multiply(q1).multiply(q0.setFromAxisAngle(zee, -d(screen.orientation?.angle || 0)));
}

let drag = null, watch = null;
function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }

// Opened from the button, start where the walker is, or at the lost place nearest the middle of the map
function lookUp() {
  const v = window.viewpoint();
  pick.value = v.walking ? 0 : nearest(v.at).view;
  open();
}

async function open() {
  root.hidden = false;
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, canvas: document.getElementById('scene') });
    renderer.shadowMap.enabled = true;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const c = renderer.domElement;
    c.onpointerdown = e => { drag = [e.clientX, e.clientY]; };
    c.onpointerup = c.onpointercancel = () => { drag = null; };
    c.onpointermove = e => {
      if (!drag || (sensors && !above)) return;
      yaw += (e.clientX - drag[0]) * .004; pitch = Math.max(-1.2, Math.min(1.2, pitch + (e.clientY - drag[1]) * .004));
      drag = [e.clientX, e.clientY];
    };
  }
  resize(); addEventListener('resize', resize);
  addEventListener('deviceorientationabsolute', onOrient);
  VIEWS[pick.value]();
  renderer.setAnimationLoop(() => { if (above) { camera.position.set(Math.sin(yaw) * 125, 135, Math.cos(yaw) * 125); camera.rotation.set(-.82, yaw, 0); } else if (!sensors) camera.rotation.set(pitch, yaw, 0); renderer.render(scene, camera); });
  watch = navigator.geolocation?.watchPosition(onPosition, () => {}, { enableHighAccuracy: true });
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    if (root.hidden) stream.getTracks().forEach(t => t.stop()); else video.srcObject = stream;
  } catch { info.textContent += ' Camera unavailable, showing a plain sky.'; }
}

function close() {
  album.cancel();
  root.hidden = true; sensors = false; endRaise();
  renderer.setAnimationLoop(null);
  stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null;
  navigator.geolocation?.clearWatch(watch);
  removeEventListener('deviceorientationabsolute', onOrient); removeEventListener('resize', resize);
}

// The view as a picture at the screen's full sharpness, over the camera or a plain sky
window.lookPicture = withCamera => {
  const usual = renderer.getPixelRatio(), gl = renderer.domElement, c = document.createElement('canvas'), x = c.getContext('2d');
  renderer.setPixelRatio(Math.min(devicePixelRatio, 3.5));
  renderer.render(scene, camera);
  const w = c.width = gl.width, h = c.height = gl.height;
  if (withCamera && video.srcObject && video.videoWidth) {
    const k = Math.max(w / video.videoWidth, h / video.videoHeight), vw = video.videoWidth * k, vh = video.videoHeight * k;
    x.drawImage(video, (w - vw) / 2, (h - vh) / 2, vw, vh);
  } else { // the same sky and ground as #look in style.css
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#9db4c4'); g.addColorStop(.6, '#d9d2bd'); g.addColorStop(.6, '#8a7b62'); g.addColorStop(1, '#8a7b62');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }
  x.drawImage(gl, 0, 0);
  renderer.setPixelRatio(usual); renderer.render(scene, camera);
  return c;
};

document.getElementById('lookbtn').onclick = lookUp;

document.getElementById('lookclose').onclick = close;
pick.onchange = () => VIEWS[pick.value]();
// Pins on the old map open the same views
window.addLostPins(SITES, name => { pick.value = [...pick.options].find(o => o.parentNode !== ownPhotos && o.text.startsWith(name)).value; open(); });
document.getElementById('here').onclick = () => { pick.value = 0; standHere(); };

