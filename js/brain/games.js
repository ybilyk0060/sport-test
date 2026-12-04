// Тест «Возраст мозга»: задания и игры. Каждая игра рисует себя в переданный элемент и возвращает результат.
//   play(id, root, { T, mode: 'test' | 'train', level, fast }) → { done: Promise<result>, stop() }   fast — короткие раунды для сквозного прогона на localhost
//   result = { id, raw, main, points, level }   raw — сырые числа (для расчёта и аналитики), main — главное число для экрана
// Время реакции меряется по pointerdown (click на телефоне приходит с задержкой). Камера, звук и сеть не используются.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const now = () => performance.now();

// Какая метрика «главная» и в какую сторону лучше — для рекордов и подписи результата
export const META = {
  grid: { skill: 'memory', icon: '🔲', better: 'high', unit: 'tiles' },
  nback: { skill: 'memory', icon: '🔁', better: 'high', unit: 'right' },
  flanker: { skill: 'focus', icon: '🎯', better: 'low', unit: 'ms' },
  odd: { skill: 'focus', icon: '🔍', better: 'high', unit: 'right' },
  react: { skill: 'speed', icon: '⚡', better: 'low', unit: 'ms' },
  bigger: { skill: 'speed', icon: '⚖️', better: 'high', unit: 'right' },
  math: { skill: 'math', icon: '➕', better: 'high', unit: 'right' },
  series: { skill: 'math', icon: '🔢', better: 'high', unit: 'right' },
  // игры, которые открываются со 2-й и 3-й недели плана (scoring.js: UNLOCK)
  simon: { skill: 'memory', icon: '🎹', better: 'high', unit: 'tiles' },
  pairs: { skill: 'memory', icon: '🃏', better: 'high', unit: 'right' },
  stroop: { skill: 'focus', icon: '🎨', better: 'high', unit: 'right' },
  dots: { skill: 'focus', icon: '🫧', better: 'high', unit: 'right' },
  match: { skill: 'speed', icon: '👀', better: 'high', unit: 'right' },
  truth: { skill: 'math', icon: '✅', better: 'high', unit: 'right' },
  missing: { skill: 'math', icon: '❓', better: 'high', unit: 'right' },
  // Память на время (04.12.2026, Юрий): в начале теста три циферблата, в конце — вопрос, что на них было. Только в тесте
  clockA: { skill: 'memory', icon: '🕒', better: 'high', unit: 'right' },
  clockB: { skill: 'memory', icon: '🕒', better: 'high', unit: 'right' },
};

class Stopped extends Error {}
function control() {
  const c = { stopped: false, timers: new Set(), offs: new Set(), rejects: new Set() };
  c.sleep = (ms) => new Promise((res, rej) => {
    if (c.stopped) return rej(new Stopped());
    const t = setTimeout(() => { c.timers.delete(t); c.rejects.delete(rej); res(); }, ms);
    c.timers.add(t); c.rejects.add(rej);
  });
  // Ждём нажатие на элемент с data-k внутри el. Возвращает { k, t, el } или null по таймауту.
  c.tap = (el, ms = 0) => new Promise((res, rej) => {
    if (c.stopped) return rej(new Stopped());
    let t = 0;
    const off = () => { el.removeEventListener('pointerdown', on); c.offs.delete(off); c.rejects.delete(rej); if (t) { clearTimeout(t); c.timers.delete(t); } };
    const on = (e) => { const b = e.target.closest('[data-k]'); if (!b || !el.contains(b) || b.disabled) return; e.preventDefault(); off(); if (b.classList.contains('gbtn')) hit(b); res({ k: b.dataset.k, t: now(), el: b }); }; // нажатие видно на любой кнопке ответа
    el.addEventListener('pointerdown', on);
    c.offs.add(off); c.rejects.add(rej);
    if (ms) { t = setTimeout(() => { off(); res(null); }, ms); c.timers.add(t); }
  });
  c.frame = () => new Promise((res) => requestAnimationFrame(() => res(now())));
  // Остановка: сначала запоминаем ожидающие промисы (off() убирает их из набора), потом снимаем таймеры и слушатели и отклоняем всё
  c.stop = () => { c.stopped = true; const rj = [...c.rejects]; for (const t of c.timers) { clearTimeout(t); clearInterval(t); } for (const off of [...c.offs]) off(); c.timers.clear(); c.rejects.clear(); for (const rej of rj) rej(new Stopped()); };
  return c;
}

// Общая рамка игры: заголовок, счётчик, полоса времени/прогресса, поле
function frame(root, title) {
  root.innerHTML = `<div class="g"><div class="g-top"><b>${esc(title)}</b><span class="g-count" data-el="count"></span></div><div class="g-bar"><i data-el="bar"></i></div><div class="g-body" data-el="body"></div></div>`;
  const q = (s) => root.querySelector(`[data-el=${s}]`);
  return { body: q('body'), count: (s) => { q('count').textContent = s; }, bar: (p) => { q('bar').style.width = `${Math.max(0, Math.min(100, p * 100))}%`; } };
}
// Обратный отсчёт по времени: полоса убывает, возвращает функцию «сколько осталось, мс»
function clock(c, ui, ms) {
  const t0 = now();
  const left = () => Math.max(0, ms - (now() - t0));
  const tick = setInterval(() => { ui.bar(left() / ms); if (c.stopped || left() <= 0) clearInterval(tick); }, 100);
  c.timers.add(tick);
  ui.bar(1);
  return left;
}
// Отклик на ответ: рамка мигает и гаснет, чтобы два одинаковых задания подряд не выглядели как «нажатие не сработало»
const flash = (el, cls) => { el.classList.remove('ok', 'bad'); void el.offsetWidth; el.classList.add(cls); clearTimeout(el.__fl); el.__fl = setTimeout(() => el.classList.remove(cls), 380); };
const hit = (btn) => { btn.classList.remove('hit'); void btn.offsetWidth; btn.classList.add('hit'); setTimeout(() => btn.classList.remove('hit'), 260); };

