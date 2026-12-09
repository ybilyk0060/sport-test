// Тексты тестовой воронки на выбранном языке (js/beta/lang.js). Сами тексты: texts-en.js, texts-de.js, texts-uk.js, texts-ru.js.
import { LANG } from './lang.js?v=45b81e9-mxgeod3o';
import * as en from './texts-en.js?v=45b81e9-mxgeod3o';
import * as de from './texts-de.js?v=45b81e9-mxgeod3o';
import * as ru from './texts-ru.js?v=45b81e9-mxgeod3o';
import * as uk from './texts-uk.js?v=45b81e9-mxgeod3o';

const L = { en, de, uk, ru }[LANG] || en;
export const { QUIZ, SCALE, QUAL, SPORTS, WHY, WORRIES, COVER, TX, DAY1 } = L;
export const ALL = { en, de, uk, ru };
