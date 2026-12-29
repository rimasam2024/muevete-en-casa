import { byId } from './exercises.js';
import { decideDay, buildSession, swapFor, needsConsult, pendingFollowUp, weekDays, counts, doneItems, blockedToday, estimateMinutes, prevStep, markItem, SEVERE_PAIN } from './plan.js';
import * as store from './store.js';
import { load as loadPanel, panelHtml } from './viewer.js';
import { sync, authState } from './sync.js';
import { createClient } from './supabase.js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const { getProfile, getSessions, newId } = store;
const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

const app = document.querySelector('#app');
let ticker = null;
let wake = null;
let inSession = false;
let onHome = false;
let onPanel = false;
let panelRequest = 0;
let linkChecked = false;
let needsLogin = false;
let syncing = null;
let again = false;

const saveSession = (s) => { store.saveSession(s); syncNow(); };
const saveProfile = (p) => { store.saveProfile(p); syncNow(); };

const newSession = (pain) => ({ id: newId(), startedAt: Date.now(), finishedAt: null, painBefore: pain, painAfter: null, painNext: null, effort: null, items: [] });
// Un registro aparte, para que «Me equivoqué» no borre el entreno de verdad.
const restToday = (pain) => saveSession({ ...newSession(pain), blocked: true });

// Sube y baja datos sin molestar. Si falla, queda pendiente para el próximo intento.
function syncNow() {
  const user = store.getUser();
  if (!user || user.viewer) return Promise.resolve();
  if (syncing) { again = true; return syncing; }
  syncing = (async () => {
    do {
      again = false;
      const auth = authState(await sb.auth.getSession(), user.id);
      needsLogin = auth === 'login' && navigator.onLine; // sin conexión no se pide entrar
      if (auth !== 'ok') break;
      // Si el enlace de acompañante se creó después de entrar, se descubre aquí antes de subir nada.
      if (!linkChecked) {
        const links = await sb.from('viewers').select('owner_id').eq('viewer_id', user.id);
        if (links.error) throw new Error(links.error.message);
        linkChecked = true;
        if (links.data.length) {
          store.setUser({ id: user.id, viewer: true });
          home();
          break;
        }
      }
      await sync(sb, user.id);
      store.setUser({ ...store.getUser(), pulled: true }); // ya se sabe qué había en la nube
    } while (again);
  })()
    .catch((e) => console.warn('Pendiente de sincronizar:', e.message))
    .finally(() => { syncing = null; if (onHome) home(); });
  return syncing;
}
addEventListener('online', syncNow);

// Pinta una pantalla. Los botones con data-a="n" llaman a actions[n].
function show(html, actions = {}) {
  clearInterval(ticker);
  onHome = false;
  onPanel = false;
  panelRequest++; // una carga pendiente del panel ya no debe pintar
  app.innerHTML = html;
  app.onclick = (e) => {
    const b = e.target.closest('button[data-a]');
    if (b) actions[b.dataset.a]?.();
  };
  scrollTo(0, 0);
}
const btn = (a, label, cls = '') => `<button type="button" class="${cls}" data-a="${a}">${label}</button>`;

// Escala de dolor 0-10
function askPain(title, help, onPick, back) {
  const actions = { back };
  const buttons = Array.from({ length: 11 }, (_, i) => {
    actions['p' + i] = () => onPick(i);
    return btn('p' + i, i);
  }).join('');
  show(`<h1>${title}</h1><p class="soft">${help}</p><div class="scale">${buttons}</div>
    <p class="soft small">0 es nada de dolor y 10 el peor que puedas imaginar.</p>${back ? `<div class="bottom">${btn('back', 'Volver', 'quiet')}</div>` : ''}`, actions);
}

