// Три плана подписки (Юрий 1.12): 1 / 4 / 12 недель. Общий модуль экрана цены теста мышления и спорта.
// Всё, что видит покупатель (цена, цена за день, «далее … каждые N недель», дата следующего списания, сравнение),
// считается из CONFIG.plans. Модуль без DOM-зависимостей при расчётах: тот же код проверяют автотесты (tests/plans.test.mjs).
// Правила (задача 1.12): обычную цену не зачёркиваем и не называем старой, процент скидки не показываем, слов free/«бесплатно» нет,
// условия продления — обычным текстом рядом с кнопкой, а не только мелким шрифтом.

const DAY = 86400000;
const round2 = (n) => Math.round(n * 100) / 100;

// Планы в валюте: { id, weeks, days, first, regular, perDay, perWeekFirst, perWeekRegular }
export function plansFor(cfg, cur) {
  return cfg.list.filter((p) => p[cur]).map((p) => ({
    id: p.id, weeks: p.weeks, days: p.days, first: p[cur].first, regular: p[cur].regular,
    perDay: round2(p[cur].first / p.days), perWeekFirst: p[cur].first / p.weeks, perWeekRegular: p[cur].regular / p.weeks,
  }));
}
export const planById = (cfg, cur, id) => plansFor(cfg, cur).find((p) => p.id === id) || null;
export const pickId = (cfg, id) => (cfg.list.some((p) => p.id === id) ? id : cfg.default);
// Строка сравнения под планами: 12 недель одним планом против тех же 12 недель по 4 (первые 4 недели + 2 × обычная цена 4 недель)
export function compare(cfg, cur) {
  const long = plansFor(cfg, cur).at(-1), base = planById(cfg, cur, cfg.compareBase || cfg.default);
  if (!long || !base || long.id === base.id || long.weeks % base.weeks) return null;
  const n = long.weeks / base.weeks;
  return { long, base, total: round2(base.first + (n - 1) * base.regular) };
}
// Дата следующего списания: сегодня + длина первого периода
export const nextChargeAt = (plan, now = Date.now()) => now + plan.days * DAY;

