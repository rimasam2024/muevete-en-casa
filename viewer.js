// Panel de quien acompaña: solo lectura. No guarda en el teléfono nada de la otra persona,
// para que la pausa de compartir surta efecto también aquí.
import { byId } from './exercises.js';
import { doneItems, weekDays } from './plan.js';
import { fromRow } from './sync.js';

const WEEKS = 4;
const DAY = 86400000;
const EFFORT = { facil: 'Le resultó fácil.', bien: 'Le resultó bien.', duro: 'Le resultó duro.' };

export function summarize(sessions, now) {
  const list = sessions.filter((s) => !s.voided).sort((a, b) => b.startedAt - a.startedAt);
  const blocked = new Set(list.filter((s) => s.blocked).map((s) => new Date(s.startedAt).toDateString()));
  const today = new Date(now).setHours(0, 0, 0, 0);
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const shift = new Date(now);
    shift.setDate(shift.getDate() - 7 * (WEEKS - 1 - i));
    const days = weekDays(list, shift.getTime()).map((d) => ({
      date: d.date,
      future: d.date > today,
      state: d.trained ? 'trained' : blocked.has(new Date(d.date).toDateString()) ? 'blocked' : '',
    }));
    return { days, count: days.filter((d) => d.state === 'trained').length };
  });
  const trend = list.filter((s) => s.startedAt > now - WEEKS * 7 * DAY).reverse();
  return { weeks, list, trend };
}

const names = (items) => items.map((i) => byId(i.id)?.name ?? 'Ejercicio');

export function describe(s) {
  const done = doneItems(s);
  const pain = [`${s.painBefore} antes`];
  if (s.painAfter != null) pain.push(`${s.painAfter} después`);
  if (s.painNext != null) pain.push(`${s.painNext} al día siguiente`);
  return {
    duration: s.blocked ? '' : s.finishedAt ? `${Math.max(1, Math.round((s.finishedAt - s.startedAt) / 60000))} min` : 'a medias',
    done: names(done),
    skipped: names((s.items || []).filter((i) => !done.includes(i))),
    pain: `Dolor: ${pain.join(', ')}.`,
    effort: EFFORT[s.effort] ?? '',
  };
}

const day = (t) => new Date(t).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const short = (t) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const time = (t) => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

function calendar(weeks) {
  const label = { trained: 'entrenó', blocked: 'descanso por consulta', '': 'sin entreno' };
  const rows = weeks.map((w) => `<tr>${w.days.map((d) => `<td class="${d.state} ${d.future ? 'future' : ''}" aria-label="${day(d.date)}${d.future ? '' : ', ' + label[d.state]}">${new Date(d.date).getDate()}${d.state === 'blocked' ? '<b>!</b>' : ''}</td>`).join('')}<th scope="row">${w.count}</th></tr>`).join('');
  return `<table class="month"><thead><tr>${[...'LMXJVSD'].map((l) => `<th scope="col">${l}</th>`).join('')}<th scope="col">Días</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// Una sola serie: dolor antes de cada sesión, con el habitual como referencia.
const W = 320;
const H = 160;
const x = (i, n) => (n === 1 ? (W + 24) / 2 : 30 + (i * (W - 42)) / (n - 1));
const y = (pain) => 12 + ((10 - pain) * (H - 40)) / 10;

function chart(trend, usual) {
  if (!trend.length) return '';
  const points = trend.map((s, i) => [x(i, trend.length), y(s.painBefore), s]);
  const grid = [0, 5, 10].map((v) => `<line class="grid" x1="24" x2="${W - 4}" y1="${y(v)}" y2="${y(v)}"/><text x="16" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
  const ref = Number.isFinite(usual) ? `<line class="usual" x1="24" x2="${W - 4}" y1="${y(usual)}" y2="${y(usual)}"/>` : '';
  const dates = `<text x="24" y="${H - 6}">${short(trend[0].startedAt)}</text>${trend.length > 1 ? `<text x="${W - 4}" y="${H - 6}" text-anchor="end">${short(trend.at(-1).startedAt)}</text>` : ''}`;
  return `<h2>Dolor del hombro</h2>
    <p class="soft small">De 0 a 10.${ref ? ` La línea discontinua es su dolor habitual (${usual}).` : ''} Toca un punto para verlo.</p>
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Dolor del hombro en cada registro de las últimas cuatro semanas">
      ${grid}${ref}<polyline points="${points.map(([a, b]) => `${a},${b}`).join(' ')}"/>
      ${points.map(([a, b, s]) => `<circle cx="${a}" cy="${b}" r="4.5"/><circle class="hit" cx="${a}" cy="${b}" r="14" data-tip="${short(s.startedAt)}: ${s.painBefore} de 10"/>`).join('')}
      ${dates}
    </svg>
    <p class="small" id="tip" aria-live="polite">&nbsp;</p>`;
}

function card(s) {
  const d = describe(s);
  const when = `<strong>${day(s.startedAt)}, ${time(s.startedAt)}</strong>`;
  if (s.blocked) return `<li>${when}<br>Dolor alto: la app pidió descansar y consultar. ${d.pain}</li>`;
  return `<li>${when}<br>${d.duration === 'a medias' ? 'Sesión a medias' : d.duration}. ${d.pain} ${d.effort}
    <br><span class="soft">${d.done.length ? 'Hizo: ' + d.done.join(', ') + '.' : 'No llegó a hacer ninguna serie.'}${d.skipped.length ? ' Saltó: ' + d.skipped.join(', ') + '.' : ''}</span></li>`;
}

export function panelHtml(sessions, usual, now) {
  const { weeks, list, trend } = summarize(sessions, now);
  const thisWeek = weeks.at(-1).count;
  return `<h1>${thisWeek} ${thisWeek === 1 ? 'día' : 'días'} esta semana</h1>
    ${calendar(weeks)}
    ${chart(trend, usual)}
    <h2>Sesiones</h2>
    ${list.length ? `<ul class="history">${list.slice(0, 30).map(card).join('')}</ul>` : '<p>Todavía no hay ninguna.</p>'}`;
}

// null: no hay nada visible (en pausa o sin estrenar). Lanza si falla la carga.
export async function load(client, uid) {
  const ok = async (request) => {
    const { data, error } = await request;
    if (error) throw new Error(error.message);
    return data;
  };
  const [link] = await ok(client.from('viewers').select('owner_id').eq('viewer_id', uid));
  if (!link) return null;
  const [profile] = await ok(client.from('profiles').select('data').eq('id', link.owner_id));
  if (!profile) return null;
  const rows = await ok(client.from('sessions').select('*').eq('user_id', link.owner_id).order('started_at', { ascending: false }).limit(200));
  return { sessions: rows.map(fromRow), usual: Number(profile.data?.usualPain ?? NaN) };
}

