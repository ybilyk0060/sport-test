// Картинки тестовой воронки: свои рисунки в стиле сайта (оранжевая фигурка с первого экрана), без внешних сервисов.
// Плитки вопроса «что выберет на площадке», виды спорта, инфо-экраны и сборка плана.
const C = { o: '#ff7a1a', p: '#7a5af5', t: '#19a37a', k: '#e0457b', y: '#ffc400', b: '#4aa3df', soft: '#ffe7d1', cream: '#fff3c9', mint: '#dff5ea', sky: '#e3f1fb', lav: '#ece7ff' };

// Фигурка ребёнка: голова и линии тела. Позы в координатах фигурки (голова по умолчанию в 0,-22)
const POSE = {
  stand: { d: 'M0-15V5M0-10l-9 10M0-10l9 10M0 5l-6 17M0 5l6 17' },
  star: { d: 'M0-15V5M0-10l-13-9M0-10l13-9M0 5l-10 15M0 5l10 15' },
  run: { d: 'M0-15l2 20M1-10l-11 5M1-10l10-7M2 5l-12 11M2 5l10 5l2 11' },
  kick: { d: 'M0-15V5M0-10l-12-5M0-10l11 5M0 5l-5 18M0 5l19-7' },
  arabesque: { d: 'M0-15l-2 18M-1-10l-14-2M-1-10l14-4M-2 3l1 19M-2 3l-18-9' },
  climb: { d: 'M0-15V5M0-10l-7-15M0-10l9-13M0 5l-9 8l3 9M0 5l6 17' },
  dance: { d: 'M0-15l2 20M1-11l-11-11M1-11l13 3M2 5l-3 18M2 5l11 7l-7 8' },
  swing: { d: 'M0-15V3M0-10l-5-13M0-10l5-13M0 3l13 0l1 14' },
  catch: { d: 'M0-15V5M0-10l-11-12M0-10l11-12M0 5l-7 17M0 5l7 17' },
  hand: { h: [0, 20], d: 'M0 13V-7M0 8l-9 12M0 8l9 12M0-7l-11-14M0-7l11-14' },
};
function kid(x, y, s, pose, col = C.o) {
  const P = POSE[pose] || POSE.stand, [hx, hy] = P.h || [0, -22];
  return `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="${hx}" cy="${hy}" r="6.5" fill="${col}"/><path d="${P.d}" stroke="${col}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g>`;
}
const star = (x, y, r = 5, f = C.y) => `<path transform="translate(${x} ${y}) scale(${r / 10})" d="M0-10l3 6.5 7 .8-5.2 4.8 1.4 7-6.2-3.6-6.2 3.6 1.4-7-5.2-4.8 7-.8z" fill="${f}"/>`;
const svg = (vb, body, label = '') => `<svg viewBox="${vb}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'} xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
const ball = (x, y, r) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#fff" stroke="#1e1a3a" stroke-width="2"/><path d="M0-${r * 0.45}l${r * 0.43} ${r * 0.31}-${r * 0.16} ${r * 0.5}h-${r * 0.54}l-${r * 0.16}-${r * 0.5}z" fill="#1e1a3a"/></g>`;

// Плитки «Что он выберет на детской площадке?» (160×110)
const tile = (bg, body) => svg('0 0 160 110', `<rect width="160" height="110" fill="${bg}"/><ellipse cx="80" cy="100" rx="70" ry="8" fill="#fff" opacity=".7"/>${body}`);
export const PLAY = {
  ball: tile(C.mint, `${kid(62, 66, 1.25, 'kick', C.o)}${ball(108, 84, 10)}<path d="M120 70q8-2 14 2M122 78q8 0 12 4" stroke="${C.t}" stroke-width="3" stroke-linecap="round" fill="none"/>${star(28, 22)}${star(136, 26, 4, C.k)}`),
  climb: tile(C.lav, `<g stroke="${C.p}" stroke-width="4" stroke-linecap="round"><path d="M42 100V20M118 100V20M42 26h76"/><path d="M42 46h76M42 66h76M42 86h76" opacity=".55"/></g>${kid(80, 62, 1.2, 'climb', C.o)}${star(140, 18, 4)}`),
  run: tile(C.cream, `${kid(86, 64, 1.3, 'run', C.o)}<path d="M28 44h26M20 56h30M30 68h22" stroke="${C.o}" stroke-width="3.5" stroke-linecap="round" opacity=".45"/>${star(138, 20, 5, C.k)}`),
  calm: tile(C.sky, `<path d="M44 12h72" stroke="${C.b}" stroke-width="5" stroke-linecap="round"/><path d="M64 12l-6 58M96 12l6 58" stroke="#9cc6e6" stroke-width="2.5"/><rect x="54" y="68" width="52" height="7" rx="3.5" fill="${C.b}"/>${kid(80, 70, 1.15, 'swing', C.o)}<path d="M18 100q14-16 30 0" fill="${C.y}" opacity=".8"/><rect x="128" y="84" width="12" height="12" rx="2" fill="${C.k}"/>`),
};

