// Сквозной прогон теста «Возраст мозга» в настоящем Chrome (мобильный размер): анкета → 4 задания → результат →
// сбор плана → экран цены → тестовая оплата → кабинет → тренировка дня → отмена подписки. Плюс ?demo=paid&day=9 → повторный тест.
// Запуск: node tools/e2e-brain.mjs [папка для скриншотов]. Нужен playwright (PLAYWRIGHT_PATH — путь к пакету, если он не в проекте).
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const shots = resolve(process.argv[2] || join(root, 'docs/screens/brain'));
await mkdir(shots, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT_PATH || 'playwright');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' };
const server = http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
    const file = join(root, p);
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch { if (!req.url.includes('favicon')) console.log('404', req.url); res.writeHead(404); res.end('not found'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://localhost:${server.address().port}/brain.html`;

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
let step = 0;
const check = (cond, msg) => { if (!cond) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };

async function newPage(tz = 'Europe/London', locale = 'en-GB') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: tz, locale });
  // Счётчик прошедших тест — ответ сервера подставляем (в проверке нет сети)
  await ctx.route('**/rest/v1/rpc/brain_done_*', (r) => r.fulfill({ json: { today: 12, total: 431 } }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push('console: ' + m.text()); console.log('CONSOLE', m.text()); } });
  page.on('requestfailed', (r) => { errors.push('requestfailed: ' + r.url()); });
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith('http://localhost') && !u.includes('/rest/v1/rpc/brain_done_')) { errors.push('external request: ' + u); console.log('EXTERNAL', u); } });
  return { ctx, page };
}
// Каждый снимок заодно проверяет, что страница не шире экрана (горизонтальной прокрутки нет)
const shot = async (page, name, full = false) => { step++; const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (wide > 1) { errors.push(`шире экрана на ${wide}px: ${name}`); console.log('FAIL', `шире экрана на ${wide}px: ${name}`); } await page.screenshot({ path: join(shots, `${String(step).padStart(2, '0')}-${name}.png`), fullPage: full }); };
const act = (page, a) => page.locator(`[data-act=${a}]`).first();
const down = (loc) => loc.dispatchEvent('pointerdown'); // игры слушают pointerdown
const KEY = 'braintest.v1.state';
const dealUntil = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}').dealUntil, KEY);
let expiredState = null; // состояние покупателя с истёкшей скидкой: для проверки, что повторный тест её не возвращает

