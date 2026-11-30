// Modo sin conexión de la Hoja de Partido.
// Con internet: la app se abre siempre con la última versión publicada.
// Sin cobertura (o si la red tarda más de 3 s): se abre con la copia guardada en el iPad.
const CACHE = 'hoja-mcf-v2';
const FILES = ['./', './index.html', './manifest.webmanifest', './icono-180.png', './icono-192.png', './icono-512.png'];
const WAIT_MS = 3000;

self.addEventListener('install', e => {
  // cache:'reload' para no guardar copias viejas de la caché del navegador
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// pide el archivo al servidor (preguntando siempre si hay versión nueva) y lo guarda
function fromNet(cache, url, key){
  return fetch(new Request(url, {cache: 'no-cache'})).then(res => {
    if (res && res.ok) cache.put(key, res.clone());
    return res;
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  // la página: primero la red; si no hay red o tarda, la copia guardada
  if (req.mode === 'navigate'){
    e.respondWith(caches.open(CACHE).then(async cache => {
      const cached = await cache.match('./index.html');
      const net = fromNet(cache, req.url, './index.html');
      e.waitUntil(net.catch(() => {}));
      if (!cached) return net;
      const slow = new Promise(r => setTimeout(() => r(null), WAIT_MS));
      const res = await Promise.race([net.catch(() => null), slow]);
      return (res && res.ok) ? res : cached;
    }));
    return;
  }

  // iconos y manifest: la copia guardada al momento y se actualiza por detrás
  e.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(req, {ignoreSearch: true});
    const net = fromNet(cache, req.url, req);
    if (cached){ e.waitUntil(net.catch(() => {})); return cached; }
    return net.catch(() => cached);
  }));
});
