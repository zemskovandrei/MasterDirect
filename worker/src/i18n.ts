export type Lang = 'ru' | 'ka' | 'en';

export const LANGS: Array<{ key: Lang; label: string }> = [
  { key: 'ru', label: '🇷🇺 Русский' },
  { key: 'ka', label: '🇬🇪 ქართული' },
  { key: 'en', label: '🇬🇧 English' },
];

export function isLang(value: unknown): value is Lang {
  return value === 'ru' || value === 'ka' || value === 'en';
}

/** Guess from Telegram's language_code; Russian is the site's main language. */
export function guessLang(code?: string | null): Lang {
  const c = (code ?? '').toLowerCase();
  if (c.startsWith('ka')) return 'ka';
  if (c.startsWith('en')) return 'en';
  return 'ru';
}

type Dict = {
  chooseLang: string;
  langSet: string;
  greeting: string;
  btnJob: string;
  btnCalc: string;
  btnMasters: string;
  btnJobs: string;
  btnMaster: string;
  btnNotify: string;
  btnReview: string;
  btnLang: string;
  btnMenu: string;
  btnNext: string;
  btnDone: string;
  btnSkipPhotos: string;
  btnPublish: string;
  btnSkipBudget: string;
  cancelled: string;
  useButtons: string;
  chooseButton: string;
  error: string;

  masterStart: string;
  masterNameShort: string;
  masterPhoneAsk: string;
  phoneInvalid: string;
  masterSpecAsk: string;
  specSelected: (list: string) => string;
  specNeedOne: string;
  chooseCity: string;
  districtAsk: string;
  districtShort: string;
  masterPhotosAsk: (min: number, max: number, maxVideo: number) => string;
  masterMediaStatus: (p: number, maxP: number, v: number, maxV: number) => string;
  photosNeedMin: (n: number) => string;

  jobStart: string;
  jobCategoryAsk: string;
  jobCategoryChosen: (label: string) => string;
  jobDescShort: string;
  jobNameAsk: string;
  jobNameShort: string;
  jobPhoneAsk: string;
  jobBudgetAsk: string;
  jobBudgetInvalid: string;
  jobPhotosAsk: (maxP: number, maxV: number) => string;
  jobMediaStatus: (p: number, maxP: number, v: number, maxV: number) => string;

  reviewStart: string;
  reviewNameShort: string;
  reviewKindAsk: string;
  reviewKindWork: string;
  reviewKindSite: string;
  reviewTextAskSite: string;
  reviewTextAsk: (min: number) => string;
  reviewTextShort: (min: number) => string;

  mediaNotNeeded: string;
  photoAlready: string;
  videoAlready: string;
  maxPhotos: (max: number) => string;
  maxVideos: (max: number) => string;
  photoAccepted: (n: number, max: number) => string;
  videoAccepted: (n: number, max: number, photos: number) => string;
  photoUnreadable: string;

  fName: string;
  fPhone: string;
  fSpecialty: string;
  fCity: string;
  fDistrict: string;
  fPhotos: string;
  fVideos: string;
  fClient: string;
  fCategory: string;
  fDescription: string;
  fBudget: string;
  budgetNone: string;
  fType: string;
  fText: string;
  checkMaster: string;
  checkJob: string;
  checkReview: string;
  reviewModerationNote: string;

  publishingMaster: string;
  publishingJob: string;
  publishFailed: (err: string) => string;
  masterPublished: string;
  jobPublished: string;
  reviewSent: string;
  link: string;

  notifyIntro: string;
  notifySpecsAsk: string;
  notifyCitiesAsk: string;
  notifyAllCities: string;
  notifyOn: (specs: string, cities: string) => string;
  notifyOff: string;
  btnNotifyOff: string;
  btnNotifyChange: string;
  autoSubscribed: string;
  newOrder: string;
  btnOpenJobs: string;

  calcAsk: string;
  calcSizeAsk: string;
  calcSizeInvalid: string;
  calcHeightAsk: string;
  calcHeightInvalid: string;
  calcTileAsk: string;
  calcResult: (title: string, area: string) => string;
  calcDefaults: string;
  btnFullCalc: string;
  btnOrderWork: string;
  btnCalcAgain: string;

  adminNewMaster: string;
  adminNewReview: string;
  myId: (id: number) => string;

  cmdStart: string;
  cmdJob: string;
  cmdCalc: string;
  cmdMaster: string;
  cmdNotify: string;
  cmdReview: string;
  cmdLang: string;
  cmdCancel: string;
};

