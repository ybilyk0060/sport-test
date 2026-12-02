// Тест «Как думает ваш ребёнок» (страница /mind): анкета родителя → тип мышления → подписка → полный отчёт и «Задание дня».
// Общие с тестом спорта: настройки и цены (config.js), оплата Paddle (payment.js), подписка на сервере (subapi.js),
// аналитика и согласие на cookie (analytics.js). Состояние этого теста хранится отдельно (mindtest.v1.state), sid посетителя общий.
// Имя ребёнка никуда не отправляется: оно остаётся в localStorage и подставляется в текст на устройстве.
// События аналитики идут с префиксом mind_ (воронка теста спорта не смешивается), см. analytics.js.

import { CONFIG } from '../config.js?v=1b51b99-mx5w7c4r';
import { payment, newOrderId, loadPaddle } from '../payment.js?v=1b51b99-mx5w7c4r';
import { track as trackRaw, state as visitor } from '../store.js?v=1b51b99-mx5w7c4r';
import { initConsent, sendLead, screenView } from '../analytics.js?v=1b51b99-mx5w7c4r';
import * as subapi from '../subapi.js?v=1b51b99-mx5w7c4r';
import { UI } from './texts.js?v=1b51b99-mx5w7c4r';
import { score, HIDE, dailyPlan, dayNumber, streak } from './scoring.js?v=1b51b99-mx5w7c4r';
import { X } from './extra.js?v=1b51b99-mx5w7c4r';
import { B } from './beta.js?v=1b51b99-mx5w7c4r';
import { plansHtml, bindPlans, planById, pickId, remindLine, paddleIds } from '../plans.js?v=1b51b99-mx5w7c4r';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const DAY = 86400000;
const SUB = CONFIG.subscription;
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
// Тестовая версия воронки живёт по адресу /beta/ (на localhost: ?beta=1). Своё хранилище, без аналитики и без списаний.
const BETA = /\/beta\//.test(location.pathname) || (LOCAL && (() => { try { if (params.get('beta') === '1') sessionStorage.setItem('mind.beta', '1'); return sessionStorage.getItem('mind.beta') === '1'; } catch { return params.get('beta') === '1'; } })());
if (BETA) document.body.classList.add('is-beta');
// Новая воронка (смайлы, картинки, «что беспокоит», сбор плана, план на 4 недели) идёт всем. BETA = только режим без аналитики и без списаний.
const FUNNEL = true;
const EMAIL_STEP = false; // email до цены не собираем: контакт только на оплате

// --- Язык: ?lang=en|de|fr|ru (запоминается), иначе язык браузера (de, fr), иначе en. Русский только по ссылке. ---
const LANGS = ['en', 'de', 'fr', 'ru'];
const LANG_KEY = BETA ? 'mindtest.beta.lang' : 'mindtest.lang';
function pickLang() {
  const q = params.get('lang');
  if (LANGS.includes(q)) { try { localStorage.setItem(LANG_KEY, q); } catch { /* нет доступа */ } return q; }
  try { const s = localStorage.getItem(LANG_KEY); if (LANGS.includes(s)) return s; } catch { /* нет доступа */ }
  if (BETA) return 'ru'; // тестовую версию Юрий смотрит на русском
  for (const l of navigator.languages || [navigator.language]) {
    const c = String(l || '').slice(0, 2).toLowerCase();
    if (c === 'de' || c === 'fr' || c === 'en') return c;
  }
  return 'en';
}
const LANG = pickLang();
const T = UI[LANG];
const XT = X[LANG];
const BT = B[LANG];
const loadData = () => (LANG === 'de' ? import('./data-de.js?v=1b51b99-mx5w7c4r') : LANG === 'fr' ? import('./data-fr.js?v=1b51b99-mx5w7c4r') : LANG === 'ru' ? import('./data-ru.js?v=1b51b99-mx5w7c4r') : import('./data-en.js?v=1b51b99-mx5w7c4r')).then((m) => m.default);
let D = null;