// --- Тексты на всех языках сайтов (mind: en de fr ru; спорт: en de uk) ---
const T = {
  en: {
    cancelApp: 'Cancel anytime: “My subscription” in your plan or the link in your email. No charges after you cancel.',
    remind: (d, weekly) => (weekly ? `We email you ${d} days before the first charge at the regular price. Cancel in 1 click.` : `We email you ${d} days before each renewal. Cancel in 1 click.`),
    choose: 'Choose your plan',
    term: (w) => (w === 1 ? '1 week' : `${w} weeks`),
    every: (w) => (w === 1 ? 'every week' : `every ${w} weeks`),
    firstFor: (w) => (w === 1 ? 'First week' : `First ${w} weeks`),
    perDay: (m) => `${m} / day`,
    then: (m, w) => `then ${m} ${T.en.every(w)}`,
    best: 'Lowest price per day',
    compare: (w, m, wb, total) => `${w} weeks: ${m}. Paying every ${wb} weeks, the same ${w} weeks cost ${total}.`,
    terms: (first, regular, w) => `${T.en.firstFor(w)}: ${first}, then ${regular} ${T.en.every(w)} until you cancel.`,
    next: (first, regular, date) => `Today you pay ${first}. Next charge: ${regular} on ${date}.`,
    cancel: 'Cancel anytime: “Cancel subscription” at the bottom of the page or the link in your email. No charges after you cancel.',
    guarantee: (d) => `${d}-day money-back guarantee on the first payment.`,
  },
  de: {
    cancelApp: 'Jederzeit kündbar: „Verträge hier kündigen“ in Ihrem Plan oder der Link in Ihrer E-Mail. Nach der Kündigung keine weiteren Abbuchungen.',
    remind: (d, weekly) => (weekly ? `Wir erinnern Sie ${d} Tage vor der ersten Abbuchung zum regulären Preis per E-Mail. Kündigung mit 1 Klick.` : `Wir erinnern Sie ${d} Tage vor jeder Verlängerung per E-Mail. Kündigung mit 1 Klick.`),
    choose: 'Wählen Sie Ihren Plan',
    term: (w) => (w === 1 ? '1 Woche' : `${w} Wochen`),
    every: (w) => (w === 1 ? 'jede Woche' : `alle ${w} Wochen`),
    firstFor: (w) => (w === 1 ? 'Erste Woche' : `Erste ${w} Wochen`),
    perDay: (m) => `${m} / Tag`,
    then: (m, w) => `danach ${m} ${T.de.every(w)}`,
    best: 'Niedrigster Preis pro Tag',
    compare: (w, m, wb, total) => `${w} Wochen: ${m}. Bei Zahlung alle ${wb} Wochen kosten dieselben ${w} Wochen ${total}.`,
    terms: (first, regular, w) => `${T.de.firstFor(w)}: ${first}, danach ${regular} ${T.de.every(w)}, bis Sie kündigen.`,
    next: (first, regular, date) => `Heute zahlen Sie ${first}. Nächste Abbuchung: ${regular} am ${date}.`,
    cancel: 'Jederzeit kündbar: „Verträge hier kündigen“ unten auf der Seite oder der Link in Ihrer E-Mail. Nach der Kündigung keine weiteren Abbuchungen.',
    guarantee: (d) => `${d} Tage Geld-zurück-Garantie auf die erste Zahlung.`,
  },
  fr: {
    cancelApp: 'Résiliable à tout moment : « Mon abonnement » dans votre plan ou le lien dans votre e-mail. Aucun prélèvement après la résiliation.',
    remind: (d, weekly) => (weekly ? `Nous vous écrivons ${d} jours avant le premier prélèvement au prix normal. Résiliation en 1 clic.` : `Nous vous écrivons ${d} jours avant chaque renouvellement. Résiliation en 1 clic.`),
    choose: 'Choisissez votre formule',
    term: (w) => (w === 1 ? '1 semaine' : `${w} semaines`),
    every: (w) => (w === 1 ? 'chaque semaine' : `toutes les ${w} semaines`),
    firstFor: (w) => (w === 1 ? 'Première semaine' : `${w} premières semaines`),
    perDay: (m) => `${m} / jour`,
    then: (m, w) => `puis ${m} ${T.fr.every(w)}`,
    best: 'Prix le plus bas par jour',
    compare: (w, m, wb, total) => `${w} semaines : ${m}. En payant toutes les ${wb} semaines, les mêmes ${w} semaines coûtent ${total}.`,
    terms: (first, regular, w) => `${T.fr.firstFor(w)} : ${first}, puis ${regular} ${T.fr.every(w)} jusqu’à la résiliation.`,
    next: (first, regular, date) => `Aujourd’hui, vous payez ${first}. Prochain prélèvement : ${regular} le ${date}.`,
    cancel: 'Résiliable à tout moment : « Résilier votre contrat » en bas de la page ou le lien dans votre e-mail. Aucun prélèvement après la résiliation.',
    guarantee: (d) => `Garantie satisfait ou remboursé de ${d} jours sur le premier paiement.`,
  },
  ru: {
    cancelApp: 'Отменить можно в любой момент: «Моя подписка» в вашем плане или ссылка в письме. После отмены списаний нет.',
    remind: (d, weekly) => (weekly ? `Напомним письмом за ${d} дня до первого списания по обычной цене. Отмена в 1 клик.` : `Напомним письмом за ${d} дня до каждого продления. Отмена в 1 клик.`),
    choose: 'Выберите план',
    term: (w) => (w === 1 ? '1 неделя' : w < 5 ? `${w} недели` : `${w} недель`),
    every: (w) => (w === 1 ? 'каждую неделю' : w < 5 ? `каждые ${w} недели` : `каждые ${w} недель`),
    firstFor: (w) => (w === 1 ? 'Первая неделя' : w < 5 ? `Первые ${w} недели` : `Первые ${w} недель`),
    perDay: (m) => `${m} в день`,
    then: (m, w) => `далее ${m} ${T.ru.every(w)}`,
    best: 'Самая низкая цена за день',
    compare: (w, m, wb, total) => `${w} недель: ${m}. При оплате по ${wb} недели те же ${w} недель стоят ${total}.`,
    terms: (first, regular, w) => `${T.ru.firstFor(w)}: ${first}, далее ${regular} ${T.ru.every(w)}, пока не отмените.`,
    next: (first, regular, date) => `Сегодня: ${first}. Следующее списание: ${regular}, ${date}.`,
    cancel: 'Отменить можно в любой момент: «Отменить подписку» внизу страницы или ссылка в письме. После отмены списаний нет.',
    guarantee: (d) => `Гарантия возврата первого платежа: ${d} дней.`,
  },
  uk: {
    cancelApp: 'Скасувати можна будь-коли: «Моя підписка» у вашому плані або посилання в листі. Після скасування списань немає.',
    remind: (d, weekly) => (weekly ? `Нагадаємо листом за ${d} дні до першого списання за звичайною ціною. Скасування в 1 клік.` : `Нагадаємо листом за ${d} дні до кожного продовження. Скасування в 1 клік.`),
    choose: 'Оберіть план',
    term: (w) => (w === 1 ? '1 тиждень' : w < 5 ? `${w} тижні` : `${w} тижнів`),
    every: (w) => (w === 1 ? 'щотижня' : w < 5 ? `кожні ${w} тижні` : `кожні ${w} тижнів`),
    firstFor: (w) => (w === 1 ? 'Перший тиждень' : w < 5 ? `Перші ${w} тижні` : `Перші ${w} тижнів`),
    perDay: (m) => `${m} на день`,
    then: (m, w) => `далі ${m} ${T.uk.every(w)}`,
    best: 'Найнижча ціна за день',
    compare: (w, m, wb, total) => `${w} тижнів: ${m}. Якщо платити кожні ${wb} тижні, ті самі ${w} тижнів коштують ${total}.`,
    terms: (first, regular, w) => `${T.uk.firstFor(w)}: ${first}, далі ${regular} ${T.uk.every(w)}, доки не скасуєте.`,
    next: (first, regular, date) => `Сьогодні: ${first}. Наступне списання: ${regular}, ${date}.`,
    cancel: 'Скасувати можна будь-коли: «Скасувати підписку» внизу сторінки або посилання в листі. Після скасування списань немає.',
    guarantee: (d) => `Гарантія повернення першого платежу: ${d} днів.`,
  },
};
export const PLAN_TEXTS = T;
const tx = (lang) => T[lang] || T.en;

