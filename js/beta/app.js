// Новая воронка спортивного теста. Юрий 29.11: тестовая версия на /beta/, затем «переноси» на основной сайт (английский и немецкий).
// Схема: анкета (16 вопросов) → предварительный профиль по ответам + виды спорта → блок «позовите ребёнка»: упражнения с камерой
// уточняют профиль по механике движений → экран цены «план на 30 дней» с честным колесом и таймером.
// Два режима (js/beta/lang.js LIVE):
//   /beta/  — тестовая версия: без аналитики и пикселей, без оплаты, свои ключи localStorage, состояние действующего теста не трогаем.
//   основной сайт — те же экраны + аналитика и пиксели (js/analytics.js), настоящая оплата Paddle (js/payment.js);
//                   после оплаты работает прежняя программа (js/app.js): проверка оплаты, подписка, отчёт, тренировки.
// Не переносим из чужих воронок: счётчики «купили за час», выдуманные отзывы, колесо с заданным исходом.
import { QUIZ, SCALE, QUAL, SPORTS, WHY, WORRIES, COVER, TX, DAY1 } from './texts.js?v=c12910b-mx4rbyg2';
import { profile, refine } from './scoring.js?v=c12910b-mx4rbyg2';
import { LIVE, LANG, LANGS, STAGE_LANG, CUR, money, fmtDate, lc } from './lang.js?v=c12910b-mx4rbyg2';
import { PLAY, SPORT_ART, INFO1, BUILD, CAM } from './art.js?v=c12910b-mx4rbyg2';
import { funnelLanding } from './landing.js?v=c12910b-mx4rbyg2';
import { CONFIG as CFG } from '../config.js?v=c12910b-mx4rbyg2';
import { plansHtml, bindPlans, planById, pickId, remindLine, paddleIds } from '../plans.js?v=c12910b-mx4rbyg2';

// Основной сайт: модули действующего теста (аналитика, состояние, оплата, тексты оплаты и юридические ссылки)
const LV = LIVE ? await Promise.all([import('../store.js?v=c12910b-mx4rbyg2'), import('../analytics.js?v=c12910b-mx4rbyg2'), import('../payment.js?v=c12910b-mx4rbyg2'), import('../config.js?v=c12910b-mx4rbyg2'), import('../i18n/index.js?v=c12910b-mx4rbyg2')])
  .then(([store, analytics, pay, config, i18n]) => ({ store, analytics, pay, CONFIG: config.CONFIG, T: i18n.T })) : null;

const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const DAY = 86400000;
const PRICE = LIVE ? LV.CONFIG.subscription.prices[CUR] : { USD: { first: 14.99, regular: 38.99 }, EUR: { first: 14.99, regular: 36.99 } }[CUR];
const OFFER_MIN = 15, PERIOD = 30;
// Скидки Paddle под цены колеса (js/config.js paddleCheckout.prices[CUR].wheel). Без них на основном сайте колесо не показываем.
const WHEEL_IDS = LIVE ? ((LV.CONFIG.paddleCheckout && LV.CONFIG.paddleCheckout.prices[CUR] && LV.CONFIG.paddleCheckout.prices[CUR].wheel) || null) : null;
let WHEEL_ON = !LIVE || !!WHEEL_IDS;
// Правки 30.11 по аудиту (Юрий «1 ок, 4 ок, 6 ок»): пока только в тестовой версии /beta/ (на основном — после его «ок» в ветке).
// На основном сайте можно посмотреть заранее: ?v3=1.
const V3 = !LIVE || (() => { try { return new URLSearchParams(location.search).get('v3') === '1'; } catch { return false; } })();
const TXL = V3 ? { ...TX, ...TX.v3 } : TX; // первый экран
// Юрий 30.11: «колесо убрать и без него» — цена без колеса; «пункт 3 давай» — результат открыт полностью (все 3 вида спорта с причинами),
// цена ниже результата, таймер не на первом экране (короткая карточка цены после видов спорта, нижняя полоса — только когда её пролистали).
if (V3) WHEEL_ON = false;
// Три плана 1/4/12 недель (1.12): цены и условия из CONFIG.plans, таймер и колесо выключаются флагами там же
const PL = CFG.plans && CFG.plans.on ? CFG.plans : null;
if (PL && !PL.wheel) WHEEL_ON = false;
document.documentElement.lang = LANG;
document.body.classList.add('fv2'); // стили новой воронки (css/beta.css) — только под этим классом
const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

// --- Состояние воронки (свой ключ; данные действующего теста пишутся только при оплате) ---
const KEY = LIVE ? 'sporttest.v2.state' : 'sporttest.beta.state';
let st = { step: 'landing', i: 0, a: {} };
try { st = { ...st, ...(JSON.parse(localStorage.getItem(KEY) || 'null') || {}) }; } catch { /* нет доступа */ }
const set = (patch) => { Object.assign(st, patch); try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* нет доступа */ } };
// События: на основном сайте — в аналитику (store.track → PostHog, Meta, TikTok; ответы о ребёнке не отправляются, только номер шага),
// в тестовой версии — только журнал на устройстве для проверки прогона.
const track = (name, props = {}) => {
  if (LIVE) { try { LV.store.track(name, { ...props, funnel: 'v2' }); } catch { /* аналитика не ломает страницу */ } return; }
  try { (window.__betaLog = window.__betaLog || []).push({ name, ...props, t: Date.now() }); } catch { /* нет */ }
};

let timer = null;
function screen(html, handlers = {}) {
  clearInterval(timer);
  app.innerHTML = `<section class="screen">${html}</section>`;
  window.scrollTo(0, 0);
  app.onclick = (e) => { const a = e.target.closest('[data-act]'); if (!a) return; const fn = handlers[a.dataset.act]; if (fn) fn(a, e); };
}
function toast(text) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = text; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
const betaBar = () => (LIVE ? '' : `<div class="beta-bar"><span>🧪 ${esc(TX.betaBar)}</span><button data-act="reset">${esc(TX.betaReset)}</button></div>`);
const reset = () => { try { localStorage.removeItem(KEY); } catch { /* нет */ } st = { step: 'landing', i: 0, a: {} }; track('restart'); landing(); };

