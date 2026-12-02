// Тексты тестовой воронки на выбранном языке (js/beta/lang.js). Сами тексты: texts-en.js, texts-de.js, texts-ru.js.
import { LANG } from './lang.js?v=d4378c3-mx65og2d';
import * as en from './texts-en.js?v=d4378c3-mx65og2d';
import * as de from './texts-de.js?v=d4378c3-mx65og2d';
import * as ru from './texts-ru.js?v=d4378c3-mx65og2d';

const L = { en, de, ru }[LANG] || en;
export const { QUIZ, SCALE, QUAL, SPORTS, WHY, WORRIES, COVER, TX, DAY1 } = L;
export const ALL = { en, de, ru };