// ---------- 1. Память: плитки ----------
// Показываем узор из N плиток, прячем, просим отметить. Уровень растёт, пока получается. В тесте две ошибки на одном уровне — конец.
async function grid(c, root, { T, mode, level, fast }) {
  const G = T.games.grid, ui = frame(root, G.name);
  const side = 4, cells = side * side, test = mode === 'test';
  let n = test ? 3 : Math.max(3, Math.min(8, (level || 4) - 1)), fails = 0, lives = test ? 0 : 3, passed = 0, rounds = 0, points = 0;
  const maxN = 9, maxRounds = fast ? 3 : 12;
  const part = {}; // лучшая доля верно отмеченных плиток на уровне, который не дался: результат получается не только целым числом
  while (rounds < maxRounds && n <= maxN) {
    rounds++;
    ui.count(G.count(n)); ui.bar(n / maxN);
    const target = new Set(shuffle([...Array(cells).keys()]).slice(0, n));
    const html = (show) => `<p class="g-say">${esc(show ? G.watch : G.recall)}</p><div class="tiles" style="--side:${side}">${[...Array(cells).keys()].map((i) => `<button class="tile${show && target.has(i) ? ' lit' : ''}" data-k="${i}"${show ? ' disabled' : ''}></button>`).join('')}</div>`;
    ui.body.innerHTML = html(true);
    await c.sleep(900 + n * 260);
    ui.body.innerHTML = html(false);
    const found = new Set();
    let ok = true;
    while (found.size < n) {
      const tap = await c.tap(ui.body, 15000);
      if (!tap) { ok = false; break; }
      const i = Number(tap.k);
      if (found.has(i)) continue;
      if (target.has(i)) { found.add(i); tap.el.classList.add('hit'); tap.el.disabled = true; } else { ok = false; tap.el.classList.add('miss'); break; }
    }
    if (!ok) { ui.body.querySelectorAll('.tile').forEach((b) => { if (target.has(Number(b.dataset.k)) && !b.classList.contains('hit')) b.classList.add('lit'); b.disabled = true; }); }
    if (!ok) part[n] = Math.max(part[n] || 0, found.size / n);
    ui.body.querySelector('.g-say').textContent = ok ? G.right : G.wrong;
    await c.sleep(ok ? 650 : 1300);
    if (ok) { passed = Math.max(passed, n); points += n * 10; n++; fails = 0; }
    else if (test) { fails++; if (fails >= 2) break; }
    else { lives--; if (lives <= 0) break; n = Math.max(3, n - 1); }
  }
  const whole = passed || 2;
  // Частичный зачёт за следующий уровень (до 0,8 плитки): 5 плиток пройдено и 4 из 6 на следующем → 5,53
  const span = Math.round((whole + 0.8 * (part[whole + 1] || 0)) * 100) / 100;
  return { raw: { span, whole, rounds }, main: whole, points, level: whole };
}

// ---------- 2. Память: «как предыдущая?» ----------
async function nback(c, root, { T, level, fast }) {
  const G = T.games.nback, ui = frame(root, G.name);
  const back = (level || 1) >= 14 ? 2 : 1; // 2 назад открывается после сильного результата
  const pool = ['▲', '●', '■', '◆', '★', '✚'], total = (fast ? 5 : 28) + back;
  const seq = [];
  for (let i = 0; i < total; i++) seq.push(i >= back && Math.random() < 0.4 ? seq[i - back] : pick(pool.filter((x) => i < back || x !== seq[i - back])));
  let right = 0, wrong = 0; const rts = [];
  ui.body.innerHTML = `<p class="g-say">${esc(back === 2 ? G.say2 : G.say)}</p><div class="g-big" data-el="sym"></div><div class="g-two"><button class="gbtn" data-k="same" disabled>${esc(G.same)}</button><button class="gbtn" data-k="diff" disabled>${esc(G.diff)}</button></div>`;
  const sym = ui.body.querySelector('[data-el=sym]'), btns = ui.body.querySelectorAll('.gbtn');
  for (let i = 0; i < total; i++) {
    ui.count(`${Math.max(0, i - back + 1)}/${total - back}`); ui.bar(i / total);
    sym.textContent = ''; await c.sleep(180);
    sym.textContent = seq[i];
    if (i < back) { await c.sleep(1300); continue; }
    btns.forEach((b) => { b.disabled = false; });
    const t0 = await c.frame();
    const tap = await c.tap(ui.body, 3000);
    btns.forEach((b) => { b.disabled = true; });
    const same = seq[i] === seq[i - back];
    if (tap && (tap.k === 'same') === same) { right++; rts.push(tap.t - t0); flash(sym, 'ok'); } else { wrong++; flash(sym, 'bad'); }
    await c.sleep(260);
  }
  return { raw: { right, wrong, rt: Math.round(median(rts)) || 0, back }, main: right, points: right * 5 * back, level: right };
}

