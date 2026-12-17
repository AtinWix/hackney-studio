// Old photographs stood upright in the 3D view, in line with the buildings they show.
// Photos are chosen by the user and kept only on this device (IndexedDB).
// Each one: { id, name, blob, at: [lng, lat] of the viewpoint, yaw, dist, width, up, turn, fade, item? }
// item: the archive picture it is a copy of, when added from one of the spots in spots.js
const $ = id => document.getElementById(id);
const SLIDERS = ['dist', 'width', 'up', 'turn', 'fade'];

const db = new Promise((done, fail) => {
  const r = indexedDB.open('underfoot', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
  r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error);
});
const store = async (mode, act) => {
  const tx = (await db).transaction('photos', mode), request = act(tx.objectStore('photos'));
  return new Promise((done, fail) => { tx.oncomplete = () => done(request.result); tx.onerror = tx.onabort = () => fail(tx.error); });
};

// ctx: scene, metres, offset, origin(), heading(), visit(photo), changed(photo, 'add' | 'remove' | 'rename'), say(text)
export default function photos(THREE, ctx) {
  const all = [];
  let editing = null, before = null, nearest = null, spot = null;

  function stand(p) {
    const [x, z] = ctx.metres(p.at, ctx.origin());
    const h = p.width / p.aspect;
    p.mesh.scale.set(p.width, h, 1);
    p.mesh.position.set(x - Math.sin(p.yaw) * p.dist, p.up + h / 2, z - Math.cos(p.yaw) * p.dist);
    p.mesh.rotation.y = p.yaw + p.turn * Math.PI / 180;
    p.mesh.material.opacity = 1 - p.fade / 100;
    p.mesh.visible = p === (editing || nearest);
  }
  // Only the photo taken closest to the viewer is shown, so they never pile up
  function move(chosen) {
    const far = p => Math.hypot(...ctx.metres(p.at, ctx.origin()));
    nearest = chosen || all.filter(p => far(p) < 40).sort((a, b) => far(a) - far(b))[0] || null;
    all.forEach(stand);
  }

  async function load(p) {
    const image = await createImageBitmap(p.blob, { imageOrientation: 'flipY' });
    p.aspect = image.width / image.height;
    const texture = new THREE.Texture(image); texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace; texture.needsUpdate = true;
    // Drawn over the models, so a photo is never hidden inside a rebuilt building
    p.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, side: THREE.DoubleSide }));
    p.mesh.renderOrder = 10; ctx.scene.add(p.mesh); all.push(p);
    if (ctx.origin()) move(); else p.mesh.visible = false;
  }

  async function shrink(file) {
    const image = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(image.width, image.height)), c = document.createElement('canvas');
    c.width = Math.round(image.width * k); c.height = Math.round(image.height * k);
    c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
    return new Promise(done => c.toBlob(done, 'image/jpeg', .88));
  }

  function edit(p, isNew) {
    editing = p; before = isNew ? null : Object.fromEntries([...SLIDERS, 'name', 'at', 'yaw'].map(k => [k, p[k]]));
    $('photoname').value = p.name; SLIDERS.forEach(k => { $('photo-' + k).value = p[k]; });
    $('photobar').hidden = false; $('lookinfo').hidden = true; $('adjust').hidden = true; all.forEach(stand);
  }
  function finish() { editing = null; $('photobar').hidden = true; $('lookinfo').hidden = false; }
  function discard(p) { ctx.scene.remove(p.mesh); p.mesh.material.map.dispose(); p.mesh.material.dispose(); all.splice(all.indexOf(p), 1); if (nearest === p) nearest = null; }
  function cancel() {
    if (!editing) return;
    const p = editing; finish();
    if (before) Object.assign(p, before); else discard(p);
    all.forEach(stand);
  }
  const record = p => Object.fromEntries(['id', 'item', 'name', 'blob', 'at', 'yaw', ...SLIDERS].map(k => [k, p[k]]));

  SLIDERS.forEach(k => { $('photo-' + k).oninput = e => { editing[k] = +e.target.value; stand(editing); }; });
  $('addphoto').onclick = () => { cancel(); spot = null; $('photofile').click(); };
  $('photofile').onchange = async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    if (spot) return fill(spot, file);
    try {
      const p = { id: Date.now(), name: 'Old photo', blob: await shrink(file), at: ctx.origin(), yaw: ctx.heading(), dist: 25, width: 14, up: 0, turn: 0, fade: 15 };
      await load(p); edit(p, true);
    } catch { ctx.say('That picture could not be opened.'); }
  };
  // A picture fetched for a known spot goes straight to its place: level with the eye, as wide as the lens saw
  async function fill(s, file) {
    try {
      const p = { id: Date.now(), item: s.item, name: s.name, blob: await shrink(file), at: s.at, yaw: s.yaw, dist: 14, up: 0, turn: 0, fade: 0 };
      p.width = +(28 * Math.tan(s.spread * Math.PI / 360)).toFixed(1);
      await load(p);
      p.up = +(1.7 - .28 * p.width / p.aspect).toFixed(1);
      await store('readwrite', o => o.put(record(p)));
      ctx.changed(p, 'add');
    } catch { ctx.say('That picture could not be added.'); }
  }
  $('photofront').onclick = () => { editing.at = ctx.origin(); editing.yaw = ctx.heading(); stand(editing); };
  $('photocancel').onclick = cancel;
  $('photosave').onclick = async () => {
    const p = editing, isNew = !before;
    p.name = $('photoname').value.trim() || 'Old photo';
    try { await store('readwrite', s => s.put(record(p))); } catch { return void ($('photosave').textContent = 'No room to save'); }
    finish(); ctx.changed(p, isNew ? 'add' : 'rename'); ctx.say(`Saved “${p.name}” on this device.`);
  };
  // Deleting takes two taps
  let sure = 0;
  $('photodelete').onclick = async () => {
    if (!before) return cancel();
    if (Date.now() - sure > 4000) { sure = Date.now(); $('photodelete').textContent = 'Tap again to delete'; setTimeout(() => { $('photodelete').textContent = 'Delete'; }, 4000); return; }
    const p = editing; sure = 0; $('photodelete').textContent = 'Delete';
    await store('readwrite', s => s.delete(p.id)); finish(); discard(p); ctx.changed(p, 'remove'); ctx.say(`Deleted “${p.name}”.`);
  };

  (async () => {
    for (const p of await store('readonly', s => s.getAll())) try { await load(p); ctx.changed(p, 'add'); } catch {}
  })().catch(() => {});

  return { edit, cancel, move, choose: s => { cancel(); spot = s; $('photofile').click(); } };
}
