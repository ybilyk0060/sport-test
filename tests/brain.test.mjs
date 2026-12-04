// Проверки теста «Возраст мозга»: расчёт возраста, план дня, серия, повторный тест, полнота текстов и цен.
import assert from 'node:assert/strict';
import { score, expected, taskAge, levelOf, metric, NORMS, SKILLS, GAMES, GAME_SKILL, UNLOCK, weekOf, stageOf, isOpen, levelBoost, dailyPlan, gamesPerDay, dayNumber, streak, retestDue, nextRetestIn, LIMIT, AGE_MIN, AGE_MAX } from '../js/brain/scoring.js';
import { META, TEST_TASKS } from '../js/brain/games.js';
import { UI } from '../js/brain/texts.js';

let n = 0;
const ok = (name, fn) => { fn(); n++; };
const DAY = 86400000;
// Результаты, ровно ожидаемые для возраста: возраст мозга должен совпасть с настоящим
const typical = (age) => ({ memory: { span: expected('memory', age) }, focus: { rt: expected('focus', age), acc: 1 }, speed: { rt: expected('speed', age) }, math: { right: expected('math', age), wrong: 0 } });

ok('типичные результаты возраста дают этот возраст', () => {
  for (const a of [20, 35, 47, 60, 75]) { const r = score(typical(a), a); assert.equal(r.brainAge, a, `age ${a}`); assert.equal(r.delta, 0); }
});
ok('лучше результаты → моложе, хуже → старше; монотонно', () => {
  const young = score(typical(25), 50), mid = score(typical(50), 50), old = score(typical(75), 50);
  assert.ok(young.brainAge < mid.brainAge && mid.brainAge < old.brainAge);
  assert.ok(young.delta < 0 && old.delta > 0);
});
ok('число ограничено ±LIMIT лет от настоящего возраста и диапазоном 18–90', () => {
  const best = { memory: { span: 9 }, focus: { rt: 300, acc: 1 }, speed: { rt: 180 }, math: { right: 25, wrong: 0 } };
  const worst = { memory: { span: 2 }, focus: { rt: 2500, acc: 0.5 }, speed: { rt: 2500 }, math: { right: 0, wrong: 9 } };
  for (const a of [18, 30, 50, 70, 95]) {
    const b = score(best, a), w = score(worst, a);
    assert.ok(b.brainAge >= Math.max(AGE_MIN, Math.min(a, 99) - LIMIT) && b.brainAge <= AGE_MAX, `best ${a} → ${b.brainAge}`);
    assert.ok(w.brainAge <= Math.min(AGE_MAX, Math.min(a, 99) + LIMIT) && w.brainAge >= AGE_MIN, `worst ${a} → ${w.brainAge}`);
  }
  assert.equal(score(best, 50).brainAge, 50 - LIMIT);
  assert.equal(score(worst, 50).brainAge, 50 + LIMIT);
});
ok('без возраста считаем по заданиям; без заданий результата нет', () => {
  const r = score(typical(40), null);
  assert.equal(r.brainAge, 40); assert.equal(r.delta, null);
  assert.equal(score({}, 40), null);
});
ok('сильный и слабый навык, уровни 0–100', () => {
  const raw = typical(50); raw.memory.span = 9; raw.speed.rt = 600;
  const r = score(raw, 50);
  assert.equal(r.strongest, 'memory'); assert.equal(r.weakest, 'speed');
  for (const k of SKILLS) { assert.ok(r.levels[k] >= 0 && r.levels[k] <= 100); assert.ok(Math.abs(r.skillAges[k] - 50) <= 20, k); }
  const t = score(typical(50), 50);
  for (const k of SKILLS) { assert.equal(t.levels[k], 50, k); assert.equal(t.skillAges[k], 50, k); }
  assert.deepEqual([...r.order].sort(), [...SKILLS].sort());
});
ok('метрики: внимание учитывает точность, счёт штрафует ошибки', () => {
  assert.ok(metric('focus', { rt: 600, acc: 0.75 }) > metric('focus', { rt: 600, acc: 1 }));
  assert.equal(metric('focus', { rt: 150, acc: 0.5 }), 1200); // нажатия наугад не дают «молодой» результат
  assert.ok(score({ ...typical(50), focus: { rt: 150, acc: 0.5 } }, 50).brainAge > 50);
  assert.equal(metric('math', { right: 10, wrong: 4 }), 8);
  assert.ok(Number.isNaN(metric('focus', { rt: 600, acc: 0 })));
  assert.equal(taskAge('memory', NaN), null);
  assert.equal(levelOf(47, 47), 50); assert.equal(levelOf(27, 47), 100); assert.equal(levelOf(67, 47), 4);
});
ok('кривые: с возрастом память и счёт ниже, реакция и цена ответа выше', () => {
  for (const k of SKILLS) { const a = expected(k, 25), b = expected(k, 65); assert.ok(NORMS[k].better === 'high' ? a > b : a < b, k); }
  assert.equal(Math.round(SKILLS.reduce((s, k) => s + NORMS[k].weight, 0) * 100), 100);
});
ok('игры: у каждого навыка две, задание теста — первая', () => {
  assert.equal(Object.keys(META).length, 17); // 15 игр тренировки + два задания «память на время» только для теста
  for (const k of SKILLS) { assert.ok(GAMES[k].length >= 3); for (const id of GAMES[k]) { assert.equal(META[id].skill, k); assert.equal(GAME_SKILL[id], k); } }
  for (const [skill, id] of TEST_TASKS) assert.equal(GAMES[skill][0], id);
});
ok('план дня: нужное число игр, без повторов, фокус-навыки каждый день, стабилен в течение дня', () => {
  for (const mins of [5, 10, 15]) for (let d = 1; d <= 30; d++) {
    const focus = ['memory', 'speed'], p = dailyPlan(d, focus, mins);
    assert.equal(p.length, gamesPerDay(mins)); assert.equal(new Set(p).size, p.length);
    for (const id of p) assert.ok(META[id], id);
    for (const f of focus) assert.ok(p.some((id) => GAME_SKILL[id] === f), `day ${d} ${f}`);
    assert.deepEqual(dailyPlan(d, focus, mins), p);
  }
  // недели плана: первая неделя — только 8 стартовых игр, со 2-й открываются 4 новые, с 3-й все 15; цикл этапов 1-2-3-4
  for (let d = 1; d <= 7; d++) for (const id of dailyPlan(d, ['memory', 'speed'], 15)) assert.ok(!UNLOCK[id], `день ${d}: ${id} открыта раньше срока`);
  for (const id of Object.keys(UNLOCK)) { assert.ok(META[id], id); assert.ok(!isOpen(id, 7) && isOpen(id, 15), id); }
  assert.deepEqual([1, 7, 8, 15, 22, 28, 29, 84].map(stageOf), [1, 1, 2, 3, 4, 4, 1, 4]); assert.deepEqual([1, 8, 84].map(weekOf), [1, 2, 12]);
  assert.equal(levelBoost(16), 2); assert.equal(levelBoost(9), 0);
  { const w2 = new Set(), w3 = new Set(); for (let d = 8; d <= 14; d++) dailyPlan(d, ['memory', 'speed'], 10).forEach((x) => w2.add(x)); for (let d = 15; d <= 28; d++) dailyPlan(d, ['memory', 'speed'], 10).forEach((x) => w3.add(x));
    for (const id of Object.keys(UNLOCK)) if (UNLOCK[id] === 2) assert.ok(w2.has(id), `2-я неделя без ${id}`); assert.equal(new Set([...w2, ...w3]).size, 15, 'за 3–4 недели встречаются все 15 игр'); }
  // за первую неделю встречаются все 8 стартовых игр
  const seen = new Set(); for (let d = 1; d <= 7; d++) dailyPlan(d, ['focus'], 5).forEach((x) => seen.add(x));
  assert.equal(seen.size, 8);
  assert.equal(dailyPlan(3, [], 10).length, 6);
  assert.equal(new Set(dailyPlan(5, ['math'], 15)).size, 8);
});
ok('дни и серия', () => {
  const t0 = new Date(2026, 11, 1, 23, 50).getTime();
  assert.equal(dayNumber(t0, t0), 1);
  assert.equal(dayNumber(t0, t0 + 20 * 60000), 2); // после полуночи — второй день
  assert.equal(dayNumber(t0, t0 + 7 * DAY), 8);
  assert.equal(streak([1, 2, 3], 3), 3);
  assert.equal(streak([1, 2, 3], 4), 3); // сегодня ещё не сделано — серия держится
  assert.equal(streak([1, 2, 3], 5), 0);
  assert.equal(streak([1, 3], 3), 1);
  assert.equal(streak([], 1), 0);
});
ok('повторный тест: с 7-го дня и не чаще раза в 6 дней', () => {
  const s = new Date(2026, 11, 1, 10).getTime();
  assert.equal(retestDue(s, s, s + 5 * DAY), false);
  assert.equal(retestDue(s, s, s + 6 * DAY), true); // день 7
  assert.equal(retestDue(s, s + 6 * DAY, s + 8 * DAY), false);
  assert.equal(retestDue(s, s + 6 * DAY, s + 12 * DAY), true);
  assert.equal(retestDue(0, 0, s), false);
  assert.equal(nextRetestIn(s, s + 5 * DAY), 2);
  assert.equal(nextRetestIn(s, s + 9 * DAY), 0);
});
ok('тексты: в каждом языке есть всё для игр, заданий и анкеты; нет слова free / «бесплатно» и медицинских обещаний', () => {
  for (const [lang, T] of Object.entries(UI)) {
    assert.equal(T.lang, lang);
    for (const id of Object.keys(META)) { assert.ok(T.games[id] && T.games[id].name && T.games[id].how, `${lang} ${id}`); assert.ok(T.unit[META[id].unit], `${lang} ${id}`); }
    for (const [, id] of TEST_TASKS) assert.ok(T.tasks.intro[id].h && T.tasks.intro[id].p, `${lang} ${id}`);
    for (const k of SKILLS) assert.ok(T.skills[k], `${lang} ${k}`);
    for (const q of T.quiz.items) { assert.equal(q.options.length, q.em.length, `${lang} ${q.id}`); assert.ok(q.options.length >= 3); }
    for (const k of ['sleep', 'move', 'learn', 'read']) assert.equal(T.habits[k].length, T.quiz.items.find((q) => q.id === k).options.length, `${lang} ${k}`);
  }
  const text = (T) => JSON.stringify(T, (k, v) => (typeof v === 'function' ? String(v) : v)).toLowerCase();
  const BAD = {
    en: [/\bfree\b/, /\bcures?\b/, /prevents? dementia/, /alzheimer/, /(boost|increase|raise) your iq/, /clinically proven/, /scientifically proven/, /younger brain/, /reverse (brain )?ageing|reverse (brain )?aging/],
    de: [/kostenlos|gratis|umsonst/, /\bheil(t|en)\b/, /demenz/, /alzheimer/, /iq (steigern|erhöhen)/, /klinisch (bewiesen|belegt)/, /wissenschaftlich (bewiesen|belegt)/, /jüngeres gehirn/, /verjüng/],
    fr: [/gratuit|offert/, /guéri/, /démence/, /alzheimer/, /(augmente|booste)\S* votre qi/, /cliniquement prouvé/, /scientifiquement prouvé/, /cerveau plus jeune/, /rajeuni/],
    ru: [/бесплатн/, /вылеч|излеч/, /альцгеймер/, /деменци/, /(повыс|увелич|подним)\S* (ваш )?iq/, /клинически доказан/, /научно доказан/, /омоло/, /молод\S+ мозг/],
  };
  // Гарантия возврата только у планов на 4 и 12 недель: у недельного плана её нет ни на плашке, ни в согласии у кнопки
  for (const [lang, T] of Object.entries(UI)) { const G = /guarantee|garantie|гаранти/i; assert.notEqual(T.pay.guarantee(true), T.pay.guarantee(false), `${lang}: плашка гарантии не зависит от плана`); assert.ok(!G.test(T.pay.instant(true)) && !G.test(T.pay.instant(false)), `${lang}: гарантия только на зелёной плашке, в согласии у кнопки её не повторяем`); }
  for (const [lang, T] of Object.entries(UI)) { assert.ok(BAD[lang], `нет списка запретных слов для ${lang}`); for (const bad of BAD[lang]) assert.ok(!bad.test(text(T)), `${lang} ${bad}`); }
});
ok('тексты: каждый словарь повторяет английский ключ в ключ; формы числа; короткий текст над кнопкой оплаты', () => {
  const shape = (v) => (typeof v === 'function' ? 'fn' : Array.isArray(v) ? v.map(shape) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, shape(v[k])])) : typeof v);
  for (const [lang, T] of Object.entries(UI)) {
    assert.deepEqual(shape(T), shape(UI.en), lang);
    assert.deepEqual(T.quiz.items.map((q) => q.id), UI.en.quiz.items.map((q) => q.id), lang);
    // текст над кнопкой короткий: сумма сейчас, цена и срок продления, отмена (02.12.2026, Юрий: без длинных абзацев)
    assert.ok(T.pay.fine('1', 4).length < 140, `${lang}: текст над кнопкой длиннее 140 знаков`);
    assert.ok(T.pay.fine('P', 12, 'F').includes('F') && T.pay.fine('P', 12, 'F').includes('P'), `${lang}: в тексте над кнопкой первый платёж и цена продления`);
    for (const w of [1, 4, 12]) { assert.ok(T.pay.renew('P', w, 'D').includes('P') && T.pay.renew('P', w, 'D').includes('D'), `${lang} renew ${w}`); assert.ok(T.pay.fine('P', w).includes('P'), `${lang} fine ${w}`); }
  }
  const R = UI.ru;
  assert.equal(R.pay.plan(1), '1 неделя'); assert.equal(R.pay.plan(4), '4 недели'); assert.equal(R.pay.plan(12), '12 недель');
  assert.ok(/каждую неделю/.test(R.pay.renew('$1', 1, 'd')) && /каждые 4 недели/.test(R.pay.renew('$1', 4, 'd')) && /каждые 12 недель/.test(R.pay.renew('$1', 12, 'd')));
  assert.equal(R.result.years(41), 'год'); assert.equal(R.result.years(44), 'года'); assert.equal(R.result.years(47), 'лет'); assert.equal(R.result.years(12), 'лет');
  assert.equal(R.home.streak(3), '3 дня подряд'); assert.equal(R.home.todayLead(6, 10), '6 игр · около 10 минут');
  assert.ok(/jede Woche/.test(UI.de.pay.renew('1', 1, 'd')) && /alle 12 Wochen/.test(UI.de.pay.renew('1', 12, 'd')));
  assert.ok(/chaque semaine/.test(UI.fr.pay.renew('1', 1, 'd')) && /toutes les 12 semaines/.test(UI.fr.pay.renew('1', 12, 'd')));
  // французская типографика: перед ? ! : ; нет обычного пробела
  assert.ok(!/ [?!:;]/.test(JSON.stringify(UI.fr, (k, v) => (typeof v === 'function' ? '' : v))), 'fr: обычный пробел перед знаком');
});
ok('цены: у каждой валюты три плана, длиннее — дешевле за неделю; id Paddle по той же сетке', async () => {});
{
  const { CONFIG } = await import('../js/config.js');
  const B = CONFIG.brain;
  assert.equal(B.guaranteeMinWeeks, 4, 'гарантия возврата только у планов от 4 недель');
  // Живой режим включён владельцем 01.12.2026. Раз он включён, у каждой валюты и плана должен стоять id цены Paddle.
  if (B.live) for (const cur of Object.keys(B.prices)) for (const p of B.plans) assert.match(String(B.paddle.prices[cur][p.id]), /^pri_[0-9a-z]{26}$/, `id цены ${cur} ${p.id}`);
  assert.equal(new Set(Object.values(B.paddle.prices).flatMap((x) => Object.values(x))).size, Object.keys(B.prices).length * B.plans.length, 'id цен не повторяются');
  assert.match(B.subFn, /^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/brain-test-sub$/);
  assert.ok(B.plans.some((p) => p.id === B.defaultPlan));
  for (const [cur, pr] of Object.entries(B.prices)) {
    let prev = Infinity;
    for (const p of B.plans) { assert.ok(pr[p.id] > 0, `${cur} ${p.id}`); const perWeek = pr[p.id] / p.weeks; if (!B.paywall) assert.ok(perWeek < prev, `${cur} ${p.id} за неделю`); prev = perWeek; } // при закрытом результате продаётся только план 4 недели, лестница цен не показывается
    assert.ok(B.paddle.prices[cur], `paddle ${cur}`);
    for (const p of B.plans) assert.ok(p.id in B.paddle.prices[cur], `paddle ${cur} ${p.id}`);
  }
}
console.log(`brain: ${n} проверок OK`);
