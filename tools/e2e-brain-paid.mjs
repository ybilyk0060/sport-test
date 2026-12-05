// Сквозная проверка честной модели «Возраст мозга» (05.12.2026): цена названа на первом экране, разовый платёж без подписки,
// в цену входят ежедневные тренировки на CONFIG.brain.once.trainDays дней. Язык и валюта берутся из браузера, как у настоящего посетителя.
// Подписочный путь проверяет tools/e2e-brain.mjs. Запуск: node tools/e2e-brain-paid.mjs [папка для скриншотов]
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const shots = resolve(process.argv[2] || join(root, 'docs/screens/brain-paid'));
await mkdir(shots, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT_PATH || 'playwright');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' };
const server = http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
    const file = join(root, p);
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(await readFile(file));
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://localhost:${server.address().port}`, base = `${origin}/brain.html`;

const browser = await chromium.launch();
const errors = [];
const check = (cond, msg) => { if (!cond) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const KEY = 'braintest.v1.state', DAY = 86400000;
// Слова, которых на платном тесте быть не должно (правило владельца), и обещания, которых мы не даём
const BANNED = /\bfree\b|kostenlos|gratis|gratuit|бесплатн|\bIQ\b|dementia|demenz|démence|alzheimer/i;
const text = (page, sel = '#app') => page.evaluate((s) => (document.querySelector(s) || document.body).innerText, sel);

const CASES = [
  { lang: 'en', locale: 'en-GB', tz: 'Europe/London', price: '£9.99', noSub: /no subscription/i, fine: /No subscription, nothing renews/, days: /30 days/, upfront: /this test is paid/i, end: /You pay at the end, after the test/, asSaid: /As stated at the start/, until: /Training included until/ },
  { lang: 'de', locale: 'de-DE', tz: 'Europe/Berlin', price: '9,99 €', noSub: /kein Abo/i, fine: /Kein Abo, keine Verlängerung/, days: /30 Tage/, upfront: /Dieser Test ist kostenpflichtig/i, end: /Zahlung erst am Ende, nach dem Test/, asSaid: /Wie am Anfang angekündigt/, until: /Training inklusive bis/ },
  { lang: 'fr', locale: 'fr-FR', tz: 'Europe/Paris', price: '9,99 €', noSub: /sans abonnement/i, fine: /Aucun abonnement, rien ne se renouvelle/, days: /30 jours/, upfront: /ce test est payant/i, end: /Paiement à la fin, après le test/, asSaid: /Comme annoncé au départ/, until: /Entraînement inclus jusqu’au/ },
];

for (const c of CASES) {
  const L = c.lang.toUpperCase();
  // Небольшой телефон: цена и кнопка должны быть видны без прокрутки
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: c.tz, locale: c.locale });
  await ctx.route('**/rest/v1/rpc/brain_done_*', (r) => r.fulfill({ json: { today: 12, total: 431 } }));
  const page = await ctx.newPage();
  const pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  const norm = (s) => s.replace(/ /g, ' ');

  // 1. Первый экран: цена до начала теста
  await page.goto(base); await page.waitForSelector('.b-paid'); await page.waitForTimeout(700);
  const land = norm(await text(page));
  check(norm(await page.locator('.b-paid-price').textContent()) === c.price, `${L}: на первом экране цена ${c.price} (язык и валюта из браузера)`);
  check(c.upfront.test(land) && c.end.test(land) && c.noSub.test(land) && c.days.test(land), `${L}: первый экран говорит: тест платный, оплата в конце, без подписки, 30 дней тренировок`);
  check(!BANNED.test(land), `${L}: на первом экране нет слов «бесплатно», IQ и медицинских обещаний`);
  const box = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { paid: r('.b-paid').bottom, btn: r('[data-act=start]').bottom, vh: innerHeight }; });
  check(box.paid < box.vh && box.btn <= box.vh, `${L}: карточка цены и кнопка «Начать» видны без прокрутки (кнопка до ${Math.round(box.btn)} из ${box.vh})`);
  check((await page.locator('.b-deal, .sticky-pay, [data-el=timer]').count()) === 0, `${L}: на первом экране нет таймеров и «скидок»`);
  await page.screenshot({ path: join(shots, `${c.lang}-1-landing.png`) });
  await page.locator('[data-act=start]').click(); await page.waitForTimeout(500);
  check((await page.locator('.b-paid').count()) === 0 && (await page.locator('#app').innerText()).length > 20, `${L}: кнопка «Начать» открывает тест`);

  // 2. Экран цены после теста (образец результата): та же цена, что была названа вначале
  await page.goto(`${base}?demo=offer`); await page.waitForSelector('#paywall'); await page.waitForTimeout(500);
  const pay = norm(await text(page));
  check(c.asSaid.test(pay) && pay.includes(c.price) && c.days.test(pay), `${L}: экран цены напоминает: «как сказано вначале», ${c.price}, 30 дней тренировок`);
  check(norm(await page.locator('[data-el=paybtn]').textContent()).includes(c.price), `${L}: на кнопке оплаты та же цена ${c.price}`);
  check(c.fine.test(norm(await page.locator('[data-el=fine]').textContent())), `${L}: рядом с кнопкой написано, что это не подписка`);
  check(!BANNED.test(pay) && (await page.locator('.b-deal, .sticky-pay').count()) === 0, `${L}: на экране цены нет запрещённых слов, таймеров и скидок`);
  check(/\?\?/.test(await page.locator('.b-age .num').first().textContent()), `${L}: до оплаты возраст мозга закрыт`);
  await page.screenshot({ path: join(shots, `${c.lang}-2-paywall.png`), fullPage: true });

  // 3. Тестовая оплата → сначала сам результат, в нём карточка включённых тренировок
  await page.locator('[data-el=paybtn]').click(); await page.waitForSelector('[data-act=ok]'); await page.locator('[data-act=ok]').click();
  await page.waitForSelector('[data-act=train]'); await page.waitForTimeout(400);
  check(/^\d+/.test((await page.locator('.b-age .num').first().textContent()).trim()), `${L}: после оплаты возраст мозга открыт`);
  check((await page.locator('.b-train').count()) === 1 && (await page.locator('[data-act=up]').count()) === 0, `${L}: в результате — «тренировки включены», подписку не предлагаем`);
  check(c.days.test(norm(await text(page, '.b-train'))), `${L}: в карточке тренировок указано 30 дней`);
  await page.screenshot({ path: join(shots, `${c.lang}-3-result.png`), fullPage: true });

  // 4. Тренировки: кабинет открыт, управления подпиской нет
  await page.locator('[data-act=train]').click(); await page.waitForSelector('.b-head'); await page.waitForTimeout(400);
  const home = norm(await text(page));
  check(c.until.test(home), `${L}: в кабинете написано, до какой даты включены тренировки`);
  check((await page.locator('[data-act=manage]').count()) === 0 && (await page.locator('[data-act=full]').count()) === 1, `${L}: вместо «управлять подпиской» — ссылка на полный результат`);
  check(!BANNED.test(home), `${L}: в кабинете нет запрещённых слов`);
  await page.screenshot({ path: join(shots, `${c.lang}-4-training.png`) });
  await page.locator('[data-act=full]').click(); await page.waitForSelector('[data-act=train]');
  await page.reload(); await page.waitForSelector('.b-head');
  check(true, `${L}: после перезагрузки открывается кабинет с тренировкой дня`);

  // 5. Прошёл 31 день: тренировки закончились, ничего не списалось, результат остался; подписка — только по желанию
  await page.evaluate(([k, d]) => { const s = JSON.parse(localStorage.getItem(k)); s.sub.startedAt -= 31 * d; localStorage.setItem(k, JSON.stringify(s)); }, [KEY, DAY]);
  await page.reload(); await page.waitForSelector('.b-age'); await page.waitForTimeout(400);
  check((await page.locator('.b-train').count()) === 0 && (await page.locator('.b-head').count()) === 0 && /^\d+/.test((await page.locator('.b-age .num').first().textContent()).trim()), `${L}: на 31-й день тренировки закрыты, результат остаётся открытым`);
  check((await page.locator('[data-act=up]').count()) === 1, `${L}: после 30 дней продолжение — отдельная кнопка подписки, сама она не включается`);
  await page.screenshot({ path: join(shots, `${c.lang}-5-day31.png`), fullPage: true });

  // 6. Через год доступ к результату заканчивается: снова экран цены
  await page.evaluate(([k, d]) => { const s = JSON.parse(localStorage.getItem(k)); s.sub.paidUntil = Date.now() - d; localStorage.setItem(k, JSON.stringify(s)); }, [KEY, DAY]);
  await page.reload(); await page.waitForSelector('#paywall');
  check(true, `${L}: через 12 месяцев результат снова закрыт (как в условиях)`);

  // 7. Условия: разовая покупка описана
  const legal = await (await ctx.request.get(`${origin}/legal-brain-${c.lang}.html`)).text();
  check(/9[.,]99/.test(legal) && /30\s/.test(legal), `${L}: в условиях описана разовая покупка 9,99 и 30 дней тренировок`);
  check(pageErrors.length === 0, `${L}: ошибок на странице нет${pageErrors.length ? ': ' + pageErrors.join(' | ') : ''}`);
  await ctx.close();
}

await browser.close(); server.close();
console.log(errors.length ? `E2E-PAID: ОШИБОК ${errors.length}\n- ${errors.join('\n- ')}` : 'E2E-PAID: ALL OK');
process.exit(errors.length ? 1 : 0);
