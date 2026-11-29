// Тестовая воронка /beta/: предварительный профиль по ответам анкеты и тексты к нему
import assert from 'node:assert/strict';
import { profile, sports, refine, measuredOf } from '../js/beta/scoring.js';
import { buildProfile } from '../js/scoring.js';
import { QUIZ, QUAL, SPORTS, WHY, DAY1, COVER, WORRIES, ALL } from '../js/beta/texts.js';

const qs = QUIZ.filter((q) => q.id);
assert.equal(qs.length, 16, 'вопросов 16');
// Ответы по каждому варианту: профиль всегда собирается, у каждого вида спорта есть название и причины с текстом
let n = 0;
for (const q of qs) for (const v of q.scale ? ['1', '3', '5'] : q.o.map((o) => o[0])) {
  const a = Object.fromEntries(qs.map((x) => [x.id, x.scale ? '3' : x.o[0][0]])); a[q.id] = v;
  const p = profile(a);
  assert.ok(QUAL[p.strongest] && DAY1[p.strongest], 'сильная сторона с текстом и днём 1');
  assert.equal(p.sports.length, 3);
  for (const s of p.sports) { assert.ok(SPORTS[s.sport]); for (const r of s.reasons) assert.ok(WHY[r], 'причина без текста: ' + r); }
  n++;
}
for (const [k] of WORRIES) assert.ok(COVER[k], 'нет текста для беспокойства ' + k);
// Пустые ответы не ломают подбор
assert.equal(sports({}).length, 8);
// Любитель воды попадает на плавание, любитель единоборств — на единоборства

assert.equal(profile({ likes: 'water', age: '6-8' }).sports[0].sport, 'swimming');
assert.equal(profile({ likes: 'fight', age: '9-11' }).sports[0].sport, 'martial');
// Уточнение по движениям: измеренное качество поднимает свои виды спорта, причины с текстом; пустые измерения не ломают
const hi = { balance: { score: 0.9, level: 3 }, legs: { score: 0.85, level: 3 }, arms: { score: 0.8, level: 3 }, speed: { score: 0.2, level: 1 } };
const r1 = refine({ likes: 'team', age: '6-8' }, hi);
assert.equal(r1.strongest, 'balance');
assert.ok(['gymnastics', 'climbing'].includes(r1.sports[0].sport), 'равновесие и сила ведут в гимнастику или скалолазание: ' + r1.sports[0].sport);
for (const s of r1.sports) for (const r of s.reasons) assert.ok(WHY[r], 'причина без текста: ' + r);
assert.deepEqual(Object.keys(measuredOf({})), []);
assert.equal(refine({ age: '6-8' }, {}).sports.length, 3);
// Настоящий профиль действующего теста по результатам упражнений → уточнение собирается
const res = [{ key: 'balance_r', done: 15, target: 15, metrics: { sway: 0.03 } }, { key: 'balance_l', done: 12, target: 15, metrics: { sway: 0.04 } }, { key: 'high_knees', done: 30, target: 15, metrics: { liftsLeft: 15, liftsRight: 15 } },
  { key: 'squats', done: 14, target: 999, timed: true, metrics: { shallow: 1 } }, { key: 'jumping_jack', done: 20, target: 999, metrics: { rhythmCv: 0.2, slowdown: 1.05 } }, { key: 'shoulder_taps', done: 18, target: 999, metrics: { rhythmCv: 0.3, liftsLeft: 9, liftsRight: 9 } }];
const live = buildProfile(res, '6-8');
const r2 = refine({ age: '6-8' }, live.qualities);
assert.ok(r2.measured.length >= 4, 'измерено качеств: ' + r2.measured.join(','));
// Переводы: те же ключи и те же значения ответов, что в русском
const keys = (o) => Object.keys(o).sort().join(',');
for (const [l, X] of Object.entries(ALL)) {
  for (const k of ['QUAL', 'SPORTS', 'WHY', 'COVER', 'DAY1', 'TX']) assert.equal(keys(X[k]), keys(ALL.ru[k]), `${l}.${k}: ключи не совпадают`);
  assert.equal(JSON.stringify(X.QUIZ.map((q) => [q.id, q.info, (q.o || []).map((o) => o[0])])), JSON.stringify(ALL.ru.QUIZ.map((q) => [q.id, q.info, (q.o || []).map((o) => o[0])])), `${l}: анкета не совпадает`);
  assert.equal(keys(X.TX.ex), keys(ALL.ru.TX.ex)); assert.equal(X.TX.weeks('a', 'b').length, 4);
}
console.log(`beta: ${n} наборов ответов, ALL OK`);