// ---------- 3. Внимание: стрелки ----------
// Куда смотрит СРЕДНЯЯ стрелка. Половина проб — соседние стрелки мешают.
async function flanker(c, root, { T, mode, fast }) {
  const G = T.games.flanker, ui = frame(root, G.name);
  const total = fast ? 4 : mode === 'test' ? 16 : 32;
  const trials = shuffle([...Array(total).keys()].map((i) => ({ dir: i % 2 ? 'l' : 'r', inc: i % 4 >= 2 })));
  let right = 0; const rts = [];
  ui.body.innerHTML = `<p class="g-say">${esc(G.say)}</p><div class="g-big arrows" data-el="st"></div><div class="g-two"><button class="gbtn" data-k="l" disabled aria-label="left">←</button><button class="gbtn" data-k="r" disabled aria-label="right">→</button></div>`;
  const stEl = ui.body.querySelector('[data-el=st]'), btns = ui.body.querySelectorAll('.gbtn');
  for (let i = 0; i < total; i++) {
    const t = trials[i], A = { l: '←', r: '→' }, side = t.inc ? A[t.dir === 'l' ? 'r' : 'l'] : A[t.dir];
    ui.count(`${i + 1}/${total}`); ui.bar(i / total);
    stEl.textContent = '+'; stEl.classList.remove('ok', 'bad'); await c.sleep(420 + rnd(300));
    stEl.innerHTML = `<span>${side}${side}<b>${A[t.dir]}</b>${side}${side}</span>`; // одна строка: поле — grid, без обёртки стрелки встали бы столбиком
    btns.forEach((b) => { b.disabled = false; });
    const t0 = await c.frame();
    const tap = await c.tap(ui.body, 3000);
    btns.forEach((b) => { b.disabled = true; });
    if (tap && tap.k === t.dir) { right++; rts.push(tap.t - t0); flash(stEl, 'ok'); } else flash(stEl, 'bad');
    await c.sleep(220);
  }
  const acc = right / total, rt = Math.round(median(rts)) || 3000;
  // Главное число — «цена» ответа: время / точность. Нажатия наугад (меньше 75 % верных) быстрым результатом не считаются — как в scoring.js.
  const ies = acc > 0 ? rt / acc : 3000, main = Math.round(acc >= 0.75 ? ies : Math.max(1200, ies));
  return { raw: { rt, acc: Math.round(acc * 100) / 100, right, total }, main, points: Math.round(right * 4 + Math.max(0, 900 - rt) / 20), level: right };
}

// ---------- 4. Внимание: найди лишний ----------
async function odd(c, root, { T, fast }) {
  const G = T.games.odd, ui = frame(root, G.name);
  const pairs = [['b', 'd'], ['p', 'q'], ['6', '9'], ['O', 'Q'], ['M', 'N'], ['E', 'F'], ['n', 'u'], ['3', '8']];
  const left = clock(c, ui, fast ? 4000 : 60000);
  let right = 0, wrong = 0, side = 3;
  ui.body.innerHTML = `<p class="g-say">${esc(G.say)}</p><div class="oddgrid" data-el="og"></div>`;
  const og = ui.body.querySelector('[data-el=og]');
  while (left() > 0) {
    const [a, b] = shuffle(pick(pairs)), n = side * side, at = rnd(n);
    og.style.setProperty('--side', side);
    og.innerHTML = [...Array(n).keys()].map((i) => `<button class="oc" data-k="${i}">${i === at ? b : a}</button>`).join('');
    ui.count(String(right));
    const tap = await c.tap(og, left() + 50);
    if (!tap) break;
    if (Number(tap.k) === at) { right++; if (right % 2 === 0 && side < 6) side++; } else { wrong++; tap.el.classList.add('miss'); await c.sleep(350); }
  }
  const net = Math.max(0, right - wrong);
  return { raw: { right, wrong }, main: net, points: net * 8, level: net };
}

// ---------- 5. Скорость: нажми, когда загорится ----------
async function react(c, root, { T, mode, fast }) {
  const G = T.games.react, ui = frame(root, G.name);
  const total = fast ? 2 : mode === 'test' ? 5 : 8;
  const rts = []; let early = 0, guard = 0;
  ui.body.innerHTML = `<button class="pad" data-k="pad"><span data-el="pt"></span></button>`;
  const pad = ui.body.querySelector('.pad'), pt = ui.body.querySelector('[data-el=pt]');
  while (rts.length < total && guard++ < total * 3) {
    ui.count(`${rts.length + 1}/${total}`); ui.bar(rts.length / total);
    pad.className = 'pad wait'; pt.textContent = G.wait;
    const pre = await c.tap(ui.body, 1200 + rnd(2300));
    if (pre) { early++; pad.className = 'pad soon'; pt.textContent = G.soon; await c.sleep(900); continue; }
    pad.className = 'pad go'; pt.textContent = G.go;
    const t0 = await c.frame();
    const tap = await c.tap(ui.body, 2500);
    const rt = tap ? Math.round(tap.t - t0) : 2500;
    rts.push(rt);
    pad.className = 'pad shown'; pt.textContent = tap ? G.ms(rt) : G.slow;
    await c.sleep(700);
  }
  const rt = Math.round(median(rts)) || 2500;
  return { raw: { rt, early, best: Math.min(...rts) }, main: rt, points: Math.round(Math.max(0, 700 - rt) / 5), level: rt };
}

