// iPhone/iPad support: Safari has no 'deviceorientationabsolute' and needs permission for the compass.
(() => {
  const iOS = typeof DeviceOrientationEvent !== 'undefined' &&
    (typeof DeviceOrientationEvent.requestPermission === 'function' || /iP(hone|ad|od)/.test(navigator.userAgent));
  if (!iOS || 'ondeviceorientationabsolute' in window) return;

  // Turn Safari's compass readings into the 'absolute' events the app listens for
  const wrapped = new Map(), add = window.addEventListener, remove = window.removeEventListener;
  window.addEventListener = function (type, fn, opts) {
    if (type !== 'deviceorientationabsolute') return add.call(this, type, fn, opts);
    const w = e => {
      if (e.webkitCompassHeading == null || e.beta == null) return;
      fn({ alpha: (360 - e.webkitCompassHeading) % 360, beta: e.beta, gamma: e.gamma,
           absolute: true, webkitCompassHeading: e.webkitCompassHeading });
    };
    wrapped.set(fn, w); add.call(this, 'deviceorientation', w, opts);
  };
  window.removeEventListener = function (type, fn, opts) {
    if (type !== 'deviceorientationabsolute') return remove.call(this, type, fn, opts);
    const w = wrapped.get(fn); if (w) { remove.call(this, 'deviceorientation', w, opts); wrapped.delete(fn); }
  };

  // Ask for compass access on the first tap of Walk or Look up
  let asked = false;
  document.addEventListener('click', e => {
    if (asked || !e.target.closest?.('#walk, #lookbtn, #raisebtn')) return;
    asked = true;
    DeviceOrientationEvent.requestPermission?.().catch(() => {});
  }, true);
})();

if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
