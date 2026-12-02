// Три плана 1/4/12 недель (1.12): сетка цен, условия у кнопки, тексты без «бесплатно», совпадение с Paddle и сервером.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONFIG } from '../js/config.js';
import { plansFor, planById, compare, termsLines, plansHtml, remindLine, PLAN_TEXTS, nextChargeAt, paddleIds } from '../js/plans.js';

const PL = CONFIG.plans;
const CURS = ['USD', 'EUR'];
const LANGS = Object.keys(PLAN_TEXTS);
const LOC = { en: 'en-US', de: 'de-DE', fr: 'fr-FR', ru: 'ru-RU', uk: 'uk-UA' };
const fmt = (lang, cur) => (n) => new Intl.NumberFormat(LOC[lang], { style: 'currency', currency: cur, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
const fmtDate = (lang) => (ms) => new Date(ms).toLocaleDateString(LOC[lang], { day: 'numeric', month: 'long' });
let checks = 0;

// 1. Сетка: чем длиннее план, тем дешевле неделя — и в первом периоде, и по обычной цене; первый период дешевле обычного
assert.deepEqual(PL.list.map((p) => p.id), ['w1', 'w4', 'w12'], 'порядок 1 / 4 / 12 недель');
assert.equal(PL.default, 'w4');
for (const cur of CURS) {
  const l = plansFor(PL, cur);
  assert.equal(l.length, 3, cur);
  for (const p of l) { assert.equal(p.days, p.weeks * 7); assert.ok(p.first < p.regular, `${cur} ${p.id}: первый период дешевле обычного`); checks++; }
  for (let i = 1; i < l.length; i++) {
    // 2.12 Юрий: первая неделя недельного плана — входная цена 2.99 (дешевле недели 4-недельного плана); для остальных правило «длиннее — дешевле» в силе
    if (l[i - 1].id !== 'w1') assert.ok(l[i].perWeekFirst < l[i - 1].perWeekFirst, `${cur}: неделя в первом периоде ${l[i].id} дешевле ${l[i - 1].id}`);
    assert.ok(l[i].perWeekRegular < l[i - 1].perWeekRegular, `${cur}: неделя по обычной цене ${l[i].id} дешевле ${l[i - 1].id}`);
    if (l[i - 1].id !== 'w1') assert.ok(l[i].perDay <= l[i - 1].perDay, `${cur}: цена за день`);
    checks += 3;
  }
}
// Сравнение под планами: 12 недель против трёх периодов по 4 недели
assert.equal(compare(PL, 'USD').total, 92.97);
assert.equal(compare(PL, 'EUR').total, 88.97);
checks += 2;

// 2. Условия у кнопки совпадают с конфигом для каждого плана, валюты и языка; кнопка и условия меняются вместе с планом
const NOW = Date.UTC(2026, 11, 1, 12);
for (const lang of LANGS) for (const cur of CURS) for (const p of plansFor(PL, cur)) {
  const money = fmt(lang, cur);
  const [terms, next, cancel] = termsLines(p, { lang, money, fmtDate: fmtDate(lang), now: NOW });
  assert.ok(terms.includes(money(p.first)) && terms.includes(money(p.regular)), `${lang} ${cur} ${p.id}: условия`);
  assert.ok(next.includes(money(p.first)) && next.includes(money(p.regular)) && next.includes(fmtDate(lang)(nextChargeAt(p, NOW))), `${lang} ${cur} ${p.id}: сегодня / следующее списание и дата`);
  assert.ok(cancel.length > 20, 'как отменить');
  const html = plansHtml(PL, { lang, cur, selected: p.id, money, fmtDate: fmtDate(lang), product: 'mind', cta: (m) => `Pay ${m}`, now: NOW });
  assert.ok(html.includes(`data-plan="${p.id}"`) && html.includes(`Pay ${money(p.first)}`), `${lang} ${cur} ${p.id}: кнопка выбранного плана`);
  assert.equal((html.match(/ checked/g) || []).length, 1, 'выбран ровно один план');
  assert.ok(!/<s[\s>]|line-through|%/.test(html), 'нет зачёркнутых цен и процентов скидки');
  checks += 5;
}
// Гарантия: только у продукта, где она есть в условиях (тест мышления), и не у спорта
assert.ok(plansHtml(PL, { lang: 'en', cur: 'USD', selected: 'w4', money: fmt('en', 'USD'), fmtDate: fmtDate('en'), product: 'mind', cta: String }).includes('guarantee'));
assert.ok(!plansHtml(PL, { lang: 'en', cur: 'USD', selected: 'w4', money: fmt('en', 'USD'), fmtDate: fmtDate('en'), product: 'sport', cta: String }).includes('class="guarantee'));
// Напоминание: недельный за 2 дня до первого списания по обычной цене, остальные за 3 дня
assert.match(remindLine(PL, planById(PL, 'USD', 'w1'), 'en'), /2 days before the first charge/);
assert.match(remindLine(PL, planById(PL, 'USD', 'w12'), 'en'), /3 days before each renewal/);
checks += 4;

// 3. Ни одного free / «бесплатно» в текстах планов
const BAD = /\bfree\b|бесплат|безкоштов|kostenlos|gratis|gratuit/i;
for (const lang of LANGS) for (const cur of CURS) for (const p of plansFor(PL, cur)) {
  const money = fmt(lang, cur);
  const all = [plansHtml(PL, { lang, cur, selected: p.id, money, fmtDate: fmtDate(lang), product: 'mind', cta: String, now: NOW }), remindLine(PL, p, lang)].join(' ');
  assert.ok(!BAD.test(all), `${lang} ${cur} ${p.id}: «бесплатно» в тексте`);
  checks++;
}

// 4. Paddle: у каждого плана своя цена и скидка первого платежа; сервер знает те же цены, сроки и обычные суммы
const hook = readFileSync(new URL('../supabase/functions/sport-test-paddle/index.ts', import.meta.url), 'utf8');
const sub = readFileSync(new URL('../supabase/functions/sport-test-sub/index.ts', import.meta.url), 'utf8');
for (const cur of CURS) for (const p of PL.list) {
  const ids = paddleIds(CONFIG.paddleCheckout, cur, p.id);
  assert.ok(ids && /^pri_/.test(ids.price) && /^dsc_/.test(ids.discount), `${cur} ${p.id}: id Paddle`);
  assert.ok(new RegExp(`${ids.price}: \\{ plan: "${p.id}", days: ${p.days} \\}`).test(hook), `${cur} ${p.id}: вебхук знает цену`);
  assert.ok(new RegExp(`${p.id}: \\{ days: ${p.days}, remind: ${PL.remindDays[p.id]}, USD: ${PL.list.find((x) => x.id === p.id).USD.regular}, EUR: ${PL.list.find((x) => x.id === p.id).EUR.regular} \\}`).test(sub), `${p.id}: сервер подписки знает план`);
  checks += 3;
}

console.log(`plans: OK (${checks} checks)`);