// ---------- 6. Скорость: что больше ----------
async function bigger(c, root, { T, level, fast }) {
  const G = T.games.bigger, ui = frame(root, G.name);
  const left = clock(c, ui, fast ? 4000 : 45000);
  let right = 0, wrong = 0;
  const hard = (level || 0) >= 18;
  const side = () => {
    const kind = right < 6 ? 0 : right < 14 && !hard ? 1 : 2;
    if (kind === 0) { const v = 10 + rnd(90); return { s: String(v), v }; }
    if (kind === 1) { const a = 2 + rnd(30), b = 2 + rnd(30); return { s: `${a} + ${b}`, v: a + b }; }
    if (Math.random() < 0.5) { const a = 2 + rnd(9), b = 2 + rnd(9); return { s: `${a} × ${b}`, v: a * b }; }
    const a = 20 + rnd(70), b = 2 + rnd(18); return { s: `${a} − ${b}`, v: a - b };
  };
  ui.body.innerHTML = `<p class="g-say">${esc(G.say)}</p><div class="g-two tall" data-el="pair"></div>`;
  const pair = ui.body.querySelector('[data-el=pair]');
  while (left() > 0) {
    let a = side(), b = side(); while (a.v === b.v) b = side();
    pair.innerHTML = `<button class="gbtn num" data-k="a">${esc(a.s)}</button><button class="gbtn num" data-k="b">${esc(b.s)}</button>`;
    ui.count(String(right));
    const tap = await c.tap(pair, left() + 50);
    if (!tap) break;
    if ((tap.k === 'a') === (a.v > b.v)) right++; else { wrong++; tap.el.classList.add('miss'); await c.sleep(300); }
  }
  const net = Math.max(0, right - wrong);
  return { raw: { right, wrong }, main: net, points: net * 5, level: net };
}

// ---------- 7. Счёт: быстрые примеры ----------
async function math(c, root, { T, mode, level, fast }) {
  const G = T.games.math, ui = frame(root, G.name);
  const left = clock(c, ui, fast ? 4000 : mode === 'test' ? 30000 : 45000); // в тесте ровно 30 с: под это время считаны возрастные кривые
  let right = 0, wrong = 0;
  const start = mode === 'test' ? 0 : Math.max(0, Math.min(10, (level || 0) - 6));
  const task = () => {
    const d = right + start; // сложность растёт с верными ответами
    let a, b, ans, s;
    if (d < 4) { a = 3 + rnd(7); b = 2 + rnd(8); ans = a + b; s = `${a} + ${b}`; }
    else if (d < 8) { a = 11 + rnd(30); b = 3 + rnd(9); if (Math.random() < 0.5) { ans = a + b; s = `${a} + ${b}`; } else { ans = a - b; s = `${a} − ${b}`; } }
    else if (d < 13) { a = 15 + rnd(60); b = 11 + rnd(30); if (Math.random() < 0.5) { ans = a + b; s = `${a} + ${b}`; } else { if (b > a) [a, b] = [b, a]; ans = a - b; s = `${a} − ${b}`; } }
    else if (Math.random() < 0.5) { a = 3 + rnd(7); b = 3 + rnd(10); ans = a * b; s = `${a} × ${b}`; }
    else { a = 30 + rnd(60); b = 12 + rnd(40); if (b > a) [a, b] = [b, a]; ans = a - b; s = `${a} − ${b}`; }
    const offs = shuffle([-10, -2, -1, 1, 2, 10]).filter((o) => ans + o >= 0).slice(0, 2);
    return { s, ans, opts: shuffle([ans, ans + offs[0], ans + offs[1]]) };
  };
  ui.body.innerHTML = `<p class="g-say">${esc(G.say)}</p><div class="g-big" data-el="ex"></div><div class="g-three" data-el="ops"></div>`;
  const ex = ui.body.querySelector('[data-el=ex]'), ops = ui.body.querySelector('[data-el=ops]');
  while (left() > 0) {
    const t = task();
    ex.textContent = `${t.s} = ?`;
    ops.innerHTML = t.opts.map((o) => `<button class="gbtn num" data-k="${o}">${o}</button>`).join('');
    ui.count(String(right));
    const tap = await c.tap(ops, left() + 50);
    if (!tap) break;
    if (Number(tap.k) === t.ans) { right++; flash(ex, 'ok'); } else { wrong++; flash(ex, 'bad'); tap.el.classList.add('miss'); await c.sleep(300); }
  }
  return { raw: { right, wrong }, main: Math.max(0, Math.round((right - 0.5 * wrong) * 10) / 10), points: Math.max(0, right * 6 - wrong * 3), level: right };
}

