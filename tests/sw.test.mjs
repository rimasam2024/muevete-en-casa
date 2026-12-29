import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const text = (f) => readFileSync(new URL(f, root), 'utf8');

// Ejecuta sw.js con dobles de self, caches y fetch.
function worker({ keys = [], network } = {}) {
  const handlers = {};
  const stores = new Map(keys.map((k) => [k, new Map()]));
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      addAll: async (list) => { for (const u of list) store.set(u, 'copia ' + u); },
      put: async (req, res) => store.set(req.url, res),
      match: async (req) => store.get(req.url ?? req),
    };
  };
  const context = {
    self: { addEventListener: (n, f) => { handlers[n] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} }, location: { origin: 'https://x.test' } },
    caches: { open, keys: async () => [...stores.keys()], delete: async (k) => stores.delete(k) },
    fetch: network, URL, setTimeout, clearTimeout,
  };
  vm.runInNewContext(text('sw.js'), context);
  const emit = async (name, request) => {
    let out;
    handlers[name]({ request, waitUntil: (p) => { out = p; }, respondWith: (p) => { out = p; } });
    return out;
  };
  return { emit, stores };
}

const get = (url, mode = 'no-cors') => ({ url, method: 'GET', mode });
const reply = (ok, body) => ({ ok, body, clone() { return this; } });

test('guarda todo lo que la app necesita para abrir sin conexión', () => {
  const assets = vm.runInNewContext(text('sw.js').match(/const ASSETS = (\[[\s\S]*?\]);/)[1]);
  const needed = ['./', './index.html', './styles.css', './app.js', './plan.js', './exercises.js', './store.js', './sync.js', './viewer.js', './config.js', './supabase.js', './manifest.webmanifest',
    ...readdirSync(new URL('img/', root)).map((f) => './img/' + f)];
  for (const f of needed) assert.ok(assets.includes(f), 'falta ' + f);
  for (const f of assets) assert.ok(f === './' || existsSync(new URL(f, root)), 'sobra ' + f);
});

test('al actualizar solo borra sus propias cachés', async () => {
  const w = worker({ keys: ['mov-v0', 'comidas-v22', 'otra'] });
  await w.emit('activate');
  assert.deepEqual([...w.stores.keys()].sort(), ['comidas-v22', 'otra']);
});

test('con conexión usa la versión nueva; sin ella, la guardada', async () => {
  let online = true;
  const w = worker({ network: async () => { if (!online) throw new Error('sin red'); return reply(true, 'nueva'); } });
  assert.equal((await w.emit('fetch', get('https://x.test/app.js'))).body, 'nueva');
  online = false;
  assert.equal((await w.emit('fetch', get('https://x.test/app.js'))).body, 'nueva');
});

test('un error del servidor no pisa la copia buena', async () => {
  let ok = true;
  const w = worker({ network: async () => reply(ok, ok ? 'buena' : 'error') });
  await w.emit('fetch', get('https://x.test/app.js'));
  ok = false;
  assert.equal((await w.emit('fetch', get('https://x.test/app.js'))).body, 'buena');
});

test('no toca Supabase ni las escrituras', async () => {
  const w = worker();
  assert.equal(await w.emit('fetch', get('https://otro.test/rest/v1/sessions')), undefined);
  assert.equal(await w.emit('fetch', { url: 'https://x.test/a', method: 'POST' }), undefined);
});