const ru: Dict = {
  chooseLang: 'Выберите язык / აირჩიეთ ენა / Choose language:',
  langSet: 'Язык: русский',
  greeting:
    'Привет! Я бот MASTERDIRECT — мастера и бригады в Тбилиси и Батуми.\n\n' +
    '📋 Разместите заказ — мастера увидят его на сайте и получат уведомление.\n' +
    '🧮 Посчитайте материалы для ремонта.\n' +
    '👷 Мастерам: анкета в каталог и заказы в Telegram.\n\n' +
    'Регистрация не нужна.',
  btnJob: '📋 Разместить заказ',
  btnCalc: '🧮 Калькулятор материалов',
  btnMasters: '👀 Смотреть мастеров',
  btnJobs: '📌 Смотреть заказы',
  btnMaster: '👷 Я мастер — в каталог',
  btnNotify: '🔔 Получать заказы',
  btnReview: '⭐ Отзыв',
  btnLang: '🌐 Язык',
  btnMenu: '« В меню',
  btnNext: 'Далее →',
  btnDone: '✅ Готово',
  btnSkipPhotos: 'Пропустить фото',
  btnPublish: '📢 Опубликовать',
  btnSkipBudget: 'Пропустить',
  cancelled: 'Ок, отменил. Меню — /start',
  useButtons: 'Используйте кнопки или /start',
  chooseButton: 'Выберите вариант кнопкой ниже.',
  error: 'Что-то пошло не так. Попробуйте ещё раз или нажмите /start',

  masterStart: 'Анкета мастера в каталог MASTERDIRECT.\n\nКак вас зовут? (имя и фамилия)',
  masterNameShort: 'Напишите имя полностью, например: Андрей Земсков',
  masterPhoneAsk: 'Телефон для клиентов (WhatsApp тоже ок), например: +995 5XX XXX XXX',
  phoneInvalid: 'Нужен номер телефона, минимум 8 цифр.',
  masterSpecAsk: 'Выберите виды работ (можно несколько), затем нажмите «Далее»:',
  specSelected: (list) => `Выбрано: ${list || 'ничего'}\nМожно выбрать ещё или «Далее».`,
  specNeedOne: 'Выберите хотя бы одну',
  chooseCity: 'Выберите город:',
  districtAsk: 'Напишите район работы, например: Старый Батуми',
  districtShort: 'Напишите район, например: Ваке',
  masterPhotosAsk: (min, max, maxV) =>
    `Пришлите от ${min} до ${max} фото и до ${maxV} видео ваших работ.\nКогда закончите — нажмите «Готово».`,
  masterMediaStatus: (p, maxP, v, maxV) => `Жду фото или видео. Фото: ${p}/${maxP}, видео: ${v}/${maxV}.`,
  photosNeedMin: (n) => `Нужно минимум ${n} фото`,

  jobStart: 'Размещаем заказ.\n\nВ каком городе?',
  jobCategoryAsk: 'Какой вид работ нужен?',
  jobCategoryChosen: (label) => `Вид работ: ${label}\n\nОпишите, что нужно сделать: объём, сроки, детали.`,
  jobDescShort: 'Опишите подробнее (минимум 10 символов).',
  jobNameAsk: 'Как к вам обращаться?',
  jobNameShort: 'Напишите, как к вам обращаться',
  jobPhoneAsk: 'Ваш телефон для связи, например: +995 5XX XXX XXX',
  jobBudgetAsk: 'Бюджет в лари? Напишите число (например 800) или нажмите «Пропустить».',
  jobBudgetInvalid: 'Напишите сумму числом или нажмите «Пропустить».',
  jobPhotosAsk: (maxP, maxV) => `Можно прислать до ${maxP} фото и до ${maxV} видео объекта (необязательно).`,
  jobMediaStatus: (p, maxP, v, maxV) => `Фото: ${p}/${maxP}, видео: ${v}/${maxV}. Пришлите ещё или нажмите «Готово».`,

  reviewStart: 'Отзыв сначала проверит администратор, потом он появится на сайте.\n\nКак вас зовут?',
  reviewNameShort: 'Напишите ваше имя',
  reviewKindAsk: 'Что хотите оставить?',
  reviewKindWork: '⭐ Отзыв о работе',
  reviewKindSite: '💡 Идея для сайта',
  reviewTextAskSite: 'Напишите идею или что улучшить на сайте:',
  reviewTextAsk: (min) => `Напишите отзыв (минимум ${min} символов):`,
  reviewTextShort: (min) => `Напишите чуть подробнее (минимум ${min} символов).`,

  mediaNotNeeded: 'Сейчас фото и видео не нужны. Меню — /start',
  photoAlready: 'Это фото уже добавлено.',
  videoAlready: 'Это видео уже добавлено.',
  maxPhotos: (max) => `Уже ${max} фото. Нажмите «Готово».`,
  maxVideos: (max) => `Уже ${max} видео. Можно добавить фото или нажать «Готово».`,
  photoAccepted: (n, max) => `Фото ${n}/${max} принято.`,
  videoAccepted: (n, max, p) => `Видео ${n}/${max} принято. Фото: ${p}.`,
  photoUnreadable: 'Не смог прочитать фото, пришлите ещё раз.',

  fName: 'Имя',
  fPhone: 'Телефон',
  fSpecialty: 'Виды работ',
  fCity: 'Город',
  fDistrict: 'Район',
  fPhotos: 'Фото',
  fVideos: 'Видео',
  fClient: 'Заказчик',
  fCategory: 'Вид работ',
  fDescription: 'Описание',
  fBudget: 'Бюджет',
  budgetNone: 'не указан',
  fType: 'Тип',
  fText: 'Текст',
  checkMaster: 'Проверьте анкету перед публикацией:',
  checkJob: 'Проверьте заказ перед публикацией:',
  checkReview: 'Проверьте отзыв перед отправкой:',
  reviewModerationNote: 'После отправки отзыв проверит администратор.',

  publishingMaster: 'Публикую анкету в каталог, подождите…',
  publishingJob: 'Публикую заказ, подождите…',
  publishFailed: (err) => `Не получилось опубликовать: ${err}\nПопробуйте ещё раз или /start`,
  masterPublished: '✅ Готово! Ваша анкета уже в каталоге MASTERDIRECT.',
  jobPublished: '✅ Готово! Заказ на сайте, мастера получат уведомление.',
  reviewSent: 'Спасибо! Отзыв отправлен на проверку, после неё он появится на сайте.',
  link: 'Ссылка',

  notifyIntro: '🔔 Новые заказы будут приходить сюда, в Telegram.',
  notifySpecsAsk: 'Какие заказы присылать? Выберите виды работ (можно несколько) и нажмите «Далее»:',
  notifyCitiesAsk: 'В каких городах?',
  notifyAllCities: 'Все города',
  notifyOn: (specs, cities) => `✅ Подписка включена.\nВиды работ: ${specs}\nГорода: ${cities}\n\nИзменить или отключить — /notify`,
  notifyOff: '🔕 Уведомления о заказах отключены. Включить снова — /notify',
  btnNotifyOff: '🔕 Отключить',
  btnNotifyChange: '✏️ Изменить',
  autoSubscribed: '🔔 Новые заказы по вашим видам работ будут приходить сюда. Отключить — /notify',
  newOrder: '🆕 Новый заказ',
  btnOpenJobs: 'Открыть заказы на сайте',

  calcAsk: '🧮 Что считаем?',
  calcSizeAsk: 'Размер комнаты в метрах: длина и ширина через пробел.\nНапример: 4 3.5',
  calcSizeInvalid: 'Не понял размер. Напишите два числа, например: 4 3.5',
  calcHeightAsk: 'Высота потолка, м? Выберите или напишите число.',
  calcHeightInvalid: 'Напишите высоту числом, например 2.7',
  calcTileAsk: 'Размер плитки, см:',
  calcResult: (title, area) => `🧮 ${title} — ${area}`,
  calcDefaults:
    'Учтён запас на подрезку. Для стен вычтены 1 дверь 0,9×2,05 м и 1 окно 1,5×1,4 м.\n' +
    'Точнее — со своими проёмами, укладкой и фасовкой — в полном калькуляторе на сайте.',
  btnFullCalc: '🧮 Полный калькулятор',
  btnOrderWork: '📋 Заказать эту работу',
  btnCalcAgain: '🔁 Посчитать ещё',

  adminNewMaster: '👷 Новая анкета мастера из бота',
  adminNewReview: '⭐ Новый отзыв на модерацию',
  myId: (id) => `Ваш chat id: ${id}`,

  cmdStart: 'Меню',
  cmdJob: 'Разместить заказ',
  cmdCalc: 'Калькулятор материалов',
  cmdMaster: 'Анкета мастера в каталог',
  cmdNotify: 'Получать новые заказы',
  cmdReview: 'Оставить отзыв',
  cmdLang: 'Сменить язык',
  cmdCancel: 'Отменить',
};

