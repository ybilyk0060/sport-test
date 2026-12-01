// Юридическая страница теста «Возраст мозга»: реквизиты продавца и цены подставляются из js/config.js (одно место правды).
import { CONFIG } from '../config.js?v=e72c57b-mx4idzq1';
const S = CONFIG.seller, B = CONFIG.brain;
const email = B.support || S.email;
const val = { name: S.nameEn, address: S.addressEn, rnokpp: S.rnokpp, email, edr: S.edrRecord.replace(' від ', ', '), refundDays: String(B.refundDays) };
if (CONFIG.paddle) document.querySelectorAll('[data-paddle]').forEach((el) => { el.hidden = false; });
document.querySelectorAll('[data-s]').forEach((el) => {
  const v = val[el.dataset.s];
  el.textContent = v || '—';
  if (el.dataset.s === 'email' && v) { const a = document.createElement('a'); a.href = `mailto:${v}`; a.textContent = v; el.replaceChildren(a); }
});
// Таблица цен: план × валюта (код валюты в первой колонке — у долларов США, Австралии, Новой Зеландии и Канады один знак)
const LANG = document.documentElement.lang || 'en';
const LOC = { USD: 'en-US', GBP: 'en-GB', EUR: 'en-IE', AUD: 'en-AU', NZD: 'en-NZ', CAD: 'en-CA' };
const money = (n, c) => new Intl.NumberFormat(LANG === 'en' ? LOC[c] || 'en-US' : LANG, { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2 }).format(n);
const WEEKS = { en: (n) => (n === 1 ? '1 week' : `${n} weeks`), de: (n) => (n === 1 ? '1 Woche' : `${n} Wochen`), fr: (n) => (n === 1 ? '1 semaine' : `${n} semaines`) }[LANG] || ((n) => `${n}`);
// Валюта читателя идёт первой строкой: евро на немецкой и французской странице
const order = Object.keys(B.prices).sort((x, y) => (LANG !== 'en' ? (y === 'EUR') - (x === 'EUR') : 0));
const t = document.getElementById('prices');
if (t) t.innerHTML = `<tr><th></th>${B.plans.map((p) => `<th>${WEEKS(p.weeks)}</th>`).join('')}</tr>`
  + order.map((c) => `<tr><td><b>${c}</b></td>${B.plans.map((p) => `<td>${money(B.prices[c][p.id], c)}</td>`).join('')}</tr>`).join('');
