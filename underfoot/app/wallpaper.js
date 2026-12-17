// Wallpaper mode: clear everything off the screen but the picture, let the user frame it, and save that.
// The picture is drawn afresh from the map or the 3D view, so it holds no buttons, pins or metadata.
const bar = $('wallbar'), style = $('wallstyle'), save = $('wallsave'), use = $('walluse'), note = $('wallnote');
const body = document.body.classList;
const native = window.Capacitor?.isNativePlatform?.();
let inLook = false, plain = false, saved = null;

const HINT = { map: 'Move and zoom the map until you like it', look: 'Point at what you want in the picture' };
function restyle() {
  body.toggle('plain', plain);
  style.textContent = inLook ? (plain ? 'Show camera' : 'Hide camera') : (plain ? 'Dark edges' : 'No dark edges');
}
function start(look) {
  inLook = look; plain = false; saved = null;
  body.add('framing'); bar.hidden = false; use.hidden = true; note.textContent = HINT[look ? 'look' : 'map'];
  restyle();
  if (!look) { map.stop(); setToday(0); map.setLayoutProperty('lost', 'visibility', 'none'); }
}
function finish() {
  body.remove('framing', 'plain'); bar.hidden = true;
  if (inLook) return;
  setToday($('fade').value / 100);
  map.setLayoutProperty('lost', 'visibility', $('map').classList.contains('nopins') ? 'none' : 'visible');
  follow();
}

async function mapPicture() {
  // Wait for sharp tiles, but not for ever: some maps have gaps
  if (!map.areTilesLoaded()) await Promise.race([map.once('idle'), new Promise(r => setTimeout(r, 12000))]);
  const c = document.createElement('canvas'), x = c.getContext('2d');
  await new Promise(done => {
    map.once('render', () => { const m = map.getCanvas(); c.width = m.width; c.height = m.height; x.drawImage(m, 0, 0); done(); });
    map.triggerRepaint();
  });
  if (!plain) { // the same dark edges as body::after in style.css, cast by a frame drawn out of sight
    const s = c.width / innerWidth, far = c.width * 3, pad = 400 * s, rim = 30 * s;
    x.shadowColor = 'rgba(43,33,24,.55)'; x.shadowBlur = 90 * s; x.shadowOffsetX = far;
    x.beginPath(); x.rect(-far - pad, -pad, c.width + 2 * pad, c.height + 2 * pad);
    x.rect(-far + rim, rim, c.width - 2 * rim, c.height - 2 * rim); x.fill('evenodd');
  }
  return c;
}

save.onclick = async () => {
  save.disabled = true; note.textContent = 'Making your picture…';
  try {
    const c = inLook ? window.lookPicture(!plain) : await mapPicture();
    const name = `Underfoot ${Date.now()}.jpg`, url = c.toDataURL('image/jpeg', .95);
    if (native) {
      saved = (await Capacitor.nativePromise('Pictures', 'save', { name, data: url.split(',')[1] })).uri;
      use.hidden = false; note.textContent = 'Saved to your photos, in the Underfoot album';
    } else {
      const file = new File([await (await fetch(url)).blob()], name, { type: 'image/jpeg' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); note.textContent = 'Choose “Save Image” to put it in Photos'; }
        catch (e) { if (e?.name !== 'AbortError') throw e; note.textContent = ''; }
      } else {
        Object.assign(document.createElement('a'), { href: url, download: name }).click();
        note.textContent = 'Picture downloaded';
      }
    }
  } catch (e) { note.textContent = `The picture could not be saved. ${e?.message || ''}`; }
  save.disabled = false;
};
use.onclick = () => Capacitor.nativePromise('Pictures', 'use', { uri: saved }).catch(() => { note.textContent = 'Open the picture in your photos app to set it as wallpaper'; });
style.onclick = () => { plain = !plain; restyle(); };
$('wallclose').onclick = finish;
$('wallmap').onclick = () => start(false);
$('walllook').onclick = () => start(true);
