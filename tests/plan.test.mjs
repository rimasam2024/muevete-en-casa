import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { EXERCISES, byId } from '../exercises.js';
import { decideDay, buildSession, swapFor, dose, needsConsult, pendingFollowUp, weekDays, counts, blockedToday, estimateMinutes, MAX_BONUS, prevStep, markItem } from '../plan.js';

const PROFILE = { usualPain: 3, knee: false, back: false, balance: false, floor: true, band: true, step: true, level: 'suave' };
const DAY = 86400000;
const NOW = new Date(2026, 11, 30, 10).getTime();
const done = (ago, extra = {}) => ({
  id: 's' + ago, startedAt: NOW - ago * DAY, finishedAt: NOW - ago * DAY + 900000,
  painBefore: 3, painAfter: 3, painNext: 3, effort: 'facil', items: [], ...extra,
});
// Todas las combinaciones de perfil
const profiles = [];
for (let m = 0; m < 64; m++) {
  const [knee, back, balance, floor, band, step] = [1, 2, 4, 8, 16, 32].map((b) => !!(m & b));
  for (const level of ['suave', 'medio']) profiles.push({ usualPain: 3, knee, back, balance, floor, band, step, level });
}

test('cada ejercicio está completo y tiene su dibujo', () => {
  assert.equal(new Set(EXERCISES.map((e) => e.id)).size, EXERCISES.length);
  for (const e of EXERCISES) {
    assert.ok(['silla', 'pie', 'suelo'].includes(e.place), e.id);
    assert.ok(e.steps.length >= 2 && e.steps.length <= 3, e.id);
    assert.ok(e.base > 0 && e.sets > 0, e.id);
    for (const f of e.frames) assert.ok(existsSync(new URL('../img/' + f, import.meta.url)), f);
  }
});

test('ningún perfil recibe un ejercicio que no le corresponde', () => {
  for (const p of profiles) for (const mode of ['normal', 'silla']) for (let n = 0; n < 6; n++) {
    const history = Array.from({ length: n }, (_, i) => done(i + 1));
    const items = buildSession(p, history, mode);
    assert.ok(items.length >= 3 && items.length <= 6, JSON.stringify([p, mode, items.length]));
    assert.equal(new Set(items.map((i) => i.id)).size, items.length);
    for (const i of items) {
      const e = byId(i.id);
      assert.ok(e, i.id);
      if (mode === 'silla') assert.equal(e.place, 'silla');
      if (!p.floor) assert.notEqual(e.place, 'suelo');
      if (!p.band) assert.ok(!e.band);
      if (!p.step) assert.ok(!e.step);
      for (const c of ['knee', 'back', 'balance']) if (p[c]) assert.ok(!e.avoid.includes(c), `${i.id} con ${c}`);
    }
  }
});

test('«Me molesta» nunca repite ni propone algo no permitido', () => {
  for (const p of profiles) for (const mode of ['normal', 'silla']) {
    const items = buildSession(p, [], mode);
    const s = swapFor(p, [], mode, items.map((i) => i.id));
    if (!s) continue;
    const e = byId(s.id);
    assert.ok(!items.some((i) => i.id === s.id));
    if (!p.floor || mode === 'silla') assert.notEqual(e.place, 'suelo');
    for (const c of ['knee', 'back', 'balance']) if (p[c]) assert.ok(!e.avoid.includes(c));
  }
});

test('la decisión del día sigue las reglas de dolor', () => {
  assert.equal(decideDay(PROFILE, 3, []), 'normal');
  assert.equal(decideDay(PROFILE, 4, []), 'normal');
  assert.equal(decideDay(PROFILE, 5, []), 'silla');
  assert.equal(decideDay(PROFILE, 0, ['hormigueo']), 'consultar');
  assert.equal(decideDay({ ...PROFILE, usualPain: 0 }, 2, []), 'silla');
});