// Виды спорта (карточки, 72×72)
const badge = (bg, body) => svg('0 0 72 72', `<circle cx="36" cy="36" r="36" fill="${bg}"/>${body}`);
export const SPORT_ART = {
  team: badge(C.mint, `<path d="M14 54V26h22v28" stroke="${C.t}" stroke-width="3" fill="none"/><path d="M18 30h14M18 36h14M18 42h14M18 48h14" stroke="${C.t}" stroke-width="1" opacity=".4"/>${ball(48, 48, 9)}`),
  athletics: badge(C.cream, `<path d="M6 54q30-18 60 0M8 62q28-16 56 0" stroke="${C.o}" stroke-width="2" fill="none" opacity=".5"/>${kid(38, 38, 0.95, 'run', C.o)}`),
  gymnastics: badge(C.lav, `<rect x="12" y="52" width="48" height="5" rx="2.5" fill="${C.p}"/>${kid(36, 31, 0.85, 'hand', C.k)}`),
  dance: badge('#ffe6f0', `${kid(32, 42, 0.95, 'dance', C.k)}<path d="M52 18v14a4 4 0 1 1-3-4M52 18l8-3" stroke="${C.p}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`),
  martial: badge(C.cream, `${kid(34, 42, 0.95, 'kick', '#1e1a3a')}<path d="M26 36h18" stroke="${C.o}" stroke-width="3.5" stroke-linecap="round"/>`),
  swimming: badge(C.sky, `<circle cx="30" cy="34" r="6" fill="${C.o}"/><path d="M18 40q10-18 26-6" stroke="${C.o}" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M6 46q7-6 14 0t14 0 14 0 14 0 14 0M6 56q7-6 14 0t14 0 14 0 14 0 14 0" stroke="${C.b}" stroke-width="3" fill="none" stroke-linecap="round"/>`),
  climbing: badge('#f6ecdf', `<path d="M46 6l14 60" stroke="#c9a57a" stroke-width="10" stroke-linecap="round" opacity=".5"/><circle cx="50" cy="18" r="3.5" fill="${C.k}"/><circle cx="56" cy="34" r="3.5" fill="${C.t}"/><circle cx="48" cy="48" r="3.5" fill="${C.p}"/>${kid(34, 42, 0.85, 'climb', C.o)}`),
  racket: badge(C.mint, `<ellipse cx="30" cy="30" rx="13" ry="16" transform="rotate(-30 30 30)" fill="#fff" stroke="${C.t}" stroke-width="3"/><path d="M38 44l12 14" stroke="${C.t}" stroke-width="5" stroke-linecap="round"/><circle cx="52" cy="22" r="6" fill="#d7f04b" stroke="#a7bd1e" stroke-width="1.5"/>`),
};

// Инфо-экран 1: три ребёнка, у каждого своя сильная сторона (240×150)
export const INFO1 = svg('0 0 240 150', `<ellipse cx="120" cy="136" rx="110" ry="10" fill="${C.soft}"/>
  <rect x="22" y="118" width="52" height="5" rx="2.5" fill="${C.p}" opacity=".6"/>${kid(48, 92, 1.2, 'arabesque', C.p)}
  ${kid(120, 94, 1.25, 'run', C.o)}
  ${kid(192, 94, 1.2, 'catch', C.t)}${ball(192, 40, 8)}
  ${star(86, 30, 5)}${star(154, 22, 4, C.k)}`);
// Сборка плана: календарь на 30 дней с галочками (200×130)
export const BUILD = svg('0 0 200 130', `<rect x="30" y="14" width="140" height="108" rx="14" fill="#fff" stroke="${C.soft}" stroke-width="3"/><rect x="30" y="14" width="140" height="24" rx="12" fill="${C.o}"/>
  ${Array.from({ length: 15 }, (_, i) => { const x = 46 + (i % 5) * 26, y = 52 + Math.floor(i / 5) * 22; return i < 4 ? `<circle cx="${x}" cy="${y}" r="8" fill="${C.mint}"/><path d="M${x - 4} ${y}l3 3 5-6" stroke="${C.t}" stroke-width="2.5" fill="none" stroke-linecap="round"/>` : `<circle cx="${x}" cy="${y}" r="8" fill="#f4efe6"/>`; }).join('')}
  ${kid(176, 104, 0.9, 'star', C.o)}`);
// Блок камеры: телефон у стены и ребёнок в полный рост (220×120)
export const CAM = svg('0 0 220 120', `<ellipse cx="110" cy="110" rx="100" ry="8" fill="#d8e6fb"/>
  <rect x="24" y="44" width="34" height="60" rx="7" fill="#1e1a3a"/><rect x="28" y="50" width="26" height="46" rx="3" fill="${C.sky}"/>${kid(41, 82, 0.55, 'star', C.o)}
  <path d="M60 60l58-14M60 88l58 14" stroke="${C.p}" stroke-width="2" stroke-dasharray="4 5" opacity=".5"/>
  ${kid(150, 74, 1.35, 'star', C.o)}${star(196, 24, 5)}${star(116, 18, 4, C.k)}`);