// --- 1. Первый экран ---
function start() { track('quiz_start', { lang: LANG }); warmCamera(false); set({ step: 'quiz', i: 0 }); quiz(); }
function landing() {
  set({ step: 'landing' });
  // Как на действующем тесте: ролик в углу (ребёнок делает упражнения перед камерой) и выделенная строка «вместе с ребёнком»
  screen(funnelLanding({ TX: TXL, lang: LANG, langs: LANGS, href: (l) => (LIVE ? `?lang=${l}` : `beta/?lang=${l}`) }), { start });
}

// --- 2. Анкета: 16 вопросов со смайлами, 2 инфо-экрана ---
const QN = QUIZ.filter((q) => q.id).length;
function quiz() {
  const i = st.i || 0;
  if (i >= QUIZ.length) return quizDone();
  const q = QUIZ[i];
  const go = (d) => { set({ i: i + d }); if (st.i < 0) return landing(); quiz(); };
  if (q.info) return info(q.info, () => go(1), () => go(-1));
  const num = QUIZ.slice(0, i + 1).filter((x) => x.id).length;
  const head = `<div class="qhead"><button class="back" data-act="back" aria-label="${esc(TX.back)}">←</button><div class="progress"><i style="width:${Math.round((num / QN) * 100)}%"></i></div></div><p class="small muted">${esc(TX.progress(num, QN))}</p>`;
  // В аналитику — только номер вопроса, без ответа (политика конфиденциальности: ответы о ребёнке не уходят в аналитику)
  const pick = (b0) => { const b = b0.closest('.opt, .sbtn') || b0; const box = b.parentElement; if (box.dataset.busy) return; box.dataset.busy = '1'; set({ a: { ...st.a, [q.id]: b.dataset.v } }); track('quiz_answer', { q: q.id, n: num }); b.classList.add('sel'); setTimeout(() => go(1), 160); };
  if (q.scale) {
    return screen(`${head}<p class="small muted">${esc(SCALE.q)}</p><h1 class="qtitle">${esc(q.t)}</h1>
      <div class="scale ph-no-capture">${SCALE.em.map((e, n) => `<button class="sbtn${st.a[q.id] === String(n + 1) ? ' sel' : ''}" data-act="pick" data-v="${n + 1}"><i aria-hidden="true">${e}</i><span>${n + 1}</span></button>`).join('')}</div>
      <div class="rate-ends small muted"><span>${esc(SCALE.lo)}</span><span>${esc(SCALE.hi)}</span></div>`, { back: () => go(-1), pick });
  }
  // Одна похвала ближе к концу анкеты, как в тесте мышления
  const praise = num === QN - 3 ? `<p class="praise"><i aria-hidden="true">✨</i><span>${esc(TX.praise(QN - num + 1))}</span></p>` : '';
  screen(`${head}<h1 class="qtitle">${esc(q.t)}</h1>${q.sub ? `<p class="muted">${esc(q.sub)}</p>` : ''}
    <div class="opts ph-no-capture emo${q.two ? ' two' : ''}${q.pics ? ' pics' : ''}">${q.o.map(([v, label, em]) => `<button class="opt${st.a[q.id] === v ? ' sel' : ''}" data-act="pick" data-v="${esc(v)}">${q.pics && PLAY[v] ? PLAY[v] : `<i class="em" aria-hidden="true">${em}</i>`}<span>${esc(label)}</span></button>`).join('')}</div>${praise}`, { back: () => go(-1), pick });
}
// Анкета пройдена: на основном сайте — событие Lead для рекламы (то же, что раньше после 7 вопросов), один раз на прохождение
function quizDone() {
  if (!st.quizDone) {
    set({ quizDone: true });
    track('quiz_done', { n: QN });
    // Конверсия Meta «KT quiz complete» настроена на событие st_prep_shown (в прежней воронке — экран подготовки к камере после анкеты).
    // В новой воронке этого экрана нет, поэтому на том же шаге (анкета пройдена) шлём prep_shown: Meta продолжает учиться на нём.
    track('prep_shown', { n: QN });
    if (LIVE) { try { LV.analytics.sendLead(LV.store.state.sid); } catch { /* нет */ } }
  }
  pre();
}
function info(n, next, back) {
  track('info_seen', { n });
  const p = n === 2 ? profile(st.a) : null;
  const t = n === 2 ? TX.info2.t(lc(QUAL[p.strongest].name)) : TX.info1.t;
  screen(`<div class="qhead"><button class="back" data-act="back" aria-label="${esc(TX.back)}">←</button><div class="progress"><i style="width:${n === 2 ? 75 : 31}%"></i></div></div>
    <div class="info-scr${n === 2 ? ' ph-no-capture' : ''}">${n === 2 ? `<div class="info-ic" aria-hidden="true">${QUAL[p.strongest].ic}</div>` : `<div class="info-art">${INFO1}</div>`}<h1 class="qtitle">${esc(t)}</h1><p class="muted">${esc(n === 2 ? TX.info2.p : TX.info1.p)}</p></div>
    <div class="grow"></div><button class="btn" data-act="go">${esc(TX.next)}</button>`, { go: next, back });
}