const en: Dict = {
  chooseLang: 'Выберите язык / აირჩიეთ ენა / Choose language:',
  langSet: 'Language: English',
  greeting:
    'Hi! I am the MASTERDIRECT bot — tradespeople and crews in Tbilisi and Batumi.\n\n' +
    '📋 Post a job — masters see it on the site and get a notification.\n' +
    '🧮 Calculate renovation materials.\n' +
    '👷 For masters: a catalog profile and new jobs in Telegram.\n\n' +
    'No registration needed.',
  btnJob: '📋 Post a job',
  btnCalc: '🧮 Materials calculator',
  btnMasters: '👀 Browse masters',
  btnJobs: '📌 Browse jobs',
  btnMaster: '👷 I am a master — join catalog',
  btnNotify: '🔔 Get new jobs',
  btnReview: '⭐ Review',
  btnLang: '🌐 Language',
  btnMenu: '« Menu',
  btnNext: 'Next →',
  btnDone: '✅ Done',
  btnSkipPhotos: 'Skip photos',
  btnPublish: '📢 Publish',
  btnSkipBudget: 'Skip',
  cancelled: 'Cancelled. Menu — /start',
  useButtons: 'Please use the buttons or /start',
  chooseButton: 'Please choose an option below.',
  error: 'Something went wrong. Please try again or press /start',

  masterStart: 'Master profile for the MASTERDIRECT catalog.\n\nWhat is your full name?',
  masterNameShort: 'Please write your full name',
  masterPhoneAsk: 'Phone for clients (WhatsApp is fine), e.g. +995 5XX XXX XXX',
  phoneInvalid: 'Please enter a phone number, at least 8 digits.',
  masterSpecAsk: 'Choose your types of work (several allowed), then press “Next”:',
  specSelected: (list) => `Selected: ${list || 'nothing'}\nPick more or press “Next”.`,
  specNeedOne: 'Choose at least one',
  chooseCity: 'Choose a city:',
  districtAsk: 'Which district do you work in? E.g. Old Batumi',
  districtShort: 'Please write a district, e.g. Vake',
  masterPhotosAsk: (min, max, maxV) =>
    `Send ${min}–${max} photos and up to ${maxV} videos of your work.\nPress “Done” when finished.`,
  masterMediaStatus: (p, maxP, v, maxV) => `Waiting for photos or videos. Photos: ${p}/${maxP}, videos: ${v}/${maxV}.`,
  photosNeedMin: (n) => `At least ${n} photo needed`,

  jobStart: 'Posting a job.\n\nWhich city?',
  jobCategoryAsk: 'What kind of work do you need?',
  jobCategoryChosen: (label) => `Type of work: ${label}\n\nDescribe the job: scope, timing, details.`,
  jobDescShort: 'Please add more detail (at least 10 characters).',
  jobNameAsk: 'What is your name?',
  jobNameShort: 'Please write your name',
  jobPhoneAsk: 'Your phone number, e.g. +995 5XX XXX XXX',
  jobBudgetAsk: 'Budget in GEL? Write a number (e.g. 800) or press “Skip”.',
  jobBudgetInvalid: 'Please write the amount as a number or press “Skip”.',
  jobPhotosAsk: (maxP, maxV) => `You can send up to ${maxP} photos and ${maxV} videos of the place (optional).`,
  jobMediaStatus: (p, maxP, v, maxV) => `Photos: ${p}/${maxP}, videos: ${v}/${maxV}. Send more or press “Done”.`,

  reviewStart: 'An admin checks reviews before they appear on the site.\n\nWhat is your name?',
  reviewNameShort: 'Please write your name',
  reviewKindAsk: 'What would you like to leave?',
  reviewKindWork: '⭐ Review of work',
  reviewKindSite: '💡 Idea for the site',
  reviewTextAskSite: 'Write your idea or what to improve on the site:',
  reviewTextAsk: (min) => `Write your review (at least ${min} characters):`,
  reviewTextShort: (min) => `Please write a bit more (at least ${min} characters).`,

  mediaNotNeeded: 'No photos or videos needed right now. Menu — /start',
  photoAlready: 'This photo is already added.',
  videoAlready: 'This video is already added.',
  maxPhotos: (max) => `Already ${max} photos. Press “Done”.`,
  maxVideos: (max) => `Already ${max} videos. Add photos or press “Done”.`,
  photoAccepted: (n, max) => `Photo ${n}/${max} received.`,
  videoAccepted: (n, max, p) => `Video ${n}/${max} received. Photos: ${p}.`,
  photoUnreadable: 'Could not read the photo, please send it again.',

  fName: 'Name',
  fPhone: 'Phone',
  fSpecialty: 'Types of work',
  fCity: 'City',
  fDistrict: 'District',
  fPhotos: 'Photos',
  fVideos: 'Videos',
  fClient: 'Client',
  fCategory: 'Type of work',
  fDescription: 'Description',
  fBudget: 'Budget',
  budgetNone: 'not set',
  fType: 'Type',
  fText: 'Text',
  checkMaster: 'Check your profile before publishing:',
  checkJob: 'Check the job before publishing:',
  checkReview: 'Check your review before sending:',
  reviewModerationNote: 'An admin will check it after you send it.',

  publishingMaster: 'Publishing your profile, please wait…',
  publishingJob: 'Publishing the job, please wait…',
  publishFailed: (err) => `Could not publish: ${err}\nTry again or press /start`,
  masterPublished: '✅ Done! Your profile is in the MASTERDIRECT catalog.',
  jobPublished: '✅ Done! The job is on the site and masters will be notified.',
  reviewSent: 'Thank you! Your review was sent for moderation and will appear on the site after that.',
  link: 'Link',

  notifyIntro: '🔔 New jobs will be sent here, in Telegram.',
  notifySpecsAsk: 'Which jobs should I send? Choose types of work (several allowed) and press “Next”:',
  notifyCitiesAsk: 'In which cities?',
  notifyAllCities: 'All cities',
  notifyOn: (specs, cities) => `✅ Subscribed.\nTypes of work: ${specs}\nCities: ${cities}\n\nChange or turn off — /notify`,
  notifyOff: '🔕 Job notifications are off. Turn on again — /notify',
  btnNotifyOff: '🔕 Turn off',
  btnNotifyChange: '✏️ Change',
  autoSubscribed: '🔔 New jobs for your types of work will be sent here. Turn off — /notify',
  newOrder: '🆕 New job',
  btnOpenJobs: 'Open jobs on the site',

  calcAsk: '🧮 What are we calculating?',
  calcSizeAsk: 'Room size in metres: length and width separated by a space.\nE.g. 4 3.5',
  calcSizeInvalid: 'I did not get the size. Write two numbers, e.g. 4 3.5',
  calcHeightAsk: 'Ceiling height, m? Choose or type a number.',
  calcHeightInvalid: 'Please write the height as a number, e.g. 2.7',
  calcTileAsk: 'Tile size, cm:',
  calcResult: (title, area) => `🧮 ${title} — ${area}`,
  calcDefaults:
    'Includes waste for cutting. For walls, 1 door 0.9×2.05 m and 1 window 1.5×1.4 m are subtracted.\n' +
    'For your own openings, layouts and pack sizes use the full calculator on the site.',
  btnFullCalc: '🧮 Full calculator',
  btnOrderWork: '📋 Order this work',
  btnCalcAgain: '🔁 Calculate again',

  adminNewMaster: '👷 New master profile from the bot',
  adminNewReview: '⭐ New review to moderate',
  myId: (id) => `Your chat id: ${id}`,

  cmdStart: 'Menu',
  cmdJob: 'Post a job',
  cmdCalc: 'Materials calculator',
  cmdMaster: 'Master profile',
  cmdNotify: 'Get new jobs',
  cmdReview: 'Leave a review',
  cmdLang: 'Change language',
  cmdCancel: 'Cancel',
};

