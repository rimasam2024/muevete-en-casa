// Sube lo pendiente y baja lo que sea más reciente. Lanza si algo falla: se reintenta luego.
import * as store from './store.js';

const iso = (t) => (t == null ? null : new Date(t).toISOString());
const ms = (s) => (s == null ? null : Date.parse(s));

export const toRow = (s, uid) => ({
  id: s.id,
  user_id: uid,
  started_at: iso(s.startedAt),
  finished_at: iso(s.finishedAt),
  pain_before: s.painBefore,
  pain_after: s.painAfter,
  pain_next: s.painNext,
  effort: s.effort,
  items: s.items,
  blocked: !!s.blocked,
  voided: !!s.voided,
  updated_at: iso(s.updatedAt),
});

export const fromRow = (r) => ({
  id: r.id,
  startedAt: ms(r.started_at),
  finishedAt: ms(r.finished_at),
  painBefore: r.pain_before,
  painAfter: r.pain_after,
  painNext: r.pain_next,
  effort: r.effort,
  items: r.items,
  blocked: r.blocked,
  voided: r.voided,
  updatedAt: ms(r.updated_at),
});

// Qué hacer según lo que devuelva getSession(). Un fallo de red o del servidor no es
// motivo para pedir la contraseña: se reintenta más tarde.
export function authState({ data, error }, uid) {
  if (error) {
    const temporary = error.name === 'AuthRetryableFetchError' || !error.status || error.status >= 500 || error.status === 429;
    return temporary ? 'retry' : 'login';
  }
  return data.session?.user.id === uid ? 'ok' : 'login';
}

async function ok(request) {
  const { data, error } = await request;
  if (error) throw new Error(error.message);
  return data;
}

export async function sync(client, uid) {
  // El perfil va primero: ahí viaja la pausa de compartir.
  if (store.profilePending()) {
    const { sharing = false, updatedAt, ...data } = store.getProfile();
    await ok(client.from('profiles').upsert({ id: uid, data, sharing, updated_at: iso(updatedAt) }));
    store.markSynced('profile', updatedAt);
  }
  const pending = store.pendingSessions();
  if (pending.length) {
    await ok(client.from('sessions').upsert(pending.map((s) => toRow(s, uid))));
    for (const s of pending) store.markSynced(s.id, s.updatedAt);
  }

  const [profile] = await ok(client.from('profiles').select('*').eq('id', uid));
  const local = store.getProfile();
  if (profile && (!local || ms(profile.updated_at) > local.updatedAt)) {
    store.putRemoteProfile({ ...profile.data, sharing: profile.sharing, updatedAt: ms(profile.updated_at) });
  }
  const mine = new Map(store.getSessions().map((s) => [s.id, s]));
  for (const row of await ok(client.from('sessions').select('*').eq('user_id', uid))) {
    const s = fromRow(row);
    const known = mine.get(s.id);
    if (!known || s.updatedAt > known.updatedAt) store.putRemoteSession(s);
  }
}