// --- 3. Что беспокоит → 4. сбор плана с двумя вопросами ---
function pre() {
  set({ step: 'pre' });
  const stage = st.pre || 'worry';
  if (stage === 'build') return build();
  if (stage === 'done') return result();
  const sel = new Set(st.worries || []);
  screen(`<h1 class="qtitle">${esc(TX.worryQ)}</h1><p class="muted">${esc(TX.worryLead)}</p>
    <div class="opts multi emo ph-no-capture">${WORRIES.map(([k, label, em]) => `<button class="opt${sel.has(k) ? ' sel' : ''}" data-act="tog" data-k="${k}"><i class="em" aria-hidden="true">${em}</i><span>${esc(label)}</span></button>`).join('')}</div>
    <div class="grow"></div><button class="btn" data-act="go">${esc(TX.next)}</button>`, {
    tog: (b0) => { const b = b0.closest('.opt') || b0; const k = b.dataset.k; if (sel.has(k)) sel.delete(k); else sel.add(k); b.classList.toggle('sel', sel.has(k)); set({ worries: [...sel] }); },
    go: () => { set({ worries: [...sel], pre: V3 ? 'done' : 'build' }); track('worries_done', { n: sel.size }); pre(); },
  });
}
function build() {
  const stepOn = (n, w) => { const li = app.querySelector(`.bsteps li[data-n="${n}"]`); if (li) li.classList.add('on'); const bp = app.querySelector('[data-el=bp]'); if (bp) bp.style.width = `${w}%`; };
  const ask = (q) => { const el = app.querySelector('[data-el=bq]'); if (!el) return; el.innerHTML = `<h2 class="bq-t">${esc(q === 'mins' ? TX.minsQ : TX.whenQ)}</h2><div class="opts ph-no-capture">${(q === 'mins' ? TX.mins : TX.when).map((x, n) => `<button class="opt" data-act="bpick" data-q="${q}" data-n="${n}">${esc(x)}</button>`).join('')}</div>`; };
  screen(`<div class="build"><div class="build-art">${BUILD}</div><h1 class="qtitle">${esc(TX.buildTitle)}</h1><div class="progress big"><i data-el="bp" style="width:8%"></i></div>
    <ul class="bsteps">${TX.buildSteps.map((x, n) => `<li data-n="${n}">${esc(x)}</li>`).join('')}</ul><div data-el="bq" class="bq"></div></div>`, {
    bpick: (b) => {
      const n = Number(b.dataset.n), el = app.querySelector('[data-el=bq]');
      if (b.dataset.q === 'mins') { set({ mins: n }); stepOn(1, 66); if (el) el.innerHTML = ''; setTimeout(() => ask('when'), 700); return; }
      set({ when: n }); stepOn(2, 100); if (el) el.innerHTML = '';
      track('plan_built');
      setTimeout(() => { if (st.step !== 'pre') return; set({ pre: 'done' }); result(); }, 1100);
    },
  });
  setTimeout(() => { stepOn(0, 33); ask('mins'); }, 900);
}

// --- Честный таймер цены: один отсчёт на посетителя, обновление страницы его не перезапускает ---
// Юрий 29.11 («делай» после вечернего среза): отсчёт начинается, когда человек впервые видит цену (короткая или полная карточка),
// а не при показе профиля, и стоит, пока ребёнок делает упражнения (родитель из США потерял скидку за 15 минут упражнений).
// До начала отсчёта скидка действует и показано полное время. Один отсчёт на посетителя: обновление страницы его не перезапускает.
const OFFER_MS = OFFER_MIN * 60000;
function startOffer() { if (st.offerAt || st.offerOver) return; set({ offerAt: Date.now() + (st.offerLeft || OFFER_MS), offerLeft: 0 }); }
function pauseOffer() { if (!st.offerAt || st.offerOver) return; const left = st.offerAt - Date.now(); if (left <= 0) set({ offerOver: true }); else set({ offerAt: 0, offerLeft: left }); }
const offerLeftMs = () => (st.offerOver ? 0 : st.offerAt ? Math.max(0, st.offerAt - Date.now()) : (st.offerLeft || OFFER_MS));
const discountOn = () => !st.offerOver && (!st.offerAt || st.offerAt > Date.now());

// --- Честное колесо: случайный угол, 8 секторов по 12,5% → по 25% на 14.99 / 13.99 / 13.49 / 12.99. Какая цена выпала, та и списывается. ---
const WHEEL = [[12.5, 2, '#e0457b'], [12.5, 0, '#ff7a1a'], [12.5, 1.5, '#7a5af5'], [12.5, 1, '#19a37a'], [12.5, 2, '#e0457b'], [12.5, 0, '#ff9a4a'], [12.5, 1.5, '#8f6bff'], [12.5, 1, '#2bb58c']];
const wheelPrice = (off) => Math.round((PRICE.first - off) * 100) / 100;
function wheelHtml() {
  let acc = 0; const stops = [], labels = [];
  for (const [share, off, color] of WHEEL) {
    const a0 = acc * 3.6, a1 = (acc + share) * 3.6; stops.push(`${color} ${a0}deg ${a1}deg`);
    labels.push(`<span style="transform:translate(-50%,-50%) rotate(${(a0 + a1) / 2}deg) translateY(-84px) rotate(90deg)">${esc(money(wheelPrice(off)))}</span>`);
    acc += share;
  }
  const done = st.wheel;
  return `<div class="wheel-box" data-el="wheelbox"><h2>${esc(TX.wheelTitle)}</h2><p class="muted small">${esc(TX.wheelSub)}</p>
    <div class="wheel-wrap"><i class="wheel-pin" aria-hidden="true"></i><div class="wheel${done ? '' : ' tap'}" data-el="wheel"${done ? '' : ' data-act="spin" role="button" tabindex="0"'} style="background:conic-gradient(${stops.join(',')});${done ? `transform:rotate(${-done.a}deg);transition:none` : ''}">${labels.join('')}</div></div>
    ${done ? `<p class="wheel-won"><b>${esc(TX.wheelWon(money(done.price)))}</b><br><span class="small muted">${esc(TX.wheelKeep)}</span></p>` : `<button class="btn" data-act="spin">${esc(TX.wheelBtn)}</button><p class="small muted center">${esc(TX.wheelOdds)}</p>`}</div>`;
}
let spinning = false;
function spin() {
  if (st.wheel || spinning) return;
  spinning = true; setTimeout(() => { spinning = false; }, 4500);
  const sb = app.querySelector('button[data-act=spin]'); if (sb) sb.disabled = true;
  let rnd = Math.random();
  try { const u = new Uint32Array(1); crypto.getRandomValues(u); rnd = u[0] / 4294967296; } catch { /* остаётся Math.random */ }
  const a = rnd * 360; let acc = 0, off = 0;
  for (const [share, o] of WHEEL) { acc += share * 3.6; if (a < acc) { off = o; break; } }
  const el = app.querySelector('[data-el=wheel]');
  if (el) el.style.transform = `rotate(${360 * 5 - a}deg)`;
  setTimeout(() => { set({ wheel: { a: Math.round(a * 10) / 10, price: wheelPrice(off) } }); track('wheel_spin', { amount: wheelPrice(off), currency: CUR }); if (st.step === 'result') { result(); const wb = app.querySelector('[data-el=wheelbox]'); if (wb) wb.scrollIntoView({ block: 'start' }); } }, 4300);
}

