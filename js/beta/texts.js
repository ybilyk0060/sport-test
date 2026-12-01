// Тексты тестовой воронки на выбранном языке (js/beta/lang.js). Сами тексты: texts-en.js, texts-de.js, texts-ru.js.
import { LANG } from './lang.js?v=c12910b-mx4rbyg2';
import * as en from './texts-en.js?v=c12910b-mx4rbyg2';
import * as de from './texts-de.js?v=c12910b-mx4rbyg2';
import * as ru from './texts-ru.js?v=c12910b-mx4rbyg2';

const L = { en, de, ru }[LANG] || en;
export const { QUIZ, SCALE, QUAL, SPORTS, WHY, WORRIES, COVER, TX, DAY1 } = L;
export const ALL = { en, de, ru };
