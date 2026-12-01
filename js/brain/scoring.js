// Тест «Возраст мозга»: расчёт. Чистые функции без DOM (проверяются в tests/brain.test.mjs).
//
// ВАЖНО ДЛЯ ВЛАДЕЛЬЦА. «Возраст мозга» здесь — оценка по четырём коротким заданиям, а не медицинский показатель.
// Возрастные кривые (NORMS) — версия 1: приблизительные линейные тренды «результат → возраст», собранные по общим
// закономерностям (скорость реакции и объём зрительной памяти в среднем снижаются с 20–25 лет, счёт держится дольше).
// Это НЕ валидированные нормы. Когда наберётся ~1000 прохождений, кривые нужно пересчитать по своим данным:
// событие brain_test_done несёт возраст и сырые результаты каждого задания (медианы по возрастным группам → новые NORMS).

export const SKILLS = ['memory', 'focus', 'speed', 'math'];

// Ожидаемый результат в 20 лет (at20) и изменение за год (perYear). better: 'high' — больше лучше, 'low' — меньше лучше.
// memory: сколько плиток запомнено (3–9). focus: «цена» ответа, мс = медианное время / точность. speed: медианная реакция, мс.
// math: верных ответов за 30 с минус половина ошибок.
export const NORMS = {
  memory: { at20: 7.4, perYear: -0.05, better: 'high', weight: 0.3 },
  focus: { at20: 520, perYear: 4.0, better: 'low', weight: 0.3 },
  speed: { at20: 300, perYear: 1.6, better: 'low', weight: 0.25 },
  math: { at20: 11.5, perYear: -0.05, better: 'high', weight: 0.15 }, // счёт слабее всего связан с возрастом — вес меньше; за 30 с с растущей сложностью взрослый решает около 10–12
};
export const AGE_MIN = 18, AGE_MAX = 90;
export const FOCUS_GUESS_MS = 1200;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// Ожидаемый результат задания в данном возрасте
export const expected = (skill, age) => { const n = NORMS[skill]; return n.at20 + n.perYear * (clamp(age, AGE_MIN, AGE_MAX) - 20); };
// Возраст, которому соответствует результат задания
export function taskAge(skill, value) {
  const n = NORMS[skill];
  if (!Number.isFinite(value)) return null;
  return clamp(20 + (value - n.at20) / n.perYear, AGE_MIN, AGE_MAX);
}
// Навык показываем как «возраст навыка»: тот же приём, что и для общего числа (тянем к настоящему возрасту, ограничиваем ±SKILL_LIMIT).
// Полоска 0–100: 50 — как у ровесников, выше — моложе своего возраста, ниже — старше.
export const SKILL_LIMIT = 20;
export const levelOf = (skillAge, ref) => Math.round(clamp(50 - (skillAge - ref) * 2.5, 4, 100));

// Сырые результаты заданий → метрика навыка
//   memory: { span }            focus: { rt, acc }  (rt — медиана верных, мс; acc — доля верных 0..1)
//   speed:  { rt }              math:  { right, wrong }
export function metric(skill, raw) {
  if (!raw) return NaN;
  if (skill === 'memory') return Number(raw.span);
  // Внимание: «цена» ответа = время / точность. Ниже 75 % верных — это нажатия наугад: быстрый ответ не засчитывается (не лучше 1200 мс).
  if (skill === 'focus') { const acc = Number(raw.acc), ies = acc > 0 ? Number(raw.rt) / acc : NaN; return acc >= 0.75 ? ies : acc > 0 ? Math.max(FOCUS_GUESS_MS, ies) : NaN; }
  if (skill === 'speed') return Number(raw.rt);
  if (skill === 'math') return Math.max(0, Number(raw.right) - 0.5 * Number(raw.wrong || 0));
  return NaN;
}

// Итог теста. age — настоящий возраст (может не быть). Результат тянется к настоящему возрасту (SHRINK) и ограничен ±LIMIT лет:
// четыре коротких задания шумные (устройство, усталость, отвлёкся), и без этого число прыгало бы на десятки лет.
export const SHRINK = 0.6, LIMIT = 15;
export function score(raw, age) {
  const ages = {}, values = {};
  let sum = 0, w = 0;
  for (const k of SKILLS) {
    const v = metric(k, raw[k]);
    values[k] = Number.isFinite(v) ? Math.round(v * 10) / 10 : null;
    const a = taskAge(k, v);
    ages[k] = a == null ? null : Math.round(a);
    if (a != null) { sum += a * NORMS[k].weight; w += NORMS[k].weight; }
  }
  if (!w) return null;
  const rawAge = sum / w;
  const real = Number.isFinite(age) && age >= AGE_MIN ? clamp(age, AGE_MIN, 99) : null;
  let brain = real == null ? rawAge : real + SHRINK * (rawAge - real);
  if (real != null) brain = clamp(brain, real - LIMIT, real + LIMIT);
  brain = Math.round(clamp(brain, AGE_MIN, AGE_MAX));
  // Возраст и уровень каждого навыка — относительно настоящего возраста (если его нет — относительно общего результата)
  const ref = real == null ? rawAge : real, skillAges = {}, levels = {};
  for (const k of SKILLS) {
    if (ages[k] == null) { skillAges[k] = null; levels[k] = null; continue; }
    const sa = clamp(real == null ? ages[k] : real + SHRINK * (ages[k] - real), ref - SKILL_LIMIT, ref + SKILL_LIMIT);
    skillAges[k] = Math.round(clamp(sa, AGE_MIN, AGE_MAX));
    levels[k] = levelOf(sa, ref);
  }
  const done = SKILLS.filter((k) => levels[k] != null);
  const order = [...done].sort((a, b) => levels[b] - levels[a] || ages[a] - ages[b]); // от сильного к слабому
  return { brainAge: brain, realAge: real, delta: real == null ? null : brain - real, rawAge: Math.round(rawAge), ages, skillAges, levels, values, order, strongest: order[0], weakest: order[order.length - 1] };
}