// --- Оплата на основном сайте: юридические элементы как в действующем пейволе (js/app.js) ---
// ЕС и немецкая версия: согласие на немедленный доступ (право отказа); подпись кнопки и строка условий — из текстов действующего сайта
// (в Германии кнопка обязана называться «Zahlungspflichtig abonnieren», §312j BGB).
function needWithdrawal() {
  if (!LIVE || !LV.T.paywall.withdrawal) return false;
  if (LANG === 'de') return true;
  try { return /^Europe\//.test(Intl.DateTimeFormat().resolvedOptions().timeZone || ''); } catch { return false; }
}
const LEGAL = { en: ['terms-en.html', 'refund-en.html', 'contact-en.html', 'pricing-en.html', 'privacy-en.html'], de: ['agb-de.html', 'refund-de.html', 'impressum-de.html', 'pricing-de.html', 'privacy-de.html'] }[LANG] || [];
const legalLinks = () => { if (!LIVE) return ''; const C = LV.T.common; return `<nav class="legal-links"><a href="${LEGAL[3]}">${esc(C.pricing)}</a><a href="${LEGAL[0]}">${esc(C.offer)}</a><a href="${LEGAL[1]}">${esc(C.refund)}</a><a href="${LEGAL[4]}">${esc(C.privacy)}</a><a href="${LEGAL[2]}">${esc(C.contacts)}</a></nav>`; };
// Ответы новой анкеты → поля анкеты действующего теста (по ним прежняя программа строит отчёт и тренировки после оплаты)
function liveQuiz(a) {
  return { age: a.age, sex: a.sex, now: a.now, likes: ['team', 'solo', 'music', 'fight'].includes(a.likes) ? a.likes : a.play === 'climb' ? 'climb' : undefined,
    temper: { high: 'active', mid: 'mixed', low: 'calm' }[a.energy], goal: a.goal };
}
function pay(btn, first) {
  const emailEl = app.querySelector('[data-el=email]'), email = emailEl.value.trim();
  if (needWithdrawal()) { const box = app.querySelector('[data-el=withdrawal]'); if (box && !box.checked) { box.scrollIntoView({ block: 'center' }); toast(LV.T.paywall.withdrawalNeeded); return; } }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { emailEl.focus(); emailEl.scrollIntoView({ block: 'center' }); toast(TX.emailBad); return; }
  if (!LIVE) {
    // Тестовая версия: оплаты нет, сразу показываем, что человек получит после неё
    set({ email, paid: { at: Date.now(), price: first, test: true, ...(PL ? { plan: btn.dataset.plan } : {}) } }); track('pay_click_test', { amount: first });
    plan(); toast(TX.testPaid);
    return;
  }
  if (btn.disabled) return;
  btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 4000); // двойное нажатие не создаёт два заказа
  const { store, pay: P } = LV;
  const orderId = P.newOrderId(store.state.sid);
  // Цена с колеса списывается только через свою скидку Paddle; 14.99 — обычная скидка первого платежа; после таймера — полная цена
  const pl = PL ? planById(PL, CUR, btn.dataset.plan) : null; // три плана: сумма и id Paddle только из конфига
  const wheelId = !pl && WHEEL_ON && discountOn() && st.wheel && st.wheel.price < PRICE.first && WHEEL_IDS ? WHEEL_IDS[st.wheel.price.toFixed(2)] : null;
  const amount = pl ? pl.first : wheelId ? st.wheel.price : discountOn() ? PRICE.first : PRICE.regular;
  const ids = pl ? paddleIds(LV.CONFIG.paddleCheckout, CUR, pl.id) : null;
  // Для прежней программы после оплаты: анкета в её формате, результаты упражнений (если были), сумма; шаг 'funnel' — не её экран
  store.setState({ quiz: liveQuiz(st.a), results: (st.moves && st.moves.raw) || null, email, orderId, orderAt: Date.now(), payAmount: amount, payCurrency: CUR, ...(pl ? { payPlan: pl.id } : {}), step: 'funnel',
    funnel: { a: st.a, mins: st.mins, when: st.when, worries: st.worries || [], lang: LANG } });
  set({ email, orderId });
  track('pay_click', pl ? { provider: P.payment.name, plan: pl.id, amount, currency: CUR } : { provider: P.payment.name, amount, discount: amount < PRICE.regular, plan: 'sub', currency: CUR });
  const ret = new URL(location.href); ret.search = ''; ret.hash = '';
  Promise.resolve(P.payment.startCheckout(pl ? { orderId, amount, currency: CUR, lang: LANG, email, discount: true, discountId: ids ? ids.discount : undefined, returnUrl: ret.toString(), plan: pl.id, regular: pl.regular }
    : { orderId, amount, currency: CUR, lang: LANG, email, discount: amount < PRICE.regular, discountId: wheelId || undefined, returnUrl: ret.toString() }))
    .catch(() => { track('pay_error', { provider: P.payment.name }); toast(LV.T.paywall.payError); });
}