// --- Валюта и цены: en → USD, de и fr → EUR. Проверка: ?cur=USD|EUR ---
const AMERICAS = /-(CA|US)$/i.test(navigator.language || '') && (() => { try { return /^America\//.test(Intl.DateTimeFormat().resolvedOptions().timeZone || ''); } catch { return false; } })(); // fr-CA: французский текст, но доллары и без европейской галочки
const CUR = Object.hasOwn(SUB.prices, params.get('cur') || '') && params.get('cur') !== 'UAH' ? params.get('cur') : (!AMERICAS && { de: 'EUR', fr: 'EUR' }[LANG]) || 'USD';
const PRICE = SUB.prices[CUR];
// Три плана 1/4/12 недель (1.12): цены, условия и кнопка из CONFIG.plans; таймер и колесо выключены флагами там же
const PL = CONFIG.plans && CONFIG.plans.on ? CONFIG.plans : null;
const planNow = () => (st.plan3 === 'once' && (ONCE || BETA) ? 'once' : pickId({ ...PL, default: PL.defaultMind || PL.default }, st.plan3)); // 2.12: по умолчанию недельный план
// Колесо цены: на живом сайте включается только когда в Paddle заведены скидки под каждую цену колеса (config: prices[CUR].wheel = { '12.99': 'dsc_…' })
const WHEEL_IDS = (CONFIG.paddleCheckout && CONFIG.paddleCheckout.prices[CUR] && CONFIG.paddleCheckout.prices[CUR].wheel) || null;
const OFFER_MIN = 15;
const offerLive = () => !!st.offerUntil && Date.now() < st.offerUntil;
const WHEEL_ON = false; // 30.11 Юрий: пробуем без колеса и без таймера (было BETA || !!WHEEL_IDS)
const LOC = { en: 'en-US', de: 'de-DE', fr: 'fr-FR', ru: 'ru-RU' }[LANG];
const money = (n) => new Intl.NumberFormat(LOC, { style: 'currency', currency: CUR, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
const fmtDate = (t) => new Date(t).toLocaleDateString(LOC, { day: 'numeric', month: 'long' });
// Юридические тексты этого теста: одна страница на язык с разделами (русская версия для вычитки ведёт на английскую)
const DOC = `legal-mind-${LANG === 'de' || LANG === 'fr' ? LANG : 'en'}.html`;
const LEGAL = { pricing: `${DOC}#pricing`, terms: `${DOC}#terms`, refund: `${DOC}#refund`, privacy: `${DOC}#privacy`, contact: `${DOC}#contact` };
// Последняя ссылка — расторжение без входа: доступна с любого экрана, где есть подвал
const legalLinks = () => `<nav class="legal-links">${Object.keys(LEGAL).map((k) => `<a href="${LEGAL[k]}">${esc(T.legal[k])}</a>`).join('')}<a href="?cancel=1">${esc(T.sub.cancelLink)}</a></nav>`;

// --- Состояние ---
const KEY = BETA ? 'mindtest.beta.state' : 'mindtest.v1.state';
const fresh = () => ({ step: 'landing', i: 0, intro: {}, name: '', answers: {}, sliders: {}, goal: null, result: null, email: '', orderId: null, payAmount: null, pending: null, pendingAt: 0, sub: null, subToken: null, done: {}, doneFor: 0, startedAt: Date.now() });
let st = fresh();
try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v && typeof v === 'object') st = { ...fresh(), ...v }; } catch { /* нет доступа */ }
const set = (patch) => { Object.assign(st, patch); try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* нет доступа */ } if (patch.step && !BETA) screenView('mind', patch.step, LANG); return st; };
// У подписчика каждое событие несёт номер дня подписки: по нему видно удержание по дням и день отмены
const track = (name, props = {}) => BETA ? undefined : trackRaw(`mind_${name}`, { app: 'mind', lang: LANG, ...(st && st.sub && st.sub.startedAt ? { day: dayNumber(st.sub.startedAt) } : {}), ...props });

// --- Экран ---
let timer = 0;
// Кнопка «назад» браузера (во встроенном браузере Facebook она главная): внутри анкеты ведёт на предыдущий вопрос, а не с сайта
let onBack = null;
window.addEventListener('popstate', () => { if (onBack) onBack(); });
// Картинка задания не загрузилась: остаётся плашка с эмодзи
document.addEventListener('error', (e) => { const el = e.target; if (el && el.matches && el.matches('.dart img')) { el.parentNode.classList.remove('pic'); el.remove(); } }, true);
const AGE_ART = { 'artist-7': { age: '3-5', en: 'Clay animal', de: 'Knet-Tier', fr: 'Un animal en pâte à modeler', ru: 'Зверь из пластилина' }, 'inventor-5': { age: '3-5' } };
function screen(html, handlers = {}) {
  clearInterval(timer);
  onBack = null;
  app.innerHTML = `<section class="screen mind">${html}</section>`;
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

// --- Имя и тип ---
const girl = () => st.intro.gender === 1;
const GIRL_PIC = { 'q1-mover': 1 }; // картинки анкеты, где виден ребёнок: для девочки свой вариант
const childName = () => T.child; // имя не спрашиваем: в тексте «Ваш ребёнок»
const typeName = (k) => (girl() ? D.types[k].nameF : D.types[k].name);
const shadeTag = (r) => (r.shade ? `<span class="tag">${esc(girl() ? D.shade[r.shade].f : D.shade[r.shade].m)}</span>` : '');
const ICON = { builder: '🧱', inventor: '💡', storyteller: '📖', artist: '🎨', explorer: '🧭', leader: '🚩', helper: '🤝', mover: '⚡' };
const subActive = () => !!(st.sub && Date.now() < st.sub.paidUntil);

// --- Первый экран ---
function landing() {
  set({ step: 'landing' });
  const cta = (cls = '') => `<button class="btn${cls}" data-act="start">${esc(T.land.cta)}</button>`;
  screen(`<div class="hero land-hero"><div class="land-art"><img src="img/mind/hero.webp" width="1200" height="670" alt="" fetchpriority="high" decoding="async"></div>
      <span class="tag">${esc(T.land.kicker)}</span><h1>${esc(T.land.h1)}</h1><p class="promise">${esc(T.land.sub)}</p></div>
    ${cta()}
    <div class="type-grid compact" aria-label="${esc(T.land.typesH)}">${Object.keys(D.types).map((k) => `<div class="s-${k}"><i aria-hidden="true">${ICON[k]}</i><b>${esc(D.types[k].name)}</b></div>`).join('')}</div>
    <ul class="facts">${T.land.facts.map(([b, t]) => `<li><b>${esc(b)}</b><span>${esc(t)}</span></li>`).join('')}</ul>
    <p class="small muted center">${esc(T.land.note)}</p>
    <button class="link center" data-act="restore">${esc(T.pay.restore)}</button>
    ${legalLinks()}`, {
    start: () => { track('quiz_start'); set({ step: 'quiz', i: 0 }); quiz(); },
    restore: () => restore(),
  });
}

// --- Анкета: возраст, пол, 16 вопросов, 6 утверждений, цель = 25 шагов. Имя ребёнка не спрашиваем. ---
// Первыми идут вопросы на 4 варианта: 8 вариантов на старте отпугивали (аудит 30.11)
const QORDER = ['q3', 'q4', 'q1', 'q5', 'q6', 'q2'];
const qIds = () => { const ids = D.questions.map((q) => q.id), head = QORDER.filter((x) => ids.includes(x)); return [...head, ...ids.filter((x) => !head.includes(x))]; };
const steps = () => ['age', 'gender', ...qIds(), ...D.sliders.items.map((s) => 's:' + s.id), 'goal'];
function quiz() {
  const all = steps(), i = Math.min(st.i || 0, all.length - 1), id = all[i];
  const head = `<div class="qhead"><button class="back" data-act="back" aria-label="${esc(T.common.back)}">←</button><div class="progress"><i style="width:${Math.round(((i + 1) / all.length) * 100)}%"></i></div><span class="small muted">${esc(T.quiz.count(i + 1, all.length))}</span></div>`;
  const next = () => {
    track('quiz_answer', { q: i + 1 });
    if (i + 1 >= all.length) return finish();
    try { history.pushState(null, ''); } catch { /* нет */ }
    if (FUNNEL && (i + 1 === 8 || i + 1 === 18)) return info(i + 1 === 8 ? 1 : 2, () => { set({ i: i + 1 }); quiz(); });
    set({ i: i + 1 }); quiz();
  };
  const back = () => { if (i === 0) return landing(); set({ i: i - 1 }); quiz(); };
  const qq = D.questions.find((x) => x.id === id);
  const vis = qq ? qq.options.map((o, k) => k).filter((k) => !(HIDE[id] || []).includes(qq.options[k].scale)) : null; // индексы показанных вариантов в исходном списке
  const em0 = FUNNEL ? (id.startsWith('s:') ? EMOJI.scale : EMOJI[id]) || [] : [];
  const em = vis && em0.length ? vis.map((k) => em0[k]) : em0;
  const pics = FUNNEL && qq && PIC_Q[id] ? vis.map((k) => { const f = `${PIC_Q[id]}-${qq.options[k].scale}`; return `img/mind/quiz/${f}${girl() && GIRL_PIC[f] ? '-girl' : ''}.webp`; }) : null;
  const opts = (list, sel, cls = '') => `<div class="opts ph-no-capture ${cls}${pics ? ' pics' : em.length ? ' emo' : ''}">${list.map((x, n) => `<button class="opt${sel === n ? ' sel' : ''}" data-act="pick" data-n="${n}">${pics ? `<img src="${pics[n]}" alt="" loading="lazy" decoding="async">` : em[n] ? `<i class="em" aria-hidden="true">${em[n]}</i>` : ''}<span>${esc(x)}</span></button>`).join('')}</div>`;
  if (id === 'name') {
    screen(`${head}<h1 class="qtitle">${esc(T.intro.nameQ)}</h1>
      <input class="field" data-el="name" maxlength="20" autocomplete="off" autocapitalize="words" placeholder="${esc(T.intro.namePh)}" value="${esc(st.name)}">
      <p class="small muted">${esc(T.intro.nameNote)}</p><div class="grow"></div>
      <button class="btn" data-act="ok">${esc(T.common.next)}</button><button class="btn ghost" data-act="skip">${esc(T.common.skip)}</button>`, {
      back,
      ok: () => { set({ name: app.querySelector('[data-el=name]').value.replace(/[<>{}]/g, '').trim().slice(0, 20) }); next(); },
      skip: () => { set({ name: '' }); next(); },
    });
    onBack = back;
    return;
  }
  let title, list, sel, save, lead = '', cls = '';
  if (id === 'age') { title = D.intro.ageQ; list = D.intro.ages; sel = D.intro.ages.indexOf(st.intro.age); save = (n) => set({ intro: { ...st.intro, age: D.intro.ages[n] } }); }
  else if (id === 'gender') { title = D.intro.genderQ; list = D.intro.genders; sel = st.intro.gender; cls = 'two'; save = (n) => set({ intro: { ...st.intro, gender: n } }); }
  else if (id === 'goal') { title = D.goal.text; list = D.goal.options.map((o) => o.text); sel = D.goal.options.findIndex((o) => o.id === st.goal); save = (n) => set({ goal: D.goal.options[n].id }); }
  else if (id.startsWith('s:')) { const k = id.slice(2); title = D.sliders.items.find((s) => s.id === k).text; lead = T.quiz.sliderLead; list = D.sliders.labels; sel = (st.sliders[k] || 0) - 1; cls = 'scale'; save = (n) => set({ sliders: { ...st.sliders, [k]: n + 1 } }); }
  else { const q = D.questions.find((x) => x.id === id); title = q.text; list = vis.map((k) => q.options[k].text); sel = vis.indexOf(st.answers[id]); save = (n) => set({ answers: { ...st.answers, [id]: vis[n] } }); }
  // Одна похвала ближе к концу анкеты (19-й шаг из 25). 56 = 8 ведущих типов × 7 вторых, это число сочетаний, а не доля детей
  let praise = '';
  if (i === (FUNNEL ? 21 : 18)) { praise = XT.praise(all.length - i); track('quiz_praise'); }
  screen(`${head}<h1 class="qtitle">${esc(title)}</h1>${lead ? `<p class="muted">${esc(lead)}</p>` : ''}${opts(list, sel, cls)}${praise ? `<p class="praise ph-no-capture"><i aria-hidden="true">✨</i><span>${esc(praise)}</span></p>` : ''}`, {
    back,
    pick: (b0) => { const b = b0.closest('.opt') || b0; const box = b.parentElement; if (box.dataset.busy) return; box.dataset.busy = '1'; save(Number(b.dataset.n)); b.classList.add('sel'); setTimeout(next, 120); },
  });
  onBack = back;
}
function finish() {
  const result = score(st.answers, st.sliders);
  set({ result, step: 'result' });
  track('quiz_done');
  if (!BETA) sendLead(visitor.sid + '-m', 'mind_quiz_complete');
  if (FUNNEL) { set({ step: 'pre', pre: 'worry' }); return pre(); }
  // // «анкета завершена» для обучения рекламы; отдельный ключ, чтобы не склеиваться с тестом спорта
  screen(`<div class="center calc"><div class="spinner"></div><h2>${esc(T.calc)}</h2></div>`);
  setTimeout(result_, 1800);
}

// --- Честный таймер скидки: один отсчёт на посетителя, обновление страницы его не перезапускает ---
const OFFER = BETA ? 'mindtest.beta.offer' : 'mindtest.v1.offer';
let offerMem = null; // если хранилище браузера недоступно, отсчёт живёт до закрытия страницы (иначе скидки не было бы вовсе)
function offerDeadline(start = false) {
  let d = offerMem;
  try { d = JSON.parse(localStorage.getItem(OFFER) || 'null') || d; } catch { /* нет */ }
  if (!d && start) { d = { deadline: Date.now() + SUB.offerMinutes * 60000 }; try { localStorage.setItem(OFFER, JSON.stringify(d)); } catch { /* нет */ } }
  if (d) offerMem = d;
  return d ? d.deadline : 0;
}
const discountOn = () => { const d = offerDeadline(); return !!d && Date.now() < d; };
const firstPrice = () => (discountOn() ? PRICE.first : PRICE.regular);
const pct = () => Math.round((1 - PRICE.first / PRICE.regular) * 100);
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
// Строка о немедленном доступе у кнопки оплаты (без галочки): ЕС и Великобритания, по часовому поясу или языку
function needWithdrawal() {
  if (AMERICAS) return false;
  if (LANG === 'de' || LANG === 'fr') return true;
  try { return /^Europe\//.test(Intl.DateTimeFormat().resolvedOptions().timeZone || ''); } catch { return false; }
}

const bar = (k, p, locked = false) => `<div class="mbar${locked ? ' locked' : ''}"><span>${esc(typeName(k))}</span><i><b style="width:${locked ? 30 : Math.max(6, p)}%"></b></i><em>${locked ? '🔒' : ''}</em></div>`;
// Полный отчёт: у каждой из 8 областей уровень словами (без нулей и процентов) и одна строка о ней; у тихих областей подсказка, как её разбудить
const level = (r, k) => { const i = r.order.indexOf(k), p = r.percent[k]; return i === 0 ? 0 : p >= 45 || i === 1 ? 1 : p >= 20 ? 2 : 3; };
const area = (r, k) => { const lv = level(r, k); return `<div class="area lv${lv}"><div class="area-head"><b><img class="area-art" src="${typeImg(k)}" alt="" loading="lazy" decoding="async">${esc(typeName(k))}</b><span class="lv-chip">${esc(XT.levels[lv])}</span></div><i class="area-bar"><b style="width:${Math.max(12, r.percent[k])}%"></b></i><p>${esc(D.types[k].tagline)}.</p>${lv >= 2 ? `<p class="wake small"><b>💡 ${esc(XT.wakeLabel)}</b><br>${esc(XT.wake[k])}</p>` : ''}</div>`; }; // 30.11: каждая шкала отдельной карточкой, совет отдельным блоком (раньше сплошной текст)
// Заметки о характере: только по шкалам, где ответ заметно выше или ниже середины
const temperNotes = () => Object.keys(XT.temper).map((k) => { const v = Number(st.sliders[k]); return v >= 4 ? XT.temper[k].hi : v >= 1 && v <= 2 ? XT.temper[k].lo : ''; }).filter(Boolean);
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
const actList = (text) => `<ul class="points">${text.split(/,\s+/).map((a) => `<li>${esc(cap(a.trim()))}</li>`).join('')}</ul>`;
// Две верхние шкалы разделяет не больше одного ответа: показываем их как равные, а не «главную» и «вторую»
const blend = (r) => !!(r.points && r.points[r.primary] - r.points[r.secondary] <= 2);
// Иллюстрация типа по полу ребёнка из анкеты (0 мальчик, 1 девочка)
const typeImg = (k) => `img/mind/types/${k}-${st.intro && st.intro.gender === 1 ? 'girl' : 'boy'}.webp`;
function typeCard(r) {
  // 30.11: у каждого типа своя иллюстрация (Arcads, стиль картинок анкеты)
  return `<div class="strong mind-type has-art ph-no-capture"><div class="type-art"><img src="${typeImg(r.primary)}" alt="" width="800" height="447" decoding="async"></div><span class="ic" aria-hidden="true">${ICON[r.primary]}</span><small>${esc(T.result.kicker(''))}</small><b>${esc(typeName(r.primary))}</b><span>${esc(D.types[r.primary].tagline)}</span>${shadeTag(r)}</div>
    <p class="second ph-no-capture"><span class="muted">${esc(blend(r) ? T.result.blend : T.result.second)}${LANG === 'fr' ? '\u00a0' : ''}:</span> <b>${esc(typeName(r.secondary))}</b></p>`;
}

// 2.12 решение Юрия: тип мышления за оплатой. До оплаты: размытая картинка, скрытое название, две сильные стороны из отчёта,
// третья строка под замком. Название типа, описание, профессии и план открываются в платном отчёте.
function teaseCard(r, xr) {
  return `<div class="strong mind-type has-art tease"><div class="type-art"><img src="${typeImg(r.primary)}" alt="" width="800" height="447" decoding="async"></div><span class="ic" aria-hidden="true">🔒</span><small>${esc(T.result.kicker(''))}</small><b class="hid" aria-hidden="true">••••••••••</b><span>${esc(BT.teaseLine)}</span></div>
    <h2 class="sec-title">${esc(BT.seeTitle)}</h2>
    <ul class="points checks-list tease-list ph-no-capture">${xr.strengths.slice(0, 2).map((x) => `<li><span>${esc(x)}</span></li>`).join('')}<li class="locked-li"><span>${esc(BT.teaseLocked)}</span></li></ul>
    <p class="muted">${esc(BT.teaseMore)}</p>`;
}
// --- Бесплатный результат и оплата ---
function result_(note = '') {
  const r = st.result;
  if (!r) return landing();
  if (subActive()) return report();
  if (FUNNEL) return resultBeta(note);
  set({ step: 'result' });
  offerDeadline(true);
  const P = T.pay, on = discountOn(), first = firstPrice(), d = offerDeadline();
  const renewAt = Date.now() + SUB.periodDays * DAY;
  const xr = D.report[r.primary], ageR = st.intro.age || '6-8';
  screen(`${typeCard(r)}
    <p class="lead ph-no-capture">${esc(fill(D.report[r.primary].about))}</p>
    <h2 class="sec-title">${esc(T.result.top)}</h2>
    <div class="mbars ph-no-capture">${r.order.slice(0, 3).map((k) => bar(k, r.percent[k])).join('')}</div>
    <div class="type-chips locked-chips ph-no-capture">${r.order.slice(3).map((k) => `<span>🔒 ${esc(typeName(k))}</span>`).join('')}</div>
    <div class="paywall" id="paywall"><h2>${esc(XT.payTitle(typeName(r.primary)))}</h2>${note ? `<p class="err">${esc(note)}</p>` : ''}
    <ul class="points checks-list">${[...(XT.goalBullet[st.goal] ? [XT.goalBullet[st.goal](typeName(r.primary))] : []), ...T.result.locked.filter((_, i) => [0, 4, 5].includes(i))].slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    <details class="fold preview ph-no-capture" data-el="pv"><summary>${esc(XT.previewTitle)}</summary>
      <p class="pv-h">${esc(T.report.strengths)}</p><ul class="points"><li>${esc(xr.strengths[0])}</li>${xr.strengths.slice(1).map((x) => `<li class="blur" aria-hidden="true">${esc(x)}</li>`).join('')}</ul>
      <p class="pv-h">${esc(T.report.acts(ageR))}</p><ul class="points">${xr.ages[ageR].split(/,\s+/).map((a, i) => `<li${i ? ' class="blur" aria-hidden="true"' : ''}>${esc(cap(a.trim()))}</li>`).join('')}</ul>
      <p class="pv-h">${esc(T.report.plan)}</p><ol class="plan"><li>${esc(((xr.planAge || {})[ageR] || xr.plan)[0])}</li><li class="blur" aria-hidden="true">${esc(((xr.planAge || {})[ageR] || xr.plan)[1])}</li></ol>
      <p class="pv-note small">🔒 ${esc(XT.previewNote)}</p></details>
    <div class="price-card${on ? '' : ' no-disc'}">${on ? `<span class="disc">${esc(P.discount(pct()))}</span><div class="timer" data-el="offer-timer">${esc(P.timer(mmss(d - Date.now())))}</div>` : `<div class="timer over">${esc(P.timerOver)}</div>`}
      <div class="pc-row"><div><b>${esc(P.firstLabel(SUB.periodDays))}</b></div>
      <div class="pc-price">${on ? `<s>${esc(money(PRICE.regular))}</s>` : ''}<b>${esc(money(first))}</b></div></div>
      <p class="renew">${esc(P.renew(money(PRICE.regular), SUB.periodDays, fmtDate(renewAt)))}</p>
      <label class="email-field"><span class="small">${esc(P.emailLabel)}</span><input class="field" type="email" inputmode="email" autocomplete="email" data-el="email" value="${esc(st.email || '')}" maxlength="120" placeholder="${esc(P.emailPh)}"></label>
      <p class="fine consent-line">${esc(P.fine(money(first), money(PRICE.regular), SUB.periodDays))}${needWithdrawal() ? ' ' + esc(P.instant) : ''}</p>
      <button class="btn" data-act="pay">${esc(P.cta(money(first)))}</button>
      <p class="trust small center">🔒 ${esc(P.trust)}</p></div>
    <p class="fine">${esc(D.disclaimer)}</p>
    ${legalLinks()}</div>
    <button class="link center" data-act="share">${esc(T.result.share)}</button>
    <button class="link center" data-act="restore">${esc(P.restore)}</button>
    <button class="link center" data-act="again">${esc(T.result.again)}</button>
    <div class="sticky-pay" data-el="sticky"><span><b>${esc(XT.stickyLabel)} · ${esc(money(first))}</b>${on ? `<small data-el="sticky-timer">${esc(mmss(d - Date.now()))}</small>` : ''}</span><button class="btn" data-act="toprice">${esc(XT.stickyBtn)}</button></div>`, {
    toprice: () => { track('sticky_click'); const c = app.querySelector('.price-card'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    pay: (btn) => {
      const emailEl = app.querySelector('[data-el=email]');
      const email = emailEl.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { emailEl.focus(); emailEl.scrollIntoView({ block: 'center' }); toast(P.emailBad); return; }
      if (btn.disabled) return;
      btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 4000); // двойное нажатие не создаёт два заказа
      const orderId = newOrderId(visitor.sid);
      const amount = firstPrice();
      set({ email, orderId, orderAt: Date.now(), payAmount: amount, waiver: needWithdrawal() }); // сумма фиксируется в момент нажатия: таймер может истечь, пока открыто окно оплаты
      track('pay_click', { provider: payment.name, amount, discount: amount < PRICE.regular, plan: 'sub', currency: CUR });
      const ret = new URL(location.href); ret.search = ''; ret.hash = '';
      Promise.resolve(payment.startCheckout({ orderId, amount, currency: CUR, lang: LANG, email, discount: amount < PRICE.regular, description: T.title, returnUrl: ret.toString(), product: 'mind', regular: PRICE.regular }))
        .catch(() => { track('pay_error', { provider: payment.name }); toast(P.payError); });
    },
    share: () => share(r),
    restore: () => restore(),
    again: () => retake(),
  });
  // Введённый email не пропадает, когда таймер перерисовывает экран
  const emailEl = app.querySelector('[data-el=email]');
  if (emailEl) emailEl.addEventListener('input', () => set({ email: emailEl.value.trim().slice(0, 120) }));
  // Цена ниже первого экрана: отдельно считаем тех, кто до неё долистал
  const pc = app.querySelector('.price-card');
  // Закреплённая плашка с ценой видна, пока блок цены не на экране
  const pv = app.querySelector('[data-el=pv]'); if (pv) pv.addEventListener('toggle', () => { if (pv.open) track('preview_open'); }, { once: true });
  const sticky = app.querySelector('[data-el=sticky]');
  if (pc && sticky && 'IntersectionObserver' in window) {
    const io2 = new IntersectionObserver((es) => { const e = es[es.length - 1]; sticky.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top > 0); }, { threshold: 0.05 });
    io2.observe(pc);
  }
  if (pc && !st.priceSeen && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); if (!st.priceSeen) { set({ priceSeen: true }); track('price_seen', { amount: first, currency: CUR }); } } }, { threshold: 0.5 });
    io.observe(pc);
  }
  if (on) timer = setInterval(() => {
    const left = d - Date.now();
    const el = app.querySelector('[data-el=offer-timer]');
    if (el) el.textContent = P.timer(mmss(left));
    const el2 = app.querySelector('[data-el=sticky-timer]'); if (el2) el2.textContent = mmss(left);
    if (left <= 0) { clearInterval(timer); track('offer_timer_end'); if (st.step === 'result') result_(); }
  }, 1000);
  if (!st.shown) { track('result_shown'); track('paywall_shown', { amount: first, currency: CUR }); set({ shown: true }); }
}
// ====== Новая воронка (FUNNEL): экраны между анкетой и ценой, экран цены с планом на 4 недели ======
const WORRY = ['focus', 'patience', 'school', 'screens', 'confidence', 'hobby'];
const WORRY_EM = { focus: '🎯', patience: '🧩', school: '📚', screens: '📱', confidence: '🌱', hobby: '🧭' };
// Смайлы у вариантов ответа (по порядку вариантов, он одинаков во всех языках) и вопросы с картинками-плитками
const EMOJI = { age: ['🧸', '🎒', '📚'], gender: ['👦', '👧'], goal: ['🎯', '💪', '🧭', '🗝️'], scale: ['🙅', '🤏', '👍', '💪', '⭐'],
  q3: ['⚙️', '🪐', '💬', '💗'], q4: ['🏗️', '🎵', '🤸', '🏆'], q5: ['🧗', '📣', '🔎', '🤝'], q6: ['🐉', '📘', '🖼️', '🚜'], q7: ['🧱', '🎨', '🧪', '🚲'], q8: ['🥇', '🤲', '🎤', '💡'],
  q9: ['🔧', '🔩', '✨', '📝'], q10: ['🙋', '👫', '👀', '🏃'], q11: ['🔄', '🪜', '👥', '🗣️'], q12: ['🔁', '⚖️', '👏', '🚶'], q13: ['🌲', '🏊', '✂️', '🎬'], q14: ['🤗', '🦸', '❓', '🛠️'],
  q15: ['🧳', '🗺️', '👗', '🚪'], q16: ['🏗️', '🗂️', '🎁', '🔍'] };