// ---------- 8. Счёт: продолжи ряд ----------
async function series(c, root, { T, fast }) {
  const G = T.games.series, ui = frame(root, G.name);
  const left = clock(c, ui, fast ? 4000 : 60000);
  let right = 0, wrong = 0;
  const task = () => {
    const d = right, kind = d < 3 ? 0 : d < 6 ? rnd(2) : rnd(4);
    let seq = [], next;
    if (kind === 0) { const a = 1 + rnd(9), st = 2 + rnd(6); seq = [0, 1, 2, 3].map((i) => a + st * i); next = a + st * 4; }
    else if (kind === 1) { const a = 30 + rnd(40), st = 2 + rnd(7); seq = [0, 1, 2, 3].map((i) => a - st * i); next = a - st * 4; }
    else if (kind === 2) { const a = 1 + rnd(4), m = 2 + rnd(2); seq = [0, 1, 2, 3].map((i) => a * m ** i); next = a * m ** 4; }
    else { const a = 1 + rnd(9), s0 = 1 + rnd(3); let v = a; seq = [v]; for (let i = 0; i < 3; i++) { v += s0 + i; seq.push(v); } next = v + s0 + 3; } // шаг растёт на 1
    const offs = shuffle([-3, -2, -1, 1, 2, 3, 4]).slice(0, 3);
    return { seq, next, opts: shuffle([next, ...offs.map((o) => next + o)]) };
  };
  ui.body.innerHTML = `<p class="g-say">${esc(G.say)}</p><div class="g-big seq" data-el="ex"></div><div class="g-three four" data-el="ops"></div>`;
  const ex = ui.body.querySelector('[data-el=ex]'), ops = ui.body.querySelector('[data-el=ops]');
  while (left() > 0) {
    const t = task();
    ex.textContent = `${t.seq.join(', ')}, ?`;
    ops.innerHTML = t.opts.map((o) => `<button class="gbtn num" data-k="${o}">${o}</button>`).join('');
    ui.count(String(right));
    const tap = await c.tap(ops, left() + 50);
    if (!tap) break;
    if (Number(tap.k) === t.next) { right++; flash(ex, 'ok'); } else { wrong++; flash(ex, 'bad'); tap.el.classList.add('miss'); await c.sleep(350); }
  }
  const net = Math.max(0, right - wrong);
  return { raw: { right, wrong }, main: net, points: net * 9, level: net };
}

// ---------- 9. Память: последовательность (повторить порядок вспышек) ----------
async function simon(c, root, { T, level, fast }) {
  const G = T.games.simon, ui = frame(root, G.name);
  let n = Math.max(3, Math.min(6, (level || 4) - 1)), best = 0, fails = 0, rounds = 0;
  const maxN = 10, maxRounds = fast ? 2 : 10;
  ui.body.innerHTML = `<p class="g-say" data-el="say"></p><div class="tiles" style="--side:3" data-el="pad">${Array.from({ length: 9 }, (_, i) => `<button class="tile" data-k="${i}" disabled></button>`).join('')}</div>`;
  const say = ui.body.querySelector('[data-el=say]'), pad = ui.body.querySelector('[data-el=pad]'), tiles = [...pad.children];
  const lock = (v) => tiles.forEach((t) => { t.disabled = v; });
  while (rounds < maxRounds && fails < 2 && n <= maxN) {
    rounds++; ui.count(G.count(n)); ui.bar(n / maxN);
    const seq = []; while (seq.length < n) { const k = rnd(9); if (k !== seq[seq.length - 1]) seq.push(k); }
    lock(true); say.textContent = G.watch; await c.sleep(fast ? 100 : 500);
    for (const k of seq) { tiles[k].classList.add('lit'); await c.sleep(fast ? 120 : 480); tiles[k].classList.remove('lit'); await c.sleep(fast ? 60 : 180); }
    say.textContent = G.recall; lock(false);
    let ok = true;
    for (const k of seq) {
      const tap = await c.tap(pad, fast ? 1500 : 8000);
      if (!tap || Number(tap.k) !== k) { ok = false; if (tap) tap.el.classList.add('miss'); break; }
      tap.el.classList.add('hit'); await c.sleep(fast ? 40 : 160); tap.el.classList.remove('hit');
    }
    lock(true);
    if (ok) { best = Math.max(best, n); n++; fails = 0; say.textContent = G.right; } else { fails++; say.textContent = G.wrong; }
    await c.sleep(fast ? 150 : 800); tiles.forEach((t) => t.classList.remove('hit', 'miss', 'lit'));
  }
  return { raw: { best, rounds }, main: best, points: best * 12, level: best };
}

// ---------- 10. Память: пары карточек ----------
async function pairs(c, root, { T, level, fast }) {
  const G = T.games.pairs, ui = frame(root, G.name);
  const left = clock(c, ui, fast ? 4000 : 75000);
  const ICONS = ['🍎', '🚗', '🌙', '⚽', '🎈', '🐟', '🌵', '🔔', '🍋', '🚀', '🎲', '🦋'];
  const size = (level || 0) >= 8 ? 16 : 12;
  let found = 0, moves = 0;
  ui.body.innerHTML = `<p class="g-say">${esc(G.say)}</p><div class="g-cards" data-el="cards"></div>`;
  const box = ui.body.querySelector('[data-el=cards]');
  while (left() > 0) {
    const deck = shuffle(shuffle(ICONS).slice(0, size / 2).flatMap((x) => [x, x]));
    box.innerHTML = deck.map((_, i) => `<button class="gcard" data-k="${i}"></button>`).join('');
    const cards = [...box.children]; let open = null, matched = 0;
    while (matched < size / 2 && left() > 0) {
      ui.count(String(found));
      const tap = await c.tap(box, left() + 50);
      if (!tap) break;
      const i = Number(tap.k); tap.el.textContent = deck[i]; tap.el.classList.add('up'); tap.el.disabled = true;
      if (open == null) { open = i; continue; }
      moves++;
      if (deck[open] === deck[i]) { cards[open].classList.add('hit'); cards[i].classList.add('hit'); matched++; found++; open = null; }
      else { const a = open; open = null; await c.sleep(fast ? 100 : 650); for (const j of [a, i]) { cards[j].textContent = ''; cards[j].classList.remove('up'); cards[j].disabled = false; } }
    }
    if (matched === size / 2) await c.sleep(fast ? 50 : 400);
  }
  return { raw: { found, moves }, main: found, points: found * 8, level: found };
}

