// ТЕСТОВАЯ версия новой воронки спортивного теста (kids-test.com/beta/). Юрий 29.11: «собери подобный вариант… тестово на русском».
// Схема: анкета → предварительный профиль по ответам + виды спорта → экран цены «план на 30 дней»; тест с камерой — уточнение ВНУТРИ плана.
// Отдельно от живого сайта: не подключает аналитику и пиксели (нет импорта analytics.js и store.js), оплату не запускает,
// хранит состояние под своими ключами localStorage, страница закрыта от поиска (noindex в beta/index.html).
// Не переносим из чужих воронок: счётчики «купили за час», выдуманные отзывы, колесо с заданным исходом.
import { QUIZ, SCALE, QUAL, SPORTS, WHY, WORRIES, COVER, TX, DAY1 } from './texts.js';
import { profile, refine } from './scoring.js';
import { LANG, LANGS, STAGE_LANG, CUR, money, fmtDate, lc } from './lang.js';
import { PLAY, SPORT_ART, INFO1, BUILD, CAM } from './art.js';

const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const DAY = 86400000;
// Цены как на живом сайте (js/config.js → subscription.prices.USD); в тестовой версии ничего не списывается
const PRICE = { USD: { first: 14.99, regular: 38.99 }, EUR: { first: 14.99, regular: 36.99 } }[CUR], OFFER_MIN = 15;
document.documentElement.lang = LANG;
const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

// --- Состояние (свои ключи, с живым сайтом не пересекается) ---
const KEY = 'sporttest.beta.state';
let st = { step: 'landing', i: 0, a: {} };
try { st = { ...st, ...(JSON.parse(localStorage.getItem(KEY) || 'null') || {}) }; } catch { /* нет доступа */ }
const set = (patch) => { Object.assign(st, patch); try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* нет доступа */ } };
// Журнал шагов — только на устройстве, чтобы прогон можно было проверить; наружу ничего не уходит
const log = (name, props) => { try { (window.__betaLog = window.__betaLog || []).push({ name, ...props, t: Date.now() }); } catch { /* нет */ } };

let timer = null;
function screen(html, handlers = {}) {
  clearInterval(timer);
  app.innerHTML = `<section class="screen">${html}</section>`;
  window.scrollTo(0, 0);
  app.onclick = (e) => { const a = e.target.closest('[data-act]'); if (!a) return; const fn = handlers[a.dataset.act]; if (fn) fn(a, e); };
}
function toast(text) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = text; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
const betaBar = () => `<div class="beta-bar"><span>🧪 ${esc(TX.betaBar)}</span><button data-act="reset">${esc(TX.betaReset)}</button></div>`;
const reset = () => { try { localStorage.removeItem(KEY); } catch { /* нет */ } st = { step: 'landing', i: 0, a: {} }; landing(); };

// --- 1. Первый экран ---
function landing() {
  set({ step: 'landing' });
  // Как на действующем тесте: ролик в углу (ребёнок делает упражнения перед камерой) и выделенная строка «вместе с ребёнком»
  const NAMES = { en: 'English', de: 'Deutsch', ru: 'Русский' };
  screen(`<div class="langs top">${LANGS.map((l) => `<a href="beta/?lang=${l}" class="${l === LANG ? 'on' : ''}">${NAMES[l]}</a>`).join('')}</div><div class="hero hero-vid"><div class="hero-vwrap"><video class="hero-video" src="assets/landing/hero-moves.mp4" poster="assets/landing/hero-moves.jpg" autoplay muted loop playsinline preload="auto" aria-hidden="true"></video><span class="hv-badge">🔒 ${esc(TX.videoBadge)}</span></div>
    <div class="hv-text"><h1>${esc(TX.title)}</h1><p class="must">${esc(TX.must)}</p><p class="promise">${esc(TX.lead)}</p></div></div>
    <button class="btn" data-act="start">${esc(TX.start)}</button>
    <ul class="points">${TX.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul><div class="grow"></div>
    <p class="small muted center land-note">${esc(TX.landNote)}</p>`, { start: () => { log('quiz_start'); warmCamera(false); set({ step: 'quiz', i: 0 }); quiz(); } });
}

