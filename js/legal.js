// Юридические страницы: подставляют реквизиты продавца и цены из js/config.js, чтобы они были в одном месте.
import { CONFIG } from './config.js?v=d4378c3-mx65og2d';
const U = CONFIG.subscription.prices.USD, E = CONFIG.subscription.prices.EUR;
const S = CONFIG.seller, P = CONFIG.subscription.prices.UAH, D = CONFIG.subscription.periodDays;
const en = document.documentElement.lang !== 'uk';
const val = { name: en ? S.nameEn : S.name, address: en ? S.addressEn : S.address, rnokpp: S.rnokpp, email: S.email, phone: S.phone, edr: en ? S.edrRecord.replace(' від ', ', ') : S.edrRecord,
  first: `${P.first} грн`, regular: `${P.regular} грн`, days: String(D),
  usd: `$${U.first} → $${U.regular}`, eur: `${E.first} € → ${E.regular} €`,
  usdFirst: `$${U.first}`, usdRegular: `$${U.regular}`, eurFirst: `${E.first} €`, eurRegular: `${E.regular} €`,
};
// Абзацы про Paddle (EN/DE) показываются, только когда владелец решит подавать заявку в Paddle
if (CONFIG.paddle) document.querySelectorAll('[data-paddle]').forEach((el) => { el.hidden = false; });
document.querySelectorAll('[data-s]').forEach((el) => {
  const v = val[el.dataset.s];
  el.textContent = v || (en ? '—' : 'уточнюється');
  if (el.dataset.s === 'email' && v) { const a = document.createElement('a'); a.href = `mailto:${v}`; a.textContent = v; el.replaceChildren(a); }
});

// Три плана 1/4/12 недель (1.12): таблица цен на юридических страницах строится из CONFIG.plans (USD и EUR), язык — по <html lang>
const PT = {
  en: { term: (w) => (w === 1 ? '1 week' : `${w} weeks`), every: (w) => (w === 1 ? 'every week' : `every ${w} weeks`), h: ['Plan', 'First period', 'Then, until you cancel'] },
  de: { term: (w) => (w === 1 ? '1 Woche' : `${w} Wochen`), every: (w) => (w === 1 ? 'jede Woche' : `alle ${w} Wochen`), h: ['Plan', 'Erster Zeitraum', 'Danach bis zur Kündigung'] },
  fr: { term: (w) => (w === 1 ? '1 semaine' : `${w} semaines`), every: (w) => (w === 1 ? 'chaque semaine' : `toutes les ${w} semaines`), h: ['Formule', 'Première période', 'Ensuite, jusqu’à la résiliation'] },
};
const lang3 = PT[document.documentElement.lang] ? document.documentElement.lang : 'en';
const LOC3 = { en: 'en-US', de: 'de-DE', fr: 'fr-FR' }[lang3];
const m3 = (n, cur) => new Intl.NumberFormat(LOC3, { style: 'currency', currency: cur, minimumFractionDigits: 2 }).format(n);
if (CONFIG.plans) document.querySelectorAll('[data-plans]').forEach((el) => {
  const L = PT[lang3], curs = (el.dataset.plans || 'USD,EUR').split(',');
  const cell = (p, k) => curs.map((c) => m3(p[c][k], c)).join(' · ');
  el.innerHTML = `<table class="plans-table"><thead><tr>${L.h.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${CONFIG.plans.list.map((p) =>
    `<tr><td>${L.term(p.weeks)}</td><td>${cell(p, 'first')}</td><td>${cell(p, 'regular')} ${L.every(p.weeks)}</td></tr>`).join('')}</tbody></table>`;
});