const ka: Dict = {
  chooseLang: 'Выберите язык / აირჩიეთ ენა / Choose language:',
  langSet: 'ენა: ქართული',
  greeting:
    'გამარჯობა! მე ვარ MASTERDIRECT-ის ბოტი — ხელოსნები და ბრიგადები თბილისსა და ბათუმში.\n\n' +
    '📋 განათავსეთ შეკვეთა — ხელოსნები ნახავენ საიტზე და მიიღებენ შეტყობინებას.\n' +
    '🧮 გამოთვალეთ სარემონტო მასალები.\n' +
    '👷 ხელოსნებისთვის: ანკეტა კატალოგში და ახალი შეკვეთები Telegram-ში.\n\n' +
    'რეგისტრაცია საჭირო არ არის.',
  btnJob: '📋 შეკვეთის განთავსება',
  btnCalc: '🧮 მასალების კალკულატორი',
  btnMasters: '👀 ხელოსნები',
  btnJobs: '📌 შეკვეთები',
  btnMaster: '👷 ხელოსანი ვარ — კატალოგში',
  btnNotify: '🔔 შეკვეთების მიღება',
  btnReview: '⭐ შეფასება',
  btnLang: '🌐 ენა',
  btnMenu: '« მენიუ',
  btnNext: 'შემდეგი →',
  btnDone: '✅ მზადაა',
  btnSkipPhotos: 'ფოტოს გამოტოვება',
  btnPublish: '📢 გამოქვეყნება',
  btnSkipBudget: 'გამოტოვება',
  cancelled: 'გაუქმდა. მენიუ — /start',
  useButtons: 'გამოიყენეთ ღილაკები ან /start',
  chooseButton: 'აირჩიეთ ვარიანტი ქვემოთ.',
  error: 'რაღაც შეცდომა მოხდა. სცადეთ თავიდან ან დააჭირეთ /start',

  masterStart: 'ხელოსნის ანკეტა MASTERDIRECT-ის კატალოგისთვის.\n\nრა გქვიათ? (სახელი და გვარი)',
  masterNameShort: 'დაწერეთ სრული სახელი',
  masterPhoneAsk: 'ტელეფონი კლიენტებისთვის (WhatsApp-იც შეიძლება), მაგ.: +995 5XX XXX XXX',
  phoneInvalid: 'საჭიროა ტელეფონის ნომერი, მინიმუმ 8 ციფრი.',
  masterSpecAsk: 'აირჩიეთ სამუშაოს სახეები (შეიძლება რამდენიმე) და დააჭირეთ „შემდეგი“:',
  specSelected: (list) => `არჩეულია: ${list || 'არაფერი'}\nაირჩიეთ კიდევ ან „შემდეგი“.`,
  specNeedOne: 'აირჩიეთ ერთი მაინც',
  chooseCity: 'აირჩიეთ ქალაქი:',
  districtAsk: 'რომელ უბანში მუშაობთ? მაგ.: ძველი ბათუმი',
  districtShort: 'დაწერეთ უბანი, მაგ.: ვაკე',
  masterPhotosAsk: (min, max, maxV) =>
    `გამოგზავნეთ თქვენი სამუშაოების ${min}–${max} ფოტო და ${maxV}-მდე ვიდეო.\nბოლოს დააჭირეთ „მზადაა“.`,
  masterMediaStatus: (p, maxP, v, maxV) => `ველოდები ფოტოს ან ვიდეოს. ფოტო: ${p}/${maxP}, ვიდეო: ${v}/${maxV}.`,
  photosNeedMin: (n) => `საჭიროა მინიმუმ ${n} ფოტო`,

  jobStart: 'ვათავსებთ შეკვეთას.\n\nრომელ ქალაქში?',
  jobCategoryAsk: 'რა სამუშაოა საჭირო?',
  jobCategoryChosen: (label) => `სამუშაო: ${label}\n\nაღწერეთ, რა უნდა გაკეთდეს: მოცულობა, ვადები, დეტალები.`,
  jobDescShort: 'აღწერეთ უფრო დაწვრილებით (მინიმუმ 10 სიმბოლო).',
  jobNameAsk: 'როგორ მოგმართოთ?',
  jobNameShort: 'დაწერეთ თქვენი სახელი',
  jobPhoneAsk: 'თქვენი ტელეფონი, მაგ.: +995 5XX XXX XXX',
  jobBudgetAsk: 'ბიუჯეტი ლარში? დაწერეთ რიცხვი (მაგ. 800) ან დააჭირეთ „გამოტოვება“.',
  jobBudgetInvalid: 'დაწერეთ თანხა რიცხვით ან დააჭირეთ „გამოტოვება“.',
  jobPhotosAsk: (maxP, maxV) => `შეგიძლიათ გამოგზავნოთ ობიექტის ${maxP}-მდე ფოტო და ${maxV}-მდე ვიდეო (არასავალდებულო).`,
  jobMediaStatus: (p, maxP, v, maxV) => `ფოტო: ${p}/${maxP}, ვიდეო: ${v}/${maxV}. გამოგზავნეთ კიდევ ან დააჭირეთ „მზადაა“.`,

  reviewStart: 'შეფასებას ჯერ ადმინისტრატორი შეამოწმებს, შემდეგ გამოჩნდება საიტზე.\n\nრა გქვიათ?',
  reviewNameShort: 'დაწერეთ თქვენი სახელი',
  reviewKindAsk: 'რის დატოვება გსურთ?',
  reviewKindWork: '⭐ სამუშაოს შეფასება',
  reviewKindSite: '💡 იდეა საიტისთვის',
  reviewTextAskSite: 'დაწერეთ იდეა ან რა გავაუმჯობესოთ საიტზე:',
  reviewTextAsk: (min) => `დაწერეთ შეფასება (მინიმუმ ${min} სიმბოლო):`,
  reviewTextShort: (min) => `დაწერეთ ცოტა მეტი (მინიმუმ ${min} სიმბოლო).`,

  mediaNotNeeded: 'ახლა ფოტო და ვიდეო საჭირო არ არის. მენიუ — /start',
  photoAlready: 'ეს ფოტო უკვე დამატებულია.',
  videoAlready: 'ეს ვიდეო უკვე დამატებულია.',
  maxPhotos: (max) => `უკვე ${max} ფოტოა. დააჭირეთ „მზადაა“.`,
  maxVideos: (max) => `უკვე ${max} ვიდეოა. დაამატეთ ფოტო ან დააჭირეთ „მზადაა“.`,
  photoAccepted: (n, max) => `ფოტო ${n}/${max} მიღებულია.`,
  videoAccepted: (n, max, p) => `ვიდეო ${n}/${max} მიღებულია. ფოტო: ${p}.`,
  photoUnreadable: 'ფოტო ვერ წავიკითხე, გამოგზავნეთ თავიდან.',

  fName: 'სახელი',
  fPhone: 'ტელეფონი',
  fSpecialty: 'სამუშაოს სახეები',
  fCity: 'ქალაქი',
  fDistrict: 'უბანი',
  fPhotos: 'ფოტო',
  fVideos: 'ვიდეო',
  fClient: 'დამკვეთი',
  fCategory: 'სამუშაო',
  fDescription: 'აღწერა',
  fBudget: 'ბიუჯეტი',
  budgetNone: 'მითითებული არ არის',
  fType: 'ტიპი',
  fText: 'ტექსტი',
  checkMaster: 'შეამოწმეთ ანკეტა გამოქვეყნებამდე:',
  checkJob: 'შეამოწმეთ შეკვეთა გამოქვეყნებამდე:',
  checkReview: 'შეამოწმეთ შეფასება გაგზავნამდე:',
  reviewModerationNote: 'გაგზავნის შემდეგ მას ადმინისტრატორი შეამოწმებს.',

  publishingMaster: 'ანკეტა ქვეყნდება, მოიცადეთ…',
  publishingJob: 'შეკვეთა ქვეყნდება, მოიცადეთ…',
  publishFailed: (err) => `გამოქვეყნება ვერ მოხერხდა: ${err}\nსცადეთ თავიდან ან /start`,
  masterPublished: '✅ მზადაა! თქვენი ანკეტა უკვე MASTERDIRECT-ის კატალოგშია.',
  jobPublished: '✅ მზადაა! შეკვეთა საიტზეა, ხელოსნები მიიღებენ შეტყობინებას.',
  reviewSent: 'მადლობა! შეფასება გაიგზავნა შესამოწმებლად, შემდეგ გამოჩნდება საიტზე.',
  link: 'ბმული',

  notifyIntro: '🔔 ახალი შეკვეთები მოვა აქ, Telegram-ში.',
  notifySpecsAsk: 'რომელი შეკვეთები გამოგიგზავნოთ? აირჩიეთ სამუშაოს სახეები და დააჭირეთ „შემდეგი“:',
  notifyCitiesAsk: 'რომელ ქალაქებში?',
  notifyAllCities: 'ყველა ქალაქი',
  notifyOn: (specs, cities) => `✅ გამოწერა ჩართულია.\nსამუშაოები: ${specs}\nქალაქები: ${cities}\n\nშეცვლა ან გამორთვა — /notify`,
  notifyOff: '🔕 შეკვეთების შეტყობინებები გამორთულია. ჩართვა — /notify',
  btnNotifyOff: '🔕 გამორთვა',
  btnNotifyChange: '✏️ შეცვლა',
  autoSubscribed: '🔔 თქვენი სამუშაოების ახალი შეკვეთები მოვა აქ. გამორთვა — /notify',
  newOrder: '🆕 ახალი შეკვეთა',
  btnOpenJobs: 'შეკვეთები საიტზე',

  calcAsk: '🧮 რას ვითვლით?',
  calcSizeAsk: 'ოთახის ზომა მეტრებში: სიგრძე და სიგანე ჰარით.\nმაგ.: 4 3.5',
  calcSizeInvalid: 'ზომა ვერ გავიგე. დაწერეთ ორი რიცხვი, მაგ.: 4 3.5',
  calcHeightAsk: 'ჭერის სიმაღლე, მ? აირჩიეთ ან დაწერეთ რიცხვი.',
  calcHeightInvalid: 'დაწერეთ სიმაღლე რიცხვით, მაგ. 2.7',
  calcTileAsk: 'ფილის ზომა, სმ:',
  calcResult: (title, area) => `🧮 ${title} — ${area}`,
  calcDefaults:
    'გათვალისწინებულია მარაგი ჭრისთვის. კედლებისთვის გამოკლებულია 1 კარი 0,9×2,05 მ და 1 ფანჯარა 1,5×1,4 მ.\n' +
    'უფრო ზუსტად — თქვენი ღიობებით, დაგების წესით და შეფუთვით — სრულ კალკულატორში საიტზე.',
  btnFullCalc: '🧮 სრული კალკულატორი',
  btnOrderWork: '📋 ამ სამუშაოს შეკვეთა',
  btnCalcAgain: '🔁 ხელახლა გამოთვლა',

  adminNewMaster: '👷 ახალი ხელოსნის ანკეტა ბოტიდან',
  adminNewReview: '⭐ ახალი შეფასება მოდერაციისთვის',
  myId: (id) => `თქვენი chat id: ${id}`,

  cmdStart: 'მენიუ',
  cmdJob: 'შეკვეთის განთავსება',
  cmdCalc: 'მასალების კალკულატორი',
  cmdMaster: 'ხელოსნის ანკეტა',
  cmdNotify: 'ახალი შეკვეთების მიღება',
  cmdReview: 'შეფასების დატოვება',
  cmdLang: 'ენის შეცვლა',
  cmdCancel: 'გაუქმება',
};

const DICTS: Record<Lang, Dict> = { ru, ka, en };

export function t(lang: Lang): Dict {
  return DICTS[lang] ?? ru;
}