// --- Боты для заданий ---
async function botGrid(page, failAt = 6) {
  for (;;) {
    const lit = await page.waitForFunction(() => { const t = [...document.querySelectorAll('.tile')]; if (!t.length) return 'gone'; const l = t.map((b, i) => (b.classList.contains('lit') && b.disabled ? i : -1)).filter((i) => i >= 0); return l.length && !t.some((b) => b.classList.contains('hit') || b.classList.contains('miss')) ? l : false; }, null, { timeout: 20000 }).then((h) => h.jsonValue()).catch(() => 'gone');
    if (lit === 'gone') return;
    await page.waitForFunction(() => { const t = document.querySelector('.tile'); return !t || !t.disabled; }, null, { timeout: 20000 });
    if (!(await page.locator('.tile').count())) return;
    if (lit.length >= failAt) { const wrong = [...Array(16).keys()].find((i) => !lit.includes(i)); await down(page.locator('.tile').nth(wrong)); }
    else for (const i of lit) await down(page.locator('.tile').nth(i));
    await page.waitForTimeout(700);
    if (!(await page.locator('.tiles').count())) return;
  }
}
async function botFlanker(page) {
  for (;;) {
    const dir = await page.waitForFunction(() => { if (!document.querySelector('.arrows')) return 'gone'; const b = document.querySelector('.arrows b'), btn = document.querySelector('.gbtn'); return b && btn && !btn.disabled ? (b.textContent === '←' ? 'l' : 'r') : false; }, null, { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => 'gone');
    if (dir === 'gone') return;
    await page.waitForTimeout(120 + Math.random() * 120);
    await down(page.locator(`.gbtn[data-k=${dir}]`)).catch(() => {});
    await page.waitForTimeout(150);
  }
}
async function botReact(page) {
  for (;;) {
    const s = await page.waitForFunction(() => (!document.querySelector('.pad') ? 'gone' : document.querySelector('.pad.go') ? 'go' : false), null, { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => 'gone');
    if (s === 'gone') return;
    await page.waitForTimeout(180 + Math.random() * 80);
    await down(page.locator('.pad')).catch(() => {});
    await page.waitForTimeout(300);
  }
}
// Счёт и остальные игры на время: math решаем, остальные — быстро жмём первый вариант (проверяем, что игра доходит до конца)
async function botMath(page) {
  for (;;) {
    const ans = await page.evaluate(() => { const e = document.querySelector('.g-big'); if (!e || !document.querySelector('.g-three')) return 'gone'; const m = /(\d+) ([+−×]) (\d+)/.exec(e.textContent || ''); if (!m) return null; const a = +m[1], b = +m[3]; return String(m[2] === '+' ? a + b : m[2] === '−' ? a - b : a * b); });
    if (ans === 'gone') return;
    if (ans) await down(page.locator(`.g-three .gbtn[data-k="${ans}"]`)).catch(() => {});
    await page.waitForTimeout(700);
  }
}
async function botAny(page) {
  // Дожидаемся конца игры: пока есть .g, жмём первое доступное
  for (let i = 0; i < 400; i++) {
    if (!(await page.locator('.g').count())) return;
    const pad = page.locator('.pad.go'); if (await pad.count()) { await down(pad).catch(() => {}); await page.waitForTimeout(300); continue; }
    const b = page.locator('.g [data-k]:not([disabled])').first();
    if (await b.count()) await down(b).catch(() => {});
    await page.waitForTimeout(350);
  }
}
const BOT = { grid: botGrid, flanker: botFlanker, react: botReact, math: botMath };
const FULL = ['grid', 'nback', 'flanker', 'odd', 'react', 'bigger', 'math', 'series', 'simon', 'stroop', 'dots', 'truth', 'missing'];
async function runTestTasks(page, prefix, allIntros = false) {
  const list = /retest/.test(prefix) ? ['grid', 'flanker', 'react', 'math'] : FULL; // первый тест — 13 заданий, повторный — 4
  // Номер задания берём из состояния приложения: в быстром режиме бот может закончить игру раньше, чем перестанет нажимать
  for (let n = 0; n < list.length + 3; n++) {
    await page.waitForSelector('.b-intro h1, .calc, .b-age', { timeout: 60000 });
    if (!(await page.locator('.b-intro h1').count())) break;
    const i = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).task || 0, KEY), id = list[i];
    if (i === 0 || allIntros) await shot(page, `${prefix}-task-intro${allIntros ? '-' + id : ''}`);
    await act(page, 'go').click();
    await page.waitForSelector('.g');
    await page.waitForTimeout(id === 'grid' ? 400 : 1500);
    await shot(page, `${prefix}-task-${id}`);
    await (BOT[id] || botAny)(page);
  }
}