// --- 2. Анкета: 16 вопросов со смайлами, 2 инфо-экрана ---
const QN = QUIZ.filter((q) => q.id).length;
function quiz() {
  const i = st.i || 0;
  if (i >= QUIZ.length) return pre();
  const q = QUIZ[i];
  const go = (d) => { set({ i: i + d }); if (st.i < 0) return landing(); quiz(); };
  if (q.info) return info(q.info, () => go(1), () => go(-1));
  const num = QUIZ.slice(0, i + 1).filter((x) => x.id).length;
  const head = `<div class="qhead"><button class="back" data-act="back" aria-label="${esc(TX.back)}">←</button><div class="progress"><i style="width:${Math.round((num / QN) * 100)}%"></i></div></div><p class="small muted">${esc(TX.progress(num, QN))}</p>`;
  const pick = (b0) => { const b = b0.closest('.opt, .sbtn') || b0; set({ a: { ...st.a, [q.id]: b.dataset.v } }); log('quiz_answer', { q: q.id }); b.classList.add('sel'); setTimeout(() => go(1), 160); };
  if (q.scale) {
    return screen(`${head}<p class="small muted">${esc(SCALE.q)}</p><h1 class="qtitle">${esc(q.t)}</h1>
      <div class="scale">${SCALE.em.map((e, n) => `<button class="sbtn${st.a[q.id] === String(n + 1) ? ' sel' : ''}" data-act="pick" data-v="${n + 1}"><i aria-hidden="true">${e}</i><span>${n + 1}</span></button>`).join('')}</div>
      <div class="rate-ends small muted"><span>${esc(SCALE.lo)}</span><span>${esc(SCALE.hi)}</span></div>`, { back: () => go(-1), pick });
  }
  // Одна похвала ближе к концу анкеты, как в тесте мышления
  const praise = num === QN - 3 ? `<p class="praise"><i aria-hidden="true">✨</i><span>${esc(TX.praise(QN - num + 1))}</span></p>` : '';
  screen(`${head}<h1 class="qtitle">${esc(q.t)}</h1>${q.sub ? `<p class="muted">${esc(q.sub)}</p>` : ''}
    <div class="opts emo${q.two ? ' two' : ''}${q.pics ? ' pics' : ''}">${q.o.map(([v, label, em]) => `<button class="opt${st.a[q.id] === v ? ' sel' : ''}" data-act="pick" data-v="${esc(v)}">${q.pics && PLAY[v] ? PLAY[v] : `<i class="em" aria-hidden="true">${em}</i>`}<span>${esc(label)}</span></button>`).join('')}</div>${praise}`, { back: () => go(-1), pick });
}
function info(n, next, back) {
  log('info_seen', { n });
  const p = n === 2 ? profile(st.a) : null;
  const t = n === 2 ? TX.info2.t(lc(QUAL[p.strongest].name)) : TX.info1.t;
  screen(`<div class="qhead"><button class="back" data-act="back" aria-label="${esc(TX.back)}">←</button><div class="progress"><i style="width:${n === 2 ? 75 : 31}%"></i></div></div>
    <div class="info-scr">${n === 2 ? `<div class="info-ic" aria-hidden="true">${QUAL[p.strongest].ic}</div>` : `<div class="info-art">${INFO1}</div>`}<h1 class="qtitle">${esc(t)}</h1><p class="muted">${esc(n === 2 ? TX.info2.p : TX.info1.p)}</p></div>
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
    <div class="opts multi emo">${WORRIES.map(([k, label, em]) => `<button class="opt${sel.has(k) ? ' sel' : ''}" data-act="tog" data-k="${k}"><i class="em" aria-hidden="true">${em}</i><span>${esc(label)}</span></button>`).join('')}</div>
    <div class="grow"></div><button class="btn" data-act="go">${esc(TX.next)}</button>`, {
    tog: (b0) => { const b = b0.closest('.opt') || b0; const k = b.dataset.k; if (sel.has(k)) sel.delete(k); else sel.add(k); b.classList.toggle('sel', sel.has(k)); set({ worries: [...sel] }); },
    go: () => { set({ worries: [...sel], pre: 'build' }); log('worries_done', { n: sel.size }); pre(); },
  });
}
function build() {
  const stepOn = (n, w) => { const li = app.querySelector(`.bsteps li[data-n="${n}"]`); if (li) li.classList.add('on'); const bp = app.querySelector('[data-el=bp]'); if (bp) bp.style.width = `${w}%`; };
  const ask = (q) => { const el = app.querySelector('[data-el=bq]'); if (!el) return; el.innerHTML = `<h2 class="bq-t">${esc(q === 'mins' ? TX.minsQ : TX.whenQ)}</h2><div class="opts">${(q === 'mins' ? TX.mins : TX.when).map((x, n) => `<button class="opt" data-act="bpick" data-q="${q}" data-n="${n}">${esc(x)}</button>`).join('')}</div>`; };
  screen(`<div class="build"><div class="build-art">${BUILD}</div><h1 class="qtitle">${esc(TX.buildTitle)}</h1><div class="progress big"><i data-el="bp" style="width:8%"></i></div>
    <ul class="bsteps">${TX.buildSteps.map((x, n) => `<li data-n="${n}">${esc(x)}</li>`).join('')}</ul><div data-el="bq" class="bq"></div></div>`, {
    bpick: (b) => {
      const n = Number(b.dataset.n), el = app.querySelector('[data-el=bq]');
      if (b.dataset.q === 'mins') { set({ mins: n }); stepOn(1, 66); if (el) el.innerHTML = ''; setTimeout(() => ask('when'), 700); return; }
      set({ when: n }); stepOn(2, 100); if (el) el.innerHTML = '';
      log('plan_built');
      setTimeout(() => { if (st.step !== 'pre') return; set({ pre: 'done' }); result(); }, 1100);
    },
  });
  setTimeout(() => { stepOn(0, 33); ask('mins'); }, 900);
}

