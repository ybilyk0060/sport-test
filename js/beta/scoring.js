// Предварительный профиль по ОТВЕТАМ анкеты (без камеры): сильные стороны и виды спорта. Чистые функции, без окна.
// Это не измерение, а упорядочивание ответов родителя: в интерфейсе везде стоит пометка «по вашим ответам, не медицинская оценка».

const lvl = (v) => ({ 1: 30, 2: 60, 3: 90 }[v] ?? 55); // «пока трудно / нормально / легко»
const sc = (v) => (v ? (Number(v) - 1) * 25 : 50);     // шкала 1–5 → 0..100
const clamp = (x) => Math.max(5, Math.min(100, Math.round(x)));

// Сильные стороны, 0..100
export function qualities(a) {
  return {
    balance: clamp(lvl(a.balance) + (a.play === 'climb' ? 8 : 0)),
    coordination: clamp(lvl(a.ballskill) + (a.play === 'ball' ? 8 : 0)),
    flex: clamp(lvl(a.flex) + (a.likes === 'music' ? 6 : 0)),
    endurance: clamp(lvl(a.stamina) + (a.energy === 'high' ? 6 : a.energy === 'low' ? -6 : 0)),
    speed: clamp(({ high: 85, mid: 60, low: 35 }[a.energy] ?? 55) + (a.play === 'run' ? 10 : 0)),
    strength: clamp(45 + (a.likes === 'fight' ? 25 : 0) + (a.play === 'climb' ? 20 : 0) + (a.stamina === '3' ? 8 : 0)),
    courage: clamp(sc(a.s_new) * 0.9 + (a.compete === 'avoid' ? -8 : 5)),
    team: clamp(({ lead: 85, few: 60, self: 35 }[a.group] ?? 55) + (a.likes === 'team' ? 12 : 0)),
    focus: clamp(sc(a.s_rules) * 0.7 + (100 - sc(a.s_quit)) * 0.3),
  };
}
// Порядок при равенстве — устойчивый, по списку ниже
const ORDER = ['coordination', 'balance', 'endurance', 'speed', 'flex', 'strength', 'team', 'courage', 'focus'];
export function strengths(a) {
  const q = qualities(a);
  return ORDER.map((k) => [k, q[k]]).sort((x, y) => y[1] - x[1] || ORDER.indexOf(x[0]) - ORDER.indexOf(y[0]));
}

// Виды спорта: сумма весов по ответам; для каждого запоминаем, какие ответы дали вклад (причины для экрана)
export function sports(a) {
  const n = (v) => Number(v) || 2, young = a.age === '3-5';
  const R = {
    team: [['likes_team', a.likes === 'team' ? 3 : 0], ['play_ball', a.play === 'ball' ? 2 : 0], ['ballskill', n(a.ballskill) - 1], ['lead', a.group === 'lead' ? 1.5 : a.group === 'few' ? 0.5 : 0], ['energy_high', a.energy === 'high' ? 1 : 0], ['compete_win', a.compete === 'win' ? 1 : 0]],
    athletics: [['play_run', a.play === 'run' ? 2 : 0], ['stamina', n(a.stamina) - 1], ['energy_high', a.energy === 'high' ? 1.5 : 0], ['likes_solo', a.likes === 'solo' ? 2 : 0], ['compete_win', a.compete === 'win' ? 1 : 0]],
    gymnastics: [['flex', n(a.flex) - 1], ['balance', n(a.balance) - 1], ['play_climb', a.play === 'climb' ? 1 : 0], ['likes_music', a.likes === 'music' ? 1 : 0], ['rules', (Number(a.s_rules) || 3) >= 4 ? 1 : 0], ['young', a.age === '3-5' || a.age === '6-8' ? 1 : 0]],
    dance: [['likes_music', a.likes === 'music' ? 3 : 0], ['flex', (n(a.flex) - 1) * 0.8], ['compete_fun', a.compete === 'fun' ? 1 : 0], ['few', a.group === 'few' ? 0.5 : 0], ['young', young ? 0.5 : 0]],
    martial: [['likes_fight', a.likes === 'fight' ? 3 : 0], ['energy_high', a.energy === 'high' ? 1 : 0], ['goal_discipline', a.goal === 'discipline' ? 1.5 : 0], ['goal_confidence', a.goal === 'confidence' ? 1.5 : 0], ['compete_win', a.compete === 'win' ? 0.5 : 0]],
    swimming: [['likes_water', a.likes === 'water' ? 3 : 0], ['goal_health', a.goal === 'health' ? 2 : 0], ['compete_avoid', a.compete === 'avoid' ? 1 : 0], ['self', a.group === 'self' ? 1 : 0], ['stamina', (n(a.stamina) - 1) * 0.5], ['young', young ? 0.5 : 0]],
    climbing: [['play_climb', a.play === 'climb' ? 3 : 0], ['balance', (n(a.balance) - 1) * 0.8], ['brave', (Number(a.s_new) || 3) >= 4 ? 1.5 : 0], ['likes_solo', a.likes === 'solo' ? 1 : 0], ['self', a.group === 'self' ? 0.5 : 0]],
    racket: [['likes_solo', a.likes === 'solo' ? 1.5 : 0], ['ballskill', n(a.ballskill) - 1], ['few', a.group === 'few' ? 1 : 0], ['rules', (Number(a.s_rules) || 3) >= 4 ? 0.5 : 0], ['compete_win', a.compete === 'win' ? 0.5 : 0]],
  };
  // Малышам 3–5 лет единоборства, ракетки и скалолазание предлагаем реже: секций для этого возраста мало
  const damp = young ? { martial: 0.6, racket: 0.5, climbing: 0.7 } : {};
  const KEYS = ['team', 'gymnastics', 'swimming', 'athletics', 'dance', 'martial', 'climbing', 'racket'];
  return KEYS.map((k) => {
    const parts = R[k].filter(([, w]) => w > 0).sort((x, y) => y[1] - x[1]);
    return { sport: k, score: Math.round(parts.reduce((s, [, w]) => s + w, 0) * (damp[k] || 1) * 100) / 100, reasons: parts.slice(0, 3).map(([id]) => id) };
  }).sort((x, y) => y.score - x.score || KEYS.indexOf(x.sport) - KEYS.indexOf(y.sport));
}