// ---------- 11. Внимание: цвет и слово (эффект Струпа) ----------
async function stroop(c, root, { T, fast }) {
  const G = T.games.stroop, ui = frame(root, G.name);
  const left = clock(c, ui, fast ? 4000 : 45000);
  const INK = { red: '#d92d20', blue: '#2e5bff', green: '#12915a', yellow: '#f2b900' }, keys = Object.keys(INK); // жёлтый яркий (замечание владельца 03.12)
  let right = 0, wrong = 0;
  ui.body.innerHTML = `<p class="g-say">${esc(G.say)}</p><div class="g-big word" data-el="w"></div><div class="g-three four" data-el="ops">${keys.map((k) => `<button class="gbtn word" data-k="${k}">${esc(G.colors[k])}</button>`).join('')}</div>`;
  const w = ui.body.querySelector('[data-el=w]'), ops = ui.body.querySelector('[data-el=ops]');
  while (left() > 0) {
    const ink = pick(keys), word = Math.random() < 0.25 ? ink : pick(keys.filter((k) => k !== ink));
    w.textContent = G.colors[word]; w.style.color = INK[ink]; w.classList.remove('pop'); void w.offsetWidth; w.classList.add('pop'); // новое слово заметно, даже если совпало с прошлым
    ui.count(String(right));
    const tap = await c.tap(ops, left() + 50);
    if (!tap) break;
    if (tap.k === ink) { right++; flash(w, 'ok'); await c.sleep(160); } else { wrong++; flash(w, 'bad'); tap.el.classList.add('miss'); await c.sleep(350); tap.el.classList.remove('miss'); }
  }
  const net = Math.max(0, right - wrong);
  return { raw: { right, wrong }, main: net, points: net * 6, level: net };
}

// ---------- 12. Внимание: где точек больше (на глаз, без счёта) ----------
async function dots(c, root, { T, fast }) {
  const G = T.games.dots, ui = frame(root, G.name);
  const left = clock(c, ui, fast ? 4000 : 45000);
  let right = 0, wrong = 0;
  const draw = (n) => {
    const pts = []; let guard = 0;
    while (pts.length < n && guard++ < 800) { const x = 9 + rnd(82), y = 9 + rnd(82); if (pts.every((p) => Math.hypot(p[0] - x, p[1] - y) > 11)) pts.push([x, y]); }
    return { n: pts.length, html: pts.map(([x, y]) => `<i style="left:${x}%;top:${y}%"></i>`).join('') };
  };
  ui.body.innerHTML = `<p class="g-say">${esc(G.say)}</p><div class="g-two tall" data-el="pair"></div>`;
  const pair = ui.body.querySelector('[data-el=pair]');
  while (left() > 0) {
    const gap = right < 5 ? 3 + rnd(3) : right < 12 ? 2 + rnd(2) : 1 + rnd(2), base = 6 + rnd(11);
    let a = draw(base), b = draw(Math.random() < 0.5 ? base + gap : Math.max(3, base - gap));
    while (a.n === b.n) b = draw(a.n + gap);
    pair.innerHTML = `<button class="gbtn dotbox" data-k="a">${a.html}</button><button class="gbtn dotbox" data-k="b">${b.html}</button>`;
    ui.count(String(right));
    const tap = await c.tap(pair, left() + 50);
    if (!tap) break;
    if ((tap.k === 'a') === (a.n > b.n)) right++; else { wrong++; tap.el.classList.add('miss'); await c.sleep(300); }
  }
  const net = Math.max(0, right - wrong);
  return { raw: { right, wrong }, main: net, points: net * 6, level: net };
}

// ---------- 13. Скорость: одинаковые ли два кода ----------
async function match(c, root, { T, fast }) {
  const G = T.games.match, ui = frame(root, G.name);
  const left = clock(c, ui, fast ? 4000 : 45000);
  const ABC = [...'ABCDEFGHKLMNPRSTUVXZ23456789'];
  let right = 0, wrong = 0;
  ui.body.innerHTML = `<p class="g-say">${esc(G.say)}</p><div class="g-big codes" data-el="w"></div><div class="g-two" data-el="ops"><button class="gbtn word" data-k="same">${esc(G.same)}</button><button class="gbtn word" data-k="diff">${esc(G.diff)}</button></div>`;
  const w = ui.body.querySelector('[data-el=w]'), ops = ui.body.querySelector('[data-el=ops]');
  while (left() > 0) {
    const len = right < 6 ? 4 : right < 14 ? 5 : 6, a = Array.from({ length: len }, () => pick(ABC)), same = Math.random() < 0.5, b = [...a];
    if (!same) { const i = rnd(len); let ch = pick(ABC); while (ch === a[i]) ch = pick(ABC); b[i] = ch; }
    w.innerHTML = `<span>${a.join('')}</span><span>${b.join('')}</span>`;
    ui.count(String(right));
    const tap = await c.tap(ops, left() + 50);
    if (!tap) break;
    if ((tap.k === 'same') === same) { right++; flash(w, 'ok'); } else { wrong++; flash(w, 'bad'); await c.sleep(350); }
  }
  const net = Math.max(0, right - wrong);
  return { raw: { right, wrong }, main: net, points: net * 5, level: net };
}

