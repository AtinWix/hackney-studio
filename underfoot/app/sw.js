// Keeps the app itself on the phone; map tiles still need a connection.
const V = 'underfoot-8';
const FILES = ['./', 'index.html', 'style.css', 'maplibre-gl.css', 'maplibre-gl.js', 'three.module.js', 'app.js', 'mymaps.js', 'stories.js', 'ios.js',
  'lost.js', 'lostdata.js', 'spots.js', 'cinemas.js', 'photos.js', 'raise.js', 'streets.js', 'wallpaper.js', 'icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x !== 'underfoot-shared').map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (new URL(e.request.url).origin !== location.origin) return;
  if (e.request.method === 'POST') { // a map shared from WhatsApp into the installed app
    if (new URL(e.request.url).pathname.endsWith('/share')) e.respondWith((async () => {
      const file = (await e.request.formData()).get('map');
      if (file) await (await caches.open('underfoot-shared')).put('map', new Response(file));
      return Response.redirect('./?shared=1', 303);
    })());
    return;
  }
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