// --- Честный таймер цены: один отсчёт на посетителя, обновление страницы его не перезапускает ---
function deadline(start = false) { if (!st.offerAt && start) set({ offerAt: Date.now() + OFFER_MIN * 60000 }); return st.offerAt || 0; }
const discountOn = () => deadline() > Date.now();

// --- Честное колесо: случайный угол, 8 секторов по 12,5% → по 25% на 14.99 / 13.99 / 13.49 / 12.99. Какая цена выпала, та и была бы списана. ---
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
  setTimeout(() => { set({ wheel: { a: Math.round(a * 10) / 10, price: wheelPrice(off) } }); log('wheel_spin', { price: wheelPrice(off) }); if (st.step === 'result') { result(); const wb = app.querySelector('[data-el=wheelbox]'); if (wb) wb.scrollIntoView({ block: 'start' }); } }, 4300);
}

// --- 5–6. Бесплатный предварительный профиль и экран цены «план на 30 дней» ---
const bar = ([k, v]) => `<div class="mbar"><span>${QUAL[k].ic} ${esc(QUAL[k].name)}</span><div class="mtrack"><i style="width:${v}%"></i></div></div>`;
const sportCard = (s, open, tag) => { const S = SPORTS[s.sport]; return `<div class="sport${open ? '' : ' locked'}"><span class="tag">${esc(tag)}</span><div class="sp-row"><span class="sp-art">${open ? SPORT_ART[s.sport] : '<span class="sp-lock" aria-hidden="true">🔒</span>'}</span><div class="sp-txt"><b>${esc(open ? S.name : '••••••••••')}</b>${open ? `<span class="small muted">${esc(S.ex)}</span>` : `<span class="small muted blur" aria-hidden="true">${esc(S.ex)}</span>`}</div></div>${open ? `<p class="small"><b>${esc(TX.because)}</b> ${esc(s.reasons.map((r) => WHY[r]).filter(Boolean).join(', '))}.</p>` : ''}</div>`; };
function result() {
  if (st.paid) return plan();
  set({ step: 'result' });
  deadline(true);
  const p = prof(), on = discountOn(), d = deadline();
  const won = on && st.wheel ? st.wheel.price : null;
  const first = won || (on ? PRICE.first : PRICE.regular);
  const struck = on ? PRICE.regular : null;
  const off = struck ? Math.round((1 - first / struck) * 100) : 0;
  const s = p.strongest, [s1, s2] = p.sports;
  const worries = (st.worries || []).filter((k) => COVER[k]);
  const weeks = TX.weeks(lc(SPORTS[s1.sport].name), lc(SPORTS[s2.sport].name));
  const rateMsg = () => (st.rate ? `<p class="small rate-msg">${esc(st.rate >= 4 ? TX.rateHigh : TX.rateLow)}</p>` : '');
  screen(`${betaBar()}<span class="badge${st.moves ? ' ok' : ''}">${esc(st.moves ? TX.badgeRefined : TX.badge)}</span><h1 class="rtitle">${esc(TX.resultTitle)}</h1>
    <div class="strong"><small>${esc(TX.strongest)}</small><b>${QUAL[s].ic} ${esc(QUAL[s].name)}</b><span>${esc(QUAL[s].d)}</span></div>
    <h2 class="sec-title">${esc(TX.top3)}</h2><div class="mbars">${p.top.map(bar).join('')}</div><p class="small muted">${esc(st.moves ? TX.refinedNote : TX.byAnswers)}</p>
    ${st.moves ? movesBox() : camBox()}
    <h2 class="sec-title">${esc(TX.sportsTitle)}</h2>
    <div class="sports">${sportCard(s1, true, TX.sportOpen)}${p.sports.slice(1).map((x) => sportCard(x, false, TX.sportLocked)).join('')}</div>
    <div class="rate" data-el="rate"><b>${esc(TX.rateQ)}</b><div class="rate-row">${[1, 2, 3, 4, 5].map((n) => `<button class="${st.rate === n ? 'sel' : ''}" data-act="rate" data-n="${n}">${n}</button>`).join('')}</div><div class="rate-ends small muted"><span>${esc(TX.rateLo)}</span><span>${esc(TX.rateHi)}</span></div><div data-el="ratemsg">${rateMsg()}</div></div>
    <div class="paywall" id="paywall"><h2>${esc(TX.planTitle(lc(QUAL[s].name)))}</h2>
    <p class="muted">${esc(TX.planSub(TX.mins[st.mins ?? 1], TX.whenIn[st.when ?? 2]))}</p>
    ${worries.length ? `<div class="cover"><b class="pv-title">${esc(TX.coverTitle(worries.length))}</b><ul class="points">${worries.map((k) => `<li><span><b>${esc(WORRIES.find((w) => w[0] === k)[1])}.</b> ${esc(COVER[k][0].toUpperCase() + COVER[k].slice(1))}.</span></li>`).join('')}</ul></div>` : ''}
    <ol class="plan weeks">${weeks.map(([t, x], n) => `<li${n ? ' class="blur" aria-hidden="true"' : ''}><b>${esc(t)}</b><span>${esc(x)}</span></li>`).join('')}</ol>
    <div class="day1"><span class="tag">${esc(TX.day1)}</span><b>${esc(DAY1[s][0])}</b><p>${esc(DAY1[s][1])}</p><p class="small center muted">🔒 ${esc(TX.dayLocked)}</p></div>
    <div class="now-later"><div><b>${esc(TX.nowTitle)}</b><ul>${TX.now.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div><div class="later"><b>${esc(TX.laterTitle)}</b><ul>${TX.later.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></div>
    <div class="inside"><b class="pv-title">${esc(TX.insideTitle)}</b><ul class="points locked-list">${TX.inside.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    ${on ? wheelHtml() : ''}
    <div class="price-card">${struck ? `<span class="disc">${esc(TX.discount(off))}</span>` : ''}${on ? `<div class="timer" data-el="offer-timer">${esc(TX.timer(mmss(d - Date.now())))}</div>` : `<div class="timer over">${esc(TX.timerOver)}</div>`}
      <div class="pc-row"><div><b>${esc(TX.firstLabel)}</b></div><div class="pc-price">${struck ? `<s>${esc(money(struck))}</s>` : ''}<b>${esc(money(first))}</b></div></div>
      <p class="renew">${esc(TX.renew(money(PRICE.regular), fmtDate(Date.now() + 30 * DAY)))}</p>
      <label class="email-field"><span class="small">${esc(TX.emailLabel)}</span><input class="field" type="email" inputmode="email" autocomplete="email" data-el="email" value="${esc(st.email || '')}" maxlength="120" placeholder="${esc(TX.emailPh)}"></label>
      <button class="btn" data-act="pay">${esc(TX.cta(money(first)))}</button>
      <p class="guarantee small">🛡️ ${esc(TX.guarantee)}</p>
      <p class="trust small center">🔒 ${esc(TX.trust)}</p></div>
    <div class="faq"><b class="pv-title">${esc(TX.faqTitle)}</b>${TX.faq.map(([q, a]) => `<details class="fold"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
    <button class="btn" data-act="tocard">${esc(TX.cta2)}</button>
    <p class="small muted">${esc(TX.note)}</p></div>
    <button class="link center" data-act="reset">${esc(TX.again)}</button>
    <div class="sticky-pay" data-el="sticky"><span><b>${esc(TX.stickyLabel)} · ${esc(money(first))}</b>${on ? `<small data-el="sticky-timer">${esc(mmss(d - Date.now()))}</small>` : ''}</span><button class="btn" data-act="toprice">${esc(TX.stickyBtn)}</button></div>`, {
    reset, cam: runCamera,
    rate: (b) => { set({ rate: Number(b.dataset.n) }); log('rate', { n: st.rate }); b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b)); const m = app.querySelector('[data-el=ratemsg]'); if (m) m.innerHTML = rateMsg(); },
    spin: () => spin(),
    tocard: () => { const c = app.querySelector('.price-card'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    toprice: () => { const c = app.querySelector(st.wheel || !on ? '.price-card' : '[data-el=wheelbox]'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    pay: () => {
      const emailEl = app.querySelector('[data-el=email]'), email = emailEl.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { emailEl.focus(); emailEl.scrollIntoView({ block: 'center' }); toast(TX.emailBad); return; }
      // Тестовая версия: оплаты нет, сразу показываем, что человек получит после неё
      set({ email, paid: { at: Date.now(), price: first, test: true } }); log('pay_click_test', { price: first });
      plan(); toast(TX.testPaid);
    },
  });
  const emailEl = app.querySelector('[data-el=email]');
  if (emailEl) emailEl.addEventListener('input', () => set({ email: emailEl.value.trim().slice(0, 120) }));
  const pc = app.querySelector('.price-card'), sticky = app.querySelector('[data-el=sticky]');
  if (pc && sticky && 'IntersectionObserver' in window) new IntersectionObserver((es) => { const e = es[es.length - 1]; sticky.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top > 0); }, { threshold: 0.05 }).observe(pc);
  log('paywall_shown', { price: first });
  if (!st.moves) warmCamera(true);
  if (on) timer = setInterval(() => {
    const left = d - Date.now();
    const el = app.querySelector('[data-el=offer-timer]'); if (el) el.textContent = TX.timer(mmss(left));
    const el2 = app.querySelector('[data-el=sticky-timer]'); if (el2) el2.textContent = mmss(left);
    if (left <= 0) { clearInterval(timer); if (st.step === 'result') result(); }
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
const movesBox = () => `<div class="cam-box done"><b>✅ ${esc(TX.movesTitle)}</b><ul class="cam-what">${st.moves.r.map((r) => `<li>${esc(factLine(r))}</li>`).join('')}</ul>
  <button class="link" data-act="cam">${esc(TX.camBtnAgain)}</button></div>`;
// Упражнения — тот же модуль, что на действующем сайте (js/stage.js). Боевая аналитика в тестовой версии не включается:
// события из stage.js доходят до js/analytics.js send(), а он ничего не отправляет, пока не вызван initConsent() (его вызывает только js/app.js).
// Записи stage.js на устройстве (состояние и журнал действующего теста, язык) после упражнений возвращаем как было.
const LIVE_KEYS = ['sporttest.v1.state', 'sporttest.v1.events', 'sporttest.lang'];
// Модули упражнений грузим один раз и заранее. Язык упражнений выбирается при загрузке (js/i18n/index.js читает sporttest.lang):
// на время загрузки ставим язык тестовой воронки и сразу возвращаем прежнее значение.
let modsP = null;
function putLang(v) { try { if (v == null) localStorage.removeItem('sporttest.lang'); else localStorage.setItem('sporttest.lang', v); } catch { /* нет */ } }
function loadMods() {
  if (modsP) return modsP;
  let prev = null;
  try { prev = localStorage.getItem('sporttest.lang'); } catch { /* нет */ }
  putLang(STAGE_LANG);
  modsP = Promise.all([import('../stage.js'), import('../scoring.js'), import('../store.js'), import('../pose.js')]);
  modsP.then(() => putLang(prev), () => { putLang(prev); modsP = null; });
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
  for (const k of LIVE_KEYS) { try { saved[k] = localStorage.getItem(k); } catch { /* нет */ } }
  const restore = () => { for (const k of LIVE_KEYS) { try { if (saved[k] == null) localStorage.removeItem(k); else localStorage.setItem(k, saved[k]); } catch { /* нет */ } } };
  log('cam_click');
  let stage, sc, store;
  try { [stage, sc, store] = await loadMods(); }
  catch { restore(); camBusy = false; toast(TX.camLoadErr); return; }
  clearInterval(timer);
  const age = st.a.age || '6-8';
  store.setState({ quiz: { ...(store.state.quiz || {}), age } });
  stage.startStage({
    done: (results) => {
      restore(); camBusy = false;
      const pr = sc.buildProfile(results, age);
      const r = results.map((x) => ({ key: x.key, done: x.done, target: x.target, capSec: x.capSec, elapsedSec: x.elapsedSec, skipped: !!x.skipped, easy: !!x.easy }));
      set({ moves: { r, q: pr.qualities, at: Date.now() } });
      log('moves_done', { n: r.filter((x) => !x.skipped).length });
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

// --- 7. После «оплаты»: что человек получает. Тест с камерой — уточнение профиля внутри плана ---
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
  if (st.paid) return plan();
  if (st.step === 'quiz') return quiz();
  if (st.step === 'pre') return pre();
  if (st.step === 'result' && st.a && st.a.age) return result();
  landing();
}
route();
window.__beta = { state: () => st, reset };