// --- 5–6. Бесплатный предварительный профиль и экран цены «план на 30 дней» ---
const bar = ([k, v]) => `<div class="mbar"><span>${QUAL[k].ic} ${esc(QUAL[k].name)}</span><div class="mtrack"><i style="width:${v}%"></i></div></div>`;
const sportCard = (s, open, tag) => { const S = SPORTS[s.sport]; return `<div class="sport${open ? '' : ' locked'}"><span class="tag">${esc(tag)}</span><div class="sp-row"><span class="sp-art">${open ? SPORT_ART[s.sport] : '<span class="sp-lock" aria-hidden="true">🔒</span>'}</span><div class="sp-txt"><b>${esc(open ? S.name : '••••••••••')}</b>${open ? `<span class="small muted">${esc(S.ex)}</span>` : '<span class="small muted blur" aria-hidden="true">••••••••••••••••••</span>'}</div></div>${open ? `<p class="small"><b>${esc(TX.because)}</b> ${esc(s.reasons.map((r) => WHY[r]).filter(Boolean).join(', '))}.</p>` : ''}</div>`; };
// Экран цены с тремя планами (1.12): карточки 1/4/12 недель, условия выбранного плана, email и галочка ЕС у кнопки. Гарантии в условиях спорта нет.
const planOpts = (P) => ({ lang: LANG, cur: CUR, money, fmtDate, product: 'sport', cta: (m) => (LIVE ? P.cta(m) : TX.cta(m)) });
function priceCard3(sel, P) {
  const email = `<label class="email-field"><span class="small">${esc(TX.emailLabel)}</span><input class="field" type="email" inputmode="email" autocomplete="email" data-el="email" value="${esc(st.email || '')}" maxlength="120" placeholder="${esc(TX.emailPh)}"></label>`;
  const wd = needWithdrawal() ? `<label class="check small"><input type="checkbox" data-el="withdrawal"><span>${esc(P.withdrawal)}${P.withdrawalLink ? ` <a href="${P.withdrawalLink.href}" target="_blank" rel="noopener">${esc(P.withdrawalLink.text)}</a>` : ''}</span></label>` : '';
  const rem = `<p class="small muted">🔔 <span data-el="plan-remind">${esc(remindLine(PL, sel, LANG))}</span></p>`;
  return `<div class="price-card no-disc p3" data-el="pc">${plansHtml(PL, { ...planOpts(P), selected: sel.id, extraBeforeBtn: rem + email + wd })}
      <p class="trust small center">🔒 ${esc(LIVE ? P.trust : TX.trust)}</p></div>`;
}
function result() {
  if (st.paid) return plan();
  set({ step: 'result' });
  const p = prof(), on = !(PL && !PL.timer) && discountOn();
  const sel = PL ? planById(PL, CUR, pickId(PL, st.plan3)) : null;
  const won = WHEEL_ON && on && st.wheel ? st.wheel.price : null;
  const first = sel ? sel.first : won || (on ? PRICE.first : PRICE.regular);
  const struck = on && !PL ? PRICE.regular : null;
  const off = struck ? Math.round((1 - first / struck) * 100) : 0;
  const s = p.strongest, [s1, s2] = p.sports;
  const worries = (st.worries || []).filter((k) => COVER[k]);
  const weeks = TX.weeks(lc(SPORTS[s1.sport].name), lc(SPORTS[s2.sport].name));
  const rateMsg = () => (st.rate ? `<p class="small rate-msg">${esc(st.rate >= 4 ? TX.rateHigh : TX.rateLow)}</p>` : '');
  const P = LIVE ? LV.T.paywall : null;
  const miniCard = `<div class="price-mini2" data-el="price-mini"><div><small>${esc(TX.stickyLabel)}</small><b data-el="plan-price">${esc(money(first))}</b>${struck ? ` <s>${esc(money(struck))}</s>` : ''}${on ? `<span class="tchip" data-el="offer-timer2">${esc(mmss(offerLeftMs()))}</span>` : ''}</div><button class="btn" data-act="tocard">${esc(TX.cta2)}</button></div>`;
  const sportsHtml = V3 ? p.sports.map((x, n) => sportCard(x, true, n ? `№ ${n + 1}` : TX.sportOpen)).join('') : `${sportCard(s1, true, TX.sportOpen)}${p.sports.slice(1).map((x) => sportCard(x, false, TX.sportLocked)).join('')}`;
  screen(`${betaBar()}<span class="badge${st.moves ? ' ok' : ''}">${esc(st.moves ? TX.badgeRefined : TX.badge)}</span><h1 class="rtitle">${esc(TX.resultTitle)}</h1>
    <div class="strong ph-no-capture"><small>${esc(TX.strongest)}</small><b>${QUAL[s].ic} ${esc(QUAL[s].name)}</b><span>${esc(QUAL[s].d)}</span></div>
    <h2 class="sec-title">${esc(TX.top3)}</h2><div class="mbars ph-no-capture">${p.top.map(bar).join('')}</div><p class="small muted">${esc(st.moves ? TX.refinedNote : TX.byAnswers)}</p>
    ${V3 ? '' : miniCard}
    ${st.moves ? movesBox() : camBox()}
    <h2 class="sec-title">${esc(TX.sportsTitle)}</h2>
    <div class="sports ph-no-capture">${sportsHtml}</div>
    ${V3 ? miniCard : ''}
    <div class="rate" data-el="rate"><b>${esc(TX.rateQ)}</b><div class="rate-row">${[1, 2, 3, 4, 5].map((n) => `<button class="${st.rate === n ? 'sel' : ''}" data-act="rate" data-n="${n}">${n}</button>`).join('')}</div><div class="rate-ends small muted"><span>${esc(TX.rateLo)}</span><span>${esc(TX.rateHi)}</span></div><div data-el="ratemsg">${rateMsg()}</div></div>
    <div class="paywall" id="paywall"><h2>${esc(TX.planTitle(lc(QUAL[s].name)))}</h2>
    <p class="muted">${esc(V3 ? TX.v3.planSub : TX.planSub(TX.mins[st.mins ?? 1], TX.whenIn[st.when ?? 2]))}</p>
    ${worries.length ? `<div class="cover ph-no-capture"><b class="pv-title">${esc(TX.coverTitle(worries.length))}</b><ul class="points">${worries.map((k) => `<li><span><b>${esc(WORRIES.find((w) => w[0] === k)[1])}.</b> ${esc(COVER[k][0].toUpperCase() + COVER[k].slice(1))}.</span></li>`).join('')}</ul></div>` : ''}
    <ol class="plan weeks ph-no-capture">${weeks.map(([t, x], n) => `<li${n ? ' class="blur" aria-hidden="true"' : ''}><b>${esc(t)}</b><span>${esc(x)}</span></li>`).join('')}</ol>
    <div class="day1"><span class="tag">${esc(TX.day1)}</span><b>${esc(DAY1[s][0])}</b><p>${esc(DAY1[s][1])}</p><p class="small center muted">🔒 ${esc(TX.dayLocked)}</p></div>
    <div class="now-later"><div><b>${esc(TX.nowTitle)}</b><ul>${TX.now.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div><div class="later"><b>${esc(TX.laterTitle)}</b><ul>${TX.later.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></div>
    <div class="inside"><b class="pv-title">${esc(TX.insideTitle)}</b><ul class="points locked-list">${(V3 ? TX.inside.slice(1) : TX.inside).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    ${on && WHEEL_ON ? wheelHtml() : ''}
    ${PL ? priceCard3(sel, P) : `<div class="price-card${struck ? '' : ' no-disc'}">${struck ? `<span class="disc">${esc(TX.discount(off))}</span>` : ''}${on ? `<div class="timer" data-el="offer-timer">${esc(TX.timer(mmss(offerLeftMs())))}</div>` : `<div class="timer over">${esc(TX.timerOver)}</div>`}
      <div class="pc-row"><div><b>${esc(TX.firstLabel)}</b></div><div class="pc-price">${struck ? `<s>${esc(money(struck))}</s>` : ''}<b>${esc(money(first))}</b></div></div>
      <p class="renew">${esc(TX.renew(money(PRICE.regular), fmtDate(Date.now() + PERIOD * DAY)))}</p>
      <label class="email-field"><span class="small">${esc(TX.emailLabel)}</span><input class="field" type="email" inputmode="email" autocomplete="email" data-el="email" value="${esc(st.email || '')}" maxlength="120" placeholder="${esc(TX.emailPh)}"></label>
      ${needWithdrawal() ? `<label class="check small"><input type="checkbox" data-el="withdrawal"><span>${esc(P.withdrawal)}${P.withdrawalLink ? ` <a href="${P.withdrawalLink.href}" target="_blank" rel="noopener">${esc(P.withdrawalLink.text)}</a>` : ''}</span></label>` : ''}
      <button class="btn" data-act="pay">${esc(LIVE ? P.cta(money(first)) : TX.cta(money(first)))}</button>
      ${V3 ? `<ul class="pay-facts">${TX.v3.facts(money(PRICE.regular)).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${LIVE ? '' : `<p class="guarantee small">🛡️ ${esc(TX.guarantee)}</p>`}
      <p class="trust small center">🔒 ${esc(LIVE ? P.trust : TX.trust)}</p></div>
    ${LIVE ? `<p class="fine">${esc(P.fine(money(first), money(PRICE.regular), PERIOD))}</p>` : ''}`}
    <div class="faq"><b class="pv-title">${esc(TX.faqTitle)}</b>${TX.faq.map(([q, a]) => `<details class="fold"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
    <button class="btn" data-act="tocard">${esc(TX.cta2)}</button>
    <p class="small muted">${esc(TX.note)}</p>${legalLinks()}</div>
    <button class="link center" data-act="reset">${esc(TX.again)}</button>
    <div class="sticky-pay" data-el="sticky"><span><b>${esc(TX.stickyLabel)} · <span data-el="plan-price">${esc(money(first))}</span></b>${on ? `<small data-el="sticky-timer">${esc(mmss(offerLeftMs()))}</small>` : ''}</span><button class="btn" data-act="toprice">${esc(TX.stickyBtn)}</button></div>`, {
    reset, cam: runCamera,
    rate: (b) => { set({ rate: Number(b.dataset.n) }); track('rate', { n: st.rate }); b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b)); const m = app.querySelector('[data-el=ratemsg]'); if (m) m.innerHTML = rateMsg(); },
    spin: () => spin(),
    tocard: () => { track('cta2_click'); const c = app.querySelector('.price-card'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    toprice: () => { track('sticky_click'); const c = app.querySelector(st.wheel || !on || !WHEEL_ON ? '.price-card' : '[data-el=wheelbox]'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    pay: (btn) => pay(btn, PL ? (planById(PL, CUR, btn.dataset.plan) || sel).first : first),
  });
  const pcEl = app.querySelector('[data-el=pc]');
  if (PL && pcEl) bindPlans(pcEl, PL, planOpts(P), (id, pl) => {
    set({ plan3: id }); track('plan_pick', { plan: id });
    app.querySelectorAll('[data-el=plan-price]').forEach((x) => { x.textContent = money(pl.first); }); // короткая карточка и нижняя полоса — цена выбранного плана
  });
  const emailEl = app.querySelector('[data-el=email]');
  if (emailEl) emailEl.addEventListener('input', () => set({ email: emailEl.value.trim().slice(0, 120) }));
  const pc = app.querySelector('.price-card'), sticky = app.querySelector('[data-el=sticky]');
  const mini = app.querySelector('[data-el=price-mini]');
  let pcBelow = false, miniPassed = !V3;
  const stickyOn = () => { if (sticky) sticky.classList.toggle('on', pcBelow && miniPassed); };
  if (pc && sticky && 'IntersectionObserver' in window) new IntersectionObserver((es) => { const e = es[es.length - 1]; pcBelow = !e.isIntersecting && e.boundingClientRect.top > 0; stickyOn(); }, { threshold: 0.05 }).observe(pc);
  if (V3 && mini && 'IntersectionObserver' in window) new IntersectionObserver((es) => { const e = es[es.length - 1]; miniPassed = !e.isIntersecting && e.boundingClientRect.top < 0; stickyOn(); }, { threshold: 0 }).observe(mini);
  const seen = () => { if (on) startOffer(); if (!st.priceSeen) { set({ priceSeen: true }); track('price_seen', { amount: first, currency: CUR, ...(sel ? { plan: sel.id } : {}) }); } };
  if ((pc || mini) && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); seen(); } }, { threshold: 0.3 });
    if (mini) io.observe(mini); if (pc) io.observe(pc);
  } else seen();
  if (!st.shown) { track('result_shown', { mode: 'answers' }); track('paywall_shown', { amount: first, currency: CUR, regular: sel ? sel.regular : PRICE.regular, ...(sel ? { plan: sel.id } : {}) }); set({ shown: true }); }
  if (!st.moves) warmCamera(true);
  if (on) timer = setInterval(() => {
    if (!st.offerAt) return; // отсчёт ещё не начат (цену не видели) или стоит на паузе
    const left = offerLeftMs();
    const el = app.querySelector('[data-el=offer-timer]'); if (el) el.textContent = TX.timer(mmss(left));
    const el2 = app.querySelector('[data-el=sticky-timer]'); if (el2) el2.textContent = mmss(left);
    const el3 = app.querySelector('[data-el=offer-timer2]'); if (el3) el3.textContent = mmss(left);
    if (left <= 0) { clearInterval(timer); set({ offerOver: true }); track('offer_timer_end'); if (st.step === 'result') result(); }
  }, 1000);
}

