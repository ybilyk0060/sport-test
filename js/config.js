import { STUDIO } from './engine/specs-studio.js?v=e72c57b-mx4idzq1';
import { GREEN } from './green-boxes.js?v=e72c57b-mx4idzq1';
import { GREEN_STUDIO } from './engine/green-studio.js?v=e72c57b-mx4idzq1';
// ЕДИНЫЕ НАСТРОЙКИ. Всё, что владелец может захотеть поменять без программиста, — здесь.

export const CONFIG = {
  // --- Продавец (оферта, контакты, подвал). null — ещё не подтверждено владельцем: на странице «уточнюється». ---
  seller: {
    name: 'ФОП Білик Юрій Георгійович',
    rnokpp: '3421104013',  // владелец 25.11: показывать
    address: 'Україна, 61123, м. Харків, вул. Валентинівська, 33, кв. 145', // из ЕДР, владелец 25.11: показывать
    email: 'support@kids-test.com', // владелец 25.11; телефон не показываем
    phone: null,
    nameEn: 'Yurii Bilyk, individual entrepreneur (FOP), Ukraine',
    addressEn: '33 Valentynivska St., apt. 145, Kharkiv 61123, Ukraine',
    edrRecord: '24800000000184060 від 22.06.2016',
  },

  // Paddle как Merchant of Record: true — показать абзацы Paddle в Terms/AGB/Privacy (EN/DE). Решение владельца.
  paddle: true,

  // --- Языки ---
  // Владелец 25.11 (второй раз): основной рынок — англоязычные страны и DE/AT. Первый в списке — по умолчанию.
  // Немецкий — по языку браузера, украинский — только по ссылке ?lang=uk (Украина почти не целевая).
  languages: ['en', 'de', 'uk'],
  linkOnlyLanguages: ['uk'],

  // --- Пейвол ---
  // 'teaser' — общий итог и самое сильное качество открыты, остальное размыто. 'hard' — всё закрыто. Проверка: ?paywall=hard
  paywallMode: 'teaser',

  // --- Подписка (одна цена) ---
  // Как у квиза Reself (1 мес $15.19 вместо $38.95, дальше $38.95/мес, −61 %), в гривнах. Владелец 25.11: «цену подобную их».
  // Первый период со скидкой, дальше автопродление по обычной цене. Владелец смотрит цифры до публикации.
  // Цена продления и способ отмены показываются рядом с кнопкой оплаты (не только мелким шрифтом).
  subscription: {
    periodDays: 30,      // длина периода
    // Цены по валюте (валюта — по языку, js/locale.js). first — первый период со скидкой, regular — каждый следующий.
    // UAH: решение владельца 25.11. USD/EUR — ПРЕДЛОЖЕНИЕ (как Reself $15.19 → $38.95), ждёт ОК владельца.
    prices: {
      UAH: { first: 629, regular: 1599 },
      USD: { first: 14.99, regular: 38.99 },
      EUR: { first: 14.99, regular: 36.99 },
    },
    // Честный таймер скидки: один отсчёт на посетителя (хранится на устройстве, обновление страницы и повторный тест его не перезапускают).
    // Когда время вышло, скидки больше нет: первый период стоит regular.
    offerMinutes: 15,
  },

  // --- Оплата ---
  // 'test' — тестовая страница оплаты (pay-test.html), настоящих платежей нет.
  // Подключение провайдера: добавить модуль в js/payment.js и поменять это значение.
  // Paddle Sandbox (тест, без реальных денег): токен клиента и id цен/скидок приходят из Paddle → Developer tools.
  // Боевой режим (env 'production') — только по отдельному слову Юрия.
  // Paddle LIVE (Юрий 25.11: сразу боевой). Токен клиента публичный. Скидка — только на первый платёж.
  paddleCheckout: { env: 'production', token: 'live_96312ccb8ca442ddc89b24e30e0', prices: {
    // wheel: скидки Paddle под цены колеса теста мышления (29.11, только первый платёж; цена 14.99 идёт через discount)
    USD: { price: 'pri_01m89zb9qgxwsrc8ebmstwn8ab', discount: 'dsc_01m89zg4rz4dytqem255h82dwa',
      wheel: { '13.99': 'dsc_01m8ksnn6zgamz40vkw0p3md85', '13.49': 'dsc_01m8ksmef4pzdgzbeefr1gzhq6', '12.99': 'dsc_01m8ksjehenx6yfr6jr2yczy47' },
      // once: разовая покупка теста мышления (30.11, A/B), продукт pro_01m8nxar1zdqzbadbbq46qqy3r, скидки колеса только для неё
      once: { price: 'pri_01m8nxc8vyyrm42sse5n29t0cs', wheel: { '13.99': 'dsc_01m8nxh3yw9y35h0ajas79bwpk', '13.49': 'dsc_01m8nxgmbqvrc1x23r2q722yfe', '12.99': 'dsc_01m8nxfmahz79hca5bqrmw29ha' } } },
    EUR: { price: 'pri_01m89zcd0hrazzzyhcvvx8fkmf', discount: 'dsc_01m89zhfx3dfkpw276h236466h',
      wheel: { '13.99': 'dsc_01m8kss5q46j127x4vva9824cm', '13.49': 'dsc_01m8ksrcfccjrg0banfx9qc304', '12.99': 'dsc_01m8ksqbze0aa0jqmrazcvwvkk' },
      once: { price: 'pri_01m8nxdq3tynf8qg2pz9cgy006', wheel: { '13.99': 'dsc_01m8nxjsncwv913112rbfnzw20', '13.49': 'dsc_01m8nxjh1gcq1wh5vxep4z77e4', '12.99': 'dsc_01m8nxhythbs82d8nbkcfgfq5z' } } },
  } },
  paymentProvider: 'paddle', // 'wayforpay' включать ТОЛЬКО с ключами своего мерчанта: демо test_merch_n1 списывает реальные деньги
  // Функция оплаты (Supabase). Сумма к оплате берётся на сервере (SPORT_TEST_PRICE_UAH), держите price.uah равной ей.
  payFn: 'https://iiafijcmajkitvtktntk.supabase.co/functions/v1/sport-test-pay',

  // --- Аналитика воронки (включается только после согласия на cookie) ---
  // metaPixelId — ID пикселя из Meta Events Manager (владелец даст). posthogKey — ключ проекта PostHog (если решим подключать).
  // PostHog: проект владельца (публичный ключ клиента, его можно держать в коде). События сайта помечены app = 'sport-test'.
  analytics: { metaPixelId: '1607393024387662', tiktokPixelId: 'DC59NKJC77U1013HG400',posthogKey: 'phc_AfhhsP7znm7dZiNtsycEcsq8R6qhMcqjdUaLb9vY72yn', posthogHost: 'https://eu.i.posthog.com' },

  // --- Подписка на сервере (Supabase sport-test-sub), задеплоено 25.11 в отдельный проект по решению владельца. ---
  subServer: true,
  subFn: 'https://hcnlzndlivlojdqmzbgi.supabase.co/functions/v1/sport-test-sub', // отдельный проект Supabase «Kids test» (eu-central-1)

  // --- Хранение данных ---
  // 'device' — на устройстве (localStorage). Сервер не подключён: см. вопросы владельцу.
  storage: 'device',

  // --- Адреса медиа ---
  modelPath: 'vendor/mediapipe/pose_landmarker_lite.task',
  wasmPath: 'vendor/mediapipe/wasm',
  // Видео с пандой — публичные файлы каталога Студії вправ (те же адреса, что отдаёт exercise-catalog).
  mediaBase: 'https://iiafijcmajkitvtktntk.supabase.co/storage/v1/object/public/assets/video/exercise-demo/',

  // --- Наши приложения (полезные ссылки и подарок подписчику) ---
  // live: false — карточка без кнопки этого стора (страница ещё не опубликована: ссылка дала бы 404).
  // Статус 25.11: Kidsney — App Store и Google Play опубликованы; Zoo Google Play — опубликовано; Zoo App Store — на ревью; Chill Move App Store — одобрено, ждёт выпуска владельцем;
  // Chill Move Google Play — на проверке. Как выйдут — поставить live: true.
  apps: {
    kidsney: { ages: [4, 8], ios: { url: 'https://apps.apple.com/app/id6820046006', live: true }, android: { url: 'https://play.google.com/store/apps/details?id=tech.kidsney.hero', live: true } },
    zoo: { ages: [3, 5], ios: { url: 'https://apps.apple.com/app/id6835778169', live: false }, android: { url: 'https://play.google.com/store/apps/details?id=tech.kidsney.zoo', live: true } },
    chillmove: { ages: [6, 15], ios: { url: 'https://apps.apple.com/app/id6835860395', live: false }, android: { url: 'https://play.google.com/store/apps/details?id=com.chillmove.app', live: false } },
  },
  // Доступ подписчика к приложениям (Юрий 26.11): без промокодов, один аккаунт. Человек входит в приложение по email,
  // с которым оплатил, и премиум открыт, пока подписка активна (сервер: supabase/functions/sport-test-access).
  // 'off'  — про приложения ничего не показываем.
  // 'soon' — до релиза: только после оплаты, в отчёте «скоро войдёт в подписку, сообщим на email». На пейволе не обещаем.
  // 'live' — когда вход по email есть в приложениях: строка на пейволе, блок с ссылками и «тренировать в приложении» в отчёте.
  personLock: true, // закрепление за одним человеком (js/personlock.js). Прогон на iPhone 27.11 15:27: 11 упражнений, 0 отброшенных кадров
  numPoses: 1, // 27.11: замер — 2 позы вдвое медленнее (15→30 мс на кадр), счёт не лучше; за «своего» держится personlock и с одной позой
  appAccess: 'soon',
  // Тем, кто закрыл пейвол без оплаты: карточка бесплатного приложения с пробным периодом. Включать после релиза.
  appsExitOffer: false,
  // Упражнение для зоны роста (есть и в программе, и в Kidsney Studio)
  growthExercise: { balance: 'balance_r', speed: 'high_knees', flex: 'good_morning', coordination: 'jumping_jack', endurance: 'high_knees', arms: 'wall_french_press', legs: 'squats', core: 'crunches', symmetry: 'cross_crawl' },

  // --- Набор упражнений по возрасту ---
  // 5 основных вправ студии: зірочка (обличчям) → присідання, біг на місці, нахили (боком) → торкання плечей (обличчям, на підлозі).
  // target — задание (повторы или секунды), capSec — предел времени. Это параметры ЗАДАНИЯ, а не возрастные нормы.
  // engineAge — возраст для калибровки движка студии (≤7 «young», 8–10 «mid», 11+ «standard»).
  // Порядок: лицом к камере → боком → у стены / на полу (ребёнок поворачивается один раз).
  // Тест до оплаты — только оценка (спецификация v3, Юрий 25.11): телефон стоит на месте, всё лицом к камере.
  // timed: true — считаем повторы за capSec секунд (target не ограничивает). norms — пороги «A / B» в js/scoring.js (NORMS).
  // program — упражнения программы после оплаты (прежний состав теста).
  // 26.11 (вечер, 2) Юрий: наклон к носкам заменён приседаниями на время (боком к камере): наклон ненадёжно распознавался с фронтальной камеры
  // 26.11 (вечер) Юрий: касания плеч в упоре лёжа лицом к камере снова в тесте — последним (телефон на пол), кроме 3–5 лет
  // 26.11 Юрий: до оплаты 4 упражнения стоя (касания плеч ушли в программу); вместо прыжков через полоску — бег на месте с высокими коленями 15 с (быстрота ног; код прыжков остаётся)
  ageGroups: {
    '3-5': { engineAge: 4, plan: [
      { key: 'balance_r', target: 10, capSec: 25 },
      { key: 'balance_l', target: 10, capSec: 25 },
      { key: 'high_knees', target: 15, capSec: 15, timed: true },
      { key: 'squats', target: 999, capSec: 15, timed: true },
      { key: 'jumping_jack', target: 999, capSec: 15, timed: true },
      { key: 'shoulder_taps', target: 999, capSec: 15, timed: true }, // Юрий 27.11: малышам тоже, 15 с
    ], program: [
      { key: 'jumping_jack', target: 5, capSec: 20 },
      { key: 'arm_circles', target: 5, capSec: 20 },
      { key: 'squats', target: 4, capSec: 25 },
      { key: 'high_knees', target: 6, capSec: 20 },
    ] },
    '6-8': { engineAge: 7, plan: [
      { key: 'balance_r', target: 15, capSec: 30 },
      { key: 'balance_l', target: 15, capSec: 30 },
      { key: 'high_knees', target: 15, capSec: 20, timed: true },
      { key: 'squats', target: 999, capSec: 20, timed: true },
      { key: 'jumping_jack', target: 999, capSec: 20, timed: true },
      { key: 'shoulder_taps', target: 999, capSec: 20, timed: true },
    ], program: [
      { key: 'jumping_jack', target: 8, capSec: 25 },
      { key: 'arm_circles', target: 6, capSec: 25 },
      { key: 'squats', target: 6, capSec: 25 },
      { key: 'high_knees', target: 8, capSec: 25 },
      { key: 'good_morning', target: 5, capSec: 25 },
      { key: 'quadruped_arm_circles', target: 5, capSec: 25 },
    ] },
    '9-11': { engineAge: 10, plan: [
      { key: 'balance_r', target: 15, capSec: 30 },
      { key: 'balance_l', target: 15, capSec: 30 },
      { key: 'high_knees', target: 15, capSec: 20, timed: true },
      { key: 'squats', target: 999, capSec: 20, timed: true },
      { key: 'jumping_jack', target: 999, capSec: 20, timed: true },
      { key: 'shoulder_taps', target: 999, capSec: 20, timed: true },
    ], program: [
      { key: 'jumping_jack', target: 10, capSec: 25 },
      { key: 'arm_circles', target: 8, capSec: 25 },
      { key: 'squats', target: 8, capSec: 30 },
      { key: 'high_knees', target: 10, capSec: 25 },
      { key: 'good_morning', target: 6, capSec: 25 },
      { key: 'wall_french_press', target: 8, capSec: 30 },
    ] },
    '12-15': { engineAge: 13, plan: [
      { key: 'balance_r', target: 15, capSec: 30 },
      { key: 'balance_l', target: 15, capSec: 30 },
      { key: 'high_knees', target: 15, capSec: 20, timed: true },
      { key: 'squats', target: 999, capSec: 20, timed: true },
      { key: 'jumping_jack', target: 999, capSec: 20, timed: true },
      { key: 'shoulder_taps', target: 999, capSec: 20, timed: true },
    ], program: [
      { key: 'jumping_jack', target: 15, capSec: 30 },
      { key: 'arm_circles', target: 10, capSec: 25 },
      { key: 'squats', target: 12, capSec: 30 },
      { key: 'high_knees', target: 15, capSec: 30 },
      { key: 'good_morning', target: 8, capSec: 30 },
      { key: 'pushups', target: 8, capSec: 30 },
    ] },
  },
  defaultAge: '6-8',

  // Медиа, спека и голос упражнений (из каталога студии; голос — Achird, js/voice-map.js)
  // spec — ключ в js/engine/specs.js; intro — клип-инструкция; coach — префикс клипов похвалы (каждый 5-й повтор).
  // maxEngineAge — потолок калибровки: у «нахилів» студии пороги взрослого эталона (для 8+ нужен наклон ниже горизонтали),
  //   поэтому до решения владельца считаем всем по детским порогам (наклон до горизонтали).
  // gBox — где панда в кадре ролика [x0, y0, x1, y1] (посчитано по всем кадрам): панда вписывается в экран одинаково крупно
  // gVideo — панда на зелёном фоне поверх живой камеры (Юрий 26.11, выбраны лучшие попытки); vVideo — запасной вертикальный ролик
  // vVideo — вертикальная панда 9:16 на весь экран во время показа (снято 26.11, выбраны лучшие попытки; bend-v1 отбракован: логотип на футболке)
  exercises: {
    jumping_jack: { gVideo: 'assets/video/jumping_jack-g2.mp4', gBox: [0.022, 0.225, 1.0, 0.85], vVideo: 'assets/video/jumping_jack-v1.mp4', vPoster: 'assets/video/jumping_jack-v1.jpg', spec: 'jumping_jack', facing: 'front', goal: 'reps', video: 'eotd/jumping_jack-v2-d26a07ed.mp4', poster: 'eotd/jumping_jack-v2-d26a07ed.jpg', intro: 'howto_jumping_jack', coach: 'jumping_jack_coach_' },
    squats: { gVideo: 'assets/video/squats-g1.mp4', gBox: [0.044, 0.125, 0.8, 0.869], spec: 'squats', facing: 'side', goal: 'reps', video: 'studio/squats-v3-15c52172.mp4', poster: 'studio/squats-v3-6adec835.jpg', intro: 'howto_squats' },
    high_knees: { gVideo: 'assets/video/high_knees-g2.mp4', gBox: [0.222, 0.119, 0.778, 0.894], vVideo: 'assets/video/high_knees-v1.mp4', vPoster: 'assets/video/high_knees-v1.jpg', spec: 'high_knees', facing: 'side', goal: 'seconds', maxEngineAge: 7, video: 'studio/high_knees-v1-79235890.mp4', poster: 'studio/high_knees-v1-05fc6289.jpg', intro: 'howto_high_knees' },
    good_morning: { spec: 'good_morning', facing: 'side', goal: 'reps', video: 'eotd/good_morning-v1-91b13db9.mp4', poster: 'eotd/good_morning-v1-91b13db9.jpg', intro: 'good_morning_full_howto', introFallback: 'good_morning_howto', coach: 'good_morning_coach_', maxEngineAge: 7 },
    arm_circles: { spec: 'arm_circles', facing: 'front', goal: 'reps', video: 'eotd/arm_circles-v2-197d83dd.mp4', poster: 'eotd/arm_circles-v2-197d83dd.jpg', intro: 'howto_arm_circles', coach: 'arm_circles_coach_' },
    quadruped_arm_circles: { spec: 'quadruped_arm_circles', facing: 'side', floor: 'side', goal: 'reps', video: 'eotd/quadruped_arm_circles-v1-46cfeb76.mp4', poster: 'eotd/quadruped_arm_circles-v1-46cfeb76.jpg', intro: 'quadruped_arm_circles_howto', coach: 'quadruped_arm_circles_coach_' },
    wall_french_press: { spec: 'wall_french_press', facing: 'side', wall: true, goal: 'reps', video: 'eotd/wall_french_press-v1-31517c7c.mp4', poster: 'eotd/wall_french_press-v1-31517c7c.jpg', intro: 'wall_french_press_howto', coach: 'wall_french_press_coach_' },
    // Віджимання: считаются и боком (спека студии pushups@4), и лицом (своя pushups_front) — берётся больший счёт
    pushups: { spec: 'pushups', altSpec: 'pushups_front', facing: 'any', floor: 'any', goal: 'reps', video: 'studio/pushups-v4-d83d1e9c.mp4', poster: 'studio/pushups-v4-e414f5bc.jpg', intro: 'howto_pushups' },
    // Баланс на одной ноге: своя логика сайта (js/balance.js), без видео панды — рисунок. В тест войдёт после утверждения протокола и норм.
    balance_r: { gVideo: 'assets/video/balance-g1.mp4', gBox: [0.156, 0.15, 0.867, 0.85], vVideo: 'assets/video/balance-v1.mp4', vPoster: 'assets/video/balance-v1.jpg', custom: 'balance', leg: 'right', facing: 'front', goal: 'seconds', demo: 'balance', localVideo: 'assets/video/balance-2.mp4', localPoster: 'assets/video/balance-2.jpg', intro: 'balance_howto' },
    balance_l: { gVideo: 'assets/video/balance-g1.mp4', gBox: [0.156, 0.15, 0.867, 0.85], vVideo: 'assets/video/balance-v1.mp4', vPoster: 'assets/video/balance-v1.jpg', custom: 'balance', leg: 'left', facing: 'front', goal: 'seconds', demo: 'balance', localVideo: 'assets/video/balance-2.mp4', localPoster: 'assets/video/balance-2.jpg', intro: 'balance_left' },
    side_jumps_1: { custom: 'sidejump', facing: 'front', goal: 'reps', demo: 'side_jumps', localVideo: 'assets/video/side_jumps-clean.mp4', localPoster: 'assets/video/side_jumps-clean.jpg', intro: 'side_jumps_howto' },
    side_jumps_2: { custom: 'sidejump', facing: 'front', goal: 'reps', demo: 'side_jumps', localVideo: 'assets/video/side_jumps-clean.mp4', localPoster: 'assets/video/side_jumps-clean.jpg', intro: 'side_jumps_again' },
    bend: { gVideo: 'assets/video/bend-g1.mp4', gBox: [0.222, 0.206, 0.778, 0.781], vVideo: 'assets/video/bend-v2.mp4', vPoster: 'assets/video/bend-v2.jpg', custom: 'bend', facing: 'front', goal: 'reps', demo: 'bend', localVideo: 'assets/video/bend-2.mp4', localPoster: 'assets/video/bend-2.jpg', intro: 'bend_howto' },
    // Подъёмы корпуса (спека crunches из Студії): заготовка норматива «за 30 с» — capSec задаётся в плане теста
    crunches: { spec: 'crunches', facing: 'side', floor: 'side', goal: 'reps', video: 'studio/crunches-v3-2ac7586d.mp4', poster: 'studio/crunches-v3-f7f280fe.jpg', intro: 'howto_crunches' },
    // Новые из Студії (25.11, помечены для sport_test): пока в пуле программы подписчика, в тест не входят
    cross_crawl: { spec: 'cross_crawl', facing: 'front', goal: 'reps', video: 'eotd/cross_crawl-v1-fd54560f.mp4', poster: 'eotd/cross_crawl-v1-fd54560f.jpg', intro: 'cross_crawl_howto', coach: 'cross_crawl_coach_' },
    glute_bridge: { spec: 'glute_bridge', facing: 'side', floor: 'side', goal: 'reps', video: 'eotd/glute_bridge-v1-e141df68.mp4', poster: 'eotd/glute_bridge-v1-e141df68.jpg', intro: 'glute_bridge_howto', coach: 'glute_bridge_coach_' },
    side_bend: { spec: 'side_bend', facing: 'front', goal: 'reps', video: 'eotd/side_bend-v1-1b715774.mp4', poster: 'eotd/side_bend-v1-1b715774.jpg', intro: 'side_bend_howto', coach: 'side_bend_coach_' },
    side_leg_raise: { spec: 'side_leg_raise', facing: 'front', goal: 'reps', video: 'eotd/side_leg_raise-v1-430f7a58.mp4', poster: 'eotd/side_leg_raise-v1-430f7a58.jpg', intro: 'side_leg_raise_howto', coach: 'side_leg_raise_coach_' },
    superman_lifts: { spec: 'superman_lifts', facing: 'side', floor: 'side', goal: 'reps', video: 'eotd/superman_lifts-v1-b262f6cf.mp4', poster: 'eotd/superman_lifts-v1-b262f6cf.jpg', intro: 'superman_lifts_howto', coach: 'superman_lifts_coach_' },
    tuck_jump: { spec: 'tuck_jump', facing: 'front', goal: 'reps', video: 'eotd/tuck_jump-v1-f8b42018.mp4', poster: 'eotd/tuck_jump-v1-f8b42018.jpg', intro: 'tuck_jump_howto', coach: 'tuck_jump_coach_' },
    shoulder_taps: { gVideo: 'assets/video/shoulder_taps-g2.mp4', gBox: [0.133, 0.237, 0.889, 0.794], vVideo: 'assets/video/shoulder_taps-v2.mp4', vPoster: 'assets/video/shoulder_taps-v2.jpg', spec: 'shoulder_taps_front', facing: 'front', floor: true, goal: 'reps', video: 'eotd/shoulder_taps-v1-e37b6726.mp4', poster: 'eotd/shoulder_taps-v1-e37b6726.jpg', intro: 'shoulder_taps_front_howto', introFallback: 'name_shoulder_taps', coach: 'shoulder_taps_coach_' },
  },

  // --- Уровни профиля ---
  // Балл качества 0..1 = среднее его показателей (js/scoring.js). Пороги — РАБОЧИЕ, не возрастные нормы.
  levels: { high: 0.75, mid: 0.45 },

  // Запасной путь: длительность записи, сек (подсказка пользователю) и предел разбора
  fallbackClipSec: 15,
  fallbackMaxSec: 40,

  // Сколько длится экран «Рахуємо результат», мс
  calcMs: 4000,
};