test('avisa de consultar tras dos semanas por encima de lo habitual', () => {
  assert.equal(needsConsult(PROFILE, [done(15, { painBefore: 5 }), done(8, { painBefore: 5 }), done(1, { painBefore: 5 })], NOW), true);
  assert.equal(needsConsult(PROFILE, [done(15, { painBefore: 5 }), done(8, { painBefore: 3 }), done(1, { painBefore: 5 })], NOW), false);
  assert.equal(needsConsult(PROFILE, [done(3, { painBefore: 6 }), done(1, { painBefore: 6 })], NOW), false);
  assert.equal(needsConsult(PROFILE, [], NOW), false);
});

const withItem = (ago, id, extra) => done(ago, { items: [{ id, status: 'hecho', bonus: 0 }], ...extra });

test('sube 2 repeticiones tras 3 sesiones fáciles y sin más dolor', () => {
  const id = 'sentarse';
  const base = dose(byId(id), PROFILE, []);
  assert.equal(base.bonus, 0);
  const easy = [3, 2, 1].map((d) => withItem(d, id));
  assert.equal(dose(byId(id), PROFILE, easy).amount, base.amount + byId(id).inc);
  assert.equal(dose(byId(id), PROFILE, easy.slice(1)).bonus, 0);
  assert.equal(dose(byId(id), PROFILE, [easy[0], withItem(2, id, { effort: 'duro' }), easy[2]]).bonus, 0);
  assert.equal(dose(byId(id), PROFILE, [easy[0], easy[1], withItem(1, id, { painAfter: 5 })]).bonus, 0);
  assert.equal(dose(byId(id), PROFILE, [easy[0], easy[1], withItem(1, id, { painNext: 5 })]).bonus, 0);
});

test('la progresión tiene tope y baja un paso si resulta duro', () => {
  const id = 'sentarse';
  const at = (bonus, extra = {}) => [3, 2, 1].map((d) => done(d, { items: [{ id, status: 'hecho', bonus }], ...extra }));
  assert.equal(dose(byId(id), PROFILE, at(1)).bonus, 2);
  assert.equal(dose(byId(id), PROFILE, at(MAX_BONUS)).bonus, MAX_BONUS);
  assert.equal(dose(byId(id), PROFILE, [...at(2), done(0, { effort: 'duro', items: [{ id, status: 'hecho', bonus: 2 }] })]).bonus, 1);
});

test('en una sesión sube como mucho un ejercicio', () => {
  let history = [];
  let prev = {};
  for (let d = 40; d > 0; d--) {
    const items = buildSession(PROFILE, history, 'normal');
    const ups = items.filter((i) => i.bonus > (prev[i.id] ?? 0));
    assert.ok(ups.length <= 1, `día ${d}: ${ups.map((u) => u.id)}`);
    for (const i of items) prev[i.id] = i.bonus;
    history = [...history, done(d, { items: items.map((i) => ({ ...i, status: 'hecho' })) })];
  }
  assert.ok(Object.values(prev).some((b) => b > 0));
});

test('pregunta por el hombro solo a partir del día siguiente', () => {
  const items = [{ id: 'puente', status: 'hecho' }];
  const s = done(1, { painNext: null, items });
  // Una sesión empezada hoy sin nada hecho no tapa la pregunta
  assert.equal(pendingFollowUp([s, done(0, { painNext: null, finishedAt: null })], NOW)?.id, s.id);
  assert.equal(pendingFollowUp([s], NOW)?.id, s.id);
  assert.equal(pendingFollowUp([done(0, { painNext: null, items })], NOW), null);
  assert.equal(pendingFollowUp([done(1, { items })], NOW), null);
  assert.equal(pendingFollowUp([done(9, { painNext: null, items })], NOW), null);
});

