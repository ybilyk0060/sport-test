// Первый экран новой воронки: одна разметка для программы (js/beta/app.js) и для вшитого экрана в index.html (tools/build-shell.mjs).
// Без обращений к окну: только строка HTML.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NAMES = { en: 'English', de: 'Deutsch', uk: 'Українська', ru: 'Русский' };
// href — адрес смены языка: на основном сайте «?lang=de», в тестовой версии «beta/?lang=de» (у неё base href="../")
export function funnelLanding({ TX, lang, langs, href = (l) => `?lang=${l}`, video = true }) {
  const media = video
    ? '<video class="hero-video" src="assets/landing/hero-moves.mp4" poster="assets/landing/hero-moves.jpg" autoplay muted loop playsinline preload="auto" aria-hidden="true"></video>'
    : '<img class="hero-video" src="assets/landing/hero-moves.jpg" alt="" aria-hidden="true">';
  return `<div class="langs top">${langs.map((l) => `<a href="${href(l)}" class="${l === lang ? 'on' : ''}">${NAMES[l]}</a>`).join('')}</div><div class="hero hero-vid"><div class="hero-vwrap">${media}<span class="hv-badge">🔒 ${esc(TX.videoBadge)}</span></div>
    <div class="hv-text"><h1>${esc(TX.title)}</h1><p class="must">${esc(TX.must)}</p><p class="promise">${esc(TX.lead)}</p></div></div>
    <button class="btn" data-act="start">${esc(TX.start)}</button>
    <ul class="points">${TX.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul><div class="grow"></div>
    <p class="small muted center land-note">${esc(TX.landNote)}</p>`;
}