function ask(title, options, help = '', back) {
  const actions = { back };
  const buttons = options.map(([label, fn], i) => {
    actions['o' + i] = fn;
    return btn('o' + i, label);
  }).join('');
  show(`<h1>${title}</h1>${help ? `<p class="soft">${help}</p>` : ''}<div class="bottom">${buttons}${back ? btn('back', 'Volver', 'quiet') : ''}</div>`, actions);
}

function onboarding() {
  const p = {};
  const yesNo = (key, title, help) => (next, back) => ask(title, [['Sí', () => { p[key] = true; next(); }], ['No', () => { p[key] = false; next(); }]], help, back);
  const pick = (key, title, options) => (next, back) => ask(title, options.map(([l, v]) => [l, () => { p[key] = v; next(); }]), '', back);
  const editing = !!getProfile();
  const steps = [
    (next) => show(`<h1>Vamos a moverte sin cargar el hombro</h1>
      <p>Esta app trabaja piernas, glúteos y equilibrio. <strong>No trata lesiones del hombro</strong> ni sustituye a un médico o fisioterapeuta.</p>
      <p class="soft">Te hago unas preguntas cortas para preparar tus sesiones.</p>
      <div class="bottom">${btn('go', 'Empezar', 'main')}${editing ? btn('back', 'Volver', 'quiet') : ''}</div>`, { go: next, back: home }),
    pick('shoulder', '¿Qué hombro te molesta?', [['El izquierdo', 'izquierdo'], ['El derecho', 'derecho'], ['Los dos', 'los dos']]),
    (next, back) => askPain('¿Cuánto te duele un día normal?', 'El hombro, sin hacer ejercicio.', (n) => { p.usualPain = n; next(); }, back),
    yesNo('knee', '¿Tienes problemas de rodilla?'),
    yesNo('back', '¿Tienes problemas de espalda?'),
    yesNo('balance', '¿Te cuesta mantener el equilibrio?'),
    yesNo('floor', '¿Puedes tumbarte en el suelo y levantarte sin cargar el hombro?', 'Si dudas, di que no.'),
    yesNo('band', '¿Tienes bandas elásticas para las piernas?'),
    yesNo('step', '¿Tienes un escalón bajo y firme?'),
    pick('level', '¿Cómo empiezas?', [['Desde cero', 'suave'], ['Ya me muevo algo', 'medio']]),
    (next, back) => ask('¿Quieres compartir tus entrenos?', [['Sí, compartir', () => { p.sharing = true; next(); }], ['No por ahora', () => { p.sharing = false; next(); }]],
      'La persona que te acompaña verá cuándo entrenas y cómo va el hombro. Puedes pausarlo cuando quieras.', back),
  ];
  const run = (i) => (i < steps.length ? steps[i](() => run(i + 1), () => run(i - 1)) : (saveProfile(p), home()));
  run(0);
}

const fmtDay = (t) => new Date(t).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const SEVERE = '<p class="note alert">Es mucho dolor. No sigas entrenando y consulta en tu centro de salud. Si es muy fuerte o te asusta, llama al 112.</p>';
const exercisesText = (n) => `${n} ${n === 1 ? 'ejercicio' : 'ejercicios'}`;
const CONSULT = '<p class="note alert">Llevas dos semanas con el hombro peor de lo habitual. Pide cita en tu centro de salud.</p>';

function login(message = '') {
  show(`<h1>Entrar</h1><p class="soft">Solo hace falta la primera vez.</p>
    ${message ? `<p class="note alert" role="alert">${message}</p>` : ''}
    <form>
      <label>Correo<input name="email" type="email" autocomplete="username" autocapitalize="off" required></label>
      <label>Contraseña<input name="password" type="password" autocomplete="current-password" required></label>
      <button class="main">Entrar</button>
    </form>
    ${store.getUser() ? btn('back', 'Volver', 'quiet') : ''}`, { back: home });
  app.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const form = new FormData(e.target);
    const at = panelRequest;
    e.target.querySelector('button').disabled = true;
    try {
      const { data, error } = await sb.auth.signInWithPassword({ email: form.get('email'), password: form.get('password') });
      if (at !== panelRequest) return;
      if (error) return login(error.status === 400 ? 'El correo o la contraseña no coinciden.' : 'No hay conexión. Inténtalo otra vez.');
      const links = await sb.from('viewers').select('owner_id').eq('viewer_id', data.user.id);
      if (links.error) return login('No se ha podido comprobar la cuenta. Inténtalo otra vez.');
      store.setUser({ id: data.user.id, viewer: links.data.length > 0 });
      needsLogin = false;
      await syncNow(); // antes de preguntar nada, por si ya había datos en la nube
      if (at === panelRequest) home();
    } catch {
      login('No hay conexión. Inténtalo otra vez.');
    }
  };
}

