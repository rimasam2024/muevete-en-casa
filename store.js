// Guardado en el teléfono. Todo se escribe aquí primero; sync.js lo sube cuando puede.
const P = 'mov-profile';
const S = 'mov-sessions';
const U = 'mov-user';
const Y = 'mov-synced'; // updatedAt que ya está en la nube, por id ('profile' para el perfil)

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
// Siempre crece, aunque haya dos cambios en el mismo milisegundo.
const stamp = (previous) => Math.max(Date.now(), (previous || 0) + 1);

export const getUser = () => read(U, null);
export function setUser(user) {
  const previous = getUser();
  if (previous && previous.id !== user.id) for (const k of [P, S, Y]) localStorage.removeItem(k);
  write(U, user);
}
export const forgetUser = () => { for (const k of [P, S, Y, U]) localStorage.removeItem(k); };

export const getProfile = () => read(P, null);
export const saveProfile = (p) => write(P, { ...p, updatedAt: stamp(getProfile()?.updatedAt) });
export const getSessions = () => read(S, []);

const put = (session) => write(S, [...getSessions().filter((s) => s.id !== session.id), session]);
export function saveSession(session) {
  const previous = getSessions().find((s) => s.id === session.id);
  put({ ...session, updatedAt: stamp(previous?.updatedAt) });
}

export const markSynced = (key, updatedAt) => write(Y, { ...read(Y, {}), [key]: updatedAt });
export const putRemoteSession = (s) => { put(s); markSynced(s.id, s.updatedAt); };
export const putRemoteProfile = (p) => { write(P, p); markSynced('profile', p.updatedAt); };

export const pendingSessions = () => {
  const synced = read(Y, {});
  return getSessions().filter((s) => synced[s.id] !== s.updatedAt);
};
export const profilePending = () => {
  const p = getProfile();
  return !!p && read(Y, {}).profile !== p.updatedAt;
};

export const newId = () => crypto.randomUUID?.() ??
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
