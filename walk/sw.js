const V='walk-v5',SHELL=['./','wick/','manifest.json','wick/manifest.json','icon-192.png','https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css','https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V&&x!=='walk-tiles').map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET')return;
 if(u.hostname.endsWith('tile.openstreetmap.org')){
  e.respondWith(caches.open('walk-tiles').then(async c=>{const hit=await c.match(e.request);const net=fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r}).catch(()=>hit);return hit||net}));return}
 if(u.origin===location.origin&&e.request.mode==='navigate'){
  const key=u.pathname.endsWith('/')?u.pathname:u.pathname.replace(/index\.html$/,'');
  e.respondWith(fetch(e.request).then(r=>{const c2=r.clone();caches.open(V).then(c=>c.put(key,c2));return r}).catch(()=>caches.match(key,{ignoreSearch:true}).then(h=>h||caches.match('./'))));return}
 e.respondWith(caches.match(e.request).then(h=>h||fetch(e.request).then(r=>{if(r.ok&&(u.origin===location.origin||u.hostname.includes('fonts')))caches.open(V).then(c=>c.put(e.request,r.clone()));return r})));
});
