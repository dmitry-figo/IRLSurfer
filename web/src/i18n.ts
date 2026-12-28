/**
 * Localization catalogue for the IRL Surfer user interface.
 *
 * Pure logic module (no DOM access): holds the RU/EN message dictionary,
 * the active language state and the lookup helpers. DOM application lives in
 * `i18n-dom.ts`.
 */

export type Lang = 'ru' | 'en';

export const LANGS: Lang[] = ['ru', 'en'];
export const DEFAULT_LANG: Lang = 'ru';
export const LANG_STORAGE_KEY = 'irlsurfer_lang';

export interface TranslationEntry {
  ru: string;
  en: string;
}

export const DICTIONARY: Record<string, TranslationEntry> = {
  // --- Header -------------------------------------------------------------
  'header.edition': { ru: 'ПЛЯЖНО-КАЛИФОРНИЙСКИЙ ВЫПУСК', en: 'CALIFORNIA BEACH EDITION' },
  'header.githubTitle': { ru: 'Открытый исходный код проекта на GitHub', en: 'Open Source GitHub Repository' },
  'header.controls': { ru: 'Управление', en: 'Controls' },
  'header.controlsTitle': {
    ru: 'Открыть руководство по управлению и горячим клавишам [?]',
    en: 'Open Controls & Hotkeys Guide [?]',
  },
  'lang.title': { ru: 'Сменить язык интерфейса (RU / EN)', en: 'Switch interface language (RU / EN)' },
  'lang.aria': { ru: 'Сменить язык интерфейса', en: 'Switch interface language' },

  // --- Fullscreen toggle --------------------------------------------------
  'fs.label': { ru: 'Полный экран', en: 'Fullscreen' },
  'fs.title': { ru: 'Полный экран — показать игру на весь экран [F]', en: 'Fullscreen — show the game full screen [F]' },
  'fs.titleExit': {
    ru: 'Выйти из полного экрана — вернуть панели управления [F]',
    en: 'Exit fullscreen — bring the control panels back [F]',
  },
  'fs.aria': { ru: 'Полный экран (Горячая клавиша: F)', en: 'Fullscreen (Hotkey: F)' },
  'fs.ariaExit': { ru: 'Выйти из полного экрана (Горячая клавиша: F)', en: 'Exit fullscreen (Hotkey: F)' },

  // --- Settings -----------------------------------------------------------
  'settings.title': { ru: 'Настройки', en: 'Settings' },
  'settings.autoFullscreen': {
    ru: 'Автоматический полноэкранный режим',
    en: 'Automatic fullscreen mode',
  },
  'settings.autoFullscreenHint': {
    ru: 'При запуске сразу открывает панель камеры на весь экран, затем после калибровки — игру. Состояние запоминается.',
    en: 'On launch, opens the camera panel full screen, then the game after calibration. The choice is remembered.',
  },
  'settings.skin': {
    ru: 'Скин',
    en: 'Skin',
  },
  'settings.skinHint': {
    ru: 'Калифорнийский пляж, католическое Рождество, русский Новый год или Зимний снеговик. Выбор запоминается.',
    en: 'California beach, Catholic Christmas, Russian New Year or Winter Snowman. The choice is remembered.',
  },
  'skin.classic': { ru: 'Калифорния', en: 'California' },
  'skin.christmas': { ru: 'Рождество', en: 'Christmas' },
  'skin.newyear': { ru: 'Новый год', en: 'New Year' },
  'skin.winter': { ru: 'Зима', en: 'Winter' },
  'dock.skin': { ru: 'Скин', en: 'Skin' },
  'dock.skinTitle': {
    ru: 'Переключить скин: Пляж / Рождество / Новый год / Зима',
    en: 'Toggle skin: Beach / Christmas / New Year / Winter',
  },
  'dock.skinAria': {
    ru: 'Переключить скин (Пляж / Рождество / Новый год / Зима)',
    en: 'Toggle skin (Beach / Christmas / New Year / Winter)',
  },

  // --- Command dock -------------------------------------------------------
  'dock.aria': { ru: 'Панель управления игрой', en: 'Game Command Dock' },
  'dock.actionsAria': { ru: 'Действия игры', en: 'Game Actions' },
  'dock.pause': { ru: 'Пауза', en: 'Pause' },
  'dock.pauseTitle': { ru: 'Пауза [P]', en: 'Pause game [P]' },
  'dock.pauseAria': { ru: 'Пауза (Клавиша: P)', en: 'Pause game (Shortcut: P)' },
  'dock.resume': { ru: 'Продолжить', en: 'Resume' },
  'dock.resumeTitle': { ru: 'Продолжить игру [P]', en: 'Resume game [P]' },
  'dock.resumeAria': { ru: 'Продолжить игру (Клавиша: P)', en: 'Resume game (Shortcut: P)' },
  'dock.restart': { ru: 'Заново', en: 'Restart' },
  'dock.restartTitle': { ru: 'Быстрый перезапуск игры [R]', en: 'Quick restart game [R]' },
  'dock.restartAria': { ru: 'Быстрый перезапуск игры (Клавиша: R)', en: 'Quick restart game (Shortcut: R)' },
  'dock.muteTitle': { ru: 'Включить или выключить звук [M]', en: 'Toggle audio mute [M]' },
  'dock.muteAria': { ru: 'Включить или выключить звук (Клавиша: M)', en: 'Toggle audio mute (Shortcut: M)' },
  'dock.muteOnTitle': { ru: 'Выключить звук [M]', en: 'Mute audio [M]' },
  'dock.muteOnAria': { ru: 'Выключить звук (Клавиша: M)', en: 'Mute audio (Shortcut: M)' },
  'dock.muteOffTitle': { ru: 'Включить звук [M]', en: 'Unmute audio [M]' },
  'dock.muteOffAria': { ru: 'Включить звук (Клавиша: M)', en: 'Unmute audio (Shortcut: M)' },
  'dock.modeAria': { ru: 'Переключатель режима ввода', en: 'Input Mode Switcher' },
  'dock.keys': { ru: 'Клавиши', en: 'Keys' },
  'dock.keysTitle': { ru: 'Игра с клавиатуры, стрелки [1]', en: 'Play with keyboard arrow keys [1]' },
  'dock.keysAria': { ru: 'Переключить на управление клавиатурой (Клавиша: 1)', en: 'Switch to keyboard controls (Shortcut: 1)' },
  'dock.webcam': { ru: 'Камера', en: 'Webcam' },
  'dock.webcamTitle': { ru: 'Игра через веб-камеру [2]', en: 'Play with webcam motion controller [2]' },
  'dock.webcamAria': { ru: 'Переключить на управление веб-камерой (Клавиша: 2)', en: 'Switch to webcam controller (Shortcut: 2)' },
  'dock.speedAria': { ru: 'Регулятор скорости', en: 'Cruise Speed Controller' },
  'dock.speedDownTitle': { ru: 'Уменьшить скорость (-0.25x) [[', en: 'Step speed down (-0.25x) [[]' },
  'dock.speedDownAria': { ru: 'Уменьшить скорость (Клавиша: [)', en: 'Decrease speed (Shortcut: [)' },
  'dock.speedUpTitle': { ru: 'Увеличить скорость (+0.25x) []]', en: 'Step speed up (+0.25x) []]' },
  'dock.speedUpAria': { ru: 'Увеличить скорость (Клавиша: ])', en: 'Increase speed (Shortcut: ])' },
  'dock.speedValueTitle': { ru: 'Текущая скорость', en: 'Current Cruise Speed' },
  'dock.sliderAria': { ru: 'Ползунок множителя скорости', en: 'Speed Multiplier Slider' },
  'dock.sliderTitle': { ru: 'Потяните, чтобы изменить скорость (0.5x - 2.5x)', en: 'Drag to adjust cruise speed (0.5x - 2.5x)' },
  'dock.preset1Title': { ru: 'Разминка (0.5x)', en: 'Warmup cruise (0.5x)' },
  'dock.preset2Title': { ru: 'Обычный ход (1.0x)', en: 'Normal coast (1.0x)' },
  'dock.preset3Title': { ru: 'Лёгкий бриз (1.5x)', en: 'Breeze cruise (1.5x)' },
  'dock.preset4Title': { ru: 'Большая волна (2.0x)', en: 'Wild swell (2.0x)' },
  'dock.visionAria': { ru: 'Центр подсказок по камере', en: 'Vision Guidance Center' },
  'dock.visionBadgeTitle': { ru: 'Статус дистанции до камеры', en: 'Vision Distance Guidance Status' },
  'dock.recalibrate': { ru: 'Калибровка', en: 'Recalibrate' },
  'dock.recalibrateTitle': { ru: 'Заново откалибровать стойку [C]', en: 'Recalibrate standing baseline [C]' },
  'dock.recalibrateAria': {
    ru: 'Заново откалибровать стойку (Клавиша: C)',
    en: 'Recalibrate standing baseline (Shortcut: C)',
  },
  'dock.drawer': { ru: 'Клавиши', en: 'Keys' },
  'dock.drawerTitle': { ru: 'Показать руководство по управлению и клавишам [?]', en: 'Toggle Controls & Keys Guide [?]' },
  'dock.drawerAria': {
    ru: 'Показать руководство по управлению и клавишам (Клавиша: ?)',
    en: 'Toggle Controls & Keys Guide (Shortcut: ?)',
  },

  // --- Vision distance badge ---------------------------------------------
  'badge.keyboard': { ru: 'Режим клавиатуры', en: 'Keyboard Mode' },
  'badge.distanceOk': { ru: 'Дистанция в норме', en: 'Distance OK' },
  'badge.stepBack': { ru: 'Отойдите назад', en: 'Step Back' },
  'badge.stepCloser': { ru: 'Подойдите ближе', en: 'Step Closer' },
  'badge.searching': { ru: 'Поиск человека', en: 'Searching Person' },

  // --- Camera sidebar -----------------------------------------------------
  'camera.title': { ru: 'ДАТЧИК ДВИЖЕНИЯ', en: 'MOTION SENSOR' },
  'prompt.badge': { ru: "СЁРФИНГ \n В РЕАЛЬНОМ ДВИЖЕНИИ", en: 'SURF WITH MOTION' },
  'prompt.subtitle': {
    ru: 'Управление всем телом через веб-камеру в реальном времени',
    en: 'Real-time full body webcam controller',
  },
  'prompt.enable': { ru: 'ВКЛЮЧИТЬ ВЕБ-КАМЕРУ', en: 'ENABLE WEBCAM' },
  'prompt.subtext': { ru: 'Работает полностью локально в вашем браузере', en: 'Runs 100% locally in your browser' },
  'cam.init': { ru: 'Инициализация MediaPipe WebAssembly...', en: 'Initializing MediaPipe WebAssembly...' },
  'cam.requesting': { ru: 'Запрос доступа к камере...', en: 'Requesting camera access...' },
  'cam.errorDenied': { ru: 'Доступ к камере запрещён.', en: 'Camera permission was denied.' },
  'cam.blockedByBrowser': {
    ru: 'Доступ к камере заблокирован или запрещён настройками браузера.',
    en: 'Camera access was blocked or denied by your browser settings.',
  },
  'cam.noDevice': {
    ru: 'На этом устройстве не найдена веб-камера или устройство захвата видео.',
    en: 'No webcam or video capture device was detected on your machine.',
  },
  'cam.inUse': {
    ru: 'Веб-камера уже используется другим приложением.',
    en: 'Your webcam is currently in use by another application.',
  },
  'cam.errorTitle': { ru: 'Доступ к камере запрещён или недоступен', en: 'Camera Access Denied or Unavailable' },
  'cam.errorHelpTitle': {
    ru: 'Как разрешить доступ к камере в браузере:',
    en: 'How to enable camera access in your browser:',
  },
  'cam.errorStep1': {
    ru: 'Нажмите на <strong>значок камеры или замка (🔒)</strong> в адресной строке браузера.',
    en: 'Click the <strong>camera / lock icon (🔒)</strong> in your browser\'s address bar.',
  },
  'cam.errorStep2': {
    ru: 'Установите разрешение <strong>Камера</strong> в значение <strong>Разрешить</strong>.',
    en: 'Set <strong>Camera</strong> permissions to <strong>Allow</strong>.',
  },
  'cam.errorStep3': {
    ru: 'Убедитесь, что камеру не занимает другое приложение (Zoom, Teams, FaceTime).',
    en: 'Ensure no other application (Zoom, Teams, FaceTime) is currently locking your camera.',
  },
  'cam.errorStep4': {
    ru: 'Нажмите <strong>Повторить попытку</strong> ниже.',
    en: 'Click <strong>Retry Camera</strong> below.',
  },
  'cam.retry': { ru: 'Повторить попытку', en: 'Retry Camera' },
  'cam.playKeyboard': { ru: 'Играть с клавиатуры', en: 'Play with Keyboard' },
  'cam.skip': {
    ru: 'Пропустить — играть с клавиатуры',
    en: 'Skip — play with keyboard',
  },
  'cam.skipTitle': {
    ru: 'Пропустить включение и калибровку камеры — сразу играть с клавиатуры',
    en: 'Skip camera setup and calibration — play with the keyboard right away',
  },
  'cam.skipAria': {
    ru: 'Пропустить камеру и играть с клавиатуры',
    en: 'Skip the camera and play with the keyboard',
  },

  // --- How-to-play decal --------------------------------------------------
  'decal.title': { ru: 'КАК ИГРАТЬ', en: 'HOW TO PLAY' },
  'decal.allKeys': { ru: 'Все клавиши [?]', en: 'All Keys [?]' },
  'decal.allKeysTitle': { ru: 'Открыть полное руководство [?]', en: 'Open Full Guide [?]' },
  'gesture.leftRight': { ru: 'Шаг влево / вправо', en: 'Step Left / Right' },
  'gesture.leftRightDesc': { ru: 'Смена полосы (или ← / →)', en: 'Carve lanes (or ← / →)' },
  'gesture.jump': { ru: 'Прыжок вверх', en: 'Vertical Jump' },
  'gesture.jumpDesc': { ru: 'Перепрыгнуть корягу (или Пробел)', en: 'Leap over driftwood (or Space)' },
  'gesture.duck': { ru: 'Присед / нырок', en: 'Surf Tuck / Duck' },
  'gesture.duckDesc': { ru: 'Нырнуть под навес (или ↓)', en: 'Duck under awnings (or ↓)' },
  'gesture.shield': { ru: 'Запястья вместе', en: 'Wrists Together' },
  'gesture.shieldDesc': { ru: 'Держать 0.3 с для щита (или H)', en: 'Hold 0.3s for Shield (or H)' },

  // --- Controls drawer ----------------------------------------------------
  'drawer.aria': { ru: 'Руководство по управлению и игровой позе', en: 'Controls and Stance Guide' },
  'drawer.title': { ru: 'Центр управления и горячих клавиш', en: 'Controls & Hotkeys Hub' },
  'drawer.closeAria': { ru: 'Закрыть панель управления', en: 'Close Controls Drawer' },
  'drawer.closeTitle': { ru: 'Закрыть панель [Esc]', en: 'Close Drawer [Esc]' },
  'drawer.motionTitle': { ru: 'Жесты движения (режим веб-камеры)', en: 'Motion Gestures (Webcam Mode)' },
  'gesture.leftRightLong': {
    ru: 'Наклонитесь или шагните в сторону от центра кадра, чтобы сместиться в левую или правую полосу.',
    en: 'Lean or step across your webcam center to carve left and right lanes.',
  },
  'gesture.jumpLong': {
    ru: 'Быстрый прыжок вверх, чтобы перепрыгнуть низкое препятствие.',
    en: 'Quick upward vertical hop to leap over low hurdles and driftwood logs.',
  },
  'gesture.duckLong': {
    ru: 'Присядьте низко, чтобы проскользнуть в зазор под препятствием.',
    en: 'Crouch low in a surf tuck to slide under elevated awnings and signs.',
  },
  'gesture.shieldLong': {
    ru: 'Сведите оба запястья вместе и удерживайте 0.3 с, чтобы включить Волновой щит.',
    en: 'Bring both wrists together and hold 0.3s to activate your Wave Shield.',
  },
  'drawer.hotkeysTitle': { ru: 'Основные горячие клавиши', en: 'Master Keyboard Hotkeys' },
  'hotkey.pause': { ru: 'Пауза или продолжение игры', en: 'Pause or resume gameplay session' },
  'hotkey.restart': { ru: 'Мгновенный перезапуск игры', en: 'Instant session restart' },
  'hotkey.mute': { ru: 'Включить или выключить звуковые эффекты', en: 'Toggle audio sound effects mute/unmute' },
  'hotkey.mode': {
    ru: 'Переключение режима ввода: [1] Клавиатура • [2] Веб-камера',
    en: 'Switch input mode: [1] Keyboard • [2] Webcam',
  },
  'hotkey.speed': {
    ru: 'Скорость: [-] минус 0.25x / [+] плюс 0.25x',
    en: 'Cruise speed: [-] 0.25x / [+] 0.25x',
  },
  'hotkey.recalibrate': { ru: 'Заново откалибровать игровую стойку', en: 'Recalibrate standing pose baseline' },
  'hotkey.fullscreen': {
    ru: 'Полноэкранный режим игры (скрывает панели управления и диагностики)',
    en: 'Toggle fullscreen game canvas (hides all control & diagnostic panels)',
  },
  'hotkey.drawer': { ru: 'Открыть или закрыть это руководство', en: 'Toggle this Controls & Hotkeys Drawer' },
  'hotkey.esc': { ru: 'Закрыть это руководство', en: 'Dismiss & close this drawer' },
  'hotkey.steer': { ru: 'Смещение в левую / правую полосу', en: 'Steer and carve left / right lanes' },
  'hotkey.jump': {
    ru: 'Прыжок через препятствия (или старт)',
    en: 'Jump over obstacles (or restart on crash)',
  },
  'hotkey.duck': { ru: 'Присесть под препятствием', en: 'Duck under elevated obstacles' },
  'drawer.tipsTitle': { ru: 'Советы по игровой стойке и калибровке', en: 'Stance & Calibration Tips' },
  'tips.distance': {
    ru: '<strong>Оптимальная дистанция:</strong> встаньте в 1.5 - 2.5 м от веб-камеры так, чтобы корпус полностью попадал в кадр. Следите за сигналом <span class="text-emerald">Дистанция в норме</span> на панели управления.',
    en: '<strong>Optimal Distance:</strong> Stand 1.5 - 2.5m (5 - 8 ft) from your webcam so your torso is framed. Watch the <span class="text-emerald">Distance OK</span> beacon on the control dock.',
  },
  'tips.lighting': {
    ru: '<strong>Хорошее освещение:</strong> свет должен падать на вас спереди. Избегайте сильной контровой подсветки сзади.',
    en: '<strong>Good Lighting:</strong> Ensure front lighting on your upper body. Avoid strong backlight behind you.',
  },
  'tips.calibration': {
    ru: '<strong>Калибровка стойки:</strong> нажмите <kbd class="kbd-badge">C</kbd>, стоя прямо и по центру, чтобы за 2 секунды откалибровать исходное положение.',
    en: '<strong>Standing Calibration:</strong> Press <kbd class="kbd-badge">C</kbd> while standing upright and centered to calibrate your baseline in 2 seconds.',
  },

  // --- Footer -------------------------------------------------------------
  'footer.title': { ru: 'IRL SURFER • Пляжно-калифорнийская аркада', en: 'IRL SURFER • California Beach Arcade' },
  'footer.github': { ru: 'Исходный код на GitHub', en: 'GitHub Source' },

  // --- Camera HUD (canvas) ------------------------------------------------
  'banner.left': { ru: '◀ ВЛЕВО', en: '◀ CARVE LEFT' },
  'banner.right': { ru: 'ВПРАВО ▶', en: 'CARVE RIGHT ▶' },
  'banner.jump': { ru: '▲ ПРЫЖОК ▲', en: '▲ RIDE SWELL (JUMP) ▲' },
  'banner.duck': { ru: '▼ НЫРОК ▼', en: '▼ SURF TUCK (DUCK) ▼' },
  'banner.shield': { ru: '☀️ ВОЛНОВОЙ ЩИТ ☀️', en: '☀️ SUPER-SURF WAVE SHIELD ☀️' },
  'hud.statusActive': { ru: 'СЁРФЕР АКТИВЕН', en: 'SURFER ACTIVE' },
  'hud.statusCalibDistance': { ru: 'КАЛИБРОВКА НА ПАУЗЕ: ДИСТАНЦИЯ', en: 'CALIBRATION PAUSED: DISTANCE' },
  'hud.statusCalib': { ru: 'КАЛИБРОВКА ПРЯМОЙ ПОЗЫ...', en: 'CALIBRATING READY STANCE...' },
  'hud.statusPaused': { ru: 'КОНТРОЛЛЕР НА ПАУЗЕ', en: 'CONTROLLER PAUSED' },
  'hud.cruise': { ru: '{speed}x ТЕМП', en: '{speed}x CRUISE' },
  'hud.laneCenter': { ru: 'ПОЛОСА: ЦЕНТР', en: 'LANE: CENTER' },
  'hud.laneLeft': { ru: 'ПОЛОСА: СЛЕВА', en: 'LANE: LEFT' },
  'hud.laneRight': { ru: 'ПОЛОСА: СПРАВА', en: 'LANE: RIGHT' },
  'hud.distFrame': { ru: 'ВСТАНЬТЕ В КАДР', en: 'STAND IN FRAME' },
  'hud.distOptimal': { ru: 'ДИСТАНЦИЯ В НОРМЕ', en: 'DISTANCE OPTIMAL' },
  'hud.distBack': { ru: 'ОТОЙДИТЕ НАЗАД', en: 'STEP BACK' },
  'hud.distCloser': { ru: 'ПОДОЙДИТЕ БЛИЖЕ', en: 'STEP CLOSER' },
  'hud.alertTooCloseTitle': { ru: 'КАЛИБРОВКА НА ПАУЗЕ: СЛИШКОМ БЛИЗКО', en: 'CALIBRATION PAUSED: TOO CLOSE' },
  'hud.alertTooFarTitle': { ru: 'КАЛИБРОВКА НА ПАУЗЕ: СЛИШКОМ ДАЛЕКО', en: 'CALIBRATION PAUSED: TOO FAR' },
  'hud.alertTooCloseInstruction': {
    ru: 'ОТОЙДИТЕ НАЗАД - ДВИГАЙТЕСЬ ОТ КАМЕРЫ',
    en: 'STEP BACK - MOVE AWAY FROM CAMERA',
  },
  'hud.alertTooFarInstruction': {
    ru: 'ПОДОЙДИТЕ БЛИЖЕ - ДВИГАЙТЕСЬ К КАМЕРЕ',
    en: 'STEP CLOSER - MOVE TOWARDS CAMERA',
  },

  // --- Game canvas HUD ----------------------------------------------------
  'hud.score': { ru: 'СЧЁТ: {score}', en: 'SCORE: {score}' },
  'hud.starfish': { ru: '★ ЗВЁЗДЫ: {coins}', en: '★ STARFISH: {coins}' },
  'hud.best': { ru: 'РЕКОРД: {best}', en: 'BEST: {best}' },
  'hud.combo': { ru: 'СЕРИЯ x{combo}!', en: 'SWELL x{combo}!' },
  'hud.superSurfActive': { ru: 'СУПЕР-СЁРФ АКТИВЕН', en: 'SUPER-SURF ACTIVE' },

  // --- Obstacle signs -----------------------------------------------------
  'obs.shackSign': { ru: '▼ НЫРОК ▼', en: 'SURF SHACK ▼ DUCK ▼' },
  'obs.leapSign': { ru: '▲ ПРЫЖОК ▲', en: '▲ LEAP ▲' },
  'obs.carveSign': { ru: 'ОБХОД ◀▶', en: 'CARVE ◀▶' },

  // --- Floating power-up texts -------------------------------------------
  'float.shield': { ru: '☀️ ВОЛНОВОЙ ЩИТ СУПЕР-СЁРФА! ☀️', en: '☀️ SUPER-SURF WAVE SHIELD! ☀️' },
  'float.combo': { ru: 'СЕРИЯ x{combo}!', en: 'SWELL x{combo}!' },
  'float.deflect': { ru: '🌊 НАКОПЛЕНО НА ЗАЩИТУ!', en: '🌊 SWELL DEFLECT!' },
  'float.cleanLeap': { ru: 'ЧИСТЫЙ ПРЫЖОК! +30', en: 'CLEAN LEAP! +30' },
  'float.perfectTuck': { ru: 'ИДЕАЛЬНЫЙ НЫРОК! +30', en: 'PERFECT TUCK! +30' },
  'float.sweetCarve': { ru: 'ЛИХОЙ МАНЁВР! +40', en: 'SWEET CARVE! +40' },

  // --- Game over card -----------------------------------------------------
  'gameOver.newRecord': { ru: '🏆 ДА У НАС ТУТ НОВЫЙ РЕКОРД! 🏆', en: '🏆 NEW BEACH RECORD! 🏆' },
  'gameOver.summary': { ru: 'ИТОГИ ПОКАТУШЕК ЭТОГО ЗАКАТА', en: 'SUNSET RUN SUMMARY' },
  'gameOver.finalScore': { ru: 'ИТОГОВЫЙ СЧЁТ: {score}', en: 'FINAL SCORE: {score}' },
  'gameOver.starfish': { ru: 'СОБРАНО ЗВЁЗД: {coins}', en: 'STARFISH COLLECTED: {coins}' },
  'gameOver.maxCombo': { ru: 'МАКС. СЕРИЯ: x{combo}', en: 'MAX SWELL STREAK: x{combo}' },
  'gameOver.obstacles': { ru: 'ПРЕПЯТСТВИЙ ПРОЙДЕНО: {count}', en: 'OBSTACLES CLEARED: {count}' },
  'gameOver.leapsTucks': { ru: 'ПРЫЖКОВ / НЫРКОВ: {jumps} / {ducks}', en: 'LEAPS / TUCKS: {jumps} / {ducks}' },
  'gameOver.replay': {
    ru: 'НАЖМИТЕ ПРОБЕЛ ИЛИ ПРЫГНИТЕ, ЧТОБЫ НАЧАТЬ',
    en: 'PRESS SPACE OR JUMP TO CATCH THE NEXT WAVE',
  },
};

