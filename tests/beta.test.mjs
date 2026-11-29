// Тестовая воронка /beta/: предварительный профиль по ответам анкеты и тексты к нему
import assert from 'node:assert/strict';
import { profile, sports } from '../js/beta/scoring.js';
import { QUIZ, QUAL, SPORTS, WHY, DAY1, COVER, WORRIES } from '../js/beta/texts.js';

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
console.log(`beta: ${n} наборов ответов, ALL OK`);