const PIC_Q = { q1: 'q1', q2: 'q2', q7: 'q2' };
// Инфо-экран между блоками вопросов
function info(n, go) {
  track('info_seen', { n });
  let r0 = null;
  if (n === 2) { try { r0 = score(st.answers, st.sliders); } catch { r0 = null; } }
  const two = n === 2 && r0 && r0.primary;
  // 2.12: тип до оплаты не называем, здесь только намёк
  screen(`<div class="info-scr"><div class="info-ic" aria-hidden="true">${two ? '✨' : '🧩'}</div><h1 class="qtitle">${esc(two ? BT.info2.t : BT.info1.t)}</h1><p class="muted">${esc(two ? BT.info2.p : BT.info1.p)}</p></div><div class="grow"></div><button class="btn" data-act="go">${esc(BT.next)}</button>`, { go });
}
// После анкеты: что беспокоит → сбор плана с двумя вопросами → email по желанию → результат
function pre() {
  set({ step: 'pre' });
  const stage = st.pre || 'worry';
  if (stage === 'build') return build();
  if (stage === 'ready' && EMAIL_STEP) return ready();
  if (stage === 'ready' || stage === 'done') return result_();
  const sel = new Set(st.worries || []);
  screen(`<h1 class="qtitle">${esc(BT.worryQ)}</h1><p class="muted">${esc(BT.worryLead)}</p>
    <div class="opts multi emo">${WORRY.map((k) => `<button class="opt${sel.has(k) ? ' sel' : ''}" data-act="tog" data-k="${k}"><i class="em" aria-hidden="true">${WORRY_EM[k]}</i><span>${esc(BT.worries[k])}</span></button>`).join('')}</div>
    <div class="grow"></div><button class="btn" data-act="go">${esc(BT.next)}</button>`, {
    tog: (b0) => { const b = b0.closest('.opt') || b0; const k = b.dataset.k; if (sel.has(k)) sel.delete(k); else sel.add(k); b.classList.toggle('sel', sel.has(k)); set({ worries: [...sel] }); },
    go: () => { set({ worries: [...sel], pre: 'build' }); track('worries_done', { count: sel.size, worries: [...sel].join(',') }); pre(); },
  });
}
function build() {
  const age = st.intro.age || '6-8';
  const stepOn = (n, w) => { const li = app.querySelector(`.bsteps li[data-n="${n}"]`); if (li) li.classList.add('on'); const bp = app.querySelector('[data-el=bp]'); if (bp) bp.style.width = `${w}%`; };
  const ask = (q) => { const el = app.querySelector('[data-el=bq]'); if (!el) return; el.innerHTML = `<h2 class="bq-t">${esc(q === 'mins' ? BT.minsQ : BT.whenQ)}</h2><div class="opts">${(q === 'mins' ? BT.mins : BT.when).map((x, n) => `<button class="opt" data-act="bpick" data-q="${q}" data-n="${n}">${esc(x)}</button>`).join('')}</div>`; };
  screen(`<div class="build"><h1 class="qtitle">${esc(BT.buildTitle)}</h1><div class="progress big"><i data-el="bp" style="width:8%"></i></div>
    <ul class="bsteps">${BT.buildSteps.map((x, n) => `<li data-n="${n}">${esc(typeof x === 'function' ? x(age) : x)}</li>`).join('')}</ul><div data-el="bq" class="bq"></div></div>`, {
    bpick: (b) => {
      const n = Number(b.dataset.n);
      if (b.dataset.q === 'mins') { set({ mins: n }); stepOn(1, 66); const el = app.querySelector('[data-el=bq]'); if (el) el.innerHTML = ''; setTimeout(() => ask('when'), 700); return; }
      set({ when: n }); stepOn(2, 100); const el = app.querySelector('[data-el=bq]'); if (el) el.innerHTML = '';
      track('plan_built', { mins: st.mins, when: st.when });
      setTimeout(() => { if (st.step !== 'pre') return; if (EMAIL_STEP) { set({ pre: 'ready' }); pre(); } else { set({ pre: 'done' }); result_(); } }, 1100);
    },
  });
  setTimeout(() => { stepOn(0, 33); ask('mins'); }, 900);
}
function ready() {
  screen(`<div class="info-scr"><div class="info-ic" aria-hidden="true">✅</div><h1 class="qtitle">${esc(BT.readyTitle)}</h1><p class="muted">${esc(BT.readySub)}</p></div>
    <input class="field" type="email" inputmode="email" autocomplete="email" data-el="lead" value="${esc(st.email || '')}" maxlength="120" placeholder="${esc(T.pay.emailPh)}">
    <label class="check lead-check"><input type="checkbox" data-el="leadok"${st.leadOk ? ' checked' : ''}><span>${esc(BT.readyCheck)}</span></label>
    <div class="grow"></div><button class="btn" data-act="go">${esc(BT.readyBtn)}</button>`, {
    go: () => {
      const v = app.querySelector('[data-el=lead]').value.trim().slice(0, 120);
      if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { toast(BT.readyBad); return; }
      set({ email: v || st.email || '', leadOk: !!(v && app.querySelector('[data-el=leadok]').checked), pre: 'done' });
      result_();
    },
  });
}
// Колесо цены первого платежа: доля сектора (в процентах круга) и скидка от цены первого платежа.
// Сектор выбирается случайным углом, шанс каждой цены равен её доле: по 25% на 14.99, 13.99, 13.49 и 12.99. Ниже 12.99 не бывает.
const WHEEL = [[12.5, 2, '#e0457b'], [12.5, 0, '#6a4df5'], [12.5, 1.5, '#f08a24'], [12.5, 1, '#19a37a'], [12.5, 2, '#e0457b'], [12.5, 0, '#8f6bff'], [12.5, 1.5, '#f0a024'], [12.5, 1, '#2bb58c']];
const wheelPrice = (off) => Math.round((PRICE.first - off) * 100) / 100;
// 30.11 (Юрий): таймер запускается только вращением колеса. Выпавшая цена держится 15 минут и потом пропадает навсегда
// (время хранится на устройстве, обновление страницы его не перезапускает). После этого действует обычная цена первого платежа.
const WHEEL_MIN = 15;
const wheelLive = () => !!(st.wheel && st.wheel.until && Date.now() < st.wheel.until);
// A/B 30.11: половина посетителей видит разовую покупку вместо подписки. Вариант закрепляется за устройством.
// В тестовой копии (/beta/) вариант выбирается адресом ?ab=once или ?ab=sub.
const ONCE = (CONFIG.paddleCheckout && CONFIG.paddleCheckout.prices[CUR] && CONFIG.paddleCheckout.prices[CUR].once) || null;
function abPlan() {
  // 30.11 решение Юрия: обе цены на одном экране, разовая отмечена; ?ab=once|sub на бете задаёт выбор
  const q = params.get('ab');
  if (BETA && (q === 'once' || q === 'sub') && !st.planQ) set({ planPick: q, planQ: 1 });
  return st.planPick === 'once' && (ONCE || BETA) ? 'once' : 'sub'; // 30.11 Юрий: подписка первой и выбрана по умолчанию
}
function wheelHtml() {
  let acc = 0; const stops = []; const labels = [];
  for (const [share, off, color] of WHEEL) {
    const a0 = acc * 3.6, a1 = (acc + share) * 3.6; stops.push(`${color} ${a0}deg ${a1}deg`);
    labels.push(`<span style="transform:translate(-50%,-50%) rotate(${(a0 + a1) / 2}deg) translateY(-84px) rotate(90deg)">${esc(money(wheelPrice(off)))}</span>`);
    acc += share;
  }
  const done = st.wheel;
  const once = abPlan() === 'once';
  return `<div class="wheel-box" data-el="wheelbox"><h2>${esc(once ? BT.wheelTitleOnce : BT.wheelTitle)}</h2><p class="muted small">${esc(once ? BT.wheelSubOnce : BT.wheelSub)}</p>
    <div class="wheel-wrap"><i class="wheel-pin" aria-hidden="true"></i><div class="wheel${done ? '' : ' tap'}" data-el="wheel"${done ? '' : ' data-act="spin" role="button" tabindex="0"'} style="background:conic-gradient(${stops.join(',')});${done ? `transform:rotate(${-done.a}deg);transition:none` : ''}">${labels.join('')}</div></div>
    ${done ? (wheelLive() ? `<p class="wheel-won"><b>${esc((once ? BT.wheelWonOnce : BT.wheelWon)(money(done.price)))}</b><br><span class="small muted">${esc(BT.wheelKeep)}</span></p><div class="timer wheel-timer" data-el="wheel-timer">${esc(BT.wheelLeft(mmss(done.until - Date.now())))}</div>` : `<p class="wheel-won small muted">${esc(BT.wheelExpired(money(PRICE.first)))}</p>`) : `<button class="btn" data-act="spin">${esc(BT.wheelBtn)}</button><p class="small muted center">${esc(BT.wheelOdds)}</p>`}</div>`;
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
  setTimeout(() => { set({ wheel: { a: Math.round(a * 10) / 10, price: wheelPrice(off), until: Date.now() + WHEEL_MIN * 60000 } }); track('wheel_spin', { amount: wheelPrice(off), currency: CUR, plan: abPlan() }); if (st.step === 'result') { resultBeta(); const pc = app.querySelector('[data-el=wheelbox]'); if (pc) pc.scrollIntoView({ block: 'start' }); } }, 4300);
}
// Смена варианта перерисовывает экран, но оставляет человека у блока цены
function pickVariant(v) { if ((st.variant || 'sub') === v) return; set({ variant: v }); resultBeta(); const c = app.querySelector('.price-card'); if (c) c.scrollIntoView({ block: 'start' }); }
// Экран цены с тремя планами (1.12): карточки 1/4/12 недель, разовая покупка отдельной карточкой, условия выбранного плана у кнопки
const planOpts = (P) => ({ lang: LANG, cur: CUR, money, moneyDay: (n) => new Intl.NumberFormat(LOC, { style: 'currency', currency: CUR, minimumFractionDigits: 2 }).format(n), fmtDate, product: 'mind', cta: (m) => P.cta(m),
  extra: ONCE || BETA ? { id: 'once', title: BT.pickOnce, price: money(PRICE.first), sub: BT.pickOnceD, terms: [BT.onceFine(money(PRICE.first))], cta: BT.onceCta(money(PRICE.first)) } : null });
