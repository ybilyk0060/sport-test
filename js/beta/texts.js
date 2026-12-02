// Тексты тестовой воронки на выбранном языке (js/beta/lang.js). Сами тексты: texts-en.js, texts-de.js, texts-ru.js.
import { LANG } from './lang.js?v=1b51b99-mx5w7c4r';
import * as en from './texts-en.js?v=1b51b99-mx5w7c4r';
import * as de from './texts-de.js?v=1b51b99-mx5w7c4r';
import * as ru from './texts-ru.js?v=1b51b99-mx5w7c4r';

const L = { en, de, ru }[LANG] || en;
export const { QUIZ, SCALE, QUAL, SPORTS, WHY, WORRIES, COVER, TX, DAY1 } = L;
export const ALL = { en, de, ru };
