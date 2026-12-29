import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, describe, load } from '../viewer.js';

const DAY = 86400000;
const NOW = new Date(2026, 11, 30, 18).getTime(); // miércoles
const item = { id: 'puente', status: 'hecho', setsDone: 2 };
const session = (ago, extra = {}) => ({
  id: 's' + ago, startedAt: NOW - ago * DAY, finishedAt: NOW - ago * DAY + 600000,
  painBefore: 3, painAfter: 2, painNext: 4, effort: 'bien', items: [item], blocked: false, voided: false, ...extra,
});

test('cuatro semanas de lunes a domingo, con la actual al final', () => {
  const { weeks } = summarize([session(0), session(1, { id: 'x' }), session(21), session(40)], NOW);
  assert.equal(weeks.length, 4);
  assert.ok(weeks.every((w) => w.days.length === 7 && new Date(w.days[0].date).getDay() === 1));
  assert.equal(weeks[3].count, 2);
  assert.equal(weeks[0].count, 1); // hace 21 días; el de hace 40 queda fuera
  assert.deepEqual(weeks[3].days.map((d) => d.state), ['', 'trained', 'trained', '', '', '', '']);
  assert.deepEqual(weeks[3].days.map((d) => d.future), [false, false, false, true, true, true, true]);
});

test('marca los días de consulta y no cuenta lo anulado', () => {
  const { weeks, list, trend } = summarize([session(0, { blocked: true, items: [] }), session(1, { voided: true })], NOW);
  assert.equal(weeks[3].days[2].state, 'blocked');
  assert.equal(weeks[3].days[1].state, '');
  assert.equal(weeks[3].count, 0);
  assert.equal(list.length, 1);
  assert.equal(trend.length, 1);
});

test('la lista va de lo más nuevo a lo más antiguo y la gráfica al revés', () => {
  const { list, trend } = summarize([session(2), session(0), session(5)], NOW);
  assert.deepEqual(list.map((s) => s.id), ['s0', 's2', 's5']);
  assert.deepEqual(trend.map((s) => s.id), ['s5', 's2', 's0']);
});

test('describe una sesión completa', () => {
  const d = describe(session(0, { items: [item, { id: 'sentarse', status: 'saltado', setsDone: 0 }] }));
  assert.equal(d.duration, '10 min');
  assert.deepEqual(d.done, ['Puente de glúteo']);
  assert.deepEqual(d.skipped, ['Levantarse de la silla']);
  assert.equal(d.pain, 'Dolor: 3 antes, 2 después, 4 al día siguiente.');
  assert.equal(d.effort, 'Le resultó bien.');
});

test('describe una sesión a medias sin inventar duración ni mostrar texto ajeno', () => {
  const d = describe(session(0, { finishedAt: null, painAfter: null, painNext: null, effort: null, items: [{ id: '<img>', status: 'parcial', setsDone: 1 }] }));
  assert.equal(d.duration, 'a medias');
  assert.deepEqual(d.done, ['Ejercicio']);
  assert.equal(d.pain, 'Dolor: 3 antes.');
  assert.equal(d.effort, '');
});

// Doble de Supabase: cada tabla devuelve sus filas, o el error indicado.
const client = (tables) => ({
  from: (name) => {
    const q = { select: () => q, eq: () => q, order: () => q, limit: () => q,
      then: (ok) => ok(tables[name] instanceof Error ? { data: null, error: tables[name] } : { data: tables[name] ?? [], error: null }) };
    return q;
  },
});

test('en pausa o sin estrenar no hay nada que mostrar', async () => {
  assert.equal(await load(client({ viewers: [{ owner_id: 'o' }], profiles: [] }), 'v'), null);
  assert.equal(await load(client({ viewers: [] }), 'v'), null);
});

test('un fallo de carga no se confunde con la pausa', async () => {
  await assert.rejects(load(client({ viewers: new Error('caído') }), 'v'));
});

test('carga las sesiones y el dolor habitual', async () => {
  const row = { id: 'a', started_at: '2026-12-29T10:00:00Z', pain_before: 3, items: [] };
  const data = await load(client({ viewers: [{ owner_id: 'o' }], profiles: [{ data: { usualPain: 3 } }], sessions: [row] }), 'v');
  assert.equal(data.usual, 3);
  assert.equal(data.sessions[0].painBefore, 3);
});