// --- Тест с камерой: уточнение профиля по механике движений ---
// Профиль: по ответам, а после упражнений — пересчитанный с измерениями (js/beta/scoring.js refine)
const prof = () => (st.moves ? refine(st.a, st.moves.q) : profile(st.a));
// Что предстоит ребёнку: кадры из роликов-образцов самого теста (панда показывает упражнения)
const EX_PICS = [['balance-v1', 'balance'], ['high_knees-v1', 'knees'], ['jumping_jack-v1', 'jj'], ['shoulder_taps-v2', 'taps']];
const camBox = () => `<div class="cam-box"><div class="cam-art">${CAM}</div><b>${esc(TX.camTitle)}</b><p>${esc(TX.camLead)}</p>
  <div class="ex-row">${EX_PICS.map(([f, k]) => `<figure><img src="assets/video/${f}.jpg" alt="" loading="lazy" decoding="async"><figcaption>${esc(TX.exPic[k])}</figcaption></figure>`).join('')}</div><ul class="cam-what">${TX.camWhat.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
  <button class="btn" data-act="cam">${esc(TX.camBtn)}</button><p class="small muted center">${esc(TX.camNote)}</p>${TX.camLang ? `<p class="small muted center">${esc(TX.camLang)}</p>` : ''}</div>`;