function recover() {
  show(`<h1>Recuperando tus datos</h1><p class="soft">Hace falta conexión la primera vez.</p>
    <div class="bottom">${btn('retry', 'Reintentar', 'main')}${btn('relogin', 'Volver a entrar')}</div>`,
  { retry: () => syncNow().then(home), relogin: () => login() });
  onHome = true; // se repinta solo cuando termine la sincronización
}

function paintPanel(body, extra = '') {
  show(`${body}<div class="foot">${extra}${btn('reload', 'Actualizar')}${btn('out', 'Salir', 'quiet')}</div>`, {
    reload: viewerHome,
    relogin: () => login(),
    out: async () => { await sb.auth.signOut(); store.forgetUser(); linkChecked = false; login(); },
  });
  onPanel = true;
}

async function viewerHome() {
  if (!store.getUser()) return login();
  const { id } = store.getUser();
  paintPanel('<h1>Cargando…</h1>');
  const request = panelRequest;
  let body;
  let extra = '';
  try {
    const auth = authState(await sb.auth.getSession(), id);
    if (auth === 'login' && navigator.onLine) {
      body = '<h1>Hay que volver a entrar</h1>';
      extra = btn('relogin', 'Entrar', 'main');
    } else {
      if (auth !== 'ok') throw new Error('sin conexión');
      const data = await loadPanel(sb, id);
      body = data
        ? panelHtml(data.sessions, data.usual, Date.now())
        : '<h1>No hay nada que ver</h1><p>El compartir está en pausa o todavía no se ha usado la app.</p>';
    }
  } catch {
    body = '<h1>No se han podido cargar los datos</h1><p>Comprueba tu conexión. Si sigue fallando, el proyecto puede estar en pausa: en el panel de Supabase, <em>Restore project</em>.</p>';
  }
  if (request !== panelRequest) return;
  paintPanel(body, extra);
  const chart = app.querySelector('.chart');
  if (chart) chart.onpointerover = chart.onpointerdown = (e) => {
    if (e.target.dataset.tip) app.querySelector('#tip').textContent = e.target.dataset.tip;
  };
}

