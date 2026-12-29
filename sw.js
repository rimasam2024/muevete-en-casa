// Primero la red (para recibir arreglos); si falla o tarda, la copia guardada.
// Solo borra cachés con su prefijo: en el mismo dominio puede haber otras apps.
const PREFIX = 'mov-';
const CACHE = PREFIX + 'v1';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './plan.js', './exercises.js', './store.js', './sync.js', './viewer.js', './config.js', './supabase.js', './manifest.webmanifest',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
  './img/abrir-rodillas-1.svg', './img/abrir-rodillas-2.svg', './img/apretar-cojin-1.svg', './img/apretar-cojin-2.svg', './img/escalon-1.svg', './img/escalon-2.svg',
  './img/extension-rodilla-1.svg', './img/extension-rodilla-2.svg', './img/marcha-sentada-1.svg', './img/marcha-sentada-2.svg', './img/puente-1.svg', './img/puente-2.svg',
  './img/puente-banda-1.svg', './img/puente-banda-2.svg', './img/puente-marcha-1.svg', './img/puente-marcha-2.svg', './img/puntas-sentada-1.svg', './img/puntas-sentada-2.svg',
  './img/sentadilla-pared-1.svg', './img/sentadilla-pared-2.svg', './img/sentarse-1.svg', './img/sentarse-2.svg', './img/talones-pie-1.svg', './img/talones-pie-2.svg',
  './img/talones-sentada-1.svg', './img/talones-sentada-2.svg'];
const WAIT = 4000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function respond(request) {
  const cache = await caches.open(CACHE);
  const network = fetch(request, { cache: 'no-cache' }).then(async (r) => {
    if (!r.ok) throw new Error('respuesta ' + r.status);
    await cache.put(request, r.clone());
    return r;
  });
  network.catch(() => {});
  let timer;
  const slow = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('lenta')), WAIT); });
  try {
    return await Promise.race([network, slow]);
  } catch {
    const saved = await cache.match(request) ?? (request.mode === 'navigate' ? await cache.match('./index.html') : undefined);
    return saved ?? network;
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(respond(e.request));
});