const factLine = (r) => (r.skipped ? `${(TX.ex[r.key] ? TX.ex[r.key](0, r.target).split(':')[0] : r.key)}: ${TX.exSkipped}`
  : (TX.ex[r.key] ? TX.ex[r.key](r.done, r.target >= 999 ? Math.round(r.capSec || r.elapsedSec || 0) : r.target) : `${r.key}: ${r.done}`) + (r.easy ? ` ${TX.exEasy}` : ''));
const movesBox = () => `<div class="cam-box done ph-no-capture"><b>✅ ${esc(TX.movesTitle)}</b><ul class="cam-what">${st.moves.r.map((r) => `<li>${esc(factLine(r))}</li>`).join('')}</ul>
  <button class="link" data-act="cam">${esc(TX.camBtnAgain)}</button></div>`;
// Упражнения — тот же модуль, что на действующем сайте (js/stage.js).
// Тестовая версия: боевая аналитика не включается (send() в js/analytics.js молчит, пока не вызван initConsent()),
// а записи stage.js на устройстве (состояние и журнал действующего теста, язык) после упражнений возвращаем как было.
const LIVE_KEYS = ['sporttest.v1.state', 'sporttest.v1.events', 'sporttest.lang'];
// Модули упражнений грузим один раз и заранее. Язык упражнений выбирается при загрузке (js/i18n/index.js читает sporttest.lang):
// в тестовой версии на время загрузки ставим её язык и сразу возвращаем прежнее значение. На основном сайте язык уже общий.
let modsP = null;
function putLang(v) { try { if (v == null) localStorage.removeItem('sporttest.lang'); else localStorage.setItem('sporttest.lang', v); } catch { /* нет */ } }
function loadMods() {
  if (modsP) return modsP;
  let prev = null;
  if (!LIVE) { try { prev = localStorage.getItem('sporttest.lang'); } catch { /* нет */ } putLang(STAGE_LANG); }
  modsP = Promise.all([import('../stage.js?v=c12910b-mx4rbyg2'), import('../scoring.js?v=c12910b-mx4rbyg2'), import('../store.js?v=c12910b-mx4rbyg2'), import('../pose.js?v=c12910b-mx4rbyg2')]);
  modsP.then(() => { if (!LIVE) putLang(prev); }, () => { if (!LIVE) putLang(prev); modsP = null; });
  return modsP;
}
// Ускорение камеры (Юрий 29.11): с начала анкеты в фоне качаются модуль упражнений, модель позы (~20 МБ) и ролики-образцы;
// на экране результата модель уже запускается, так что после кнопки остаётся только разрешить камеру.
function warmCamera(full) {
  loadMods().then(([stage, , , pose]) => {
    try { stage.prefetchVideos(); } catch { /* нет */ }
    const p = pose.prefetchPose();
    if (full) Promise.resolve(p).then(() => pose.preloadPose()).catch(() => {});
  }).catch(() => {});
}
let camBusy = false;
async function runCamera() {
  if (camBusy) return; camBusy = true;
  const back = st.paid ? plan : result;
  const saved = {};
  if (!LIVE) for (const k of LIVE_KEYS) { try { saved[k] = localStorage.getItem(k); } catch { /* нет */ } }
  const restore = () => { if (LIVE) return; for (const k of LIVE_KEYS) { try { if (saved[k] == null) localStorage.removeItem(k); else localStorage.setItem(k, saved[k]); } catch { /* нет */ } } };
  track('camera_cta', { n: st.moves ? 2 : 1 });
  let stage, sc, store;
  try { [stage, sc, store] = await loadMods(); }
  catch { restore(); camBusy = false; toast(TX.camLoadErr); return; }
  clearInterval(timer);
  pauseOffer();
  const age = st.a.age || '6-8';
  store.setState({ quiz: { ...(store.state.quiz || {}), age } });
  stage.startStage({
    done: (results, mode) => {
      restore(); camBusy = false;
      const pr = sc.buildProfile(results, age);
      const r = results.map((x) => ({ key: x.key, done: x.done, target: x.target, capSec: x.capSec, elapsedSec: x.elapsedSec, skipped: !!x.skipped, easy: !!x.easy }));
      // raw — полные результаты (числа, без видео) для отчёта прежней программы после оплаты
      set({ moves: { r, q: pr.qualities, at: Date.now(), ...(LIVE ? { raw: results } : {}) } });
      track('test_done', { mode: mode || 'live', done: r.map((x) => `${x.key}:${x.skipped ? 'skip' : x.done}`).join(',') });
      calc(back);
    },
    exit: () => { restore(); camBusy = false; back(); },
  });
}
function calc(next) {
  screen(`<div class="build"><h1 class="qtitle">${esc(TX.calcTitle)}</h1><div class="progress big"><i data-el="bp" style="width:8%"></i></div>
    <ul class="bsteps">${TX.calcSteps.map((x, n) => `<li data-n="${n}">${esc(x)}</li>`).join('')}</ul></div>`);
  TX.calcSteps.forEach((x, n) => setTimeout(() => { const li = app.querySelector(`.bsteps li[data-n="${n}"]`); if (li) li.classList.add('on'); const bp = app.querySelector('[data-el=bp]'); if (bp) bp.style.width = `${Math.round(((n + 1) / TX.calcSteps.length) * 100)}%`; }, 700 * (n + 1)));
  setTimeout(() => { next(); window.scrollTo(0, 0); }, 700 * (TX.calcSteps.length + 1));
}

