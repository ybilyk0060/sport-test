// Тест «Возраст мозга» (страница brain.html, свой сайт собирает tools/build-brain-site.mjs).
// Воронка: первый экран → анкета (возраст и 7 вопросов) → 4 задания (память, внимание, скорость, счёт) → возраст мозга →
// сбор плана → экран цены (3 плана подписки) → оплата → кабинет: тренировка дня, повторный тест раз в неделю, прогресс.
// Общие с остальными тестами: настройки (config.js → CONFIG.brain), оплата Paddle (payment.js), подписка на сервере (subapi.js),
// аналитика и согласие на cookie (analytics.js). События идут с префиксом brain_. Состояние — braintest.v1.state, sid посетителя общий.
// Режим предпросмотра (CONFIG.brain.live = false): оплата на тестовом экране, сервер и аналитика не трогаются.

import { CONFIG } from '../config.js?v=e72c57b-mx4idzq1';
import { payment, newOrderId, loadPaddle } from '../payment.js?v=e72c57b-mx4idzq1';
import { track as trackRaw, state as visitor } from '../store.js?v=e72c57b-mx4idzq1';
import { initConsent, sendLead, screenView } from '../analytics.js?v=e72c57b-mx4idzq1';
import * as subapi from '../subapi.js?v=e72c57b-mx4idzq1';
import { UI, LANG_NAMES } from './texts.js?v=e72c57b-mx4idzq1';
import { score, SKILLS, GAME_SKILL, dailyPlan, dayNumber, streak, retestDue, nextRetestIn, UNLOCK, weekOf, stageOf, isOpen, levelBoost } from './scoring.js?v=e72c57b-mx4idzq1';
import { play, META, TEST_TASKS, FULL_TEST_TASKS } from './games.js?v=e72c57b-mx4idzq1';
import { PAY_ICONS } from './payicons.js?v=e72c57b-mx4idzq1';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const DAY = 86400000;
const B = CONFIG.brain;
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
// Короткие раунды игр для сквозного прогона (tools/e2e-brain.mjs): только на localhost, по ?fast=1
const FAST = LOCAL && (() => { try { if (params.get('fast')) sessionStorage.setItem('brain.fast', params.get('fast')); return sessionStorage.getItem('brain.fast') === '1'; } catch { return false; } })();

// --- Живой режим: только когда владелец включил и в Paddle заведены цены ---
const IDS = (B.paddle && B.paddle.prices) || {};
// На localhost всегда предпросмотр (сквозные тесты и разработка не трогают оплату и аналитику); живой режим там — только по ?live=1
const LIVE = !!B.live && !!(IDS.USD && IDS.USD.w1 && IDS.USD.w4 && IDS.USD.w12) && CONFIG.paymentProvider === 'paddle' && (!LOCAL || params.get('live') === '1');
// Доступ владельца: ?pass=yb7k2m открывает полный результат без оплаты на этом устройстве (?pass=off — выключить). Без аналитики и без +1 в счётчик.
const OWNER = (() => { try { const q = params.get('pass'); if (q === 'yb7k2m') localStorage.setItem('brain.owner', '1'); if (q === 'off') localStorage.removeItem('brain.owner'); return localStorage.getItem('brain.owner') === '1'; } catch { return false; } })();
if (B.subFn) subapi.useFn(B.subFn); // своя копия функции подписки (brain-test-sub)
const SERVER = LIVE && subapi.subOn();

// --- Язык: ?lang=…, затем сохранённый выбор, затем язык браузера, затем CONFIG.brain.defaultLang. В живом режиме открыты только языки
// из CONFIG.brain.langs (для них есть страница условий и письма). В предпросмотре доступны все языки из texts.js. Переключатель на первом
// экране показывается, когда языков больше одного. ---
const LANGS = Object.keys(UI).filter((l) => !LIVE || (B.langs || ['en']).includes(l));
const LANG_KEY = 'braintest.lang';
function pickLang() {
  const ok = (l) => (l && LANGS.includes(l) ? l : null);
  // Русский на живом сайте — только по прямой ссылке ?lang=ru (для владельца): в переключателе его нет, страницы условий на русском нет
  const okLink = (l) => ok(l) || (l === 'ru' && UI.ru ? 'ru' : null);
  const q = okLink(params.get('lang'));
  let saved = null;
  try { if (q) localStorage.setItem(LANG_KEY, q); saved = localStorage.getItem(LANG_KEY); } catch { /* нет доступа */ }
  if (saved === 'ru') return 'ru';
  // Язык браузера: первый из списка предпочтений, для которого есть перевод (de-AT → de, fr-CA → fr)
  const nav = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || '']).map((x) => String(x).slice(0, 2).toLowerCase()).map(ok).find(Boolean);
  return q || ok(saved) || nav || ok(B.defaultLang) || LANGS[0] || 'en';
}
let LANG = pickLang();
let T = UI[LANG];
function setLang(l) {
  if (!LANGS.includes(l) || l === LANG) return;
  LANG = l; T = UI[l];
  try { localStorage.setItem(LANG_KEY, l); } catch { /* нет доступа */ }
  document.title = T.title; document.documentElement.lang = T.lang;
}
const langSwitch = () => (LANGS.length < 2 ? '' : `<div class="b-langs">${LANGS.map((l) => `<button${l === LANG ? ' class="on"' : ''} data-act="lang" data-k="${l}">${esc(LANG_NAMES[l] || l)}</button>`).join('')}</div>`);

// --- Валюта: по часовому поясу, затем по региону языка. Проверка: ?cur=GBP ---
function pickCur() {
  const q = params.get('cur');
  if (q && B.prices[q]) return q;
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* нет */ }
  const reg = (/-([A-Za-z]{2})$/.exec(navigator.language || '') || [])[1] || '';
  if (tz === 'Europe/London' || tz === 'Europe/Belfast') return 'GBP';
  if (tz.startsWith('Australia/')) return 'AUD';
  if (tz === 'Pacific/Auckland' || tz === 'Pacific/Chatham') return 'NZD';
  if (/^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Montreal|Moncton)$/.test(tz)) return 'CAD';
  if (tz.startsWith('Europe/') && !/Kyiv|Kiev|Moscow|Minsk|Istanbul/.test(tz)) return 'EUR';
  if (!tz) return { GB: 'GBP', AU: 'AUD', NZ: 'NZD', CA: 'CAD', IE: 'EUR', DE: 'EUR', FR: 'EUR', NL: 'EUR' }[reg.toUpperCase()] || 'USD';
  return 'USD';
}
const CUR0 = pickCur();
// В живом режиме валюта без id цен Paddle платит в долларах
const CUR = LIVE && !(IDS[CUR0] && IDS[CUR0].w1 && IDS[CUR0].w4 && IDS[CUR0].w12) ? 'USD' : CUR0;
const PRICE = B.prices[CUR];
// Формат денег и дат: на английском — по стране валюты, на остальных языках — по языку (29,99 $ · 24 февраля)
const CUR_LOC = { USD: 'en-US', GBP: 'en-GB', EUR: 'en-IE', AUD: 'en-AU', NZD: 'en-NZ', CAD: 'en-CA' }[CUR] || 'en-US';
const loc = () => (LANG === 'en' ? CUR_LOC : LANG);
const money = (n) => new Intl.NumberFormat(loc(), { style: 'currency', currency: CUR, minimumFractionDigits: 2 }).format(n);
const fmtDate = (t) => new Date(t).toLocaleDateString(loc(), { day: 'numeric', month: 'long' });
const planOf = (id) => B.plans.find((p) => p.id === id) || B.plans.find((p) => p.id === B.defaultPlan);
// Скидка на первый платёж, пока идёт таймер после первого результата. Срок (st.dealUntil) ставится один раз и не перезапускается.
const DEAL = B.deal && B.deal.discountId && B.deal.percent > 0 && B.deal.minutes > 0 ? B.deal : null;
// Вход по низкой цене: первый платёж недельного плана фиксированный (своя скидка Paddle на валюту)
const INTRO = DEAL && DEAL.intro && DEAL.intro.prices[CUR] && DEAL.intro.discountIds[CUR] ? DEAL.intro : null;
// Закрытый результат: первые 4 недели по низкой цене, дальше обычная цена плана (CONFIG.brain.paywall). Нет цены или скидки для валюты — прежний экран
const PW = B.paywall && B.paywall.prices && B.paywall.prices[CUR] && B.paywall.discountIds && B.paywall.discountIds[CUR] && IDS[CUR] && IDS[CUR][B.paywall.plan] ? B.paywall : null;
const isIntro = (id) => !!(INTRO && id === INTRO.plan);
const dealOn = () => !!(DEAL && st.dealUntil && Date.now() < st.dealUntil);
const dealPrice = (p) => Math.round((p - Math.round(p * DEAL.percent) / 100) * 100) / 100; // как в Paddle: скидка округляется до цента и вычитается из цены
const mmss = (ms) => { const n = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; };
// ЕС и Великобритания: строка о немедленном доступе у кнопки оплаты
const needWithdrawal = () => { try { return /^Europe\//.test(Intl.DateTimeFormat().resolvedOptions().timeZone || ''); } catch { return false; } };

// Страница условий: своя на каждом языке запуска; для остальных (русский предпросмотр) — английская
const DOCS = ['en', 'de', 'fr'];
const legalUrl = (k) => `legal-brain-${DOCS.includes(LANG) ? LANG : 'en'}.html#${k}`;
const legalLinks = () => `<nav class="legal-links">${['pricing', 'terms', 'refund', 'privacy', 'contact'].map((k) => `<a href="${legalUrl(k)}">${esc(T.legal[k])}</a>`).join('')}<a href="?cancel=1">${esc(T.sub.cancelLink)}</a></nav>`;

// --- Состояние ---
const KEY = 'braintest.v1.state';
const fresh = () => ({ step: 'landing', i: 0, age: null, quiz: {}, task: 0, raw: {}, result: null, testedAt: 0, ages: [], focus: null, mins: null, when: null, b: 0,
  plan: B.defaultPlan, email: '', orderId: null, orderAt: 0, payAmount: null, payPlan: null, pending: null, pendingAt: 0, sub: null, subToken: null,
  done: {}, doneDays: [], stats: {}, startedAt: Date.now() });
let st = fresh();
try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v && typeof v === 'object') st = { ...fresh(), ...v }; } catch { /* нет доступа */ }
const set = (patch) => { Object.assign(st, patch); try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* нет доступа */ } if (patch.step && LIVE) screenView('brain', patch.step, LANG); return st; };
// У подписчика каждое событие несёт номер дня подписки: по нему видно удержание и день отмены. В предпросмотре аналитика молчит.
const track = (name, props = {}) => (LIVE && !OWNER ? trackRaw(`brain_${name}`, { app: 'brain', lang: LANG, ...(st.sub && st.sub.startedAt ? { day: dayNumber(st.sub.startedAt) } : {}), ...props }) : undefined);