// ---------- 14. Счёт: верно ли решён пример ----------
async function truth(c, root, { T, fast }) {
  const G = T.games.truth, ui = frame(root, G.name);
  const left = clock(c, ui, fast ? 4000 : 45000);
  let right = 0, wrong = 0;
  ui.body.innerHTML = `<p class="g-say">${esc(G.say)}</p><div class="g-big seq" data-el="ex"></div><div class="g-two" data-el="ops"><button class="gbtn word" data-k="yes">${esc(G.yes)}</button><button class="gbtn word" data-k="no">${esc(G.no)}</button></div>`;
  const ex = ui.body.querySelector('[data-el=ex]'), ops = ui.body.querySelector('[data-el=ops]');
  while (left() > 0) {
    const kind = right < 5 ? rnd(2) : rnd(3); let a, b, v, s;
    if (kind === 0) { a = 3 + rnd(40); b = 3 + rnd(40); v = a + b; s = `${a} + ${b}`; }
    else if (kind === 1) { a = 20 + rnd(70); b = 2 + rnd(18); v = a - b; s = `${a} − ${b}`; }
    else { a = 2 + rnd(9); b = 2 + rnd(9); v = a * b; s = `${a} × ${b}`; }
    const ok = Math.random() < 0.5, shown = ok ? v : v + pick([-10, -2, -1, 1, 2, 10]);
    ex.textContent = `${s} = ${shown}`;
    ui.count(String(right));
    const tap = await c.tap(ops, left() + 50);
    if (!tap) break;
    if ((tap.k === 'yes') === ok) { right++; flash(ex, 'ok'); } else { wrong++; flash(ex, 'bad'); await c.sleep(350); }
  }
  const net = Math.max(0, right - wrong);
  return { raw: { right, wrong }, main: net, points: net * 6, level: net };
}

// ---------- 15. Счёт: пропущенное число ----------
async function missing(c, root, { T, fast }) {
  const G = T.games.missing, ui = frame(root, G.name);
  const left = clock(c, ui, fast ? 4000 : 60000);
  let right = 0, wrong = 0;
  ui.body.innerHTML = `<p class="g-say">${esc(G.say)}</p><div class="g-big seq" data-el="ex"></div><div class="g-three four" data-el="ops"></div>`;
  const ex = ui.body.querySelector('[data-el=ex]'), ops = ui.body.querySelector('[data-el=ops]');
  while (left() > 0) {
    const kind = right < 4 ? rnd(2) : rnd(3); let a, b, s, ans;
    if (kind === 0) { a = 2 + rnd(30); b = 2 + rnd(30); if (Math.random() < 0.5) { ans = a; s = `? + ${b} = ${a + b}`; } else { ans = b; s = `${a} + ? = ${a + b}`; } }
    else if (kind === 1) { a = 20 + rnd(70); b = 2 + rnd(18); if (Math.random() < 0.5) { ans = b; s = `${a} − ? = ${a - b}`; } else { ans = a; s = `? − ${b} = ${a - b}`; } }
    else { a = 2 + rnd(9); b = 2 + rnd(9); ans = b; s = `${a} × ? = ${a * b}`; }
    const offs = shuffle(ans > 3 ? [-3, -2, -1, 1, 2, 3] : [1, 2, 3, 4, 5]).slice(0, 3), opts = shuffle([ans, ...offs.map((o) => ans + o)]);
    ex.textContent = s;
    ops.innerHTML = opts.map((o) => `<button class="gbtn num" data-k="${o}">${o}</button>`).join('');
    ui.count(String(right));
    const tap = await c.tap(ops, left() + 50);
    if (!tap) break;
    if (Number(tap.k) === ans) { right++; flash(ex, 'ok'); } else { wrong++; flash(ex, 'bad'); tap.el.classList.add('miss'); await c.sleep(350); }
  }
  const net = Math.max(0, right - wrong);
  return { raw: { right, wrong }, main: net, points: net * 8, level: net };
}