// --- Подписка: дни, серия, план дня ---
const DAY = 86400000;
const dayStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
// Номер дня подписки (1 — день оплаты), по календарным дням устройства
export const dayNumber = (startedAt, now = Date.now()) => Math.max(1, Math.round((dayStart(now) - dayStart(startedAt)) / DAY) + 1);
// Серия: сколько дней подряд закрыто, считая сегодня или вчера как конец серии
export function streak(doneDays, today) {
  const s = new Set(doneDays);
  let d = s.has(today) ? today : today - 1, n = 0;
  while (d >= 1 && s.has(d)) { n++; d--; }
  return n;
}

// Игры по навыкам. Первые в списке — задания теста.
export const GAMES = { memory: ['grid', 'nback', 'simon', 'pairs'], focus: ['flanker', 'odd', 'stroop', 'dots'], speed: ['react', 'bigger', 'match'], math: ['math', 'series', 'truth', 'missing'] };
// План идёт циклами по 4 недели, как обещано на экране цены (T.pay.weekPlan):
// 1 — стартовый уровень и первый слабый навык; 2 — оба слабых навыка; 3 — все четыре навыка, уровни сложнее; 4 — повторный тест и следующий план.
// Новые игры открываются со 2-й и с 3-й недели, чтобы у каждой недели было своё содержание.
export const UNLOCK = { simon: 2, stroop: 2, match: 2, truth: 2, pairs: 3, dots: 3, missing: 3 };
export const weekOf = (day) => Math.max(1, Math.ceil(day / 7));
export const stageOf = (day) => ((weekOf(day) - 1) % 4) + 1;
export const isOpen = (id, day) => (UNLOCK[id] || 1) <= weekOf(day);
export const levelBoost = (day) => (stageOf(day) === 3 ? 2 : 0); // 3-я неделя цикла: игры начинаются с уровня выше
export const GAME_SKILL = Object.fromEntries(Object.entries(GAMES).flatMap(([s, ids]) => ids.map((id) => [id, s])));
// Игра с экранами до и после занимает около полутора минут: 5 минут — 3 игры, 10 — 6, 15 — все 8
export const gamesPerDay = (mins) => (mins <= 5 ? 3 : mins >= 15 ? 8 : 6);

// Тренировка дня: слабые навыки (фокус) встречаются каждый день, остальные чередуются. Детерминировано по номеру дня.
// Этап недели решает, кому достаётся вторая игра в день: 1 — первому слабому навыку, 2 и 4 — обоим, 3 — всем по кругу.
export function dailyPlan(day, focus = [], mins = 10) {
  const n = gamesPerDay(mins), stage = stageOf(day);
  const pool = (k) => GAMES[k].filter((id) => isOpen(id, day));
  const all = focus.filter((k) => GAMES[k]);
  const extra = stage === 1 ? all.slice(0, 1) : stage === 3 ? [] : all;
  const rest = SKILLS.filter((k) => !all.includes(k));
  // Номер игры внутри навыка идёт неравномерным шагом (1, 2 или 3 за день): так за пару недель выпадают все игры навыка,
  // а не только чётные или нечётные, когда сам навык попадает в план через день
  const pick = (skill, shift = 0) => { const p = pool(skill); return p[(day + Math.floor(day / 2) + Math.floor(day / 3) + shift + SKILLS.indexOf(skill)) % p.length]; };
  const turn = (a) => a.map((_, i) => a[(i + day) % a.length]);
  const out = [];
  const add = (id) => { if (id && !out.includes(id)) out.push(id); };
  // 1) по одной игре на каждый слабый навык
  all.forEach((k, i) => add(pick(k, i)));
  // 2) остальные навыки по кругу
  for (let i = 0; out.length < n && i < rest.length; i++) add(pick(rest[(day + i) % rest.length], i));
  // 3) добираем вторыми играми навыков этапа, потом любыми открытыми
  for (const k of extra) { if (out.length < n) add(turn(pool(k)).find((x) => !out.includes(x))); }
  for (let r = 0; r < 4 && out.length < n; r++) for (const k of turn(SKILLS)) { if (out.length < n) add(turn(pool(k)).find((x) => !out.includes(x))); }
  return out.slice(0, n);
}

// Повторный тест: с 7-го дня подписки (последний день недельного плана — человек видит сдвиг до продления),
// дальше не чаще раза в 6 дней
export function retestDue(startedAt, lastTestAt, now = Date.now()) {
  if (!startedAt) return false;
  return dayNumber(startedAt, now) >= 7 && (!lastTestAt || now - lastTestAt >= 6 * DAY);
}
export const nextRetestIn = (lastTestAt, now = Date.now()) => Math.max(0, Math.ceil((lastTestAt + 7 * DAY - now) / DAY));