export function profile(a) {
  const st = strengths(a), sp = sports(a);
  return { strengths: st, top: st.slice(0, 3), strongest: st[0][0], sports: sp.slice(0, 3) };
}

// --- Уточнение по движениям (тест с камерой) ---
// m — качества из js/scoring.js buildProfile(results, age).qualities: { key: { score 0..1 | null, level 0..3 } }.
// Измеренное качество весит 65%, ответ родителя 35%. Гибкость, смелость, команда и усидчивость камера не мерит: остаются по ответам.
const MEASURED = { balance: ['balance'], speed: ['speed'], coordination: ['coordination'], endurance: ['endurance'], strength: ['legs', 'arms'] };
export function measuredOf(m) {
  const out = {};
  for (const [k, src] of Object.entries(MEASURED)) {
    const v = src.map((x) => m && m[x] && m[x].level > 0 ? m[x].score : null).filter((x) => x != null);
    if (v.length) out[k] = v.reduce((s, x) => s + x, 0) / v.length;
  }
  return out;
}
// Какие измеренные качества поддерживают вид спорта
const SPORT_Q = { team: ['coordination', 'speed'], athletics: ['speed', 'endurance'], gymnastics: ['balance', 'strength'], dance: ['coordination', 'balance'],
  martial: ['speed', 'strength'], swimming: ['endurance', 'strength'], climbing: ['strength', 'balance'], racket: ['coordination', 'speed'] };
export function refine(a, m) {
  const meas = measuredOf(m), base = qualities(a);
  const q = { ...base };
  for (const [k, v] of Object.entries(meas)) q[k] = clamp(base[k] * 0.35 + v * 100 * 0.65);
  const st = ORDER.map((k) => [k, q[k]]).sort((x, y) => y[1] - x[1] || ORDER.indexOf(x[0]) - ORDER.indexOf(y[0]));
  const sp = sports(a).map((s) => {
    let bonus = 0; const why = [];
    for (const k of SPORT_Q[s.sport]) if (meas[k] != null) { bonus += (meas[k] - 0.5) * 3; if (meas[k] >= 0.6) why.push(`move_${k}`); }
    return { sport: s.sport, score: Math.round((s.score + bonus) * 100) / 100, reasons: [...why, ...s.reasons.filter((r) => !why.includes(`move_${r}`))].slice(0, 3) };
  }).sort((x, y) => y.score - x.score);
  return { strengths: st, top: st.slice(0, 3), strongest: st[0][0], sports: sp.slice(0, 3), measured: Object.keys(meas) };
}