// ---------- 16–17. Память на время: циферблаты в начале теста и вопрос о них в конце ----------
const fmtTime = (t) => `${t.h}:${String(t.m).padStart(2, '0')}`;
const sameTime = (a, b) => a.h === b.h && a.m === b.m;
const randTime = () => ({ h: 1 + rnd(12), m: pick([0, 15, 30, 45]) });
function clockFace(t) { // обычный циферблат: 12 делений, цифры 12/3/6/9, две стрелки
  const ha = ((t.h % 12) + t.m / 60) * 30, ma = t.m * 6;
  const ticks = Array.from({ length: 12 }, (_, i) => `<line x1="50" y1="${i % 3 ? 9 : 7}" x2="50" y2="${i % 3 ? 13 : 15}" transform="rotate(${i * 30} 50 50)" stroke="#1b2333" stroke-width="${i % 3 ? 1.5 : 2.5}" stroke-linecap="round"/>`).join('');
  const nums = [[12, 50, 25], [3, 79, 54], [6, 50, 83], [9, 21, 54]].map(([n, x, y]) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="11" font-weight="700" fill="#1b2333">${n}</text>`).join('');
  return `<svg class="g-clock" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="#fff" stroke="#3657e0" stroke-width="4"/>${ticks}${nums}
    <line x1="50" y1="50" x2="50" y2="29" transform="rotate(${ha} 50 50)" stroke="#1b2333" stroke-width="5" stroke-linecap="round"/>
    <line x1="50" y1="50" x2="50" y2="16" transform="rotate(${ma} 50 50)" stroke="#3657e0" stroke-width="3.2" stroke-linecap="round"/><circle cx="50" cy="50" r="3.6" fill="#1b2333"/></svg>`;
}
function timeOptions(right, avoid) { // верное время и три других, которых нет среди показанных
  const out = [right];
  while (out.length < 4) { const t = randTime(); if (!out.some((x) => sameTime(x, t)) && !avoid.some((x) => sameTime(x, t))) out.push(t); }
  return shuffle(out);
}
async function clockA(c, root, { T }) {
  const G = T.games.clockA, ui = frame(root, G.name);
  const times = []; while (times.length < 3) { const t = randTime(); if (!times.some((x) => sameTime(x, t))) times.push(t); }
  let read = 0;
  for (let i = 0; i < times.length; i++) {
    ui.count(`${i + 1}/3`); ui.bar((i + 1) / 3);
    const opts = timeOptions(times[i], times);
    ui.body.innerHTML = `<p class="g-say">${esc(G.say)}</p><div class="g-clockbox" data-el="ex">${clockFace(times[i])}</div><div class="g-four" data-el="ops">${opts.map((t) => `<button class="gbtn word" data-k="${fmtTime(t)}">${fmtTime(t)}</button>`).join('')}</div><p class="g-note">${esc(G.keep)}</p>`;
    const ex = ui.body.querySelector('[data-el=ex]');
    const tap = await c.tap(ui.body.querySelector('[data-el=ops]'), 60000);
    if (tap && tap.k === fmtTime(times[i])) { read++; flash(ex, 'ok'); } else flash(ex, 'bad');
    ui.body.querySelector('[data-el=ops]').innerHTML = `<div class="g-big seq">${fmtTime(times[i])}</div>`; // верное время остаётся на экране: запоминают именно его
    await c.sleep(1600);
  }
  return { raw: { read }, main: null, keep: times.map(fmtTime), points: 0, level: read };
}
async function clockB(c, root, { T, mem }) {
  const G = T.games.clockB, ui = frame(root, G.name);
  const times = (Array.isArray(mem) ? mem : []).map((s) => { const [h, m] = String(s).split(':').map(Number); return { h, m }; }).filter((t) => t.h >= 1 && t.h <= 12 && [0, 15, 30, 45].includes(t.m)).slice(0, 3);
  if (times.length < 3) return { raw: {}, main: null, points: 0, level: 0 }; // циферблаты не сохранились (старое начало теста): вопрос пропускаем
  let right = 0;
  for (let i = 0; i < times.length; i++) {
    ui.count(`${i + 1}/3`); ui.bar((i + 1) / 3);
    const opts = timeOptions(times[i], times);
    ui.body.innerHTML = `<p class="g-say">${esc(G.q(i + 1))}</p><div class="g-four" data-el="ops">${opts.map((t) => `<button class="gbtn word" data-k="${fmtTime(t)}">${fmtTime(t)}</button>`).join('')}</div>`;
    const ops = ui.body.querySelector('[data-el=ops]');
    const tap = await c.tap(ops, 60000);
    const ok = !!tap && tap.k === fmtTime(times[i]);
    if (ok) right++;
    if (tap) flash(tap.el, ok ? 'ok' : 'bad');
    await c.sleep(500);
  }
  return { raw: { right }, main: right, points: right * 20, level: right };
}

const RUN = { grid, nback, flanker, odd, react, bigger, math, series, simon, pairs, stroop, dots, match, truth, missing, clockA, clockB };

export function play(id, root, opts) {
  const c = control();
  const done = RUN[id](c, root, opts).then((r) => ({ id, ...r })).finally(() => c.stop());
  return { done, stop: () => c.stop(), isStop: (e) => e instanceof Stopped };
}
// Задания теста по навыкам (порядок прохождения)
export const TEST_TASKS = [['memory', 'grid'], ['focus', 'flanker'], ['speed', 'react'], ['math', 'math']];
// Первый тест — подробный (решение Юрия 03.12.2026): 10 заданий, ~10–12 минут. Возраст мозга считается по четырём основным
// (TEST_TASKS, под них откалиброваны возрастные кривые); остальные шесть — дополнительные измерения, показываются в разборе.
// Еженедельный повторный тест — только четыре основных.
export const FULL_TEST_TASKS = [['memory', 'clockA'], ['memory', 'grid'], ['memory', 'nback'], ['focus', 'flanker'], ['focus', 'odd'], ['speed', 'react'], ['speed', 'bigger'], ['math', 'math'], ['math', 'series'], ['memory', 'simon'], ['focus', 'stroop'], ['focus', 'dots'], ['math', 'truth'], ['math', 'missing'], ['memory', 'clockB']]; // 04.12.2026: 13 заданий, ~13–15 минут (Юрий)