function priceCard3(pid, P) {
  const p = pid === 'once' ? null : planById(PL, CUR, pid);
  const inst = needWithdrawal() ? `<p class="fine consent-line">${esc(P.instant)}</p>` : '';
  const rem = `<label class="remind small for-sub"><input type="checkbox" data-el="remind"${st.remind === false ? '' : ' checked'}> <span>🔔 <span data-el="plan-remind">${esc(remindLine(PL, p || planById(PL, CUR, PL.default), LANG))}</span></span></label>`;
  return `<div class="price-card no-disc p3 pick-${pid === 'once' ? 'once' : 'sub'}" data-el="pc">
      ${plansHtml(PL, { ...planOpts(P), selected: pid, extraBeforeBtn: inst + rem })}
      <p class="trust small center">🔒 ${esc(P.trust.split(' · ').slice(1).join(' · '))}</p></div>`;
}
function resultBeta(note = '') {
  const r = st.result;
  set({ step: 'result' });
  // 30.11 решение Юрия: честный таймер 15 минут с первого показа результата. Пока идёт, первый месяц подписки по скидочной цене;
  // после него первый месяц по обычной цене, разовая не меняется. Время хранится, обновление страницы таймер не сбрасывает.
  if (!st.offerUntil && !(PL && !PL.timer)) set({ offerUntil: Date.now() + OFFER_MIN * 60000 });
  const P = T.pay, on = WHEEL_ON && !(PL && !PL.wheel), live = !(PL && !PL.timer) && offerLive(), d = st.offerUntil;
  if (PL && BETA && params.get('ab') === 'once' && !st.planQ) set({ plan3: 'once', planQ: 1 });
  const pid = PL ? planNow() : null;
  const once = PL ? pid === 'once' : abPlan() === 'once';
  const won = null;
  const first = PRICE.first, subFirst = live ? PRICE.first : PRICE.regular;
  const struck = once ? (won && won < PRICE.first ? PRICE.first : null) : PRICE.regular;
  const off = struck ? Math.round((1 - first / struck) * 100) : 0;
  const renewAt = Date.now() + SUB.periodDays * DAY;
  const xr = D.report[r.primary], ageR = st.intro.age || '6-8';
  const plan = (xr.planAge || {})[ageR] || xr.plan;
  const card = D.cards.find((c) => c.scale === r.primary);
  const worries = (st.worries || []).filter((k) => BT.cover[k]);
  const oldCard = () => `<div class="price-card no-disc pick-${once ? 'once' : 'sub'}" data-el="pc">
      ${live ? `<div class="timer for-sub" data-el="offer-timer">${esc(BT.offerLeft(mmss(d - Date.now())))}</div>` : `<p class="small muted for-sub">${esc(BT.offerEnded)}</p>`}
      <div class="plans" role="radiogroup">${(ONCE || BETA ? ['sub', 'once'] : ['sub']).map((v) => `<label class="plan-opt"><input type="radio" name="plan" value="${v}"${(v === 'once') === once ? ' checked' : ''}><span class="po-txt"><b>${esc(v === 'once' ? BT.pickOnce : BT.pickSub)}</b><small>${esc(v === 'once' ? BT.pickOnceD : BT.pickSubD(money(PRICE.regular), SUB.periodDays))}</small></span><b class="po-price">${v === 'sub' && live ? `<s class="po-old">${esc(money(PRICE.regular))}</s>` : ''}${esc(money(v === 'sub' ? subFirst : first))}</b></label>`).join('')}</div>
      <p class="fine consent-line for-once">${esc(BT.onceFine(money(first)))}${needWithdrawal() ? ' ' + esc(P.instant) : ''}</p>
      <p class="fine consent-line for-sub">${esc(P.fine(money(subFirst), money(PRICE.regular), SUB.periodDays))} ${esc(P.renew(money(PRICE.regular), SUB.periodDays, fmtDate(renewAt)))}${needWithdrawal() ? ' ' + esc(P.instant) : ''}</p>
      <button class="btn for-once" data-act="pay" data-plan="once">${esc(BT.onceCta(money(first)))}</button>
      <button class="btn for-sub" data-act="pay" data-plan="sub">${esc(P.cta(money(subFirst)))}</button>
      <label class="remind small for-sub"><input type="checkbox" data-el="remind"${st.remind === false ? '' : ' checked'}> <span>🔔 ${esc(BT.remindLine)}</span></label>
      <p class="guarantee small">🛡️ ${esc(BT.guarantee)}</p>
      <p class="trust small center">🔒 ${esc(P.trust.split(' · ').slice(1).join(' · '))}</p></div>`;
  const rateMsg = () => (st.rate ? `<p class="small rate-msg">${esc(st.rate >= 4 ? BT.rateHigh : BT.rateLow)}</p>` : '');
  screen(`${teaseCard(r, xr)}
    <div class="rate" data-el="rate"><b>${esc(BT.rateQ)}</b><div class="rate-row">${[1, 2, 3, 4, 5].map((n) => `<button class="${st.rate === n ? 'sel' : ''}" data-act="rate" data-n="${n}">${n}</button>`).join('')}</div><div class="rate-ends small muted"><span>${esc(BT.rateLo)}</span><span>${esc(BT.rateHi)}</span></div><div data-el="ratemsg">${rateMsg()}</div></div>
    <div class="paywall" id="paywall"><h2>${esc(BT.planTitle)}</h2>${note ? `<p class="err">${esc(note)}</p>` : ''}
    <p class="muted">${esc(BT.planSub(BT.mins[st.mins ?? 1], BT.whenIn[st.when ?? 2]))}</p>
    <div class="unlock"><b class="unlock-h">🔓 ${esc(BT.insideTitle)}</b><div class="unlock-grid">${BT.inside.map((x, n) => `<div class="unlock-tile${n === BT.inside.length - 1 ? ' wide' : ''}"><i aria-hidden="true">${['💬', '📊', '🎯', '🚀', '🗓️'][n] || '✅'}</i><span>${esc(x)}</span></div>`).join('')}</div></div>
    ${card ? `<div class="day1 ph-no-capture"><span class="tag">${esc(BT.day1)}</span><b>${esc(card.art)} ${esc(card.title)}</b><p>${esc(card.task[ageR] || '')}</p><p class="small muted">${esc(card.why || '')}</p><p class="small center muted">🔒 ${esc(BT.dayLocked)}</p></div>` : ''}
    <ol class="plan weeks ph-no-capture"><li>${esc(plan[0])}</li>${plan.slice(1).map((x) => `<li class="blur" aria-hidden="true">${esc(x)}</li>`).join('')}</ol>
    ${PL ? priceCard3(pid, P) : oldCard()}
    ${worries.length ? `<div class="cover"><b class="pv-title">${esc(BT.coverTitle(worries.length))}</b><ul class="points checks-list">${worries.map((k) => `<li><span><b>${esc(BT.worries[k])}.</b> ${esc(BT.cover[k])}.</span></li>`).join('')}</ul></div>` : ''}
    <div class="nl ph-no-capture"><div class="nl-now"><b class="nl-h">${esc(BT.nowTitle)}</b><ul>${BT.now.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div class="nl-arrow" aria-hidden="true">↓</div>
      <div class="nl-later"><b class="nl-h">✨ ${esc(BT.laterTitle)}</b><ul>${BT.later.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></div>
    ${on && WHEEL_ON ? wheelHtml() : ''}
    <div class="faq"><b class="pv-title">${esc(BT.faqTitle)}</b>${BT.faq.map(([q, a]) => `<details class="fold"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
    <button class="btn" data-act="tocard">${esc(BT.cta2)}</button>
    <p class="fine">${esc(D.disclaimer)}</p>
    ${legalLinks()}</div>
    <button class="link center" data-act="restore">${esc(P.restore)}</button>
    <button class="link center" data-act="again">${esc(T.result.again)}</button>
    <div class="sticky-pay" data-el="sticky"><span><b>${esc(XT.stickyLabel)}</b>${live ? `<small data-el="sticky-timer">${esc(mmss(d - Date.now()))}</small>` : ''}</span><button class="btn" data-act="toprice">${esc(XT.stickyBtn)}</button></div>`, {
    restore: () => restore(),
    tocard: () => { track('cta2_click'); const c = app.querySelector('.price-card'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    rate: (b) => { set({ rate: Number(b.dataset.n) }); track('rate', { n: Number(b.dataset.n) }); b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b)); const m = app.querySelector('[data-el=ratemsg]'); if (m) m.innerHTML = rateMsg(); },
    spin: (b) => spin(b),
    toprice: () => { track('sticky_click'); const c = app.querySelector(st.wheel || !WHEEL_ON ? '.price-card' : '[data-el=wheelbox]'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    pay: (btn) => {
      const once = btn.dataset.plan === 'once';
      if (PL) return pay3(btn);
      // 30.11: поля email на экране цены нет, почту спрашивает окно Paddle (её же берёт сервер для письма и доступа)
      const email = '';
      if (!BETA) {
        if (btn.disabled) return;
        btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 4000); // двойное нажатие не создаёт два заказа
        const orderId = newOrderId(visitor.sid);
        let amount = once || offerLive() ? PRICE.first : PRICE.regular, discountId; // подписка после таймера: первый месяц по обычной цене, без скидки
        const ids = once ? ONCE && ONCE.wheel : WHEEL_IDS;
        if (WHEEL_ON && ids && wheelLive() && st.wheel.price < amount && ids[st.wheel.price.toFixed(2)]) { amount = st.wheel.price; discountId = ids[amount.toFixed(2)]; } // цена с колеса списывается только через свою скидку Paddle
        set({ orderId, orderAt: Date.now(), payAmount: amount, payPlan: once ? 'once' : 'sub', waiver: needWithdrawal() }); // сумма фиксируется в момент нажатия
        track('pay_click', { provider: payment.name, amount, discount: amount < (once ? PRICE.first : PRICE.regular), plan: once ? 'once' : 'sub', currency: CUR });
        const ret = new URL(location.href); ret.search = ''; ret.hash = '';
        const rm = app.querySelector('[data-el=remind]'); if (rm) set({ remind: rm.checked }); // галочка «напомнить за 3 дня до продления»
        Promise.resolve(payment.startCheckout({ orderId, amount, currency: CUR, lang: LANG, email, remind: once ? undefined : st.remind !== false, discount: !once && amount < PRICE.regular, description: T.title, returnUrl: ret.toString(), product: 'mind', regular: once ? 0 : PRICE.regular, discountId, plan: once ? 'once' : 'sub' }))
          .catch(() => { track('pay_error', { provider: payment.name }); toast(P.payError); });
        return;
      }
      const now = Date.now();
      set({ sub: { status: 'active', startedAt: now, paidUntil: now + (once ? 365 : 30) * DAY, test: true, ...(once ? { plan: 'once' } : {}) } }); // тестовая версия: без списания, сразу показываем платный отчёт
      report(); toast(BT.testPaid);
    },
    again: () => retake(),
  });
  const pcEl = app.querySelector('[data-el=pc]');
  if (PL && pcEl) bindPlans(pcEl, PL, planOpts(P), (id) => { set({ plan3: id }); pcEl.classList.toggle('pick-once', id === 'once'); pcEl.classList.toggle('pick-sub', id !== 'once'); track('plan_pick', { plan: id }); });
  else if (pcEl) pcEl.querySelectorAll('input[name=plan]').forEach((x) => x.addEventListener('change', () => { if (!x.checked) return; set({ planPick: x.value }); pcEl.classList.toggle('pick-once', x.value === 'once'); pcEl.classList.toggle('pick-sub', x.value === 'sub'); track('plan_pick', { plan: x.value }); }));
  const rmEl = app.querySelector('[data-el=remind]');
  if (rmEl) rmEl.addEventListener('change', () => { set({ remind: rmEl.checked }); track('remind_toggle', { on: rmEl.checked }); });
  const pc = app.querySelector('.price-card'), sticky = app.querySelector('[data-el=sticky]');
  if (pc && sticky && 'IntersectionObserver' in window) new IntersectionObserver((es) => { const e = es[es.length - 1]; sticky.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top > 0); }, { threshold: 0.05 }).observe(pc);
  if (pc && !st.priceSeen && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); if (!st.priceSeen) { set({ priceSeen: true }); track('price_seen', { amount: PL && !once ? planById(PL, CUR, pid).first : first, currency: CUR, plan: PL ? pid : once ? 'once' : 'sub' }); } } }, { threshold: 0.3 });
    io.observe(pc);
  }
  if (!st.shown) { track('result_shown'); track('paywall_shown', { amount: PL && !once ? planById(PL, CUR, pid).first : first, currency: CUR, plan: PL ? pid : once ? 'once' : 'sub' }); set({ shown: true }); }
  if (live) timer = setInterval(() => {
    const left = d - Date.now();
    const el = app.querySelector('[data-el=offer-timer]'); if (el) el.textContent = BT.offerLeft(mmss(left));
    const el3 = app.querySelector('[data-el=wheel-timer]'); if (el3) el3.textContent = BT.wheelLeft(mmss(left));
    const el2 = app.querySelector('[data-el=sticky-timer]'); if (el2) el2.textContent = mmss(left);
    if (left <= 0) { clearInterval(timer); track('offer_timer_end'); if (st.step === 'result') resultBeta(); }
  }, 1000);
}
// Оплата выбранного плана: сумма и id Paddle только из конфига, план уходит с заказом (сервер берёт срок по нему)
function pay3(btn) {
  const id = btn.dataset.plan, once = id === 'once', p = once ? null : planById(PL, CUR, id);
  if (!once && !p) return;
  const amount = once ? PRICE.first : p.first, days = once ? 365 : p.days;
  if (BETA) {
    const now = Date.now();
    set({ payPlan: id, sub: { status: 'active', startedAt: now, paidUntil: now + days * DAY, test: true, plan: id, ...(p ? { regular: p.regular, periodDays: p.days } : {}) } });
    report(); toast(BT.testPaid); return;
  }
  if (btn.disabled) return;
  btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 4000);
  const orderId = newOrderId(visitor.sid);
  const ids = once ? null : paddleIds(CONFIG.paddleCheckout, CUR, id);
  set({ orderId, orderAt: Date.now(), payAmount: amount, payPlan: id, waiver: needWithdrawal() });
  track('pay_click', { provider: payment.name, plan: id, amount, currency: CUR });
  const ret = new URL(location.href); ret.search = ''; ret.hash = '';
  const rm = app.querySelector('[data-el=remind]'); if (rm) set({ remind: rm.checked });
  Promise.resolve(payment.startCheckout({ orderId, amount, currency: CUR, lang: LANG, email: '', remind: once ? undefined : st.remind !== false, discount: !once, discountId: ids ? ids.discount : undefined, description: T.title, returnUrl: ret.toString(), product: 'mind', regular: once ? 0 : p.regular, plan: id }))
    .catch(() => { track('pay_error', { provider: payment.name }); toast(T.pay.payError); });
}
function retake() {
  const keep = { offerUntil: st.offerUntil, sub: st.sub, subToken: st.subToken, email: st.email, orderId: st.orderId, payAmount: st.payAmount, done: st.done, doneFor: st.doneFor,
    ...(subActive() ? { result: st.result, intro: st.intro, reportShown: st.reportShown } : {}) }; // у подписчика старый отчёт живёт, пока новый тест не пройден до конца
  st = fresh(); set(keep); track('restart'); set({ step: 'quiz', i: 0 }); quiz();
}
function share(r) {
  const url = location.origin + location.pathname, text = T.result.shareText(typeName(r.primary));
  track('share');
  if (navigator.share) { navigator.share({ text, url }).catch(() => {}); return; }
  try { navigator.clipboard.writeText(`${text} ${url}`).then(() => toast(T.result.copied)); } catch { /* нет доступа */ }
}
function restore() {
  screen(`<div class="qhead"><button class="back" data-act="back" aria-label="${esc(T.common.back)}">←</button></div>
    <h1 class="qtitle">${esc(T.pay.restore)}</h1>
    <input class="field" type="email" inputmode="email" autocomplete="email" data-el="email" maxlength="120" placeholder="${esc(T.pay.restoreAsk)}" value="${esc(st.email || '')}">
    <div class="grow"></div><button class="btn" data-act="send">${esc(T.pay.restoreSend)}</button>`, {
    back: () => route(),
    send: async (b) => {
      const email = app.querySelector('[data-el=email]').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { toast(T.pay.emailPlain); return; }
      b.disabled = true;
      try { await subapi.restore(email, LANG); } catch { b.disabled = false; toast(T.sub.error); return; } // сеть не ответила: не обещаем письмо
      track('sub_restore_asked'); toast(T.pay.restoreSent); route();
    },
  });
}

// --- После оплаты ---
// Подписка на сервере: письмо с условиями, ссылка доступа, отмена у Paddle. Если запрос не прошёл, повторяется при следующем открытии.
// Имя ребёнка на сервер не уходит: только ответы анкеты и итог.
function activateServer() {
  if (!subapi.subOn() || !st.orderId) return Promise.resolve(false); // email не обязателен: сервер берёт его из оплаты Paddle
  const r0 = st.result;
  return subapi.activate({ orderRef: st.orderId, ...(st.email ? { email: st.email } : {}), currency: CUR, first: st.payAmount ?? PRICE.first, regular: (PL && planById(PL, CUR, st.payPlan) || PRICE).regular, ...(st.payPlan ? { plan: st.payPlan } : {}), test: !!payment.isTest, lang: LANG,
    quiz: { product: 'mind', ...(st.remind === false ? { remind: false } : {}), intro: st.intro, answers: st.answers, sliders: st.sliders, goal: st.goal, ...(st.waiver ? { waiver: true } : {}) },
    results: r0 ? { product: 'mind', primary: r0.primary, secondary: r0.secondary, percent: r0.percent } : { product: 'mind' } })
    .then((r) => { set({ subToken: r.token, ...(r.email ? { email: r.email } : {}), sub: { ...subapi.fromServer(r.sub), orderId: st.orderId } }); track('sub_server', { ok: true }); return true; })
    .catch((e) => { if (e && e.status === 402 && st.sub && !st.sub.test) set({ sub: null, subToken: null }); track('sub_server', { ok: false }); return false; }); // 402: заказ не оплачен или деньги возвращены — доступ закрываем
}
function startSub(orderId) {
  const now = Date.now(), first = st.payAmount ?? firstPrice(), test = !!payment.isTest, once = st.payPlan === 'once';
  const p = PL && !once ? planById(PL, CUR, st.payPlan) : null; // три плана: срок и обычная цена по выбранному плану
  set({ orderId, pending: null, subToken: null, sub: { status: 'active', startedAt: now, paidUntil: now + (once ? 365 : p ? p.days : SUB.periodDays) * DAY, orderId, test, ...(once ? { plan: 'once' } : p ? { plan: p.id, regular: p.regular, periodDays: p.days } : {}) }, shown: false });
  track('paid', { provider: payment.name, amount: first, currency: CUR, plan: once ? 'once' : p ? p.id : 'sub', test, order: orderId });
  activateServer();
}
// Возврат с оплаты в браузер, где нет этого заказа (другой браузер, очищенное хранилище): доступ выдаёт сервер по email оплаты
function claim(orderId) {
  screen(`<h1 class="qtitle">${esc(T.pay.claimTitle)}</h1><p class="muted">${esc(T.pay.claimLead)}</p>
    <input class="field" type="email" inputmode="email" autocomplete="email" data-el="email" maxlength="120" placeholder="${esc(T.pay.emailPh)}" value="${esc(st.email || '')}">
    <div class="grow"></div><button class="btn" data-act="send">${esc(T.pay.claimSend)}</button><button class="link center" data-act="skip">${esc(T.common.skip)}</button>`, {
    send: async (b) => {
      const email = app.querySelector('[data-el=email]').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { toast(T.pay.emailPlain); return; }
      b.disabled = true;
      const paid = await payment.verify(orderId, 5);
      if (paid) { set({ email, orderId, payAmount: null }); if (await activateServer()) { track('paid_claimed'); return report(); } }
      set({ orderId: null, orderAt: 0 }); // чужой или неподтверждённый заказ не остаётся за этим устройством
      b.disabled = false; toast(T.pay.claimFail);
    },
    skip: () => route(),
  });
}
const fill = (s) => s.replace('{name}', childName());
const isOnce = () => !!(st.sub && st.sub.plan === 'once');
function subLine() {
  const s = st.sub;
  if (isOnce()) return BT.onceAccess(fmtDate(s.paidUntil));
  return s.status === 'active' ? T.sub.nextCharge(fmtDate(s.paidUntil), money(s.regular ?? PRICE.regular)) : T.sub.cancelledUntil(fmtDate(s.paidUntil));
}
function report() {
  if (!subActive()) return result_();
  const r = st.result;
  if (!r) { // подписка есть (например, оформлена на тесте спорта), а этот тест ещё не пройден
    set({ step: 'landing' });
    screen(`<div class="hero"><h1>${esc(T.land.h1)}</h1><p class="promise">${esc(T.report.needTest)}</p></div><div class="grow"></div><button class="btn" data-act="start">${esc(T.land.cta)}</button>`, {
      start: () => { track('quiz_start'); set({ step: 'quiz', i: 0 }); quiz(); },
    });
    return;
  }
  set({ step: 'report' });
  const R = T.report, x = D.report[r.primary], age = st.intro.age || '6-8';
  const sec = (title, body) => `<h2 class="sec-title">${esc(title)}</h2>${body}`;
  const fold = (title, body) => `<details class="fold"><summary>${esc(title)}</summary>${body}</details>`; // длинные разделы свёрнуты, чтобы отчёт читался за минуту
  const x2 = D.report[r.secondary];
  screen(`<span class="badge">${esc(R.badge)}</span><div class="ph-no-capture rep-body">${typeCard(r)}
    <p class="lead">${esc(fill(x.about))}</p>
    ${XT.goalBox[st.goal] ? `<p class="box goal-box">${esc(XT.goalBox[st.goal])}</p>` : ''}
    ${isOnce() ? '' : `<div class="box daily-cta"><b>${esc(R.daily)}</b><span class="small muted">${esc(R.dailyLead)}</span><button class="btn" data-act="daily">${esc(R.dailyCta)}</button></div>`}
    ${sec(R.scales, `<div class="areas">${r.order.map((k) => area(r, k)).join('')}</div>`)}
    ${sec(R.hooks, `<p>${esc(x.hooks)}</p>`)}
    ${sec(R.strengths, `<ul class="points">${x.strengths.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`)}
    ${sec(R.grow, `<p>${esc(x.grow)}</p>`)}
    ${sec(R.say, `<div class="says">${((x.sayAge || {})[age] || x.say).map((s) => `<p>${esc(s)}</p>`).join('')}</div>`)}
    ${sec(R.acts(age), `${actList(x.ages[age])}${x2 ? `<p class="small muted">${esc(XT.alsoFrom(typeName(r.secondary)))}</p>${actList(x2.ages[age])}` : ''}`)}
    ${sec(XT.temperTitle, (() => { const n = temperNotes(); return n.length ? `<ul class="points">${n.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : `<p>${esc(XT.temperNone)}</p>`; })())}
    ${isOnce() ? '' : sec(R.plan, weekPlan(((x.planAge || {})[age] || x.plan)))}
    ${x2 ? fold(`${ICON[r.secondary]} ${typeName(r.secondary)}`, `<p>${esc(fill(x2.about))}</p><ul class="points">${x2.strengths.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`) : ''}</div>
    <div class="box duo-cta"><b>${esc(R.duo)}</b><span class="small muted">${esc(R.duoLead)}</span><a class="btn line" href="duo.html">${esc(R.duoCta)}</a></div>
    ${CONFIG.appAccess === 'soon' ? `<p class="box small">${esc(R.appsSoon)}</p>` : ''}
    <p class="fine">${esc(D.disclaimer)}</p>
    <p class="small">${esc(subLine())}</p>
    ${isOnce() ? '' : `<button class="btn line" data-act="manage">${esc(T.sub.manage)}</button>`}
    <button class="link center" data-act="share">${esc(T.result.share)}</button>
    <button class="link center" data-act="again">${esc(T.result.again)}</button>
    ${legalLinks()}`, {
    daily: () => daily(),
    wopen: (b) => { track('plan_day_open', { n: Number(b.dataset.n) }); daily(Number(b.dataset.n)); },
    manage: () => { track('sub_manage_open'); manage(); },
    share: () => share(r),
    again: () => retake(),
  });
  if (!st.reportShown) { track('report_shown'); set({ reportShown: true }); }
  // Картинка задания дня грузится заранее, чтобы при открытии не было пустого блока
  try { const pl = dailyPlan(r.order), c = pl[(dayNumber(st.sub.startedAt) - 1) % pl.length]; if (c) new Image().src = `img/mind/cards/${c}.webp`; } catch {}
}

// План на 4 недели: цель недели и 7 заданий по дням из той же очереди, что «Задание дня». Прошедшие дни открываются, будущие видны с датой открытия.
function weekPlan(focus) {
  const plan = dailyPlan(st.result.order), today = dayNumber(st.sub.startedAt), cur = Math.min(4, Math.ceil(today / 7));
  return `<div class="weeks4">${[1, 2, 3, 4].map((w) => {
    const days = [];
    for (let n = 7 * (w - 1) + 1; n <= 7 * w; n++) {
      const c = D.cards.find((y) => y.id === plan[(n - 1) % plan.length]); if (!c) continue;
      const open = n <= today, done = !!st.done[n];
      days.push(`<li class="wday${n === today ? ' now' : ''}${open ? '' : ' locked'}">${open ? `<button class="wlink" data-act="wopen" data-n="${n}">` : '<span class="wlink">'}<span class="wn">${esc(T.daily.title(n))}</span><b>${esc(c.title)}</b><span class="wst">${done ? '✓' : n === today ? esc(XT.today) : open ? '' : esc(XT.opens(n))}</span>${open ? '</button>' : '</span>'}</li>`);
    }
    return `<details class="fold week"${w === cur ? ' open' : ''}><summary>${esc(XT.weekN(w))}${w === cur ? ` <span class="tag-ok">${esc(XT.weekNow)}</span>` : ''}</summary><p class="wfocus"><b>${esc(XT.weekFocus)}:</b> ${esc(String(focus[w - 1] || '').replace(/^\S{1,12}\s\d+\.\s*/, ''))}</p><ol class="wdays">${days.join('')}</ol></details>`;
  }).join('')}</div>`;
}

// --- Задание дня ---
function daily(showDay = 0, quiet = false) {
  if (isOnce() && subActive() && st.result) { set({ step: 'report' }); return report(); }
  if (!subActive() || !st.result) return route(); // 01.12: разовая покупка = только отчёт, без плана и заданий дня
  set({ step: 'daily' });
  // Отметки «сделано» относятся к одной подписке: у новой подписки отсчёт дней начинается заново
  if (Math.abs((st.doneFor || 0) - st.sub.startedAt) > DAY) set({ done: st.doneFor ? {} : st.done, doneFor: st.sub.startedAt });
  const plan = dailyPlan(st.result.order);
  const realDay = dayNumber(st.sub.startedAt), today = isOnce() ? Math.min(30, realDay) : realDay; // разовая покупка: 30 заданий, дальше новые только в подписке
  const day = showDay && showDay <= today ? showDay : today;
  const card = D.cards.find((c) => c.id === plan[(day - 1) % plan.length]);
  const age = st.intro.age || '6-8';
  // У двух заданий вариант для 3–5 лет другой по сути: своя картинка и название
  const pic = AGE_ART[card.id] && AGE_ART[card.id].age === age ? `${card.id}-${age}` : card.id;
  const cardTitle = AGE_ART[card.id] && AGE_ART[card.id].age === age && AGE_ART[card.id][LANG] ? AGE_ART[card.id][LANG] : card.title;
  const doneDays = Object.keys(st.done).map(Number);
  const isDone = !!st.done[day];
  const earlier = [];
  for (let n = today; n >= Math.max(1, today - 6); n--) if (n !== day) earlier.push(n);
  screen(`<div class="qhead"><button class="back" data-act="back" aria-label="${esc(T.daily.back)}">←</button><b>${esc(T.report.daily)}</b></div>
    <div class="dcard"><div class="row"><span class="tag">${esc(T.daily.title(day))}</span><span class="tag-ok">${esc(T.daily.forAge(age))}</span></div>
      ${card.art ? `<div class="dart pic s-${card.scale}" aria-hidden="true"><img src="img/mind/cards/${esc(pic)}.webp" alt="" width="800" height="447" decoding="async">${[...new Intl.Segmenter().segment(card.art)].map((x) => `<span>${x.segment}</span>`).join('')}</div>` : ''}
      <h1 class="qtitle">${esc(cardTitle)}</h1>
      ${card.steps && card.steps[age] ? `${card.need && card.need[age] ? `<p class="need"><b>${esc(T.daily.need)}</b> ${esc(card.need[age])}</p>` : ''}
        <ol class="dsteps">${card.steps[age].map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
        ${card.why ? `<p class="dnote"><b>${esc(T.daily.why)}</b> ${esc(card.why)}</p>` : ''}${card.tip ? `<p class="dnote tip"><b>${esc(T.daily.tip)}</b> ${esc(card.tip)}</p>` : ''}`
      : `<p class="task">${esc((card.task || {})[age] || '')}</p>`}
      <p class="small muted">${esc(D.safety)}</p></div>
    ${isDone ? `<p class="box center" id="done-box"><b>✓ ${esc(day === today ? T.daily.doneMsg : T.daily.doneOld)}</b></p>` : `<button class="btn" data-act="done">${esc(T.daily.done)}</button>`}
    ${day !== today ? `<button class="btn line" data-act="today">${esc(T.daily.today)}</button>` : ''}
    ${doneDays.length ? `<div class="row stats"><span>🔥 ${esc(T.daily.streak(streak(doneDays, today)))}</span><span>${esc(T.daily.total(doneDays.length))}</span></div>` : ''}
    ${today > plan.length || (isOnce() && realDay > 30) ? `<p class="small muted">${esc(T.daily.finished)}</p>` : ''}
    ${earlier.length ? `<h2 class="sec-title">${esc(T.daily.earlier)}</h2><div class="days">${earlier.map((n) => { const c = D.cards.find((y) => y.id === plan[(n - 1) % plan.length]); return `<button class="day" data-act="open" data-n="${n}"><span>${esc(T.daily.title(n))}</span><b>${esc(c.title)}</b><em>${st.done[n] ? '✓' : esc(T.daily.missed)}</em></button>`; }).join('')}</div>` : ''}
    <div class="grow"></div><button class="btn ghost" data-act="back">${esc(T.daily.back)}</button>`, {
    back: () => report(),
    done: () => { set({ done: { ...st.done, [day]: card.id } }); track('daily_done', { n: day, key: card.id, age, streak: streak([...doneDays, day], today) }); daily(day, true); const box = document.getElementById('done-box'); if (box) box.scrollIntoView({ block: 'center' }); },
    open: (b) => daily(Number(b.dataset.n)),
    today: () => daily(),
  });
  if (!quiet) track('daily_open', { n: day, key: card.id, age, src: day === today ? 'today' : 'earlier', done: isDone });
}

// --- Моя подписка ---
function manage(confirm = false) {
  const S = T.sub, sub = st.sub;
  if (!sub) return route();
  set({ step: 'manage' });
  const row = (k, v) => `<div class="rowline"><span class="muted">${esc(k)}</span><b>${esc(v)}</b></div>`;
  const change = async (action) => {
    // Настоящая подписка меняется только на сервере (он отменяет списания у Paddle). Без ответа сервера «отменено» не показываем.
    if (!st.subToken && !sub.test && subapi.subOn()) await activateServer();
    if (st.subToken) {
      try { const r = await subapi[action](st.subToken); set({ sub: { ...st.sub, ...subapi.fromServer(r.sub) } }); } catch { toast(S.error); return false; }
    } else if (sub.test || !subapi.subOn()) set({ sub: { ...st.sub, status: action === 'cancel' ? 'cancelled' : 'active' } });
    else { toast(S.error); return false; }
    return true;
  };
  screen(`<div class="qhead"><button class="back" data-act="back" aria-label="${esc(T.common.back)}">←</button></div><h1 class="rtitle">${esc(S.manage)}</h1>
    <div class="box">${row(S.status, sub.status === 'active' ? S.active : S.cancelledS)}${row(S.paidUntil, fmtDate(sub.paidUntil))}${sub.status === 'active' ? row(S.price, S.perPeriod(money(sub.regular ?? PRICE.regular), sub.periodDays ?? SUB.periodDays)) : ''}</div>
    <p class="small">${esc(subLine())}</p><div class="grow"></div>
    ${sub.status === 'active' ? (confirm ? `<p><b>${esc(S.cancelAsk)}</b></p><button class="btn" data-act="yes">${esc(S.cancelYes)}</button><button class="btn ghost" data-act="no">${esc(S.cancelNo)}</button>`
      : `<button class="btn line" data-act="cancel">${esc(S.cancel)}</button>`) : `<button class="btn" data-act="resume">${esc(S.resume)}</button>`}`, {
    back: () => report(),
    cancel: () => { track('sub_cancel_ask'); manage(true); },
    no: () => manage(),
    yes: async () => { if (await change('cancel')) { track('sub_cancelled', { test: !!sub.test }); toast(S.cancelDone); manage(); } },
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
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { toast(T.pay.emailPlain); return; }
      b.disabled = true;
      try { await subapi.cancelReq(email, LANG); } catch { b.disabled = false; toast(S.error); return; }
      track('sub_cancel_form');
      if (st.sub && st.email && st.email.toLowerCase() === email.toLowerCase()) set({ sub: { ...st.sub, status: 'cancelled' } });
      screen(`<div class="hero"><h1>${esc(S.cancelReqDone)}</h1><p class="promise">${esc(S.cancelReqNote)}</p></div><div class="grow"></div><button class="btn line" data-act="ok">${esc(T.common.next)}</button>`, { ok: () => route() });
    },
  });
}
function route() {
  if (subActive()) return st.step === 'daily' ? daily() : st.step === 'manage' ? manage() : report();
  if (st.step === 'quiz') return quiz();
  if (FUNNEL && st.step === 'pre' && st.result) return pre();
  if (st.result && st.step !== 'landing') return result_(); // в т.ч. подписка закончилась: показываем результат и оплату, а не первый экран
  return landing();
}

// Баннер согласия на cookie рисует общий модуль на языке сайта (en/de); для fr и ru подставляем свои тексты
function localizeConsent() {
  const el = document.querySelector('.consent');
  if (!el || !T.consent) return;
  const a = el.querySelector('a'), p = el.querySelector('p'), bs = el.querySelectorAll('button');
  if (a) a.href = LEGAL.privacy; // на своём домене общих privacy-страниц нет
  if (p && a) { p.firstChild.textContent = T.consent.text + ' '; a.textContent = T.consent.more; }
  if (bs[0]) bs[0].textContent = T.consent.decline;
  if (bs[1]) bs[1].textContent = T.consent.accept;
}

async function boot() {
  document.title = T.title;
  document.documentElement.lang = T.lang;
  screen('<div class="center calc"><div class="spinner"></div></div>');
  try { D = await loadData(); } catch { screen('<p class="center">Please reload the page.</p>'); return; }
  if (!BETA) { initConsent(); localizeConsent(); }

  // Проверка экранов после оплаты без денег: только на localhost (?demo=paid)
  if (LOCAL && params.get('demo') === 'paid' && st.result) { const now = Date.now(); set({ sub: { status: 'active', startedAt: now - (Number(params.get('day')) || 0) * DAY, paidUntil: now + 30 * DAY, test: true } }); }

  // Ссылка доступа из письма (?sub=…): подписка и ответы приезжают с сервера, на любом устройстве
  if (params.get('sub') && subapi.subOn()) {
    const token = params.get('sub');
    try {
      const s = (await subapi.status(token)).sub;
      const patch = { subToken: token, sub: subapi.fromServer(s) };
      if (!st.result && s.quiz && s.quiz.product === 'mind' && s.quiz.answers) { // более свежий результат на этом устройстве не затираем
        Object.assign(patch, { intro: s.quiz.intro || {}, answers: s.quiz.answers, sliders: s.quiz.sliders || {}, goal: s.quiz.goal || null });
        patch.result = score(patch.answers, patch.sliders);
      }
      set(patch); cleanUrl(); track('sub_restored');
      return report();
    } catch { cleanUrl(); route(); toast(T.sub.error); return; }
  }
  // Статус подписки с сервера (отмена на другом устройстве или из письма)
  // Ждём ответ до 4 секунд: иначе продлившийся подписчик увидел бы экран продажи по устаревшей локальной дате.
  if (st.subToken && subapi.subOn()) await Promise.race([subapi.status(st.subToken).then((r) => { set({ sub: { ...st.sub, ...subapi.fromServer(r.sub) } }); if (subActive() && st.step === 'result' && app.querySelector('#paywall')) report(); }).catch(() => {}), new Promise((res) => setTimeout(res, 4000))]);
  // Активация на сервере не прошла в прошлый раз (сеть): повторяем
  if (st.sub && !st.subToken && !st.sub.test) activateServer();
  // Ссылка оплаты из Paddle (?_ptxn=…): Paddle.js сам откроет окно оплаты
  if (params.get('_ptxn') && CONFIG.paddleCheckout) loadPaddle().catch(() => {});
  // Возврат после оплаты: доступ открывается только после подтверждения сервером
  const ret = payment.readReturn(location.href);
  const back = ret.status === 'check';
  if (back) {
    cleanUrl();
    // Номер заказа из адреса принимаем, только если это заказ с этого устройства; чужой или неизвестный идёт через email и сервер
    if (ret.orderId && ret.orderId !== st.orderId) return claim(ret.orderId);
    if (st.orderId) set({ pending: st.orderId, pendingAt: Date.now() });
  }
  // Заказ ждёт подтверждения: проверяем при каждом открытии (перезагрузка во время проверки или медленный вебхук не теряют оплату)
  if (st.pending && (subActive() || Date.now() - (st.pendingAt || 0) > 2 * DAY)) set({ pending: null });
  if (st.pending) {
    screen(`<div class="center calc"><div class="spinner"></div><h2>${esc(T.pay.checking)}</h2></div>`);
    if (await payment.verify(st.pending, back ? 15 : 2)) { startSub(st.pending); return report(); }
    if (back) track('pay_unconfirmed', { provider: payment.name });
    if (back || st.result) return st.result ? result_(T.pay.pending) : landing(); // и после перезагрузки во время проверки предупреждаем не платить второй раз
  } else if (st.orderId && !subActive() && Date.now() - (st.orderAt || 0) < 2 * DAY) {
    // Оплата могла пройти, а возврата на сайт не было (закрыли вкладку или браузер соцсети): тихо проверяем последний заказ
    const oid = st.orderId;
    Promise.resolve(payment.verify(oid, 1)).then((ok) => { if (ok && !subActive() && st.orderId === oid) { startSub(oid); report(); } }).catch(() => {});
  }
  if (params.get('cancel')) { cleanUrl(); return cancelForm(); }
  track('open', { ref: document.referrer ? new URL(document.referrer).hostname : '', utm: params.get('utm_source') || '' });
  route();
}
boot();