function home() {
  inSession = false;
  wake?.release().catch(() => {});
  const user = store.getUser();
  if (!user) return login();
  if (user.viewer) return viewerHome();
  const profile = getProfile();
  if (!profile) return user.pulled ? onboarding() : recover();
  const sessions = getSessions();
  const pending = pendingFollowUp(sessions, Date.now());
  if (pending) {
    return askPain('¿Cómo quedó el hombro?', `Después de entrenar el ${fmtDay(pending.startedAt)}.`, (n) => {
      saveSession({ ...pending, painNext: n });
      if (n < SEVERE_PAIN) return home();
      restToday(n);
      show(`<h1>Ojo con ese hombro</h1>${SEVERE}<div class="bottom">${btn('ok', 'Entendido', 'main')}</div>`, { ok: home });
    });
  }
  const week = weekDays(sessions, Date.now());
  const done = week.filter((d) => d.trained).length;
  const dots = week.map((d, i) => `<li class="${d.trained ? 'on' : ''} ${d.today ? 'today' : ''}" aria-label="${fmtDay(d.date)}${d.trained ? ', entrenado' : ''}"><i></i>${'LMXJVSD'[i]}</li>`).join('');
  const blocked = blockedToday(sessions, Date.now());
  show(`<h1>${done ? `${done} ${done === 1 ? 'día' : 'días'} esta semana` : 'Esta semana empieza cuando quieras'}</h1>
    <ul class="week">${dots}</ul>
    ${needsLogin ? `<p class="note">Lo que hagas se guarda en este teléfono, pero no en la nube.</p>${btn('relogin', 'Volver a entrar')}` : store.pendingSessions().length ? '<p class="soft small">Guardado en este teléfono. Se subirá cuando haya conexión.</p>' : ''}
    ${needsConsult(profile, sessions, Date.now()) ? CONSULT : ''}
    <div class="bottom">
      ${blocked ? '<p class="note alert">Hoy descansa. Consulta en tu centro de salud antes de volver a entrenar.</p>' + btn('undo', 'Me equivoqué al responder', 'quiet') : btn('train', 'Entrenar hoy', 'main')}
      ${btn('history', 'Ver mis días')}
      ${btn('share', profile.sharing ? 'Compartir: sí' : 'Compartir: en pausa')}
      <p class="soft small">${profile.sharing ? 'Quien te acompaña ve tus entrenos.' : 'En pausa no se ve nada, tampoco lo anterior.'}${store.profilePending() ? ' El cambio se aplicará cuando haya conexión.' : ''}</p>
      ${btn('setup', 'Cambiar mis respuestas', 'quiet')}
    </div>`, { train: checkShoulder, history, setup: onboarding, undo: () => { saveSession({ ...blocked, blocked: false, voided: true }); home(); },
      relogin: () => login(),
      share: () => { saveProfile({ ...profile, sharing: !profile.sharing }); home(); },
    });
  onHome = true;
}

function checkShoulder() {
  askPain('¿Cómo está el hombro hoy?', 'Antes de empezar.', (pain) => {
    const flags = [
      'Un dolor repentino o muy fuerte', 'No puedo mover el brazo', 'Está hinchado o deformado',
      'Noto hormigueo en el brazo o la mano', 'Tengo fiebre',
    ];
    show(`<h1>¿Te pasa algo de esto?</h1><ul class="plain">${flags.map((f) => `<li>${f}</li>`).join('')}</ul>
      <div class="bottom">${btn('no', 'No, nada', 'main')}${btn('yes', 'Sí, algo de esto')}${btn('back', 'Volver', 'quiet')}</div>`,
    { no: () => plan(pain, []), yes: () => plan(pain, ['alarma']), back: checkShoulder });
  }, home);
}

function plan(pain, flags) {
  const profile = getProfile();
  const mode = decideDay(profile, pain, flags);
  const session = newSession(pain);
  if (mode === 'consultar') {
    saveSession({ ...session, blocked: true });
    return show(`<h1>Hoy no toca entrenar</h1>
      <p class="note alert">Consulta en tu centro de salud antes de seguir. Si es muy fuerte o te asusta, llama al 112.</p>
      <p class="soft small">Es un criterio prudente de la app, no un diagnóstico.</p>
      <div class="bottom">${btn('ok', 'Entendido')}</div>`, { ok: home });
  }
  const queue = buildSession(profile, getSessions(), mode);
  const why = mode === 'silla' ? 'El hombro está peor que de costumbre, así que hoy todo es en la silla.' : 'Ten la silla a mano y empieza sin prisa.';
  show(`<h1>${queue.length} ejercicios, unos ${estimateMinutes(queue)} minutos</h1><p>${why}</p>
    <ul class="plain">${queue.map((q) => `<li>${byId(q.id).name}</li>`).join('')}</ul>
    <div class="bottom">${btn('go', 'Empezar', 'main')}${btn('back', 'Ahora no', 'quiet')}</div>`, {
    go: () => {
      session.startedAt = Date.now();
      inSession = true;
      keepAwake();
      saveSession(session);
      exercise({ session, queue, mode, i: 0, set: 1, done: {}, used: queue.map((q) => q.id) });
    },
    back: home,
  });
}

