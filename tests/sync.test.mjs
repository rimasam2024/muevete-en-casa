import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => mem.get(k) ?? null,
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
const store = await import('../store.js');
const { sync, toRow, fromRow, authState } = await import('../sync.js');

const UID = 'u1';
const session = (id, extra = {}) => ({
  id, startedAt: 1000000, finishedAt: null, painBefore: 3, painAfter: null, painNext: null,
  effort: null, items: [], blocked: false, voided: false, ...extra,
});

// Doble mínimo de Supabase: tablas en memoria con upsert por id.
function fakeClient({ offline = false, onUpsert } = {}) {
  const db = { sessions: new Map(), profiles: new Map() };
  const client = {
    db,
    offline,
    from: (table) => ({
      async upsert(rows) {
        if (client.offline) return { error: { message: 'sin conexión' } };
        onUpsert?.(table);
        for (const r of [].concat(rows)) db[table].set(r.id, structuredClone(r));
        return { error: null };
      },
      select: () => ({
        eq: async (col, val) => client.offline
          ? { data: null, error: { message: 'sin conexión' } }
          : { data: [...db[table].values()].filter((r) => r[col] === val), error: null },
      }),
    }),
  };
  return client;
}

const reset = () => { mem.clear(); store.setUser({ id: UID }); };

test('una sesión va y vuelve sin perder nada', () => {
  const s = session('a', { finishedAt: 2000000, painAfter: 2, painNext: 0, effort: 'facil', items: [{ id: 'puente', status: 'hecho', setsDone: 2 }], updatedAt: 3000000 });
  assert.deepEqual(fromRow(toRow(s, UID)), s);
});

test('sin conexión queda pendiente; al volver se sube una sola vez', async () => {
  reset();
  const client = fakeClient({ offline: true });
  store.saveSession(session('a'));
  await assert.rejects(sync(client, UID));
  assert.equal(store.pendingSessions().length, 1);
  client.offline = false;
  await sync(client, UID);
  await sync(client, UID);
  assert.equal(client.db.sessions.size, 1);
  assert.equal(client.db.sessions.get('a').user_id, UID);
  assert.equal(store.pendingSessions().length, 0);
});

test('un cambio mientras sube sigue pendiente', async () => {
  reset();
  let once = true;
  const client = fakeClient({ onUpsert: () => { if (once) { once = false; store.saveSession(session('a', { painAfter: 5 })); } } });
  store.saveSession(session('a'));
  await sync(client, UID);
  assert.equal(store.getSessions()[0].painAfter, 5);
  assert.equal(store.pendingSessions().length, 1);
  await sync(client, UID);
  assert.equal(client.db.sessions.get('a').pain_after, 5);
});

test('en un teléfono vacío recupera perfil e historial', async () => {
  reset();
  const client = fakeClient();
  store.saveProfile({ usualPain: 3, sharing: true });
  store.saveSession(session('a'));
  await sync(client, UID);
  mem.clear();
  store.setUser({ id: UID });
  await sync(client, UID);
  assert.equal(store.getProfile().usualPain, 3);
  assert.equal(store.getProfile().sharing, true);
  assert.equal(store.getSessions().length, 1);
  assert.equal(store.pendingSessions().length, 0);
  assert.equal(store.profilePending(), false);
});

test('gana lo más reciente', async () => {
  reset();
  const client = fakeClient();
  store.saveSession(session('a'));
  await sync(client, UID);
  const row = client.db.sessions.get('a');
  client.db.sessions.set('a', { ...row, pain_next: 7, updated_at: new Date(Date.now() + 60000).toISOString() });
  await sync(client, UID);
  assert.equal(store.getSessions()[0].painNext, 7);
});

test('pausar el compartir se sube aunque fallen las sesiones', async () => {
  reset();
  const client = fakeClient();
  const from = client.from;
  client.from = (t) => (t === 'sessions' ? { ...from(t), upsert: async () => ({ error: { message: 'fallo' } }) } : from(t));
  store.saveProfile({ usualPain: 3, sharing: false });
  store.saveSession(session('a'));
  await assert.rejects(sync(client, UID));
  assert.equal(client.db.profiles.get(UID).sharing, false);
});

test('con otra cuenta no se mezclan los datos', () => {
  reset();
  store.saveSession(session('a'));
  store.saveProfile({ usualPain: 3 });
  store.setUser({ id: 'otra' });
  assert.equal(store.getSessions().length, 0);
  assert.equal(store.getProfile(), null);
});

test('solo pide entrar cuando de verdad no hay sesión', () => {
  const none = { session: null };
  assert.equal(authState({ data: none, error: { name: 'AuthRetryableFetchError', status: 0 } }, UID), 'retry');
  assert.equal(authState({ data: none, error: { name: 'AuthApiError', status: 503 } }, UID), 'retry');
  assert.equal(authState({ data: none, error: { name: 'AuthApiError', status: 429 } }, UID), 'retry');
  assert.equal(authState({ data: none, error: { name: 'AuthApiError', status: 400 } }, UID), 'login');
  assert.equal(authState({ data: none, error: null }, UID), 'login');
  assert.equal(authState({ data: { session: { user: { id: UID } } }, error: null }, UID), 'ok');
});
