// Тексты тестовой воронки на выбранном языке (js/beta/lang.js). Сами тексты: texts-en.js, texts-de.js, texts-ru.js.
import { LANG } from './lang.js?v=0845164-mx65sqk2';
import * as en from './texts-en.js?v=0845164-mx65sqk2';
import * as de from './texts-de.js?v=0845164-mx65sqk2';
import * as ru from './texts-ru.js?v=0845164-mx65sqk2';

const L = { en, de, ru }[LANG] || en;
export const { QUIZ, SCALE, QUAL, SPORTS, WHY, WORRIES, COVER, TX, DAY1 } = L;
export const ALL = { en, de, ru };