// Опубликованные упражнения Студії (js/engine/specs-studio.js) — в программу подписчика (Юрий 26.11). Своя спека сайта важнее.
for (const [k, e] of Object.entries(STUDIO)) {
  if (CONFIG.exercises[k]) continue;
  CONFIG.exercises[k] = { spec: k, studio: true, facing: e.facing, goal: e.goal, video: e.video, poster: e.poster, intro: `${k}_howto`, coach: `${k}_coach_`, ageMin: e.ageMin, ageMax: e.ageMax, difficulty: e.difficulty, stat: e.stat };
}
// Зелёная панда для упражнений программы (tools/green-boxes.mjs), если у упражнения ещё нет выбранного вручную ролика
for (const [k, g] of Object.entries(GREEN)) if (CONFIG.exercises[k] && !CONFIG.exercises[k].gVideo) Object.assign(CONFIG.exercises[k], { gVideo: g.video, gBox: g.box });
// Зелёная панда из каталога Студії (когда появится): только где сайт не выбрал ролик сам
for (const [k, g] of Object.entries(GREEN_STUDIO)) if (CONFIG.exercises[k] && !CONFIG.exercises[k].gVideo) Object.assign(CONFIG.exercises[k], { gVideo: g.video, gBox: g.box || null });

// --- Тест «Возраст мозга» (страница brain.html, свой сайт собирается tools/build-brain-site.mjs) ---
// Подписка с тремя планами. Продление по ТОЙ ЖЕ цене и на тот же срок (без «первый период со скидкой»): так честнее и проще объяснить.
// live: false — режим предпросмотра: оплата на тестовой странице (pay-test.html), сервер подписки и рекламные события покупки не трогаются.
// Чтобы включить настоящие платежи: 1) завести в Paddle продукт и цены (3 плана × валюты) и вписать их id в paddle.prices;
// 2) задеплоить серверные функции с поддержкой product = 'brain'; 3) поставить live: true. Решение — только за Юрием.
CONFIG.brain = {
  live: true, // 01.12.2026, Юрий: «подключай к Paddle и давай пробовать». На localhost всегда предпросмотр.
  product: 'brain',
  plans: [{ id: 'w1', weeks: 1 }, { id: 'w4', weeks: 4 }, { id: 'w12', weeks: 12, best: true }],
  defaultPlan: 'w1', // с 02.12.2026 по умолчанию неделя: низкий вход (решение Юрия), планы на 4 и 12 недель ниже
  // Языки. В предпросмотре доступны все из js/brain/texts.js (en, de, fr и ru для проверки владельцем).
  // В живом режиме открыты только перечисленные в langs: для них есть страница условий (legal-brain-<язык>.html) и письма подписчику.
  // Язык выбирается так: ?lang=… → сохранённый выбор → язык браузера → defaultLang.
  langs: ['en', 'de', 'fr'],
  defaultLang: 'en',
  // Цены по валютам (с налогами). USD — база, остальные округлены под привычные цены страны.
  prices: {
    // 03.12.2026: три плана на экране оплаты, цена за день падает с длиной плана: неделя > 4 недели > 12 недель
    USD: { w1: 11.99, w4: 38.99, w12: 59.99 },
    GBP: { w1: 9.99, w4: 31.99, w12: 49.99 },
    EUR: { w1: 10.99, w4: 36.99, w12: 54.99 },
    AUD: { w1: 17.99, w4: 59.99, w12: 89.99 },
    NZD: { w1: 19.99, w4: 64.99, w12: 99.99 },
    CAD: { w1: 15.99, w4: 52.99, w12: 79.99 },
  },
  // id цен Paddle (продукт pro_01m8rxqtxhns5tx9pqta4twgme «Brain Age Test — training plan», заведены 01.12.2026):
  // повторяющаяся цена на план и валюту, интервал 1 / 4 / 12 недель, налог включён в цену, количество 1.
  // Валюта без id платит в USD; без id USD живой режим не включится.
  paddle: { prices: {
    USD: { w1: 'pri_01m8rxxqdaent36tvwe7kc7wc0', w4: 'pri_01m8rxxwgzy304w8m0b4pabvm0', w12: 'pri_01m8rxt3qba7bfmj094cq5yywm' },
    GBP: { w1: 'pri_01m8rxyq6kbn652ja5z14b2kvk', w4: 'pri_01m8rxywawkxjmmm4v7haa3ceg', w12: 'pri_01m8rxz1dvsvxaj7w3pfps5f11' },
    EUR: { w1: 'pri_01m8rxy1m6n3x6nvnxqv0cjz85', w4: 'pri_01m8rxy6wnqbdfc1jmajvwy87k', w12: 'pri_01m8rxwz4d1my1wqsfpxxjpsdf' },
    AUD: { w1: 'pri_01m8rxz6fds26dmzgpxg66w79g', w4: 'pri_01m8rxzbjqs50dt8ej1y656cv8', w12: 'pri_01m8rxzgn31zzwvxqw20nf10en' },
    NZD: { w1: 'pri_01m8ry00thwgndsvqj9vs68xxm', w4: 'pri_01m8ry05xmntr06e3p62xmr9xe', w12: 'pri_01m8ry0aydq7st73cxk0v9wgff' },
    CAD: { w1: 'pri_01m8ry0g26bk5167z3z6nxzgy4', w4: 'pri_01m8ry0n6vg53kj594nar146cm', w12: 'pri_01m8ry0t73wa88d10nxnge1bbg' },
  } },
  // Своя копия функции подписки (тот же код, что sport-test-sub, из ветки brain-age): выкладки функции детских тестов её не задевают
  subFn: 'https://hcnlzndlivlojdqmzbgi.supabase.co/functions/v1/brain-test-sub',
  // Настоящий счётчик прошедших тест (03.12.2026): Supabase «Kids test», функции brain_done_inc / brain_done_stats. Ключ публичный (publishable)
  // Разовая покупка полного результата (решение Юрия 03.12.2026): главное предложение экрана оплаты, без подписки.
  // Цены — продукт Paddle pro_01m8vy88rr1zn9mtfsk975dn06; вебхук узнаёт их как разовые (ONCE_PRICES) и открывает результат на 365 дней.
  // После покупки — предложение тренировок: план 4 недели со вступительной ценой (скидка paywall.discountIds).
  // 04.12.2026 10:12: Юрий вернул вчерашний экран с подпиской (3 плана, таймер). Разовая покупка выключена (enabled: false), код и цены Paddle оставлены.
  // 05.12.2026, Юрий: проверяем честную модель — цена названа на первом экране и в рекламе («результат стоит 9,99»),
  // разовый платёж без подписки, в цену входят ежедневные тренировки на trainDays дней (доступ к результату — 365 дней).
  // upfront: true — карточка с ценой на первом экране. Цены Paddle (те же id) перед выкладкой поставить 9,99.
  once: { enabled: true, upfront: false, trainDays: 30, prices: { USD: 7.99, GBP: 7.99, EUR: 7.99, AUD: 12.99, CAD: 10.99, NZD: 13.99 },
    ids: { USD: 'pri_01m8vyg2dg3j1qf7cxsj4e33a6', GBP: 'pri_01m8vyg8cxv1j6gndkp96e2f9t', EUR: 'pri_01m8vyh0pbzxt5t9yvf4kjw22n', AUD: 'pri_01m8vyh7808rhm373r13a00rpn', CAD: 'pri_01m8vyhdra2y0vd556dba782g9', NZD: 'pri_01m8vyhtp11259f8v656s55ca9' } },
  counter: { url: 'https://hcnlzndlivlojdqmzbgi.supabase.co/rest/v1/rpc/', key: 'sb_publishable_wrQkgLlvODGr2uVThJBBng_om7Cghh7', min: 50 },
  refundDays: 14,
  // Результат и цена одним экраном (как в «Типе мышления»): после теста сразу число и план с ценой ниже; вопросы о плане — по ссылке на этом экране. false — прежний путь: результат → 3 вопроса → цена
  resultOffer: true,
  // Скидка на первый платёж, пока идёт таймер после первого результата (решение Юрия 02.12.2026: 30% на 15 минут).
  // Таймер настоящий: срок считается от первого результата, хранится на устройстве и не перезапускается при обновлении страницы
  // или повторном тесте; после срока действует обычная цена. Продление всегда по обычной цене.
  // discountId — скидка Paddle (30%, один платёж, только продукт Brain Age Test). null — без скидки и таймера.
  // intro — вход по низкой цене (решение Юрия 02.12.2026): пока идёт таймер, первая неделя стоит intro.prices, дальше обычная цена недели.
  // В Paddle это скидки фиксированной суммой на один платёж, своя на валюту (сверено через PricePreview: итог 2.99/2.49/2.49 во всех странах).
  // Для валют без intro недельный план получает обычные percent.
  deal: { minutes: 10, percent: 30, // 03.12.2026: таймер 10 минут (Юрий)
    discountId: 'dsc_01m8tzb0ddqbn6sx8qs30e8d2m',
    intro: { plan: 'w1', prices: { USD: 2.99, GBP: 2.49, EUR: 2.49 }, discountIds: { USD: 'dsc_01m8vcg9wq24mhkc9hxm4x1c79', GBP: 'dsc_01m8vcjj1nmdfn5q7g4m79gam6', EUR: 'dsc_01m8vckjwbxns6zzwqhpsvh979' } } },
  // Закрытый результат (решение Юрия 02.12.2026, вечер): после теста число скрыто, открывается подпиской на 4 недели.
  // Первые 4 недели по цене prices (скидка Paddle фиксированной суммой на один платёж, своя на валюту), дальше обычная цена w4
  // (19.99 USD / 15.99 GBP / 18.99 EUR) каждые 4 недели, пока не отменят. Условие продления — строкой у кнопки, до оплаты.
  // null — прежний экран: результат открыт, планы 1/4/12 недель и таймер (deal).
  paywall: { plan: 'w4',
    prices: { USD: 14.99, GBP: 11.99, EUR: 13.99, AUD: 22.99, CAD: 19.99, NZD: 24.99 }, // с 03.12: 14.99 → 38.99 (раньше 4.99 → 19.99)
    discountIds: { USD: 'dsc_01m8vyvwv50smdgcz9kj5ev0ds', GBP: 'dsc_01m8vyx1x3pq9pndcs5vjf5dj4', EUR: 'dsc_01m8vyxb6qd7b57sv4s7tyvjr9', AUD: 'dsc_01m8vyxmj0y5nvf6tacdm153tt', CAD: 'dsc_01m8vyxxy2pxg7r9s0ensrta64', NZD: 'dsc_01m8vyyevqssetq4eb84332xq4' },
    // Скидка на первые 12 недель, пока идёт таймер (Юрий 03.12.2026): в день дешевле, чем 4 недели со скидкой. Скидки Paddle фиксированной суммой на один платёж:
    // USD 20, GBP 17, EUR 18, AUD 30, CAD 27, NZD 35 (заведены 03.12.2026, «Brain Age Test w12 XXX»)
    extra: { w12: { prices: { USD: 39.99, GBP: 32.99, EUR: 36.99, AUD: 59.99, CAD: 52.99, NZD: 64.99 },
      discountIds: { USD: 'dsc_01m8xvcdfgj8g7fbxj9gtbraqa', GBP: 'dsc_01m8xvd781s3fxrm8tw6jy7gg4', EUR: 'dsc_01m8xvdd20dqdyk0cqpsa5tr3e', AUD: 'dsc_01m8xvdj677vpdv4ajqkyhapk4', CAD: 'dsc_01m8xve468s79r0jxjj4p239g8', NZD: 'dsc_01m8xve9nqp43qazcc0q8qvgsy' } } } },
  guaranteeMinWeeks: 4, // гарантия возврата первого платежа только у планов на 4 и 12 недель; недельный без неё (Юрий, 01.12.2026)
  // Свой пиксель и ключ аналитики для этого сайта (null — как у остальных тестов)
  support: 'hello@age-mind.com', // email поддержки на своём домене (почта домена пересылается владельцу); null — общий CONFIG.seller.email
};