async function keepAwake() {
  try { wake = await navigator.wakeLock?.request('screen'); } catch { /* no disponible */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (inSession) keepAwake();
  if (onPanel) viewerHome();
  syncNow();
});

let audio = null;
function unlockSound() {
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume();
}
function beep() {
  if (!audio) return;
  if (audio.state !== 'running') audio.resume();
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  gain.gain.value = 0.25;
  osc.frequency.value = 880;
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.35);
}

// Cuenta atrás por hora real: iOS congela el JavaScript en segundo plano.
function countdown(seconds, onEnd) {
  const end = Date.now() + seconds * 1000;
  const paint = () => {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    const el = app.querySelector('.count');
    if (el) el.textContent = left;
    if (!left) { clearInterval(ticker); onEnd(); }
  };
  ticker = setInterval(paint, 250);
  paint();
}

// Se guarda tras cada serie: si cierra la app, lo hecho no se pierde.
function record(st, hurt = false) {
  const q = st.queue[st.i];
  st.session.items = markItem(st.session.items, q, st.done[q.id]?.size ?? 0, hurt);
  saveSession(st.session);
}

function goBack(st) {
  const prev = prevStep(st.queue, st.i, st.set);
  Object.assign(st, prev);
  exercise(st);
}

function advance(st) {
  st.i++;
  st.set = 1;
  return st.i < st.queue.length ? exercise(st) : finish(st);
}

function exercise(st) {
  const q = st.queue[st.i];
  const e = byId(q.id);
  const last = st.set >= q.sets;
  const amount = q.unit === 's' ? `${q.amount} segundos` : `${q.amount} repeticiones`;
  // Sigue a la próxima serie o ejercicio. Una serie saltada no cuenta como hecha.
  const nextSet = (done = true) => {
    if (done) (st.done[q.id] ??= new Set()).add(st.set);
    record(st);
    if (last) return advance(st);
    st.set++;
    if (!done) return exercise(st);
    show(`<h1>Descansa</h1><p class="count" role="timer"></p><p class="soft">Después, serie ${st.set} de ${q.sets}.</p>
      <div class="bottom">${btn('go', 'Seguir ya', 'main')}${btn('back', 'Atrás', 'quiet')}</div>`, { go: () => exercise(st), back: () => goBack(st) });
    countdown(30, () => exercise(st));
  };
  const timed = (title, seconds, onEnd, skip, label = 'Saltar') => {
    show(`<h1>${title}</h1>${stage(e)}<p class="count" role="timer"></p>
      <div class="bottom">${btn('skip', label)}${btn('stop', 'Parar el tiempo')}</div>`, { skip, stop: () => exercise(st) });
    countdown(seconds, onEnd);
  };
  const start = () => {
    unlockSound(); // iOS solo permite sonido si se activa desde un toque
    const work = () => { beep(); timed(e.name, q.amount, () => { beep(); nextSet(); }, () => nextSet(false)); };
    timed('Prepárate', 5, work, work, 'Empezar ya');
  };
  show(`<div class="top"><p class="soft small">Ejercicio ${st.i + 1} de ${st.queue.length}</p>${prevStep(st.queue, st.i, st.set) ? btn('back', 'Atrás', 'quiet') : ''}</div><h1>${e.name}</h1>${stage(e)}
    <p class="dose">${amount}</p><p class="soft">Serie ${st.set} de ${q.sets}</p>
    <ol class="how">${e.steps.map((s) => `<li>${s.replace('{mano}', getProfile().shoulder === 'derecho' ? 'izquierda' : 'derecha')}</li>`).join('')}</ol>
    <div class="bottom">
      ${q.unit === 's' ? btn('start', 'Empezar el tiempo', 'main') : btn('done', 'Serie hecha', 'main')}
      <div class="row">${btn('hurts', 'Me molesta')}${btn('ill', 'Me encuentro mal')}</div>
    </div>`, { start, done: () => nextSet(), back: () => goBack(st), hurts: () => hurts(st), ill: () => ill(st) });
}