// Условия выбранного плана у кнопки: [условия продления, сегодня/следующее списание, как отменить]
// product 'sport': отмена в «Моей подписке» внутри плана (у спорт-теста нет ссылки отмены внизу страницы)
export function termsLines(plan, { lang, money, fmtDate, product, now = Date.now() }) {
  const L = tx(lang);
  return [L.terms(money(plan.first), money(plan.regular), plan.weeks), L.next(money(plan.first), money(plan.regular), fmtDate(nextChargeAt(plan, now))), product === 'sport' ? L.cancelApp : L.cancel];
}
// Напоминание о списании для плана (CONFIG.plans.remindDays); недельный — только перед первым списанием по обычной цене
export const remindLine = (cfg, plan, lang) => tx(lang).remind((cfg.remindDays || {})[plan.id] || 3, plan.weeks === 1);
// Строка над кнопкой о гарантии — только когда она есть в условиях продукта
export const guaranteeLine = (cfg, product, lang) => { const d = cfg.guaranteeDays && cfg.guaranteeDays[product]; return d ? tx(lang).guarantee(d) : ''; };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Блок выбора плана + сравнение + (email, галочки, гарантия) + условия выбранного плана сразу над кнопкой (видны вместе без прокрутки) + кнопка. cta(money(first)) — текст кнопки продукта.
// Атрибуты data-plan-* обновляются при смене плана (bindPlans) без перерисовки экрана.
// extra — необязательная карточка не-подписки (разовая покупка теста мышления): { id, title, price, sub, terms: [..], cta }
export function plansHtml(cfg, { lang, cur, selected, money, moneyDay, fmtDate, product, cta, now = Date.now(), extraBeforeBtn = '', extra = null }) {
  const md = moneyDay || money; // цена за день всегда с центами ($1.00, а не $1)
  const L = tx(lang), list = plansFor(cfg, cur), isExtra = !!extra && selected === extra.id;
  const sel = isExtra ? null : planById(cfg, cur, pickId(cfg, selected)) || list[0];
  const best = list.reduce((a, b) => (b.perDay < a.perDay ? b : a), list[0]);
  const cmp = compare(cfg, cur);
  const g = guaranteeLine(cfg, product, lang);
  const selId = isExtra ? extra.id : sel.id;
  const card = (p) => `<label class="plan3${p.id === selId ? ' on' : ''}" data-plan-card="${p.id}"><input type="radio" name="plan3" value="${p.id}"${p.id === selId ? ' checked' : ''}>
    ${p.id === best.id ? `<span class="p3-badge">${esc(L.best)}</span>` : ''}
    <span class="p3-top"><b class="p3-term">${esc(L.term(p.weeks))}</b><span class="p3-price"><b>${esc(money(p.first))}</b><small>${esc(L.perDay(md(p.perDay)))}</small></span></span>
    <span class="p3-then small">${esc(L.then(money(p.regular), p.weeks))}</span></label>`;
  const extraCard = extra ? `<label class="plan3 p3-extra${isExtra ? ' on' : ''}" data-plan-card="${extra.id}"><input type="radio" name="plan3" value="${extra.id}"${isExtra ? ' checked' : ''}>
    <span class="p3-top"><b class="p3-term">${esc(extra.title)}</b><span class="p3-price"><b>${esc(extra.price)}</b></span></span><span class="p3-then small">${esc(extra.sub)}</span></label>` : '';
  const terms = isExtra ? extra.terms : termsLines(sel, { lang, money, fmtDate, product, now });
  return `<div class="plans3" role="radiogroup" aria-label="${esc(L.choose)}" data-el="plans3">${list.map(card).join('')}${extraCard}</div>
    ${cmp ? `<p class="p3-compare small">${esc(L.compare(cmp.long.weeks, money(cmp.long.first), cmp.base.weeks, money(cmp.total)))}</p>` : ''}
    ${extraBeforeBtn}
    ${g ? `<p class="guarantee small">🛡️ ${esc(g)}</p>` : ''}
    <div class="p3-terms" data-el="plan-terms">${termsHtml(terms)}</div>
    <button class="btn" data-act="pay" data-plan="${selId}" data-el="plan-btn">${esc(isExtra ? extra.cta : cta(money(sel.first)))}</button>`;
}
const termsHtml = (lines) => lines.map((x, n) => `<p class="${n === 2 ? 'small' : ''}">${esc(x)}</p>`).join('');
// Смена плана: карточка, условия, кнопка и всё с data-plan-fine меняются сразу. onPick(id) — сохранить выбор и событие plan_pick.
export function bindPlans(root, cfg, opts, onPick) {
  const box = root.querySelector('[data-el=plans3]'); if (!box) return;
  box.addEventListener('change', (e) => {
    const id = e.target && e.target.name === 'plan3' ? e.target.value : null; if (!id) return;
    const ex = opts.extra && id === opts.extra.id ? opts.extra : null;
    const p = ex ? null : planById(cfg, opts.cur, id); if (!p && !ex) return;
    box.querySelectorAll('[data-plan-card]').forEach((c) => c.classList.toggle('on', c.dataset.planCard === id));
    const t = root.querySelector('[data-el=plan-terms]');
    if (t) t.innerHTML = termsHtml(ex ? ex.terms : termsLines(p, opts));
    root.querySelectorAll('[data-el=plan-btn]').forEach((b) => { b.dataset.plan = id; b.textContent = ex ? ex.cta : opts.cta(opts.money(p.first)); });
    if (p) root.querySelectorAll('[data-el=plan-remind]').forEach((r) => { r.textContent = remindLine(cfg, p, opts.lang); });
    onPick(id, p);
  });
}
// Paddle: id цены и скидки первого платежа выбранного плана (null, пока цены не созданы)
export function paddleIds(checkout, cur, id) {
  const x = checkout && checkout.prices && checkout.prices[cur] && checkout.prices[cur].plans && checkout.prices[cur].plans[id];
  return x && x.price ? { price: x.price, discount: x.discount || null } : null;
}
