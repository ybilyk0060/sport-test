// Вход сайта kids-test.com: какую программу запускать.
// Новая воронка (js/beta/app.js, Юрий 29.11 «переноси»): английский, немецкий и украинский, новые посетители.
// Украинский с 9.12 (Юрий) тоже в новой воронке.
// Прежняя программа (js/app.js): возврат с оплаты, ссылка подписки из письма, перенос ответов,
// оплатившие (отчёт и тренировки) и те, кто уже дошёл до результата в прежней воронке до переноса.
import { LANG } from './i18n/index.js?v=45b81e9-mxgeod3o';

const q = new URLSearchParams(location.search);
let st = null;
try { st = JSON.parse(localStorage.getItem('sporttest.v1.state') || 'null'); } catch { /* нет доступа */ }
const service = ['sub', 's', 'pay', '_ptxn', 'order', 'orderReference'].some((k) => q.get(k));
const paidOrInReport = !!(st && (st.sub || (st.results && ['calc', 'result', 'report', 'manage'].includes(st.step))));
export const legacy = service || paidOrInReport || q.get('funnel') === 'v1';
if (legacy) import('./app.js?v=45b81e9-mxgeod3o'); else import('./beta/app.js?v=45b81e9-mxgeod3o');
