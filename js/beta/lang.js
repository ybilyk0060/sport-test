// Язык новой воронки.
// Основной сайт (kids-test.com, Юрий 29.11 «переноси»): английский и немецкий, выбор как в js/i18n/index.js (?lang, sporttest.lang, язык браузера).
// Тестовая версия (/beta/): ещё русский, свой ключ выбора.
export const LIVE = typeof location === 'undefined' || !/\/beta\//.test(location.pathname);
export const LANGS = LIVE ? ['en', 'de', 'uk'] : ['en', 'de', 'uk', 'ru'];
const KEY = LIVE ? 'sporttest.lang' : 'sporttest.beta.lang';
function pick() {
  let q = null;
  try { q = new URLSearchParams(location.search).get('lang'); } catch { /* без адреса — тесты */ }
  if (q && LANGS.includes(q)) { try { localStorage.setItem(KEY, q); } catch { /* нет */ } return q; }
  try { const s = localStorage.getItem(KEY); if (s && LANGS.includes(s)) return s; } catch { /* нет */ }
  const list = (typeof navigator !== 'undefined' && (navigator.languages || [navigator.language])) || [];
  for (const l of list) {
    const c = String(l || '').slice(0, 2).toLowerCase();
    if (c === 'de') return 'de';
    if (c === 'uk') return 'uk'; // украинский по языку телефона (Юрий 9.12); русский телефон на основном сайте — английский
    if (c === 'ru' && LANGS.includes('ru')) return 'ru';
    if (c === 'en') return 'en';
  }
  return 'en';
}
export const LANG = pick();
// Язык упражнений с камерой (js/stage.js): русской озвучки нет — для русского берём украинскую
export const STAGE_LANG = { en: 'en', de: 'de', uk: 'uk', ru: 'uk' }[LANG];
// Валюта: немецкий — евро, остальные (и украинский, Юрий 9.12: Paddle в долларах) — доллары
export const CUR = LANG === 'de' ? 'EUR' : 'USD';
const LOC = { en: 'en-US', de: 'de-DE', uk: 'uk-UA', ru: 'ru-RU' }[LANG];
export const money = (n) => new Intl.NumberFormat(LOC, { style: 'currency', currency: CUR, minimumFractionDigits: 2, ...(LANG === 'uk' ? { currencyDisplay: 'narrowSymbol' } : {}) }).format(n); // uk: «14,99 $», а не «14,99 USD»
export const fmtDate = (ms) => new Date(ms).toLocaleDateString(LOC, { day: 'numeric', month: 'long' });
// В немецком существительные с большой буквы: в середине фразы название не переводим в строчные
export const lc = (s) => (LANG === 'de' ? s : s.toLowerCase());