// --- Экран ---
let game = null; // идущая игра: при смене экрана останавливается
let onBack = null;
window.addEventListener('popstate', () => { if (onBack) onBack(); });
function screen(html, handlers = {}, cls = '') {
  if (game) { game.stop(); game = null; }
  onBack = null;
  app.innerHTML = `<section class="screen brain ${cls}">${html}</section>`;
  app.firstElementChild.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b && handlers[b.dataset.act]) handlers[b.dataset.act](b, e);
  });
  window.scrollTo(0, 0);
}
function toast(text) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}
const cleanUrl = () => { try { history.replaceState(null, '', location.pathname); } catch { /* нет */ } };
const pushHist = () => { try { history.pushState(null, ''); } catch { /* нет */ } };
// Разовая покупка результата (plan 'once', 03.12.2026) открывает только результат; тренировки — подписка
const ONCE = B.once && B.once.enabled !== false && B.once.prices && B.once.ids ? B.once : null;
const isOnce = () => !!(st.sub && st.sub.plan === 'once' && Date.now() < st.sub.paidUntil);
// Честная модель (05.12.2026): цена на первом экране; в разовую покупку входят тренировки на TRAIN_DAYS дней от оплаты
const UPFRONT = !!(ONCE && ONCE.upfront && ONCE.prices[CUR] && ONCE.ids[CUR]);
const TRAIN_DAYS = (ONCE && Number(ONCE.trainDays)) || 0;
const trainUntil = () => (st.sub ? st.sub.startedAt + TRAIN_DAYS * DAY : 0);
const onceTrain = () => isOnce() && TRAIN_DAYS > 0 && Date.now() < trainUntil();
const subActive = () => !!(st.sub && Date.now() < st.sub.paidUntil && (st.sub.plan !== 'once' || onceTrain()));
const emailOk = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
const SK_ICON = { memory: '🧠', focus: '🎯', speed: '⚡', math: '➕' };
const unit = (id, v) => T.unit[META[id].unit](v);
const previewBar = () => (LIVE ? '' : `<div class="b-preview">${esc(T.pay.preview)}</div>`);

// --- Первый экран ---
const ART = `<svg class="b-hero-art" viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3657e0"/><stop offset="1" stop-color="#6a45d8"/></linearGradient></defs>
  <circle cx="100" cy="100" r="92" fill="#e3e9ff"/><circle cx="100" cy="100" r="70" fill="url(#bg)"/>
  <g stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".55"><path d="M62 92l26-22 30 14 22-18"/><path d="M62 92l22 30 34-10 22 16"/><path d="M88 70l-4 52M118 84v28"/></g>
  <g fill="#fff"><circle cx="62" cy="92" r="7"/><circle cx="88" cy="70" r="7"/><circle cx="118" cy="84" r="7"/><circle cx="140" cy="66" r="7"/><circle cx="84" cy="122" r="7"/><circle cx="118" cy="112" r="7"/><circle cx="140" cy="128" r="7"/></g></svg>`;
// Настоящий счётчик прошедших тест (Supabase). +1 — один раз за прохождение; показ — только если сервер ответил и чисел не меньше CNT.min
const CNT = B.counter && B.counter.url ? B.counter : null;
const cntHead = () => ({ apikey: CNT.key, Authorization: `Bearer ${CNT.key}`, 'Content-Type': 'application/json' });
function counterInc() { if (!CNT || !LIVE || OWNER) return; try { fetch(CNT.url + 'brain_done_inc', { method: 'POST', headers: cntHead(), body: '{}', keepalive: true }).catch(() => {}); } catch { /* нет */ } }
function counterShow() {
  if (!CNT) return;
  fetch(CNT.url + 'brain_done_stats', { method: 'POST', headers: cntHead(), body: '{}' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!d || !(Number(d.total) >= (CNT.min || 0))) return;
    const total = Number(d.total), C = T.land.cnt, fmt = (n) => n.toLocaleString(LANG);
    app.querySelectorAll('[data-el=count]').forEach((el) => {
      el.innerHTML = `<div class="cnt1"><span class="cnt-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5"/><circle cx="17" cy="9" r="2.6"/><path d="M16.2 14.2c2.6-.2 4.4 1.4 4.8 4.3"/></svg></span><div class="cnt-txt"><b data-to="${total}">0</b><span>${esc(C.total)}</span></div><div class="live"><i></i>${esc(C.live)}</div></div>`;
      el.hidden = false;
      // плавный счёт от 0 до настоящего числа (0,9 с)
      const bs = el.querySelectorAll('b[data-to]'), t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - k, 3); bs.forEach((b) => { b.textContent = fmt(Math.round(Number(b.dataset.to) * e)); }); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }).catch(() => {});
}

function landing() {
  set({ step: 'landing' }); setTimeout(counterShow, 0);
  const U = UPFRONT ? T.land.paid : null, up = U ? money(ONCE.prices[CUR]) : '';
  const pro = `<div class="b-pro"><span class="b-pro-ic" aria-hidden="true">🚀</span><div><b>${esc(T.land.pro.h)}</b><span>${esc(T.land.pro.sub)}</span></div></div>`;
  // Честная модель: цена и состав покупки — на первом экране, до кнопки. Абзац-описание уступает место карточке цены (те же факты — в плитках ниже)
  const head = U ? `<div class="b-paid"><span class="b-paid-tag"><i aria-hidden="true">✓</i>${esc(U.tag)}</span>
      <div class="b-paid-row"><b class="b-paid-price">${esc(up)}</b><div><b>${esc(U.what)}</b><span>${esc(U.sub)}</span></div></div>
      <div class="b-paid-list"><p class="b-paid-end"><i aria-hidden="true">✓</i>${esc(U.end)}</p>
      ${TRAIN_DAYS ? `<p><i aria-hidden="true">＋</i>${esc(U.inc(TRAIN_DAYS))}</p>` : ''}</div></div>${pro}</div>
    <button class="btn" data-act="start">${esc(T.land.cta)}</button>
    <p class="small muted center b-paid-when">${esc(U.when)}</p>
    <div class="b-counter" data-el="count" hidden></div>`
    : `${pro}
    <p class="promise">${esc(T.land.sub)}</p></div>
    <div class="b-counter" data-el="count" hidden></div>
    <button class="btn" data-act="start">${esc(T.land.cta)}</button>`;
  screen(`${langSwitch()}<div class="hero${U ? ' b-hero-paid' : ''}">${ART}<span class="tag">${esc(T.land.kicker)}</span><h1>${esc(T.land.h1)}</h1>
    ${head}
    <ul class="b-facts">${T.land.facts.map(([b, t]) => `<li><b>${esc(b)}</b><span>${esc(t)}</span></li>`).join('')}</ul>
    <p class="small muted center">${esc(T.land.pro.note)} ${esc(T.land.note)}</p>
    <div class="grow"></div>
    ${LIVE ? '' : `<details class="fold b-demo"><summary>${esc(T.demo.h)}</summary><p class="small muted">${esc(T.demo.lead)}</p>
      <button class="btn line" data-act="demo" data-k="result">${esc(T.demo.result)}</button><button class="btn line" data-act="demo" data-k="offer">${esc(T.demo.offer)}</button>
      <button class="btn line" data-act="demo" data-k="paid" data-d="1">${esc(T.demo.day1)}</button><button class="btn line" data-act="demo" data-k="paid" data-d="9">${esc(T.demo.day9)}</button>
      <button class="btn ghost" data-act="demo" data-k="reset">${esc(T.demo.reset)}</button></details>`}
    <button class="link center" data-act="restore">${esc(T.pay.restore)}</button>
    ${legalLinks()}`, {
    start: () => { track('quiz_start'); set({ step: 'quiz', i: 0 }); quiz(); },
    restore: () => restore(),
    demo: (b) => demoGo(b.dataset.k, Number(b.dataset.d) || 1),
    lang: (b) => { setLang(b.dataset.k); landing(); },
  });
}

// --- Анкета: возраст + 7 вопросов. На результат влияют только задания; ответы идут в советы и план. ---
const qSteps = () => ['age', ...T.quiz.items.map((q) => q.id)];
function quiz() {
  const all = qSteps(), i = Math.min(st.i || 0, all.length - 1), id = all[i];
  const head = `<div class="qhead"><button class="back" data-act="back" aria-label="${esc(T.common.back)}">←</button><div class="progress"><i style="width:${Math.round(((i + 1) / (all.length + 4)) * 100)}%"></i></div><span class="small muted">${esc(T.quiz.count(i + 1, all.length))}</span></div>`;
  const next = () => {
    track('quiz_answer', { q: i + 1 });
    pushHist();
    if (i + 1 >= all.length) { track('quiz_done'); set({ step: 'tasks', task: 0 }); return tasksInfo(); }
    set({ i: i + 1 }); quiz();
  };
  const back = () => { if (i === 0) return landing(); set({ i: i - 1 }); quiz(); };
  if (id === 'age') {
    const ok = () => {
      const el = app.querySelector('[data-el=age]'), v = Math.round(Number(el.value));
      if (!(v >= 18 && v <= 99)) { toast(T.quiz.ageBad); el.focus(); return; }
      set({ age: v }); next();
    };
    screen(`${head}<h1 class="qtitle">${esc(T.quiz.ageQ)}</h1><p class="muted">${esc(T.quiz.ageLead)}</p>
      <input class="field b-age-in" data-el="age" type="number" inputmode="numeric" pattern="[0-9]*" min="18" max="99" placeholder="${esc(T.quiz.agePh)}" value="${st.age || ''}" autocomplete="off">
      <div class="grow"></div><button class="btn" data-act="ok">${esc(T.common.next)}</button>`, { back, ok });
    const el = app.querySelector('[data-el=age]');
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
    onBack = back;
    return;
  }
  const q = T.quiz.items.find((x) => x.id === id), sel = st.quiz[id];
  screen(`${head}<h1 class="qtitle">${esc(q.text)}</h1>
    <div class="opts emo ph-no-capture">${q.options.map((x, n) => `<button class="opt${sel === n ? ' sel' : ''}" data-act="pick" data-n="${n}"><i class="em" aria-hidden="true">${q.em[n] || ''}</i><span>${esc(x)}</span></button>`).join('')}</div>`, {
    back,
    pick: (b0) => { const b = b0.closest('.opt') || b0, box = b.parentElement; if (box.dataset.busy) return; box.dataset.busy = '1'; set({ quiz: { ...st.quiz, [id]: Number(b.dataset.n) } }); b.classList.add('sel'); setTimeout(next, 120); },
  });
  onBack = back;
}