test('la semana empieza en lunes y cuenta días, no sesiones', () => {
  // 30-12-2026 es miércoles
  const on = (d) => done(d, { items: [{ id: 'puente', status: 'hecho' }] });
  const w = weekDays([on(0), { ...on(0), id: 'b' }, on(2), on(3), done(1)], NOW);
  assert.deepEqual(w.map((d) => d.trained), [true, false, true, false, false, false, false]);
  assert.equal(w[2].today, true);
});

test('parar tras una serie cuenta como entreno y se pregunta por el hombro', () => {
  const s = done(1, { painNext: null, finishedAt: null, items: [{ id: 'puente', status: 'saltado', setsDone: 1 }] });
  assert.equal(counts(s), true);
  assert.equal(pendingFollowUp([s], NOW)?.id, s.id);
});

test('si termina por dolor sin completar nada, también se pregunta', () => {
  const s = done(1, { painNext: null, items: [{ id: 'puente', status: 'saltado', setsDone: 0 }] });
  assert.equal(counts(s), false);
  assert.equal(pendingFollowUp([s], NOW)?.id, s.id);
  assert.equal(pendingFollowUp([{ ...s, finishedAt: null }], NOW), null);
});

test('con los dos hombros mal no sale nada que pida apoyar una mano', () => {
  const p = { ...PROFILE, shoulder: 'los dos' };
  for (let n = 0; n < 6; n++) {
    const items = buildSession(p, Array.from({ length: n }, (_, i) => done(i + 1)), 'normal');
    for (const i of items) assert.ok(!byId(i.id).hand, i.id);
  }
});

test('el descanso por consulta dura el día y se puede deshacer', () => {
  const s = done(0, { blocked: true });
  assert.equal(blockedToday([s], NOW)?.id, s.id);
  assert.equal(blockedToday([done(1, { blocked: true })], NOW), null);
  assert.equal(blockedToday([{ ...s, blocked: false, voided: true }], NOW), null);
});

test('la duración estimada sale de lo que hay que hacer', () => {
  const q = { sets: 2, unit: 'rep', amount: 10 };
  assert.equal(estimateMinutes([q]), 2);
  assert.equal(estimateMinutes([q, q, q, q, q]), 12);
});

test('si la última vez molestó, no propone subir', () => {
  const id = 'sentarse';
  const item = (ago, status) => done(ago, { items: [{ id, status, bonus: 0 }] });
  const easy = [4, 3, 2].map((d) => item(d, 'hecho'));
  assert.equal(dose(byId(id), PROFILE, easy).bonus, 1);
  assert.equal(dose(byId(id), PROFILE, [...easy, item(1, 'saltado')]).bonus, 0);
});

test('atrás vuelve una serie y, desde la primera, al ejercicio anterior', () => {
  const queue = [{ sets: 2 }, { sets: 3 }];
  assert.deepEqual(prevStep(queue, 1, 2), { i: 1, set: 1 });
  assert.deepEqual(prevStep(queue, 1, 1), { i: 0, set: 2 });
  assert.equal(prevStep(queue, 0, 1), null);
});

test('saltar no cuenta la serie y repetir no borra lo ya hecho ni cambia el orden', () => {
  const q = { id: 'puente', sets: 2, amount: 10, unit: 'rep', bonus: 0 };
  let items = markItem([], q, 1);
  items = markItem(items, { ...q, id: 'escalon' }, 0);
  assert.deepEqual(items.map((i) => i.status), ['parcial', 'saltado']);
  items = markItem(items, q, 2);
  items = markItem(items, q, 0);
  assert.deepEqual(items.map((i) => [i.id, i.status, i.setsDone]), [['puente', 'hecho', 2], ['escalon', 'saltado', 0]]);
  items = markItem(items, q, 2, true);
  assert.equal(items[0].status, 'saltado');
  // Volver atrás y saltar no borra la molestia; repetir una serie sí la actualiza.
  assert.equal(markItem(items, q, 2)[0].status, 'saltado');
  assert.equal(markItem(markItem([], q, 1, true), q, 2)[0].status, 'hecho');
});