const stage = (e) => `<div class="stage">${e.frames.map((f, i) => `<img src="img/${f}" alt="${i ? '' : e.name}">`).join('')}</div>`;

function hurts(st) {
  const profile = getProfile();
  const swap = swapFor(profile, getSessions(), st.mode, st.used);
  const options = [];
  if (swap) {
    options.push(['Cambiar por otro', () => {
      record(st, true);
      st.used.push(swap.id);
      st.queue[st.i] = swap;
      st.set = 1;
      exercise(st);
    }]);
  }
  options.push(['Saltar este', () => { record(st, true); advance(st); }]);
  options.push(['Terminar por hoy', () => { record(st, true); finish(st); }]);
  options.push(['Volver al ejercicio', () => exercise(st)]);
  ask('No pasa nada', options, 'Nada de aguantar el dolor. ¿Qué prefieres?');
}

function ill(st) {
  ask('Para y siéntate', [
    ['Estoy bien, seguir', () => exercise(st)],
    ['Terminar por hoy', () => { record(st, true); finish(st); }],
  ], 'Si tienes dolor en el pecho, te desmayas o te falta el aire de forma rara, llama al 112.');
}

function finish(st) {
  st.endedAt ??= Date.now(); // la duración no incluye lo que tarde en responder
  const back = () => {
    delete st.endedAt;
    if (st.i >= st.queue.length) { st.i--; st.set = st.queue[st.i].sets; }
    exercise(st);
  };
  askPain('¿Cómo está el hombro ahora?', 'Al terminar.', (pain) => {
    const done = (effort) => () => {
      Object.assign(st.session, { painAfter: pain, effort, finishedAt: st.endedAt });
      saveSession(st.session);
      if (pain >= SEVERE_PAIN) restToday(pain);
      const n = doneItems(st.session).length;
      show(`<h1>${n ? 'Hecho. Hoy te has movido.' : 'Hoy lo dejamos aquí.'}</h1>
        ${n ? `<p class="dose">${exercisesText(n)}</p>` : ''}
        ${pain >= SEVERE_PAIN ? SEVERE : pain > st.session.painBefore ? '<p class="note">El hombro ha subido. Descansa y mañana me cuentas cómo está.</p>' : '<p class="soft">Mañana te preguntaré cómo quedó el hombro.</p>'}
        <div class="bottom">${btn('ok', 'Volver al inicio', 'main')}</div>`, { ok: home });
    };
    ask('¿Qué tal te ha resultado?', [['Fácil', done('facil')], ['Bien', done('bien')], ['Duro', done('duro')]], '', () => finish(st));
  }, back);
}

function history() {
  const list = getSessions().filter((s) => counts(s) || s.blocked).sort((a, b) => b.startedAt - a.startedAt);
  const line = (s) => {
    if (s.blocked) return 'Descanso: el hombro pedía consulta.';
    return `${exercisesText(doneItems(s).length)}. Dolor ${s.painBefore} antes${s.painAfter == null ? '' : ` y ${s.painAfter} después`}.`;
  };
  show(`<h1>Mis días</h1>
    ${list.length ? `<ul class="history">${list.map((s) => `<li><strong>${fmtDay(s.startedAt)}</strong><br>${line(s)}</li>`).join('')}</ul>` : '<p>Aquí aparecerá tu primer entreno.</p>'}
    <div class="bottom">${btn('back', 'Volver', 'main')}</div>`, { back: home });
}

home();
syncNow();

// Para abrir sin conexión.
navigator.serviceWorker?.register('sw.js').catch((e) => console.warn('Sin modo sin conexión:', e.message));