function isLang(value: unknown): value is Lang {
  return value === 'ru' || value === 'en';
}

function loadLang(): Lang {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (isLang(saved)) return saved;
    }
  } catch {
    // LocalStorage unavailable (sandbox / private mode)
  }
  return DEFAULT_LANG;
}

function saveLang(lang: Lang): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    }
  } catch {
    // Ignore storage failures
  }
}

let currentLang: Lang = loadLang();

export function getLang(): Lang {
  return currentLang;
}

export function setLang(lang: Lang): void {
  currentLang = isLang(lang) ? lang : DEFAULT_LANG;
  saveLang(currentLang);
}

export function toggleLang(): Lang {
  setLang(currentLang === 'ru' ? 'en' : 'ru');
  return currentLang;
}

/** Short uppercase code for the language toggle button (RU / EN). */
export function langCode(lang: Lang = currentLang): string {
  return lang.toUpperCase();
}

export function translate(
  key: string,
  lang: Lang = currentLang,
  vars?: Record<string, string | number>,
): string {
  const entry = DICTIONARY[key];
  let text = entry ? entry[lang] : key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.split(`{${name}}`).join(String(value));
    }
  }
  return text;
}

/** Translate a key with the active language. */
export function t(key: string, vars?: Record<string, string | number>): string {
  return translate(key, currentLang, vars);
}