// --- Задания теста ---
const dots = (i, n) => `<div class="b-dots">${[...Array(n).keys()].map((k) => `<i${k <= i ? ' class="on"' : ''}></i>`).join('')}</div>`;
function tasksInfo() {
  const I = T.quiz.info;
  screen(`<div class="b-intro"><span class="tag">${esc(I.h)}</span><p>${esc(I.p)}</p><p class="muted">${esc(I.note)}</p><p class="muted">${esc(T.tasks.lead)}</p></div>
    <div class="grow"></div><button class="btn" data-act="go">${esc(T.common.next)}</button>`, { go: () => { track('tasks_info'); taskIntro(); } });
  onBack = () => { set({ step: 'quiz' }); quiz(); };
}
// kind: 'test' — первое прохождение, 'retest' — еженедельный замер подписчика
// Значки способов оплаты (настоящие знаки из набора simple-icons), с названием для чтения с экрана
const payIcons = () => PAY_ICONS.map((x) => `<i title="${esc(x.name)}"><svg viewBox="0 0 24 24" role="img" aria-label="${esc(x.name)}" fill="${x.hex}"><path d="${x.path}"/></svg></i>`).join('');
const taskList = (kind) => (kind === 'test' ? FULL_TEST_TASKS : TEST_TASKS);
const isCore = (gid) => TEST_TASKS.some(([, g]) => g === gid);
function taskIntro(kind = 'test') {
  const LIST = taskList(kind), i = Math.min(st.task || 0, LIST.length - 1), [skill, gid] = LIST[i];
  const X = T.tasks.intro[gid] || { h: T.games[gid].name, p: T.games[gid].how };
  if (kind === 'test') set({ step: 'tasks' });
  screen(`${dots(i, LIST.length)}<div class="b-intro"><span class="small muted">${esc(T.tasks.step(i + 1, LIST.length))}</span><div class="ic" aria-hidden="true">${SK_ICON[skill]}</div><h1>${esc(X.h)}</h1><p>${esc(X.p)}</p></div>
    <div class="grow"></div><button class="btn" data-act="go">${esc(T.tasks.go)}</button>${kind === 'retest' ? `<button class="link center" data-act="quit">${esc(T.daily.home)}</button>` : ''}`, {
    go: () => runTask(kind),
    quit: () => { set({ task: 0, rraw: null }); home(); },
  });
  if (kind === 'test') onBack = () => { if (i === 0) tasksInfo(); else taskIntro(kind); };
}
async function runTask(kind) {
  const LIST = taskList(kind), i = st.task || 0, [skill, gid] = LIST[i];
  screen('<div class="g-host" data-el="host" style="display:flex;flex-direction:column;flex:1"></div>');
  onBack = () => taskIntro(kind); // «назад» во время задания: задание начинается заново
  pushHist();
  track(kind === 'retest' ? 'retest_task_start' : 'task_start', { n: i + 1, skill });
  const g = play(gid, app.querySelector('[data-el=host]'), { T, mode: 'test', fast: FAST, mem: st.clockMem || null });
  game = g;
  let res;
  try { res = await g.done; } catch (e) { if (g.isStop(e)) return; throw e; }
  game = null;
  const key = kind === 'retest' ? 'rraw' : 'raw';
  if (isCore(gid)) set({ [key]: { ...(st[key] || {}), [skill]: res.raw }, task: i + 1 });
  else set({ ...(res.main != null ? { extra: { ...(st.extra || {}), [gid]: res.main } } : {}), ...(res.keep ? { clockMem: res.keep } : {}), task: i + 1 }); // дополнительное измерение: в возраст мозга не входит
  track(kind === 'retest' ? 'retest_task_done' : 'task_done', { n: i + 1, skill, gid, value: res.main });
  if (i + 1 < LIST.length) return taskIntro(kind);
  return kind === 'retest' ? finishRetest() : finishTest();
}
// Сырые числа заданий одной строкой — для пересчёта возрастных кривых по своим данным
const rawProps = (raw) => ({ m_span: raw.memory && raw.memory.span, f_rt: raw.focus && raw.focus.rt, f_acc: raw.focus && raw.focus.acc, s_rt: raw.speed && raw.speed.rt, a_right: raw.math && raw.math.right, a_wrong: raw.math && raw.math.wrong });
function finishTest() {
  const result = score(st.raw, st.age), now = Date.now();
  if (!result) return landing();
  set({ result, testedAt: now, ages: [{ t: now, age: result.brainAge, levels: result.levels, skillAges: result.skillAges }], step: 'result', task: 0, ...(DEAL && !st.dealUntil ? { dealUntil: now + DEAL.minutes * 60000 } : {}) }); // перезагрузка во время подсчёта вернёт на результат
  track('test_done', { age: st.age, brain: result.brainAge, delta: result.delta, ...rawProps(st.raw) });
  counterInc();
  if (LIVE) sendLead(visitor.sid + '-b', 'brain_test_complete');
  calc(() => result_());
}
function calc(then, C = T.calc) {
  const steps = C.steps || C.buildSteps;
  screen(`<div class="center calc"><div class="spinner"></div><h2>${esc(C.h || C.building)}</h2><ul>${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>`);
  const lis = app.querySelectorAll('.calc li');
  let k = 0;
  const per = Math.max(380, Math.round((CONFIG.calcMs || 3200) / (lis.length + 1)));
  const tick = setInterval(() => { if (lis[k]) lis[k].classList.add('on'); k++; if (k > lis.length) { clearInterval(tick); then(); } }, per);
}

