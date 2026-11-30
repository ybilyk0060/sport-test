// Вход сайта kids-test.com: какую программу запускать.
// Новая воронка (js/beta/app.js, Юрий 29.11 «переноси»): английский и немецкий, новые посетители.
// Прежняя программа (js/app.js): украинская версия (по ссылке), возврат с оплаты, ссылка подписки из письма, перенос ответов,
// оплатившие (отчёт и тренировки) и те, кто уже дошёл до результата в прежней воронке до переноса.
import { LANG } from './i18n/index.js?v=d182b1b-mx34snko';

const q = new URLSearchParams(location.search);
let st = null;
try { st = JSON.parse(localStorage.getItem('sporttest.v1.state') || 'null'); } catch { /* нет доступа */ }
const service = ['sub', 's', 'pay', '_ptxn', 'order', 'orderReference'].some((k) => q.get(k));
const paidOrInReport = !!(st && (st.sub || (st.results && ['calc', 'result', 'report', 'manage'].includes(st.step))));
export const legacy = LANG === 'uk' || service || paidOrInReport || q.get('funnel') === 'v1';
if (legacy) import('./app.js?v=d182b1b-mx34snko'); else import('./beta/app.js?v=d182b1b-mx34snko');