// --- 7. Тестовая версия: после «оплаты» показываем, что человек получит. На основном сайте после оплаты — прежняя программа (js/app.js). ---
function plan() {
  set({ step: 'plan' });
  const p = prof(), s = p.strongest, [s1, s2] = p.sports;
  const weeks = TX.weeks(lc(SPORTS[s1.sport].name), lc(SPORTS[s2.sport].name));
  screen(`${betaBar()}<span class="badge">${esc(TX.paidBadge)}</span><h1 class="rtitle">${esc(TX.paidTitle)}</h1>
    <div class="strong"><small>${esc(TX.strongest)}</small><b>${QUAL[s].ic} ${esc(QUAL[s].name)}</b><span>${esc(QUAL[s].d)}</span></div>
    ${st.moves ? movesBox() : camBox()}
    <h2 class="sec-title">${esc(TX.sportsTitle)}</h2><div class="sports">${p.sports.map((x, n) => sportCard(x, true, `№ ${n + 1}`)).join('')}</div>
    <h2 class="sec-title">${esc(TX.top3)}</h2><div class="mbars">${p.strengths.slice(0, 5).map(bar).join('')}</div><p class="small muted">${esc(st.moves ? TX.refinedNote : TX.byAnswers)}</p>
    <ol class="plan weeks">${weeks.map(([t, x]) => `<li><b>${esc(t)}</b><span>${esc(x)}</span></li>`).join('')}</ol>
    <div class="day1"><span class="tag">${esc(TX.day1)}</span><b>${esc(DAY1[s][0])}</b><p>${esc(DAY1[s][1])}</p></div>
    <div class="inside"><b class="pv-title">${esc(TX.checklistTitle)}</b><ul class="points">${TX.checklist.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    <p class="small muted">${esc(TX.note)}</p>`, { reset, cam: runCamera });
}

// --- Запуск: продолжаем с места остановки ---
function route() {
  if (st.paid && !LIVE) return plan();
  if (st.step === 'quiz') return quiz();
  if (st.step === 'pre') return pre();
  if (st.step === 'result' && st.a && st.a.age) return result();
  landing();
  // Кнопку Start могли нажать на вшитом первом экране ещё до загрузки программы (index.html ставит отметку) — продолжаем сразу
  if (window.__ktStart) { window.__ktStart = 0; start(); }
}
if (LIVE) {
  try { LV.analytics.initConsent(); } catch { /* нет */ }
  const q = new URLSearchParams(location.search);
  track('open', { ref: document.referrer ? (() => { try { return new URL(document.referrer).hostname; } catch { return ''; } })() : '', utm: q.get('utm_source') || '' });
}
route();
window.__beta = { state: () => st, reset };