// --- Результат: число и два навыка открыты, разбор по навыкам закрыт ---
const deltaLine = (r) => (r.delta == null ? '' : r.delta < 0 ? T.result.younger(-r.delta) : r.delta > 0 ? T.result.older(r.delta) : T.result.same);
const ageCard = (r) => `<div class="b-age ph-no-capture"><span class="lbl">${esc(T.result.h)}</span><div class="num">${r.brainAge}<small>${esc(T.result.years(r.brainAge))}</small></div>${r.delta == null ? '' : `<span class="delta">${esc(deltaLine(r))}</span>`}${r.realAge ? `<span class="real">${esc(T.result.real(r.realAge))}</span>` : ''}</div>`;
// Навыки: полоска (50 — как у ровесников) и «возраст навыка». До оплаты — размыто, настоящие числа в разметку не попадают.
const bars = (x, locked = false) => `<div class="b-bars${locked ? ' locked' : ''} ph-no-capture"${locked ? ' aria-hidden="true"' : ''}>${SKILLS.map((k, n) => `<div class="b-bar"><span>${SK_ICON[k]} ${esc(T.skills[k])}</span><i><b style="width:${locked ? [62, 48, 71, 55][n] : Math.max(6, (x.levels || {})[k] ?? 0)}%"></b></i><em>${locked ? esc(T.result.skillAgeMask) : esc(T.result.skillAge(((x.skillAges || {})[k]) ?? '–'))}</em></div>`).join('')}</div>${locked ? '' : `<p class="small muted">${esc(T.result.skillsNote)}</p>`}`;
function ownerGrant() {
  const now = Date.now(), dp = PRICE[st.plan] ? st.plan : (PW ? PW.plan : B.defaultPlan);
  set({ plan: dp, payPlan: dp, payAmount: PRICE[dp], sub: { status: 'active', startedAt: now, paidUntil: now + 28 * DAY, test: true, owner: true, plan: dp, price: PRICE[dp], cur: CUR } });
  return home();
}
function result_() {
  const r = st.result;
  if (!r) return landing();
  if (subActive()) return home();
  if (OWNER) return ownerGrant();
  if (B.resultOffer) return offer(); // результат и цена одним экраном
  set({ step: 'result' });
  screen(`${ageCard(r)}
    <div class="b-two ph-no-capture"><div><span>${esc(T.result.strongest)}</span><b>${SK_ICON[r.strongest]} ${esc(T.skills[r.strongest])}</b></div><div><span>${esc(T.result.weakest)}</span><b>${SK_ICON[r.weakest]} ${esc(T.skills[r.weakest])}</b></div></div>
    <button class="btn" data-act="build">${esc(T.result.cta)}</button>
    <h2 class="sec-title">${esc(T.result.locked)}</h2>${bars(r, true)}<p class="b-lock">🔒 ${esc(T.result.lockedNote)}</p>
    <details class="fold"><summary>${esc(T.result.how)}</summary><p>${esc(T.result.howP)}</p></details>
    <p class="fine">${esc(T.disclaimer)}</p>
    <button class="link center" data-act="share">${esc(T.result.share)}</button>
    <button class="link center" data-act="again">${esc(T.result.again)}</button>
    ${legalLinks()}`, {
    build: () => { track('build_start'); set({ step: 'build', b: 0 }); build(); },
    share: () => share(r),
    again: () => retake(),
  });
  if (!st.resultShown) { track('result_shown', { brain: r.brainAge, delta: r.delta }); set({ resultShown: true }); }
}
function retake() {
  const keep = { sub: st.sub, subToken: st.subToken, email: st.email, age: st.age, quiz: st.quiz, dealUntil: st.dealUntil }; // срок скидки не перезапускается повторным тестом
  st = fresh(); set(keep); track('restart'); set({ step: 'tasks', task: 0 }); taskIntro();
}
function share(r) {
  const text = T.result.shareText(r.brainAge), url = location.origin + location.pathname;
  track('share');
  if (navigator.share) navigator.share({ text, url }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(`${text} ${url}`).then(() => toast(T.common.copied)).catch(() => {});
}

// --- Сбор плана: фокус (2 навыка), минуты в день, время дня ---
function build() {
  const r = st.result;
  if (!r) return landing();
  const b = st.b || 0, Bt = T.build;
  const head = `<div class="qhead"><button class="back" data-act="back" aria-label="${esc(T.common.back)}">←</button><div class="progress"><i style="width:${Math.round(((b + 1) / 3) * 100)}%"></i></div></div>`;
  const back = () => { if (b === 0) return result_(); set({ b: b - 1 }); build(); };
  if (b === 0) {
    const sel = new Set(st.focus && st.focus.length ? st.focus : r.order.slice(-2));
    screen(`${head}<h1 class="qtitle">${esc(Bt.focusQ)}</h1><p class="muted">${esc(Bt.focusLead)}</p>
      <div class="b-pick ph-no-capture">${SKILLS.map((k) => `<button class="opt${sel.has(k) ? ' sel' : ''}" data-act="t" data-k="${k}">${SK_ICON[k]} ${esc(T.skills[k])}</button>`).join('')}</div>
      <div class="grow"></div><button class="btn" data-act="go">${esc(T.common.next)}</button>`, {
      back,
      t: (el) => { const k = el.dataset.k; if (sel.has(k)) { if (sel.size > 1) sel.delete(k); } else { if (sel.size >= 2) sel.delete([...sel][0]); sel.add(k); } app.querySelectorAll('.b-pick .opt').forEach((x) => x.classList.toggle('sel', sel.has(x.dataset.k))); },
      go: () => { set({ focus: SKILLS.filter((k) => sel.has(k)), b: 1 }); track('build_focus', { focus: [...sel].join(',') }); pushHist(); build(); },
    });
  } else {
    const isMins = b === 1, list = isMins ? Bt.mins : Bt.whens, vals = isMins ? [5, 10, 15] : [0, 1, 2, 3], cur = isMins ? st.mins : st.when, em = isMins ? ['⏱️', '⏳', '🕒'] : ['🌅', '🥪', '🌙', '🔀'];
    screen(`${head}<h1 class="qtitle">${esc(isMins ? Bt.minsQ : Bt.whenQ)}</h1>
      <div class="opts emo">${list.map((x, n) => `<button class="opt${cur === vals[n] ? ' sel' : ''}" data-act="pick" data-n="${n}"><i class="em" aria-hidden="true">${em[n]}</i><span>${esc(x)}</span></button>`).join('')}</div>`, {
      back,
      pick: (b0) => {
        const el = b0.closest('.opt') || b0, n = Number(el.dataset.n);
        el.classList.add('sel');
        if (isMins) { set({ mins: vals[n], b: 2 }); pushHist(); return setTimeout(build, 120); }
        set({ when: vals[n] }); track('plan_built', { mins: st.mins, when: vals[n] });
        setTimeout(() => calc(() => { set({ step: 'offer' }); offer(); }, { building: Bt.building, buildSteps: Bt.buildSteps }), 120);
      },
    });
  }
  onBack = back;
}

// --- Экран цены ---
const focusNames = () => { const f = (st.focus && st.focus.length ? st.focus : st.result.order.slice(-2)).map((k) => T.skills[k]); return [f[0], f[1] || T.skills[SKILLS.find((k) => T.skills[k] !== f[0])]]; };
function offer(note = '') {
  const r = st.result;
  if (!r) return landing();
  if (subActive()) return home();
  if (OWNER) return ownerGrant();
  if (isOnce()) return fullResult();
  if (ONCE && ONCE.prices[CUR] && ONCE.ids[CUR]) return oncePaywall(note);
  if (PW) return paywall(note);
  set({ step: 'offer' });
  const P = T.pay, mins = st.mins || 10, [fa, fb] = focusNames();
  const cur = planOf(st.plan), price = PRICE[cur.id];
  const deal = dealOn(), first = (id) => (deal ? (isIntro(id) ? INTRO.prices[CUR] : dealPrice(PRICE[id])) : PRICE[id]); // first — сумма первого платежа
  const pct = (id) => Math.round((1 - first(id) / PRICE[id]) * 100); // скидка первого платежа в процентах, для плашки
  const dealBox = deal ? `<div class="b-deal" data-el="deal"><span class="t">${esc(INTRO ? P.introH(money(INTRO.prices[CUR])) : P.dealH(DEAL.percent))}</span><b class="b-timer" data-el="timer">${mmss(st.dealUntil - Date.now())}</b><span class="n">${esc(P.dealNote)}</span></div>` : '';
  // Гарантия возврата первого платежа — только у планов от guaranteeMinWeeks недель (недельный план без неё)
  const hasGuar = (p) => p.weeks >= (B.guaranteeMinWeeks || 4);
  // Один экран: под числом — два навыка и «как считается», ниже план и цена
  const one = !!B.resultOffer;
  const top = one ? `<div class="b-two ph-no-capture"><div><span>${esc(T.result.strongest)}</span><b>${SK_ICON[r.strongest]} ${esc(T.skills[r.strongest])}</b></div><div><span>${esc(T.result.weakest)}</span><b>${SK_ICON[r.weakest]} ${esc(T.skills[r.weakest])}</b></div></div>` : '';
  const how = one ? `<details class="fold"><summary>${esc(T.result.how)}</summary><p>${esc(T.result.howP)}</p></details>` : '';
  screen(`${previewBar()}${ageCard(r)}${top}${dealBox}${how}
    <div class="paywall" id="paywall"><h2>${esc(P.h(fa, fb))}</h2><p class="muted">${esc(P.lead(mins))}</p>${note ? `<p class="err">${esc(note)}</p>` : ''}
    <ul class="points">${P.bullets(mins).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    <h3 id="plans">${esc(P.plansH)}</h3>
    <div class="b-plans${deal ? ' deal' : ''}" data-el="plans">${B.plans.map((p) => `<button class="b-plan${p.id === cur.id ? ' sel' : ''}" data-act="plan" data-k="${p.id}">${p.best ? `<span class="best">${esc(P.best)}</span>` : ''}<i class="dot"></i><span class="nm"><b>${esc(P.plan(p.weeks))}</b><small>${esc(deal ? P.then(money(PRICE[p.id]), p.weeks) : P.perWeek(money(Math.round((PRICE[p.id] / p.weeks) * 100) / 100)))}</small></span><span class="pr">${deal ? `<s>${esc(money(PRICE[p.id]))}</s>` : ''}${esc(money(first(p.id)))}</span></button>`).join('')}</div>
    <div class="price-card no-disc">
      <p class="b-guar${hasGuar(cur) ? '' : ' off'}" data-el="guar">${esc(P.guarantee(hasGuar(cur)))}</p>
      <label class="email-field"><span class="small">${esc(P.emailLabel)}</span><input class="field" type="email" inputmode="email" autocomplete="email" data-el="email" value="${esc(st.email || '')}" maxlength="120" placeholder="${esc(P.emailPh)}"></label>
      <p class="fine consent-line" data-el="fine">${esc(P.fine(money(price), cur.weeks, deal ? money(first(cur.id)) : ''))}${needWithdrawal() ? ' ' + esc(P.instant(hasGuar(cur))) : ''}</p>
      <button class="btn" data-act="pay" data-el="paybtn">${esc(P.cta(money(first(cur.id))))}</button>
      <p class="trust small center">🔒 ${esc(P.trust)}</p></div>
    <h3>${esc(P.weeksH)}</h3><ol class="b-weeks">${P.weekPlan(fa, fb).map((x, n) => `<li><b>${esc(P.week(n + 1))}</b><span>${esc(x)}</span></li>`).join('')}</ol>${one ? `<button class="link center" data-act="build">${esc(P.tune)}</button>` : ''}
    <h3>${esc(T.result.locked)}</h3>${bars(r, true)}
    ${P.faq.map(([q, a]) => `<details class="fold"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
    <p class="fine">${esc(T.disclaimer)}</p>
    ${legalLinks()}</div>
    <button class="link center" data-act="restore">${esc(P.restore)}</button>
    ${one ? `<button class="link center" data-act="share">${esc(T.result.share)}</button><button class="link center" data-act="again">${esc(T.result.again)}</button>` : `<button class="link center" data-act="back">${esc(T.common.back)}</button>`}
    <div class="sticky-pay${deal ? ' deal' : ''}" data-el="sticky">${deal ? `<div class="sd"><em data-el="spct">−${pct(cur.id)}%</em><b class="b-timer" data-el="stimer">${mmss(st.dealUntil - Date.now())}</b><small><s data-el="sold">${esc(money(price))}</s> <i data-el="sprice">${esc(money(first(cur.id)))}</i></small></div>` : `<span>${esc(P.sticky)}<b data-el="sprice">${esc(money(price))}</b></span>`}<button class="btn" data-act="toprice">${esc(P.stickyBtn)}</button></div>`, {
    back: () => result_(),
    build: () => { track('build_start'); set({ step: 'build', b: 0 }); build(); },
    share: () => share(r),
    again: () => retake(),
    restore: () => restore(),
    toprice: () => { track('sticky_click'); const c = app.querySelector('#plans'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    plan: (el) => {
      const p = planOf(el.dataset.k), pr = PRICE[p.id];
      set({ plan: p.id }); track('plan_pick', { plan: p.id, amount: pr, currency: CUR });
      app.querySelectorAll('.b-plan').forEach((x) => x.classList.toggle('sel', x.dataset.k === p.id));
      app.querySelector('[data-el=fine]').textContent = P.fine(money(pr), p.weeks, deal ? money(first(p.id)) : '') + (needWithdrawal() ? ' ' + P.instant(hasGuar(p)) : '');
      const g = app.querySelector('[data-el=guar]'); g.textContent = P.guarantee(hasGuar(p)); g.classList.toggle('off', !hasGuar(p));
      app.querySelector('[data-el=paybtn]').textContent = P.cta(money(first(p.id)));
      app.querySelector('[data-el=sprice]').textContent = money(first(p.id));
      const so = app.querySelector('[data-el=sold]'); if (so) so.textContent = money(pr);
      const sp = app.querySelector('[data-el=spct]'); if (sp) sp.textContent = `−${pct(p.id)}%`;
    },
    pay: (btn) => {
      const emailEl = app.querySelector('[data-el=email]'), email = emailEl.value.trim();
      if (!emailOk(email)) { emailEl.focus(); emailEl.scrollIntoView({ block: 'center' }); toast(P.emailBad); return; }
      if (btn.disabled) return;
      btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 4000); // двойное нажатие не создаёт два заказа
      // Срок скидки вышел, пока экран был открыт (вкладка спала): показываем обычные цены и не берём деньги по устаревшей цене
      if (deal && !dealOn()) { offer(); toast(P.dealOver); return; }
      const p = planOf(st.plan), regular = PRICE[p.id], amount = first(p.id), orderId = newOrderId(visitor.sid) + '-b'; // «-b» в конце: по нему сервер находит оплаченные заказы этого теста без подписки
      set({ email, orderId, orderAt: Date.now(), payAmount: amount, payRegular: regular, payPlan: p.id, waiver: needWithdrawal() });
      track('pay_click', { provider: LIVE ? payment.name : 'test', amount, plan: p.id, currency: CUR, deal: deal ? 1 : 0 });
      if (!LIVE) return testPay(orderId);
      const ret = new URL(location.href); ret.search = ''; ret.hash = '';
      Promise.resolve(payment.startCheckout({ orderId, amount, currency: CUR, lang: LANG, email, returnUrl: ret.toString(), product: B.product, regular, plan: p.id, priceId: IDS[CUR][p.id], ...(deal ? { discountId: isIntro(p.id) ? INTRO.discountIds[CUR] : DEAL.discountId } : {}), description: T.pay.testPayTitle }))
        .catch(() => { track('pay_error', { provider: payment.name }); toast(P.payError); });
    },
  }, 'has-sticky');
  const emailEl = app.querySelector('[data-el=email]');
  emailEl.addEventListener('input', () => set({ email: emailEl.value.trim().slice(0, 120) }));
  const pc = app.querySelector('[data-el=plans]'), sticky = app.querySelector('[data-el=sticky]');
  if (pc && sticky && 'IntersectionObserver' in window) {
    // Плашка с ценой видна, пока блок планов ещё ниже экрана
    new IntersectionObserver((es) => { const e = es[es.length - 1]; sticky.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top > 0); }, { threshold: 0.05 }).observe(pc);
    if (!st.priceSeen) { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); if (!st.priceSeen) { set({ priceSeen: true }); track('price_seen', { amount: first(cur.id), currency: CUR, plan: cur.id, deal: deal ? 1 : 0 }); } } }, { threshold: 0.5 }); io.observe(pc); }
  }
  if (deal) {
    // Таймер тикает до st.dealUntil; когда срок вышел — экран перерисовывается с обычными ценами
    const tEl = app.querySelector('[data-el=timer]'), sEl = app.querySelector('[data-el=stimer]');
    const tick = setInterval(() => {
      if (!tEl || !tEl.isConnected) return clearInterval(tick);
      const left = st.dealUntil - Date.now();
      if (left <= 0) { clearInterval(tick); track('deal_expired'); return offer(); }
      const v = mmss(left); tEl.textContent = v; if (sEl) sEl.textContent = v;
    }, 500);
  }
  if (one && !st.resultShown) { track('result_shown', { brain: r.brainAge, delta: r.delta }); set({ resultShown: true }); }
  if (!st.shown) { track('paywall_shown', { amount: first(cur.id), currency: CUR, plan: cur.id, deal: deal ? 1 : 0 }); set({ shown: true }); }
}
// Закрытый результат: число и разбор скрыты (настоящие значения в разметку не попадают), одна кнопка с ценой,
// условие продления строкой под кнопкой — до оплаты. После оплаты открывается кабинет: возраст мозга, навыки, тренировка дня.
function paywall(note = '') {
  // Три плана (1 / 4 / 12 недель), 4 недели выбраны заранее; у каждого крупно цена за день (решение Юрия 03.12.2026).
  // Цена первых 4 недель со скидкой — только пока идёт таймер (10 минут от первого результата, не перезапускается).
  // После срока первые 4 недели стоят обычную цену плана. Остальные планы — всегда по обычной цене.
  // До оплаты открыт промежуточный результат: настоящие измерения теста и сильный навык. Возраст мозга и сравнение с ровесниками закрыты.
  const r = st.result, L = T.lock, P = T.pay, deal = dealOn();
  const pwPlan = planOf(PW.plan), pwReg = PRICE[pwPlan.id], pct = Math.round((1 - PW.prices[CUR] / pwReg) * 100);
  // Скидка первого платежа на время таймера: план 4 недели (PW.prices) и планы из PW.extra (12 недель). Валюта без цены или id скидки — без скидки
  const saleOf = (id) => (id === PW.plan ? { price: PW.prices[CUR], dsc: PW.discountIds[CUR] } : PW.extra && PW.extra[id] && PW.extra[id].prices[CUR] && PW.extra[id].discountIds[CUR] ? { price: PW.extra[id].prices[CUR], dsc: PW.extra[id].discountIds[CUR] } : null);
  const onSale = (id) => !!(deal && saleOf(id));
  const first = (id) => (onSale(id) ? saleOf(id).price : PRICE[id]); // сумма первого платежа
  const pctOf = (id) => Math.round((1 - first(id) / PRICE[id]) * 100);
  const perDay = (id) => Math.round((first(id) / (planOf(id).weeks * 7)) * 100) / 100;
  const hasGuar = (p) => p.weeks >= (B.guaranteeMinWeeks || 4);
  const fineFor = (p) => (p.id === PW.plan ? (deal ? L.fine(money(first(p.id)), money(PRICE[p.id])) : L.fineReg(money(PRICE[p.id]))) : P.fine(money(PRICE[p.id]), p.weeks, onSale(p.id) ? money(first(p.id)) : '')) + (needWithdrawal() ? ' ' + P.instant(hasGuar(p)) : '');
  const guarFor = (p) => (hasGuar(p) ? L.guarantee : P.guarantee(false));
  const plan0 = st.planPicked && B.plans.some((p) => p.id === st.plan) ? planOf(st.plan) : pwPlan;
  set({ step: 'offer', plan: plan0.id, mins: st.mins || 5 }); // на экране обещаны 5 минут в день; минуты меняются в кабинете
  // Промежуточный результат: только то, что тест действительно измерил
  const R = st.raw || {}, num = (v) => Number.isFinite(Number(v));
  const stats = [
    R.memory && num(R.memory.span) ? ['memory', L.stat.memory(Math.max(1, Math.floor(Number(R.memory.span))))] : null,
    R.focus && num(R.focus.acc) ? ['focus', L.stat.focus(Math.round(Number(R.focus.acc) * 100))] : null,
    R.speed && num(R.speed.rt) ? ['speed', L.stat.speed(Math.round(Number(R.speed.rt)))] : null,
    R.math && num(R.math.right) ? ['math', L.stat.math(Number(R.math.right))] : null,
  ].filter(Boolean);
  const statsBox = `<div class="b-stats ph-no-capture"><h3>${esc(L.statsH)}</h3><ul>${stats.map(([k, t]) => `<li><i>${SK_ICON[k]}</i>${esc(t)}</li>`).join('')}</ul>${r.strongest ? `<p class="b-strong"><span>${esc(T.result.strongest)}</span><b>${SK_ICON[r.strongest]} ${esc(T.skills[r.strongest])}</b></p>` : ''}</div>`;
  const dealBox = deal ? `<div class="b-deal" data-el="deal"><span class="t">${esc(L.dealH(pct))}</span><b class="b-timer" data-el="timer">${mmss(st.dealUntil - Date.now())}</b><span class="n">${esc(P.dealNote)}</span></div>` : '';
  const card = (p) => { const sale = onSale(p.id), rec = p.id === PW.plan, tag = rec ? (sale ? `${L.rec} · −${pctOf(p.id)}%` : L.rec) : sale ? `−${pctOf(p.id)}%` : '';
    return `<button class="b-plan b-plan3${p.id === plan0.id ? ' sel' : ''}${rec ? ' rec' : ''}${tag ? ' tagged' : ''}" data-act="plan" data-k="${p.id}">${tag ? `<span class="best">${esc(tag)}</span>` : ''}<i class="dot"></i><span class="nm"><b>${esc(P.plan(p.weeks))}</b><small>${sale ? `<s>${esc(money(PRICE[p.id]))}</s> ` : ''}${esc(money(first(p.id)))}${sale ? ` · ${esc(P.then(money(PRICE[p.id]), p.weeks))}` : ''}</small></span><span class="pd"><b>${esc(money(perDay(p.id)))}</b><small>${esc(L.perDay)}</small></span></button>`; };
  screen(`${previewBar()}${dealBox}${statsBox}<div class="b-age b-age-lock ph-no-capture"><span class="lbl">${esc(T.result.h)}</span><div class="num"><span class="q" aria-hidden="true">??</span><small>${esc(L.hidden)}</small></div><span class="real">🔒 ${esc(L.lockedNote)}</span></div>
    <div class="paywall" id="paywall"><h2>${esc(L.h)}</h2><p class="muted">${esc(L.lead)}</p>${note ? `<p class="err">${esc(note)}</p>` : ''}
    <ul class="points">${L.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    <div class="b-counter" data-el="count" hidden></div>
    <h3 id="plans">${esc(L.plansH)}</h3>
    <div class="b-plans b-plans3${deal ? ' deal' : ''}" data-el="plans">${B.plans.map(card).join('')}</div>
    <div class="price-card no-disc">
      <!-- email спрашивает только Paddle в окне оплаты (Юрий 03.12.2026): на сайте поля нет -->
      <button class="btn" data-act="pay" data-el="paybtn">${esc(L.cta(money(first(plan0.id))))}</button>
      <p class="b-paywith"><span>${esc(L.payWith)}</span>${payIcons()}</p>
      <p class="fine consent-line" data-el="fine">${esc(fineFor(plan0))}</p>
      <p class="small center" data-el="guar">${esc(guarFor(plan0))}</p>
      <p class="trust small center">🔒 ${esc(P.trust)}</p></div>
    <h3>${esc(T.result.locked)}</h3>${bars(r, true)}
    <h3>${esc(P.weeksH)}</h3><ol class="b-weeks">${P.weekPlan(...focusNames()).map((x, n) => `<li><b>${esc(P.week(n + 1))}</b><span>${esc(x)}</span></li>`).join('')}</ol>
    ${L.faq.map(([q, a]) => `<details class="fold"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
    <p class="fine">${esc(T.disclaimer)}</p>
    ${legalLinks()}</div>
    <button class="link center" data-act="restore">${esc(P.restore)}</button>
    <button class="link center" data-act="again">${esc(T.result.again)}</button>
    ${deal ? `<div class="sticky-pay deal" data-el="sticky"><div class="sd"><em>−${pct}%</em><b class="b-timer" data-el="stimer">${mmss(st.dealUntil - Date.now())}</b><small><s>${esc(money(pwReg))}</s> <i>${esc(money(PW.prices[CUR]))}</i></small></div><button class="btn" data-act="toprice">${esc(L.stickyBtn)}</button></div>` : ''}`, {
    again: () => retake(),
    restore: () => restore(),
    toprice: () => { track('sticky_click'); const c = app.querySelector('#plans'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    plan: (el) => {
      const p = planOf(el.dataset.k);
      set({ plan: p.id, planPicked: true }); track('plan_pick', { plan: p.id, amount: first(p.id), currency: CUR, paywall: 1 });
      app.querySelectorAll('.b-plan').forEach((x) => x.classList.toggle('sel', x.dataset.k === p.id));
      app.querySelector('[data-el=fine]').textContent = fineFor(p);
      app.querySelector('[data-el=guar]').textContent = guarFor(p);
      app.querySelector('[data-el=paybtn]').textContent = L.cta(money(first(p.id)));
    },
    pay: (btn) => {
      const email = emailOk(st.email || '') ? st.email : ''; // поля нет: почту Paddle берёт у покупателя сам, сервер возьмёт её из Paddle
      if (btn.disabled) return;
      // Срок скидки вышел, пока экран был открыт: показываем обычную цену и не берём деньги по устаревшей
      if (deal && !dealOn()) { offer(); toast(P.dealOver); return; }
      btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 4000); // двойное нажатие не создаёт два заказа
      const plan = planOf(st.plan), amount = first(plan.id), regular = PRICE[plan.id], disc = onSale(plan.id);
      const orderId = newOrderId(visitor.sid) + '-b';
      set({ email, orderId, orderAt: Date.now(), payAmount: amount, payRegular: regular, payPlan: plan.id, waiver: needWithdrawal() });
      track('pay_click', { provider: LIVE ? payment.name : 'test', amount, plan: plan.id, currency: CUR, paywall: 1, deal: disc ? 1 : 0 });
      if (!LIVE) return testPay(orderId);
      const ret = new URL(location.href); ret.search = ''; ret.hash = '';
      Promise.resolve(payment.startCheckout({ orderId, amount, currency: CUR, lang: LANG, email, returnUrl: ret.toString(), product: B.product, regular, plan: plan.id, priceId: IDS[CUR][plan.id], ...(disc ? { discountId: saleOf(plan.id).dsc } : {}), description: T.pay.testPayTitle }))
        .catch(() => { track('pay_error', { provider: payment.name }); toast(P.payError); });
    },
  }, deal ? 'has-sticky' : '');
  counterShow();
  // Поведение на экране оплаты без записи экрана (анонимные события, только в PostHog): глубина прокрутки, фокус на email, вопросы, время до ухода
  { const t0 = Date.now(); let maxS = 0; const marks = new Set(); let leftSent = false;
    const onScroll = () => { if (!app.querySelector('#paywall')) return window.removeEventListener('scroll', onScroll);
      const h = document.documentElement.scrollHeight - innerHeight; const p = h > 0 ? Math.round((scrollY / h) * 100) : 100; if (p > maxS) maxS = p;
      for (const m of [25, 50, 75, 100]) if (maxS >= m && !marks.has(m)) { marks.add(m); track('pw_scroll', { pct: m, secs: Math.round((Date.now() - t0) / 1000) }); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    app.querySelectorAll('details.fold').forEach((d, n) => d.addEventListener('toggle', () => { if (d.open) track('pw_faq_open', { n }); }));
    const leave = () => { if (leftSent || document.visibilityState !== 'hidden' || !app.querySelector('#paywall')) return; leftSent = true; track('pw_leave', { secs: Math.round((Date.now() - t0) / 1000), scroll: maxS, plan: st.plan }); };
    document.addEventListener('visibilitychange', leave); }
  const pc = app.querySelector('[data-el=plans]');
  const sticky = app.querySelector('[data-el=sticky]');
  if (pc && sticky && 'IntersectionObserver' in window) new IntersectionObserver((es) => { const e = es[es.length - 1]; sticky.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top > 0); }, { threshold: 0.05 }).observe(pc); // плашка с таймером видна, пока планы ниже экрана
  if (pc && !st.priceSeen && 'IntersectionObserver' in window) { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); if (!st.priceSeen) { set({ priceSeen: true }); track('price_seen', { amount: first(plan0.id), currency: CUR, plan: plan0.id, paywall: 1, plans: 3, deal: deal ? 1 : 0 }); } } }, { threshold: 0.5 }); io.observe(pc); }
  if (deal) {
    const tEl = app.querySelector('[data-el=timer]'), sEl = app.querySelector('[data-el=stimer]');
    const tick = setInterval(() => {
      if (!tEl || !tEl.isConnected) return clearInterval(tick);
      const left = st.dealUntil - Date.now();
      if (left <= 0) { clearInterval(tick); track('deal_expired'); return offer(); }
      const v = mmss(left); tEl.textContent = v; if (sEl) sEl.textContent = v;
    }, 500);
  }
  if (!st.resultShown) { track('result_shown', { brain: r.brainAge, delta: r.delta, locked: 1 }); set({ resultShown: true }); }
  if (!st.shown) { track('paywall_shown', { amount: first(plan0.id), currency: CUR, plan: plan0.id, paywall: 1, plans: 3, deal: deal ? 1 : 0 }); set({ shown: true }); }
}
// Предпросмотр: тестовый экран оплаты (настоящих платежей нет, полей карты нет)
// --- Разовая покупка результата (03.12.2026): польза первой, без таймера и скидок, одна цена «разово, без подписки» ---
function oncePaywall(note = '') {
  const r = st.result, O = T.once, L = T.lock, P = T.pay, price = ONCE.prices[CUR];
  set({ step: 'offer', plan: 'once', mins: st.mins || 5 }); // в предложении тренировок обещаны 5 минут в день
  const R = st.raw || {}, num = (v) => Number.isFinite(Number(v));
  const stats = [
    R.memory && num(R.memory.span) ? ['memory', L.stat.memory(Math.max(1, Math.floor(Number(R.memory.span))))] : null,
    R.focus && num(R.focus.acc) ? ['focus', L.stat.focus(Math.round(Number(R.focus.acc) * 100))] : null,
    R.speed && num(R.speed.rt) ? ['speed', L.stat.speed(Math.round(Number(R.speed.rt)))] : null,
    R.math && num(R.math.right) ? ['math', L.stat.math(Number(R.math.right))] : null,
  ].filter(Boolean);
  const sAge = r.strongest && r.skillAges ? r.skillAges[r.strongest] : null;
  screen(`${previewBar()}<div class="b-ready"><span class="ok" aria-hidden="true">✓</span><h1>${esc(O.h)}</h1><p class="muted">${esc(UPFRONT ? O.leadUp(money(price), TRAIN_DAYS) : O.lead)}</p></div>
    ${r.strongest && sAge != null ? `<div class="b-free ph-no-capture"><span>${esc(O.freeLbl)}</span><b>${SK_ICON[r.strongest]} ${esc(O.skillFree(T.skills[r.strongest], sAge))}</b></div>` : ''}
    <div class="b-stats ph-no-capture"><h3>${esc(L.statsH)}</h3><ul>${stats.map(([k, t]) => `<li><i>${SK_ICON[k]}</i>${esc(t)}</li>`).join('')}</ul></div>
    <div class="b-age b-age-lock ph-no-capture"><span class="lbl">${esc(T.result.h)}</span><div class="num"><span class="q" aria-hidden="true">??</span><small>${esc(L.hidden)}</small></div></div>
    <div class="paywall" id="paywall">${note ? `<p class="err">${esc(note)}</p>` : ''}
    <ul class="points">${[...O.points, ...(TRAIN_DAYS ? [O.pointTrain(TRAIN_DAYS)] : [])].map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    <div class="price-card b-onceprice" id="plans" data-el="plans"><div class="b-oprice"><b>${esc(money(price))}</b><span>${esc(O.price)}</span></div>
      <button class="btn" data-act="pay" data-el="paybtn">${esc(O.cta(money(price)))}</button>
      <p class="fine consent-line" data-el="fine">${esc(O.fine(money(price)) + (needWithdrawal() ? ' ' + O.instant : ''))}</p>
      <p class="b-paywith"><span>${esc(L.payWith)}</span>${payIcons()}</p>
      <p class="small center muted b-seller">${esc(O.seller)}</p></div>
    <div class="b-counter" data-el="count" hidden></div>
    <details class="fold"><summary>${esc(O.howH)}</summary><p>${esc(O.howP)}</p></details>
    ${[...O.faq, ...(TRAIN_DAYS ? [O.faqTrain(TRAIN_DAYS)] : [])].map(([q, a]) => `<details class="fold"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
    <p class="fine">${esc(T.disclaimer)}</p>
    ${legalLinks()}</div>
    <button class="link center" data-act="restore">${esc(P.restore)}</button>
    <button class="link center" data-act="again">${esc(T.result.again)}</button>`, {
    again: () => retake(),
    restore: () => restore(),
    pay: (btn) => {
      if (btn.disabled) return;
      btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 4000); // двойное нажатие не создаёт два заказа
      const email = emailOk(st.email || '') ? st.email : ''; // почту спрашивает Paddle
      const orderId = newOrderId(visitor.sid) + '-b';
      set({ email, orderId, orderAt: Date.now(), payAmount: price, payRegular: price, payPlan: 'once', waiver: needWithdrawal() });
      track('pay_click', { provider: LIVE ? payment.name : 'test', amount: price, plan: 'once', currency: CUR, once: 1 });
      if (!LIVE) return testPay(orderId);
      const ret = new URL(location.href); ret.search = ''; ret.hash = '';
      Promise.resolve(payment.startCheckout({ orderId, amount: price, currency: CUR, lang: LANG, email, returnUrl: ret.toString(), product: B.product, regular: price, plan: 'once', priceId: ONCE.ids[CUR], description: T.pay.testPayTitle }))
        .catch(() => { track('pay_error', { provider: payment.name }); toast(P.payError); });
    },
  });
  counterShow();
  { const t0 = Date.now(); let maxS = 0; const marks = new Set(); let leftSent = false;
    const onScroll = () => { if (!app.querySelector('#paywall')) return window.removeEventListener('scroll', onScroll);
      const h = document.documentElement.scrollHeight - innerHeight; const p = h > 0 ? Math.round((scrollY / h) * 100) : 100; if (p > maxS) maxS = p;
      for (const m of [25, 50, 75, 100]) if (maxS >= m && !marks.has(m)) { marks.add(m); track('pw_scroll', { pct: m, secs: Math.round((Date.now() - t0) / 1000) }); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    app.querySelectorAll('details.fold').forEach((d, n) => d.addEventListener('toggle', () => { if (d.open) track('pw_faq_open', { n }); }));
    const leave = () => { if (leftSent || document.visibilityState !== 'hidden' || !app.querySelector('#paywall')) return; leftSent = true; track('pw_leave', { secs: Math.round((Date.now() - t0) / 1000), scroll: maxS, once: 1 }); };
    document.addEventListener('visibilitychange', leave); }
  const pc = app.querySelector('[data-el=plans]');
  if (pc && !st.priceSeen && 'IntersectionObserver' in window) { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); if (!st.priceSeen) { set({ priceSeen: true }); track('price_seen', { amount: price, currency: CUR, plan: 'once', once: 1 }); } } }, { threshold: 0.5 }); io.observe(pc); }
  if (!st.resultShown) { track('result_shown', { brain: r.brainAge, delta: r.delta, locked: 1, once: 1 }); set({ resultShown: true }); }
  if (!st.shown) { track('paywall_shown', { amount: price, currency: CUR, plan: 'once', once: 1 }); set({ shown: true }); }
}
// Полный результат после разовой покупки + предложение тренировок (план 4 недели со вступительной ценой, без таймера)
function fullResult() {
  const r = st.result, O = T.once, P = T.pay, L = T.lock;
  if (!r) return landing();
  set({ step: 'full' });
  const up = PW && PW.prices[CUR] && PW.discountIds[CUR] && IDS[CUR] && IDS[CUR][PW.plan], first = up ? PW.prices[CUR] : 0, reg = PRICE[PW && PW.plan];
  screen(`<h1 class="rtitle">${esc(O.doneH)}</h1>${ageCard(r)}
    <div class="b-card"><h2>${esc(T.home.skillsH)}</h2>${bars(r)}${extraList()}</div>
    ${onceTrain() ? `<div class="b-card b-up b-train"><h2>${esc(O.trainH(TRAIN_DAYS))}</h2><p>${esc(O.trainP(fmtDate(trainUntil())))}</p>
      <button class="btn" data-act="train">${esc(O.trainCta)}</button></div>` : up ? `<div class="b-card b-up"><h2>${esc(O.upH)}</h2><p>${esc(O.upP(money(first), money(reg)))}</p>
      <button class="btn" data-act="up" data-el="paybtn">${esc(P.cta(money(first)))}</button>
      <p class="fine consent-line">${esc(L.fine(money(first), money(reg)) + (needWithdrawal() ? ' ' + P.instant(true) : ''))}</p></div>` : ''}
    <button class="link center" data-act="share">${esc(T.result.share)}</button>
    <button class="link center" data-act="again">${esc(T.result.again)}</button>
    <p class="fine">${esc(T.disclaimer)}</p>
    ${legalLinks()}`, {
    share: () => share(r),
    again: () => retake(),
    train: () => { track('train_open'); home(); },
    up: (btn) => {
      if (btn.disabled) return;
      btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 4000);
      const email = emailOk(st.email || '') ? st.email : '';
      const orderId = newOrderId(visitor.sid) + '-b';
      set({ email, orderId, orderAt: Date.now(), payAmount: first, payRegular: reg, payPlan: PW.plan, plan: PW.plan, waiver: needWithdrawal() });
      track('pay_click', { provider: LIVE ? payment.name : 'test', amount: first, plan: PW.plan, currency: CUR, upsell: 1 });
      if (!LIVE) return testPay(orderId);
      const ret = new URL(location.href); ret.search = ''; ret.hash = '';
      Promise.resolve(payment.startCheckout({ orderId, amount: first, currency: CUR, lang: LANG, email, returnUrl: ret.toString(), product: B.product, regular: reg, plan: PW.plan, priceId: IDS[CUR][PW.plan], discountId: PW.discountIds[CUR], description: T.pay.testPayTitle }))
        .catch(() => { track('pay_error', { provider: payment.name }); toast(P.payError); });
    },
  });
  if (!st.fullShown) { track('full_result_shown', { brain: r.brainAge }); set({ fullShown: true }); }
}
function testPay(orderId) {
  const p = planOf(st.payPlan), row = (k, v) => `<div class="rowline"><span class="muted">${esc(k)}</span><b>${esc(v)}</b></div>`;
  screen(`${previewBar()}<h1 class="rtitle">${esc(T.pay.testPayTitle)}</h1>
    <div class="box">${row(T.pay.planRow, st.payPlan === 'once' ? T.once.price : T.pay.plan(p.weeks))}${row(T.sub.price, money(st.payAmount))}${st.email ? row(T.pay.emailRow, st.email) : ''}</div>
    <p class="small muted">${esc(T.pay.testNote)}</p>
    <div class="grow"></div><button class="btn" data-act="ok">${esc(T.pay.testOk)}</button><button class="btn ghost" data-act="no">${esc(T.pay.testNo)}</button>`, {
    ok: () => { startSub(orderId); home(); },
    no: () => offer(),
  });
}

// --- Доступ без входа: письмо со ссылкой ---
function restore() {
  screen(`<div class="qhead"><button class="back" data-act="back" aria-label="${esc(T.common.back)}">←</button></div>
    <h1 class="qtitle">${esc(T.pay.restore)}</h1>
    <input class="field" type="email" inputmode="email" autocomplete="email" data-el="email" maxlength="120" placeholder="${esc(T.pay.restoreAsk)}" value="${esc(st.email || '')}">
    <div class="grow"></div><button class="btn" data-act="send">${esc(T.pay.restoreSend)}</button>`, {
    back: () => route(),
    send: async (b) => {
      const email = app.querySelector('[data-el=email]').value.trim();
      if (!emailOk(email)) { toast(T.pay.emailPlain); return; }
      b.disabled = true;
      if (SERVER) { try { await subapi.restore(email, LANG); } catch { b.disabled = false; toast(T.sub.error); return; } }
      track('sub_restore_asked'); toast(T.pay.restoreSent); route();
    },
  });
}

// --- После оплаты ---
function activateServer() {
  if (!SERVER || !st.orderId) return Promise.resolve(false);
  const r = st.result, once = !!(st.sub && st.sub.plan === 'once'), p = planOf((st.sub && st.sub.plan) || st.payPlan), amount = st.payAmount ?? (once ? ONCE.prices[CUR] : PRICE[p.id]);
  return subapi.activate({ orderRef: st.orderId, ...(st.email ? { email: st.email } : {}), currency: CUR, first: amount, regular: st.payRegular ?? amount, test: false, lang: LANG,
    // Ответы анкеты про сон, спорт и привычки на сервер НЕ уходят: они нужны только для советов на этом устройстве
    quiz: { product: B.product, plan: once ? 'once' : p.id, age: st.age, focus: st.focus, mins: st.mins, ...(once && TRAIN_DAYS ? { train: TRAIN_DAYS } : {}), ...(st.waiver ? { waiver: true } : {}) },
    results: r ? { product: B.product, brainAge: r.brainAge, levels: r.levels, values: r.values } : { product: B.product } })
    .then((x) => { set({ subToken: x.token, ...(x.email ? { email: x.email } : {}), sub: { ...st.sub, ...subapi.fromServer(x.sub), orderId: st.orderId } }); track('sub_server', { ok: true }); return true; })
    .catch((e) => { if (e && e.status === 402 && st.sub && !st.sub.test) set({ sub: null, subToken: null }); track('sub_server', { ok: false }); return false; }); // 402: заказ не оплачен или деньги возвращены
}
function startSub(orderId) {
  if (st.payPlan === 'once') { // разовая покупка: результат открыт, подписки нет
    const now = Date.now(), amount = st.payAmount ?? (ONCE ? ONCE.prices[CUR] : 0);
    set({ orderId, pending: null, subToken: null, sub: { status: 'active', startedAt: now, paidUntil: now + 365 * DAY, orderId, test: !LIVE, plan: 'once', price: amount, cur: CUR } });
    track('paid', { provider: LIVE ? payment.name : 'test', amount, currency: CUR, plan: 'once', test: !LIVE, order: orderId });
    activateServer();
    return;
  }
  const now = Date.now(), p = planOf(st.payPlan || st.plan), amount = st.payAmount ?? PRICE[p.id];
  set({ orderId, pending: null, subToken: null, shown: false, sub: { status: 'active', startedAt: now, paidUntil: now + p.weeks * 7 * DAY, orderId, test: !LIVE, plan: p.id, price: st.payRegular ?? amount, cur: CUR } }); // price — цена продления
  track('paid', { provider: LIVE ? payment.name : 'test', amount, currency: CUR, plan: p.id, test: !LIVE, order: orderId });
  activateServer();
}
// Возврат с оплаты в браузер, где нет этого заказа: доступ выдаёт сервер по email оплаты
function claim(orderId) {
  screen(`<h1 class="qtitle">${esc(T.pay.claimTitle)}</h1><p class="muted">${esc(T.pay.claimLead)}</p>
    <input class="field" type="email" inputmode="email" autocomplete="email" data-el="email" maxlength="120" placeholder="${esc(T.pay.emailPh)}" value="${esc(st.email || '')}">
    <div class="grow"></div><button class="btn" data-act="send">${esc(T.pay.claimSend)}</button><button class="link center" data-act="skip">${esc(T.common.skip)}</button>`, {
    send: async (b) => {
      const email = app.querySelector('[data-el=email]').value.trim();
      if (!emailOk(email)) { toast(T.pay.emailPlain); return; }
      b.disabled = true;
      const paid = await payment.verify(orderId, 5);
      if (paid) { set({ email, orderId, payAmount: null }); if (await activateServer()) { track('paid_claimed'); return home(); } }
      set({ orderId: null, orderAt: 0 });
      b.disabled = false; toast(T.pay.claimFail);
    },
    skip: () => route(),
  });
}

// --- Кабинет подписчика ---
const today = () => dayNumber(st.sub.startedAt);
const focusOf = () => (st.focus && st.focus.length ? st.focus : st.result ? st.result.order.slice(-2) : []);
const todayPlan = () => dailyPlan(today(), focusOf(), st.mins || 10);
const doneToday = () => st.done[today()] || [];
const gameBest = (id) => (st.stats[id] && st.stats[id].best ? unit(id, st.stats[id].best) : null); // нулевой результат рекордом не показываем
function chart(list, real) {
  if (list.length < 2) return `<p class="small muted">${esc(T.home.trendOne)}</p>`;
  const W = 320, H = 130, px = 26, py = 18, vals = list.map((x) => x.age).concat(real ? [real] : []);
  const lo = Math.min(...vals) - 2, hi = Math.max(...vals) + 2;
  const x = (i) => px + (i * (W - 2 * px)) / (list.length - 1), y = (v) => py + ((hi - v) * (H - 2 * py)) / (hi - lo);
  return `<svg class="b-chart ph-no-capture" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(T.home.trend)}">
    ${real ? `<line x1="${px}" x2="${W - px}" y1="${y(real)}" y2="${y(real)}" stroke="#b9c0d6" stroke-width="1.5" stroke-dasharray="5 5"/>` : ''}
    <polyline fill="none" stroke="#3657e0" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" points="${list.map((p, i) => `${x(i)},${y(p.age)}`).join(' ')}"/>
    ${list.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.age)}" r="5" fill="#fff" stroke="#3657e0" stroke-width="3"/><text x="${x(i)}" y="${y(p.age) - 10}" text-anchor="middle" font-size="12" font-weight="700" fill="#161a2e">${p.age}</text>`).join('')}</svg>${real ? `<p class="small muted">${esc(T.home.trendLegend)}</p>` : ''}`;
}
function habitTips() {
  const out = [];
  for (const k of ['sleep', 'move', 'learn', 'read']) { const a = st.quiz[k]; if (a != null && T.habits[k][a]) out.push(T.habits[k][a]); }
  return out;
}
function subLine() {
  if (st.sub.plan === 'once') return T.once.trainUntil(fmtDate(trainUntil()));
  const s = st.sub, p = planOf(s.plan);
  return s.status === 'active' ? T.sub.nextCharge(fmtDate(s.paidUntil), money(s.price ?? PRICE[p.id])) : T.sub.cancelledUntil(fmtDate(s.paidUntil));
}
// Дополнительные измерения подробного теста (в возраст мозга не входят): название задания и результат
function extraList() {
  const x = st.extra || {}, ids = FULL_TEST_TASKS.map(([, g]) => g).filter((g) => !isCore(g) && x[g] != null);
  if (!ids.length) return '';
  const fmt = (g, v) => (META[g].unit === 'ms' ? T.games.react.ms(Math.round(v)) : META[g].unit === 'tiles' ? T.games.grid.count(v) : `${v} ✓`);
  return `<ul class="b-glist b-extra">${ids.map((g) => `<li><span class="gi" aria-hidden="true">${META[g].icon}</span><span class="gn"><b>${esc(T.games[g].name)}</b><small>${esc(T.skills[META[g].skill])}</small></span><b>${esc(fmt(g, x[g]))}</b></li>`).join('')}</ul>`;
}
function home() {
  if (isOnce() && st.result && !st.fullShown) return fullResult(); // разовая покупка: сначала показать сам результат
  if (!subActive()) return st.result ? offer() : landing();
  const r = st.result, H = T.home;
  if (!r) { // подписка есть (ссылка из письма на новом устройстве), а тест здесь не пройден
    set({ step: 'home' });
    screen(`<span class="badge">${esc(H.badge)}</span><div class="hero"><h1>${esc(T.land.h1)}</h1><p class="promise">${esc(H.needTest)}</p></div><div class="grow"></div><button class="btn" data-act="start">${esc(T.land.cta)}</button>`, {
      start: () => { track('quiz_start'); set({ step: 'quiz', i: 0 }); quiz(); },
    });
    return;
  }
  set({ step: 'home' });
  const day = today(), plan = todayPlan(), done = doneToday(), left = plan.filter((id) => !done.includes(id)), all = left.length === 0;
  const last = st.ages[st.ages.length - 1] || { age: r.brainAge, levels: r.levels, skillAges: r.skillAges, t: st.testedAt };
  const due = retestDue(st.sub.startedAt, last.t), tips = habitTips(), n = streak(st.doneDays, day);
  const fresh = Object.keys(UNLOCK).filter((id) => UNLOCK[id] === weekOf(day)); // игры, открывшиеся на этой неделе
  const gi = (id, right) => `<li><span class="gi" aria-hidden="true">${META[id].icon}</span><span class="gn"><b>${esc(T.games[id].name)}</b><small>${esc(gameBest(id) ? H.best(gameBest(id)) : T.games[id].how)}</small></span>${right}</li>`;
  screen(`<div class="b-head"><span class="badge">${esc(H.badge)}</span><span class="b-streak">🔥 ${esc(H.streak(n))}</span></div>
    <div class="b-card${all ? '' : ' hot'}"><h2>${esc(H.todayH(day))}</h2>
      <p class="b-stage"><b>${esc(T.pay.week(weekOf(day)))}</b> · ${esc(T.pay.weekPlan(...focusNames())[stageOf(day) - 1])}</p>
      ${fresh.length ? `<p class="small b-new">✨ ${esc(H.newGames(fresh.map((id) => T.games[id].name).join(', ')))}</p>` : ''}
      ${all ? `<p>✅ ${esc(H.doneToday)}</p>` : `<p class="muted">${esc(H.todayLead(plan.length, st.mins || 10))}</p>`}
      <ul class="b-glist">${plan.map((id) => gi(id, done.includes(id) ? '<span class="ok">✓</span>' : '')).join('')}</ul>
      ${all ? '' : `<button class="btn" data-act="start">${esc(done.length ? H.cont : H.start)}</button>`}</div>
    <div class="b-card ph-no-capture"><h2>${esc(H.ageH)}</h2>
      <div class="b-agerow"><span class="n">${last.age}</span>${r.realAge ? `<span class="d">${esc(T.result.real(r.realAge))}</span>` : ''}</div>
      ${chart(st.ages, r.realAge)}
      ${due ? `<p><b>${esc(H.retestNow)}</b></p><button class="btn line" data-act="retest">${esc(H.retestBtn)}</button>` : `<p class="small muted">${esc(H.retestIn(nextRetestIn(Math.max(last.t, st.sub.startedAt))))}</p>`}</div>
    <div class="b-card"><h2>${esc(H.skillsH)}</h2>${bars(last)}${extraList()}</div>
    ${tips.length ? `<details class="fold"><summary>${esc(H.habitsH)}</summary><ul class="b-tips">${tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    <details class="fold"><summary>${esc(H.gamesH)}</summary><ul class="b-glist">${Object.keys(META).map((id) => gi(id, isOpen(id, day) ? `<button class="b-mini" data-act="free" data-k="${id}">${esc(H.play)}</button>` : `<span class="small muted b-lock">🔒 ${esc(H.opensWeek(UNLOCK[id]))}</span>`)).join('')}</ul></details>
    <p class="small muted center">${esc(subLine())}</p>
    ${st.sub.plan === 'once' ? `<button class="link center" data-act="full">${esc(T.once.doneH)}</button>` : `<button class="link center" data-act="manage">${esc(H.manage)}</button>`}
    <p class="fine">${esc(T.disclaimer)}</p>
    ${legalLinks()}`, {
    start: () => { track('daily_open', { n: day, left: left.length }); daily(); },
    retest: () => { track('retest_open', { n: st.ages.length }); set({ task: 0, rraw: {} }); taskIntro('retest'); },
    free: (b) => { track('free_play', { key: b.dataset.k }); playGame(b.dataset.k, { free: true }); },
    manage: () => { track('sub_manage_open'); manage(); },
    full: () => fullResult(),
  });
  if (!st.homeShown) { track('report_shown'); set({ homeShown: true }); }
}
// Тренировка дня: игры по очереди
function daily() {
  if (!subActive()) return route();
  const plan = todayPlan(), done = doneToday(), next = plan.find((id) => !done.includes(id));
  if (!next) return home();
  playGame(next, { index: plan.indexOf(next) + 1, total: plan.length });
}
function playGame(id, { free = false, index = 0, total = 0 } = {}) {
  const G = T.games[id], D = T.daily;
  set({ step: 'home' });
  screen(`${free ? '' : dots(index - 1, total)}<div class="b-intro">${free ? '' : `<span class="small muted">${esc(D.of(index, total))}</span>`}<div class="ic" aria-hidden="true">${META[id].icon}</div><h1>${esc(G.name)}</h1><p>${esc(G.how)}</p>${gameBest(id) ? `<p class="muted">${esc(T.home.best(gameBest(id)))}</p>` : ''}</div>
    <div class="grow"></div><button class="btn" data-act="go">${esc(D.go)}</button><button class="link center" data-act="quit">${esc(free ? D.home : D.quit)}</button>`, {
    quit: () => home(),
    go: async () => {
      screen('<div class="g-host" data-el="host" style="display:flex;flex-direction:column;flex:1"></div><button class="link center g-quit" data-act="quit">' + esc(D.quit) + '</button>', { quit: () => home() });
      onBack = () => home();
      pushHist();
      const g = play(id, app.querySelector('[data-el=host]'), { T, mode: 'train', level: (st.stats[id] ? st.stats[id].best : 0) + levelBoost(today()), fast: FAST });
      game = g;
      let res;
      try { res = await g.done; } catch (e) { if (g.isStop(e)) return; throw e; }
      game = null;
      const old = st.stats[id], better = META[id].better === 'low' ? (a, b) => a < b : (a, b) => a > b;
      const pb = !!old && better(res.main, old.best);
      set({ stats: { ...st.stats, [id]: { best: !old || pb ? res.main : old.best, last: res.main, plays: (old ? old.plays : 0) + 1 } } });
      const day = today(), plan = todayPlan(), inPlan = plan.includes(id) && !doneToday().includes(id);
      if (inPlan) set({ done: { ...st.done, [day]: [...doneToday(), id] } });
      const allDone = plan.every((x) => (st.done[day] || []).includes(x));
      const justFinished = inPlan && allDone && !st.doneDays.includes(day);
      if (justFinished) set({ doneDays: [...st.doneDays, day] });
      track('game_done', { key: id, skill: GAME_SKILL[id], value: res.main, pb, free, n: day });
      if (justFinished) track('daily_done', { n: day, streak: streak(st.doneDays, day), games: plan.length });
      const nx = !free && !allDone;
      screen(`<div class="b-res"><span class="small muted">${esc(G.name)}</span><div class="big">${esc(unit(id, res.main))}</div>${pb ? `<span class="pb">★ ${esc(D.pb)}</span>` : ''}${old ? `<p class="muted">${esc(T.home.best(unit(id, pb ? res.main : old.best)))}</p>` : ''}
        ${justFinished ? `<h2>${esc(D.doneH)}</h2><p>${esc(D.doneP(streak(st.doneDays, day)))}</p>` : ''}</div>
        <div class="grow"></div><button class="btn" data-act="next">${esc(nx ? D.next : D.home)}</button>${nx ? `<button class="link center" data-act="home">${esc(D.home)}</button>` : ''}`, {
        next: () => (nx ? daily() : home()),
        home: () => home(),
      });
    },
  });
  onBack = () => home();
}
// Еженедельный повторный тест
function finishRetest() {
  const rr = st.rraw || {}, result = score(rr, st.age), now = Date.now();
  if (!result) return home();
  const was = (st.ages[st.ages.length - 1] || {}).age ?? st.result.brainAge;
  set({ ages: [...st.ages, { t: now, age: result.brainAge, levels: result.levels, skillAges: result.skillAges }].slice(-26), rraw: null, task: 0 });
  track('retest_done', { n: st.ages.length, brain: result.brainAge, was, age: st.age, ...rawProps(rr) });
  calc(() => {
    screen(`${ageCard({ ...result, delta: st.result.realAge ? result.brainAge - st.result.realAge : null, realAge: st.result.realAge })}<p class="lead center">${esc(T.retest.done(was, result.brainAge))}</p>${bars(result)}
      <div class="grow"></div><button class="btn" data-act="home">${esc(T.daily.home)}</button>`, { home: () => home() });
  });
}

// --- Подписка: статус, отмена, возобновление ---
function manage(confirm = false) {
  const S = T.sub, sub = st.sub;
  if (!sub) return route();
  if (sub.plan === 'once') return home(); // разовая покупка: подписки нет, управлять нечем
  set({ step: 'manage' });
  const p = planOf(sub.plan), row = (k, v) => `<div class="rowline"><span class="muted">${esc(k)}</span><b>${esc(v)}</b></div>`;
  const change = async (action) => {
    // Настоящая подписка меняется только на сервере (он отменяет списания у Paddle). Без ответа сервера «отменено» не показываем.
    if (!st.subToken && !sub.test && SERVER) await activateServer();
    if (st.subToken && SERVER) {
      try { const r = await subapi[action](st.subToken); set({ sub: { ...st.sub, ...subapi.fromServer(r.sub) } }); } catch { toast(S.error); return false; }
    } else if (sub.test || !SERVER) set({ sub: { ...st.sub, status: action === 'cancel' ? 'cancelled' : 'active' } });
    else { toast(S.error); return false; }
    return true;
  };
  screen(`<div class="qhead"><button class="back" data-act="back" aria-label="${esc(T.common.back)}">←</button></div><h1 class="rtitle">${esc(S.manage)}</h1>
    <div class="box">${row(S.status, sub.status === 'active' ? S.active : S.cancelledS)}${row(S.paidUntil, fmtDate(sub.paidUntil))}${sub.status === 'active' ? row(S.price, S.perPeriod(money(sub.price ?? PRICE[p.id]), p.weeks)) : ''}</div>
    <p class="small">${esc(subLine())}</p><div class="grow"></div>
    ${sub.status === 'active' ? (confirm ? `<p><b>${esc(S.cancelAsk)}</b></p><button class="btn" data-act="yes">${esc(S.cancelYes)}</button><button class="btn ghost" data-act="no">${esc(S.cancelNo)}</button>`
      : `<button class="btn line" data-act="cancel">${esc(S.cancel)}</button>`) : `<button class="btn" data-act="resume">${esc(S.resume)}</button>`}
    ${legalLinks()}`, {
    back: () => home(),
    cancel: () => { track('sub_cancel_ask'); manage(true); },
    no: () => manage(),
    yes: async () => { if (await change('cancel')) { track('sub_cancelled', { test: !!sub.test, plan: p.id }); toast(S.cancelDone); manage(); } },
    resume: async () => { if (await change('resume')) { track('sub_resumed'); toast(S.resumeDone); manage(); } },
  });
}
// Расторжение без входа: email оплаты и одна кнопка. Подтверждение приходит письмом.
function cancelForm() {
  const S = T.sub;
  screen(`<div class="qhead"><button class="back" data-act="back" aria-label="${esc(T.common.back)}">←</button></div>
    <h1 class="qtitle">${esc(S.cancelLink)}</h1><p class="muted">${esc(S.cancelReqLead)}</p>
    <input class="field" type="email" inputmode="email" autocomplete="email" data-el="email" maxlength="120" placeholder="${esc(T.pay.restoreAsk)}" value="${esc(st.email || '')}">
    <div class="grow"></div><button class="btn" data-act="send">${esc(S.cancelReqSend)}</button>`, {
    back: () => route(),
    send: async (b) => {
      const email = app.querySelector('[data-el=email]').value.trim();
      if (!emailOk(email)) { toast(T.pay.emailPlain); return; }
      b.disabled = true;
      if (SERVER) { try { await subapi.cancelReq(email, LANG); } catch { b.disabled = false; toast(S.error); return; } }
      track('sub_cancel_form');
      if (st.sub && st.email && st.email.toLowerCase() === email.toLowerCase()) set({ sub: { ...st.sub, status: 'cancelled' } });
      screen(`<div class="hero"><h1>${esc(S.cancelReqDone)}</h1><p class="promise">${esc(S.cancelReqNote)}</p></div><div class="grow"></div><button class="btn line" data-act="ok">${esc(T.common.next)}</button>`, { ok: () => route() });
    },
  });
}

function route() {
  if (isOnce() && st.result && !st.fullShown) return fullResult(); // после оплаты сначала сам результат, потом тренировки
  if (subActive()) return st.step === 'manage' ? manage() : home();
  if (isOnce() && st.result) return fullResult();
  if (st.step === 'quiz') return quiz();
  if (st.step === 'tasks') return taskIntro();
  if (st.step === 'result' && st.result) return result_();
  if (st.step === 'build' && st.result) return build();
  if (st.result && st.step !== 'landing') return offer(); // в т.ч. подписка закончилась: показываем экран цены, а не первый экран
  return landing();
}

// Баннер согласия рисует общий модуль; тексты и ссылку подставляем свои
function localizeConsent() {
  const el = document.querySelector('.consent');
  if (!el || !T.consent) return;
  const a = el.querySelector('a'), p = el.querySelector('p'), bs = el.querySelectorAll('button');
  if (a) a.href = legalUrl('privacy');
  if (p && a) { p.firstChild.textContent = T.consent.text + ' '; a.textContent = T.consent.more; }
  if (bs[0]) bs[0].textContent = T.consent.decline;
  if (bs[1]) bs[1].textContent = T.consent.accept;
}
// Образец результата для просмотра экранов без прохождения (только предпросмотр и localhost)
const SAMPLE = { memory: { span: 5.53, rounds: 5 }, focus: { rt: 640, acc: 0.94 }, speed: { rt: 372, early: 0 }, math: { right: 10, wrong: 1 } };

// Образец прохождения: экран результата, экран цены или кабинет подписчика на N-й день. Только предпросмотр или localhost.
function demoGo(kind, day = 1) {
  if (LIVE && !LOCAL) return route();
  if (kind === 'reset') { st = fresh(); set({}); return landing(); }
  const now = Date.now(), age = st.age || 47; day = Math.max(1, day);
  if (!st.result) { const result = score(SAMPLE, age); set({ age, raw: SAMPLE, result, testedAt: now, ages: [{ t: now, age: result.brainAge, levels: result.levels, skillAges: result.skillAges }], focus: result.order.slice(-2), mins: 10, when: 0, quiz: { sleep: 1, move: 1, learn: 1, read: 1 } }); }
  if (kind === 'paid') {
    const t0 = now - (day - 1) * DAY; // «N-й день подписки»: первый замер сдвигаем к её началу, иначе повторный тест не откроется
    const dp = PRICE[st.plan] ? st.plan : (PW ? PW.plan : B.defaultPlan); // демо подписки: план подписки, не разовая покупка
    set({ plan: dp, payPlan: dp, payAmount: PRICE[dp], testedAt: Math.min(st.testedAt || t0, t0), ages: st.ages.map((x, i) => (i === 0 ? { ...x, t: Math.min(x.t, t0) } : x)),
      sub: { status: 'active', startedAt: t0, paidUntil: now + 28 * DAY, test: true, plan: dp, price: PRICE[dp], cur: CUR } });
    return home();
  }
  set({ sub: null });
  return kind === 'offer' ? offer() : result_();
}

async function boot() {
  document.title = T.title;
  document.documentElement.lang = T.lang;
  screen('<div class="center calc"><div class="spinner"></div></div>');
  if (LIVE) { initConsent(); localizeConsent(); }

  // Просмотр экранов без прохождения и без денег: ?demo=result | offer | paid (&day=9). Только предпросмотр или localhost.
  if (params.get('demo') && (!LIVE || LOCAL)) { const k = params.get('demo'), d = Number(params.get('day')) || 1; cleanUrl(); return demoGo(k, d); }

  // Ссылка доступа из письма (?sub=…): подписка и ответы приезжают с сервера, на любом устройстве
  if (params.get('sub') && SERVER) {
    const token = params.get('sub');
    try {
      const s = (await subapi.status(token)).sub, q = s.quiz || {};
      const patch = { subToken: token, sub: { ...subapi.fromServer(s), plan: q.plan || B.defaultPlan, price: s.regular || undefined, cur: s.currency } };
      if (!st.result && q.product === B.product) Object.assign(patch, { age: q.age || null, focus: q.focus || null, mins: q.mins || null });
      set(patch); cleanUrl(); track('sub_restored');
      return home();
    } catch { cleanUrl(); route(); toast(T.sub.error); return; }
  }
  // Статус подписки с сервера (отмена на другом устройстве или из письма, продление)
  if (st.subToken && SERVER) await Promise.race([subapi.status(st.subToken).then((r) => { set({ sub: { ...st.sub, ...subapi.fromServer(r.sub) } }); }).catch(() => {}), new Promise((res) => setTimeout(res, 4000))]);
  // Активация на сервере не прошла в прошлый раз (сеть): повторяем
  if (st.sub && !st.subToken && !st.sub.test) activateServer();
  if (LIVE) {
    // Ссылка оплаты из Paddle (?_ptxn=…): Paddle.js сам откроет окно оплаты
    if (params.get('_ptxn') && CONFIG.paddleCheckout) loadPaddle().catch(() => {});
    // Возврат после оплаты: доступ открывается только после подтверждения сервером
    const ret = payment.readReturn(location.href), back = ret.status === 'check';
    if (back) {
      cleanUrl();
      if (ret.orderId && ret.orderId !== st.orderId) return claim(ret.orderId);
      if (st.orderId) set({ pending: st.orderId, pendingAt: Date.now() });
    }
    if (st.pending && (subActive() || Date.now() - (st.pendingAt || 0) > 2 * DAY)) set({ pending: null });
    if (st.pending) {
      screen(`<div class="center calc"><div class="spinner"></div><h2>${esc(T.pay.checking)}</h2></div>`);
      if (await payment.verify(st.pending, back ? 15 : 2)) { startSub(st.pending); return home(); }
      if (back) track('pay_unconfirmed', { provider: payment.name });
      if (back || st.result) return st.result ? offer(T.pay.pending) : landing();
    } else if (st.orderId && !subActive() && Date.now() - (st.orderAt || 0) < 2 * DAY) {
      // Оплата могла пройти, а возврата на сайт не было: тихо проверяем последний заказ
      const oid = st.orderId;
      Promise.resolve(payment.verify(oid, 1)).then((ok) => { if (ok && !subActive() && st.orderId === oid) { startSub(oid); home(); } }).catch(() => {});
    }
  }
  if (params.get('cancel')) { cleanUrl(); return cancelForm(); }
  track('open', { ...(UPFRONT ? { upfront: 1 } : {}), ref: document.referrer ? (() => { try { return new URL(document.referrer).hostname; } catch { return ''; } })() : '', utm: params.get('utm_source') || '' });
  route();
}
boot();