// ===== 1. Вся воронка, Великобритания (фунты) =====
{
  const { ctx, page } = await newPage();
  await page.goto(base);
  await page.waitForSelector('.hero h1');
  await shot(page, 'landing', true);
  check((await page.locator('.b-preview').count()) === 0, 'первый экран без плашки предпросмотра');
  await page.waitForSelector('.b-counter:not([hidden])', { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(1200); // счёт от 0 до числа
  check(/^12took the test today431tests completed in total$/.test((await page.locator('.b-counter .nums').first().textContent()).trim()), 'счётчик на первом экране: 12 сегодня, 431 всего');
  await shot(page, 'landing-counter');
  await act(page, 'start').click();
  await page.waitForSelector('[data-el=age]');
  await act(page, 'ok').click(); // пустой возраст → подсказка, остаёмся на шаге
  check((await page.locator('[data-el=age]').count()) === 1, 'пустой возраст не пропускается');
  await page.fill('[data-el=age]', '47');
  await shot(page, 'quiz-age');
  await act(page, 'ok').click();
  for (let q = 0; q < 7; q++) {
    await page.waitForSelector('.opts .opt');
    if (q === 0) await shot(page, 'quiz-question');
    await page.locator('.opts .opt').nth(1).click();
    await page.waitForTimeout(250);
  }
  await page.waitForSelector('.b-intro');
  await shot(page, 'tasks-info');
  await act(page, 'go').click();
  await runTestTasks(page, 'test');
  check((await page.evaluate((k) => Object.keys(JSON.parse(localStorage.getItem(k)).extra || {}).length, KEY)) === 9, 'подробный тест: 9 дополнительных измерений сохранены');
  await page.waitForSelector('.calc');
  await shot(page, 'calc');
  await page.waitForSelector('.b-age', { timeout: 15000 });
  await shot(page, 'result', true);
  check((await page.locator('#paywall').count()) === 1 && /\?\?/.test(await page.locator('.b-age .num').textContent()), 'после теста результат закрыт: вместо числа ??');
  // Разовая покупка (03.12.2026): «результат готов», бесплатный навык, одна цена без подписки, без таймера и планов
  check((await page.locator('.b-ready h1').textContent()) === 'Your result is ready', 'экран оплаты начинается с «Your result is ready»');
  check((await page.locator('.b-free').count()) === 1 && /performs like about age \d+/.test(await page.locator('.b-free b').textContent()), 'бесплатно: сильный навык и его возраст');
  check((await page.locator('.b-stats li').count()) === 4, 'промежуточный результат: 4 измерения');
  check((await page.locator('.b-plan, [data-el=timer], .sticky-pay, .b-bars.locked').count()) === 0, 'нет планов подписки, таймера, плашки снизу и размытого разбора');
  check((await page.locator('.b-paywith i').count()) === 5, 'способы оплаты у кнопки: PayPal, Apple Pay, Google Pay, Visa, Mastercard');
  check(/£3\.99/.test(await page.locator('.b-oprice b').textContent()) && /no subscription/.test(await page.locator('.b-oprice span').textContent()), 'цена £3.99, «разово, без подписки»');
  const ctaL = await page.locator('[data-el=paybtn]').textContent(), fineL = await page.locator('[data-el=fine]').textContent();
  check(/^Unlock my result — £3\.99$/.test(ctaL), `кнопка: ${ctaL}`);
  check(/^One-off payment of £3\.99\. No subscription, nothing renews\./.test(fineL), `у кнопки: ${fineL.slice(0, 100)}`);
  check(/Yurii Bilyk/.test(await page.locator('.b-seller').textContent()), 'продавец указан на экране оплаты');
  check((await page.locator('details.fold').count()) >= 5, 'блок «How we calculate» и вопросы');
  check((await page.locator('.b-preview').count()) === 1, 'на экране цены плашка предпросмотра');
  await page.reload(); await page.waitForSelector('#paywall');
  check(/\?\?/.test(await page.locator('.b-age .num').textContent()), 'после перезагрузки снова закрытый результат');
  await shot(page, 'offer', true);
  await page.locator('[data-el=paybtn]').scrollIntoViewIfNeeded();
  await shot(page, 'offer-price');
  check((await page.locator('#paywall [data-el=email]').count()) === 0, 'на экране оплаты нет поля email: почту спрашивает только Paddle');
  await page.locator('[data-el=paybtn]').click();
  await page.waitForSelector('[data-act=ok]');
  await shot(page, 'test-pay');
  await act(page, 'ok').click();
  // после разовой оплаты: полный результат и предложение тренировок
  await page.waitForSelector('.b-up');
  await shot(page, 'full-result', true);
  check(/^\d+/.test((await page.locator('.b-age .num').textContent()).trim()) && (await page.locator('.b-bars.locked').count()) === 0 && (await page.locator('.b-bars').count()) === 1, 'после разовой оплаты: число возраста и разбор навыков открыты');
  check((await page.locator('.b-streak').count()) === 0, 'разовая покупка не открывает тренировки');
  check(/First 4 weeks £11\.99, then £31\.99 every 4 weeks/.test(await page.locator('.b-up p').first().textContent()), 'предложение тренировок: £11.99 первые 4 недели, затем £31.99');
  await page.reload(); await page.waitForSelector('.b-up');
  check((await page.locator('#paywall').count()) === 0, 'после перезагрузки результат остаётся открытым');
  await page.locator('.b-up [data-act=up]').click();
  await page.waitForSelector('[data-act=ok]');
  await act(page, 'ok').click();
  await page.waitForSelector('.b-streak');
  await shot(page, 'home', true);
  check((await page.locator('.b-bars.locked').count()) === 0 && (await page.locator('.b-bars').count()) === 1, 'после оплаты разбор навыков открыт');
  const planN = await page.locator('.b-card.hot .b-glist li').count();
  check(planN === 3, `тренировка дня из 3 игр при 5 минутах: ${planN}`);
  // тренировка дня: проходим все игры (короткие раунды: ?fast=1 работает только на localhost)
  await page.goto(base + '?fast=1'); await page.waitForSelector('.b-streak');
  await act(page, 'start').click();
  for (let g = 0; g < planN; g++) {
    await page.waitForSelector('.b-intro h1');
    const name = await page.locator('.b-intro h1').textContent();
    if (g === 0) await shot(page, 'daily-intro');
    await act(page, 'go').click();
    await page.waitForSelector('.g');
    await page.waitForTimeout(900);
    await shot(page, `daily-game-${g + 1}`);
    await botAny(page);
    await page.waitForSelector('.b-res', { timeout: 90000 });
    console.log('     игра', name, '→', await page.locator('.b-res .big').textContent());
    if (g === planN - 1) { await shot(page, 'daily-done'); check((await page.locator('.b-res h2').count()) === 1, 'после последней игры «тренировка завершена»'); }
    await act(page, 'next').click();
  }
  await page.waitForSelector('.b-streak');
  check(/1-day streak/.test(await page.locator('.b-streak').textContent()), 'серия: 1 день');
  check((await page.locator('.b-glist .ok').count()) === planN, 'все игры дня отмечены');
  await page.locator('details.fold summary').last().click(); // «All games»: список со своими кнопками
  await shot(page, 'home-done', true);
  // подписка: отмена и возобновление
  await act(page, 'manage').click();
  await page.waitForSelector('.rowline');
  await shot(page, 'manage');
  await act(page, 'cancel').click(); await act(page, 'yes').click();
  await page.waitForSelector('[data-act=resume]');
  check(/Cancelled/.test(await page.locator('.box').textContent()), 'отмена в два нажатия, статус «Cancelled»');
  await shot(page, 'manage-cancelled');
  await act(page, 'back').click();
  await page.waitForSelector('.b-streak');
  check(/No further payments/.test(await page.locator('.screen').textContent()), 'в кабинете: доступ до даты, списаний больше нет');
  // юридическая страница
  await page.goto(base.replace('brain.html', 'legal-brain-en.html'));
  await page.waitForSelector('#prices tr');
  check((await page.locator('#prices tr').count()) === 7, 'таблица цен: 6 валют');
  await shot(page, 'legal', false);
  await ctx.close();
}

// ===== 2. Подписчик на 9-й день: повторный тест и график; валюта США =====
{
  const { ctx, page } = await newPage('America/New_York', 'en-US');
  await page.goto(base + '?demo=offer');
  await page.waitForSelector('#paywall');
  check(/\$4\.99/.test(await page.locator('[data-el=paybtn]').textContent()) && /One-off payment of \$4\.99/.test(await page.locator('[data-el=fine]').textContent()), 'Нью-Йорк → доллары: разово $4.99');
  await page.goto(base + '?demo=paid&day=9&fast=1');
  await page.waitForSelector('.b-streak');
  check((await page.locator('[data-act=retest]').count()) === 1, 'на 9-й день доступен повторный тест');
  await act(page, 'retest').click();
  await runTestTasks(page, 'retest');
  await page.waitForSelector('.b-age', { timeout: 15000 });
  await shot(page, 'retest-result', true);
  await act(page, 'home').click();
  await page.waitForSelector('.b-chart');
  check((await page.locator('.b-chart circle').count()) === 2, 'график: две точки после повторного теста');
  check((await page.locator('[data-act=retest]').count()) === 0, 'повторный тест снова закрыт на неделю');
  await shot(page, 'home-trend', true);
  // отмена без входа
  await page.goto(base + '?cancel=1');
  await page.waitForSelector('[data-el=email]');
  await shot(page, 'cancel-form');
  await ctx.close();
}

// ===== 3. Языковые версии: вся воронка на русском (просмотр владельцем), немецком и французском =====
// Немецкий и французский открываются по языку браузера, русский — по ?lang=ru. У каждого снимка проверяется ширина страницы.
async function langRun(L) {
  const { ctx, page } = await newPage(L.tz, L.locale);
  const h1 = () => page.locator('.hero h1').textContent();
  const p = `${L.lang}-`;
  await page.goto(base + (L.byParam ? `?lang=${L.lang}&fast=1` : '?fast=1'));
  await page.waitForSelector('.hero h1');
  check(L.h1.test(await h1()), `${L.lang}: первый экран${L.byParam ? '' : ' по языку браузера'}`);
  check((await page.locator('.b-langs button').count()) === 4, `${L.lang}: в предпросмотре переключатель из 4 языков`);
  await shot(page, p + 'landing', true);
  await page.locator('.b-langs [data-k=en]').click();
  check(/How old is your brain/.test(await h1()), `${L.lang}: переключатель на английский`);
  await page.locator(`.b-langs [data-k=${L.lang}]`).click();
  check(L.h1.test(await h1()) && L.title.test(await page.title()), `${L.lang}: переключатель обратно, заголовок страницы тоже`);
  check((await page.locator('.legal-links a').first().getAttribute('href')).startsWith(`legal-brain-${L.doc}.html`), `${L.lang}: ссылка на условия ${L.doc}`);
  await page.locator('.b-demo summary').click();
  await shot(page, p + 'landing-demo', true);
  await act(page, 'start').click();
  await page.waitForSelector('[data-el=age]');
  await page.fill('[data-el=age]', '47');
  await shot(page, p + 'quiz-age');
  await act(page, 'ok').click();
  for (let q = 0; q < 7; q++) {
    await page.waitForSelector('.opts .opt');
    await shot(page, `${p}quiz-q${q + 1}`);
    await page.locator('.opts .opt').nth(1).click();
    await page.waitForTimeout(250);
  }
  await page.waitForSelector('.b-intro');
  await shot(page, p + 'tasks-info');
  await act(page, 'go').click();
  await runTestTasks(page, p + 'test', true);
  await page.waitForSelector('.calc');
  await shot(page, p + 'calc');
  await page.waitForSelector('.b-age', { timeout: 15000 });
  await page.waitForSelector('#paywall', { timeout: 15000 });
  await page.waitForTimeout(400);
  await shot(page, p + 'offer', true);
  const cta = await page.locator('[data-el=paybtn]').textContent(), fine = await page.locator('[data-el=fine]').textContent();
  check(L.cta.test(cta), `${L.lang}: кнопка разовой оплаты: ${cta}`);
  check(L.fine.test(fine), `${L.lang}: «разово, без подписки» у кнопки: ${fine.slice(0, 140)}`);
  check(L.price.test(await page.locator('.b-oprice b').textContent()), `${L.lang}: цена крупно`);
  await page.locator('[data-el=paybtn]').scrollIntoViewIfNeeded();
  await shot(page, p + 'offer-price');
  await page.locator('[data-el=paybtn]').click();
  await page.waitForSelector('[data-act=ok]');
  await shot(page, p + 'test-pay');
  await act(page, 'ok').click();
  await page.waitForSelector('.b-up');
  await shot(page, p + 'full-result', true);
  check(L.up.test(await page.locator('.b-up p').first().textContent()), `${L.lang}: предложение тренировок после разовой покупки`);
  await page.locator('.b-up [data-act=up]').click();
  await page.waitForSelector('[data-act=ok]');
  await act(page, 'ok').click();
  await page.waitForSelector('.b-streak');
  await shot(page, p + 'home', true);
  const planN = await page.locator('.b-card.hot .b-glist li').count();
  await act(page, 'start').click();
  for (let g = 0; g < planN; g++) {
    await page.waitForSelector('.b-intro h1');
    if (g < 2) await shot(page, `${p}daily-intro-${g + 1}`);
    await act(page, 'go').click();
    await page.waitForSelector('.g');
    await page.waitForTimeout(900);
    await shot(page, `${p}daily-game-${g + 1}`);
    await botAny(page);
    await page.waitForSelector('.b-res', { timeout: 90000 });
    if (g === 0 || g === planN - 1) await shot(page, `${p}daily-res-${g + 1}`);
    await act(page, 'next').click();
  }
  await page.waitForSelector('.b-streak');
  check(L.streak1.test(await page.locator('.b-streak').textContent()), `${L.lang}: серия 1 день`);
  await page.locator('details.fold summary').last().click();
  await shot(page, p + 'home-done', true);
  await act(page, 'manage').click();
  await page.waitForSelector('.rowline');
  await shot(page, p + 'manage');
  await act(page, 'cancel').click(); await shot(page, p + 'manage-ask'); await act(page, 'yes').click();
  await page.waitForSelector('[data-act=resume]');
  check(L.cancelled.test(await page.locator('.box').textContent()), `${L.lang}: статус после отмены`);
  await shot(page, p + 'manage-cancelled');
  await page.reload(); await page.waitForSelector('.rowline');
  check(L.manage.test(await page.locator('.rtitle').textContent()), `${L.lang}: язык сохраняется после перезагрузки`);
  await page.goto(base + '?demo=paid&day=9');
  await page.waitForSelector('.b-streak');
  await shot(page, p + 'home-day9', true);
  await page.goto(base + '?cancel=1');
  await page.waitForSelector('[data-el=email]');
  await shot(page, p + 'cancel-form');
  if (L.doc === L.lang) {
    await page.goto(base.replace('brain.html', `legal-brain-${L.doc}.html`));
    await page.waitForSelector('#prices tr');
    check((await page.locator('#prices tr').count()) === 7 && L.legalRow.test(await page.locator('#prices tr').nth(1).textContent()), `${L.lang}: таблица цен на странице условий, валюта читателя первой`);
    check((await page.locator('[data-s=name]').first().textContent()).trim().length > 2, `${L.lang}: реквизиты продавца подставлены`);
    await shot(page, p + 'legal', true);
    await page.locator('a.link').first().click();
    await page.waitForSelector('.b-streak, .hero h1');
    check((await page.evaluate(() => document.documentElement.lang)) === L.lang, `${L.lang}: возврат со страницы условий на тот же язык`);
  }
  await ctx.close();
}
await langRun({ lang: 'ru', byParam: true, doc: 'en', tz: 'Europe/Kiev', locale: 'uk-UA', h1: /Сколько лет вашему мозгу/, title: /Возраст мозга/, price: /4,99\s\$/, cta: /^Открыть результат — 4,99\s\$$/, fine: /^Разовый платёж 4,99\s\$\. Без подписки/, up: /Первые 4 недели 14,99\s\$, затем 38,99\s\$ каждые 4 недели/, streak1: /1 день подряд/, cancelled: /Отменена/, manage: /Моя подписка/ });
await langRun({ lang: 'de', doc: 'de', tz: 'Europe/Berlin', locale: 'de-DE', h1: /Wie alt ist Ihr Gehirn/, title: /Gehirnalter-Test/, price: /4,99\s€/, cta: /^Zahlungspflichtig bestellen – 4,99\s€$/, fine: /^Einmalige Zahlung von 4,99\s€\. Kein Abo/, up: /ersten 4 Wochen 13,99\s€, danach 36,99\s€ alle 4 Wochen/, streak1: /1 Tag in Folge/, cancelled: /Gekündigt/, manage: /Mein Abo/, legalRow: /EUR.*10,99\s€/ });
await langRun({ lang: 'fr', doc: 'fr', tz: 'Europe/Paris', locale: 'fr-FR', h1: /Quel âge a votre cerveau/, title: /Test d’âge cérébral/, price: /4,99\s€/, cta: /^Commander avec obligation de paiement – 4,99\s€$/, fine: /^Paiement unique de 4,99\s€\. Aucun abonnement/, up: /4 premières semaines 13,99\s€, puis 36,99\s€ toutes les 4\s?semaines/, streak1: /1 jour de suite/, cancelled: /Résilié/, manage: /Mon abonnement/, legalRow: /EUR.*10,99\s€/ });

await browser.close();
server.close();
console.log(errors.length ? `\n${errors.length} ОШИБОК:\n` + errors.join('\n') : '\nE2E: ALL OK');
process.exit(errors.length ? 1 : 0);
