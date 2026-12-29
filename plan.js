// Reglas de la app (criterio prudente propio, no clínico). Funciones puras.
import { EXERCISES, byId } from './exercises.js';

export const MAX_BONUS = 3;
const DAY = 86400000;
const PLACES = ['silla', 'pie', 'suelo'];
const SESSION_SIZE = 5;

export const SEVERE_PAIN = 8;

export function decideDay(profile, pain, flags) {
  if (flags.length || pain >= SEVERE_PAIN) return 'consultar';
  return pain >= profile.usualPain + 2 ? 'silla' : 'normal';
}

// Dos semanas seguidas con el hombro peor de lo habitual.
export function needsConsult(profile, history, now) {
  const sorted = history.filter((s) => !s.voided).sort((a, b) => a.startedAt - b.startedAt);
  const last = sorted.at(-1);
  if (!last || now - last.startedAt > 14 * DAY) return false;
  let first = null;
  for (let i = sorted.length - 1; i >= 0 && sorted[i].painBefore >= profile.usualPain + 2; i--) first = sorted[i];
  return !!first && now - first.startedAt >= 14 * DAY;
}

function allowed(profile, mode) {
  return EXERCISES.filter((e) =>
    (mode !== 'silla' || e.place === 'silla') &&
    (profile.floor || e.place !== 'suelo') &&
    (profile.band || !e.band) &&
    (profile.step || !e.step) &&
    !(e.hand && profile.shoulder === 'los dos') &&
    !e.avoid.some((c) => profile[c]));
}

const appearances = (id, history) =>
  [...history]
    .sort((a, b) => a.startedAt - b.startedAt)
    .flatMap((s) => (s.items || []).filter((i) => i.id === id && i.status === 'hecho').map((i) => ({ s, bonus: i.bonus || 0 })));

const skippedLast = (id, history) =>
  [...history]
    .sort((a, b) => a.startedAt - b.startedAt)
    .flatMap((s) => (s.items || []).filter((i) => i.id === id))
    .at(-1)?.status === 'saltado';

const noWorse = (s) => s.painAfter != null && s.painAfter <= s.painBefore && (s.painNext == null || s.painNext <= s.painBefore);

export function dose(exercise, profile, history) {
  const seen = appearances(exercise.id, history);
  const last = seen.at(-1);
  let bonus = last ? last.bonus : 0;
  if (last?.s.effort === 'duro') bonus--;
  // Si la última vez molestó, no se sube.
  else if (!skippedLast(exercise.id, history)) {
    const three = seen.slice(-3);
    if (three.length === 3 && three.every((a) => a.bonus === bonus && a.s.effort === 'facil' && noWorse(a.s))) bonus++;
  }
  return withBonus(exercise, profile, Math.max(0, Math.min(MAX_BONUS, bonus)));
}

function withBonus(e, profile, bonus) {
  const level = profile.level === 'medio' ? e.inc : 0;
  return { id: e.id, sets: e.sets, unit: e.unit, amount: e.base + level + bonus * e.inc, bonus };
}

const rotate = (list, n) => list.map((_, i) => list[(i + n) % list.length]);
const lastBonus = (id, history) => appearances(id, history).at(-1)?.bonus ?? 0;

export function buildSession(profile, history, mode) {
  const n = history.filter((s) => !s.blocked).length;
  const pool = allowed(profile, mode);
  const groups = PLACES.map((p) => rotate(pool.filter((e) => e.place === p), n));
  const picked = [];
  for (let i = 0; picked.length < SESSION_SIZE && groups.some((g) => i < g.length); i++) {
    for (const g of groups) if (g[i] && picked.length < SESSION_SIZE) picked.push(g[i]);
  }
  picked.sort((a, b) => PLACES.indexOf(a.place) - PLACES.indexOf(b.place));
  // Como mucho un ejercicio sube en cada sesión.
  let raised = false;
  return picked.map((e) => {
    const d = dose(e, profile, history);
    const prev = lastBonus(e.id, history);
    if (d.bonus <= prev) return d;
    if (raised) return withBonus(e, profile, prev);
    raised = true;
    return d;
  });
}

// Sustituto para «Me molesta»: primero los de silla, sin subir de nivel.
export function swapFor(profile, history, mode, usedIds) {
  const pool = allowed(profile, mode)
    .filter((e) => !usedIds.includes(e.id))
    .sort((a, b) => PLACES.indexOf(a.place) - PLACES.indexOf(b.place));
  return pool.length ? withBonus(pool[0], profile, Math.min(lastBonus(pool[0].id, history), dose(byId(pool[0].id), profile, history).bonus)) : null;
}

const dayStart = (t) => new Date(t).setHours(0, 0, 0, 0);

export function pendingFollowUp(history, now) {
  // Se pregunta también si paró por dolor antes de completar nada.
  const last = history.filter((s) => !s.blocked && !s.voided && (counts(s) || s.finishedAt)).sort((a, b) => a.startedAt - b.startedAt).at(-1);
  if (!last || last.painNext != null) return null;
  const days = Math.round((dayStart(now) - dayStart(last.startedAt)) / DAY);
  return days >= 1 && days <= 7 ? last : null;
}

// Con una sola serie hecha ya cuenta como ejercicio y como entreno.
export const doneItems = (s) => (s.items || []).filter((i) => i.status === 'hecho' || i.setsDone > 0);
export const counts = (s) => !s.blocked && doneItems(s).length > 0;

export function weekDays(history, now) {
  const today = new Date(dayStart(now));
  const offset = (today.getDay() + 6) % 7;
  const trained = new Set(history.filter(counts).map((s) => dayStart(s.startedAt)));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - offset + i);
    return { date: d.getTime(), trained: trained.has(d.getTime()), today: i === offset };
  });
}

export const blockedToday = (history, now) => history.find((s) => s.blocked && dayStart(s.startedAt) === dayStart(now)) ?? null;

// Unos 4 s por repetición, 30 s de descanso y 30 s para leer cada ejercicio.
export function estimateMinutes(queue) {
  const seconds = queue.reduce((t, q) => t + q.sets * (q.unit === 's' ? q.amount + 5 : q.amount * 4) + (q.sets - 1) * 30 + 30, 0);
  return Math.max(1, Math.round(seconds / 60));
}

export function prevStep(queue, i, set) {
  if (set > 1) return { i, set: set - 1 };
  return i > 0 ? { i: i - 1, set: queue[i - 1].sets } : null;
}

// Apunta un ejercicio. Lo ya hecho no se pierde al volver atrás; «Me molesta» lo marca como saltado.
export function markItem(items, q, setsDone, hurt = false) {
  const prev = items.find((i) => i.id === q.id);
  const done = Math.max(prev?.setsDone ?? 0, setsDone);
  const hurtBefore = prev?.status === 'saltado' && done === prev.setsDone;
  const status = hurt || hurtBefore || !done ? 'saltado' : done >= q.sets ? 'hecho' : 'parcial';
  const item = { id: q.id, status, setsDone: done, sets: q.sets, amount: q.amount, unit: q.unit, bonus: q.bonus };
  return prev ? items.map((i) => (i === prev ? item : i)) : [...items, item];
}
