/**
 * Main Web Runtime Coordinator.
 * Connects MediaPipe WASM pose tracking, pure TypeScript GestureDetector,
 * camera HUD, and HTML5 Canvas arcade runner.
 */

import { GestureDetector, DetectorState, DistanceStatus, GestureEvent } from './detector';
import { GAMEPLAY_GESTURE_CONFIG } from './config';
import { DuckGate } from './duckGate';
import { GameRunner } from './game';
import { CameraHUD } from './hud';
import { PoseTracker, PoseResult } from './pose';
import { FrameGate } from './frameGate';
import {
  preferredDelegate,
  rememberDelegate,
  workerAllowed,
  workerDelegateOrder,
  rememberWorkerFailure,
} from './posePrefs';
import { Landmark } from './landmarks';
import { getLang, toggleLang, t } from './i18n';
import { applyTranslations } from './i18n-dom';
import { createShopModal } from './shopModal';
import { attachSwipeInput } from './swipeDom';
import { ScreenWakeKeeper } from './wakeLock';
import {
  createBerries3D,
  type Berries3DController,
} from '../minigames/berries3d/berries3d';
import { shopReturnPlan } from './shop';
import {
  decideMasterclassAction,
  masterclassSnapshot,
  type MasterclassCommand,
} from './masterclass';
import type { Skin } from './skins';
import {
  Stage,
  StageEvent,
  initialStage,
  loadAutoFullscreen,
  nextStage,
  saveAutoFullscreen,
} from './startupFlow';

// Apply the localized UI as early as possible: the module script is deferred,
// so the DOM is already parsed and Russian (default) is painted first.
applyTranslations(getLang());

window.addEventListener('DOMContentLoaded', async () => {
  // Frame-timing diagnostics: enabled in dev and with ?debug in any build
  const traceEnabled = new URLSearchParams(window.location.search).has('trace');
const poseDebug =
    import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug');
  const gameCanvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
  const hudCanvas = document.getElementById('hudCanvas') as HTMLCanvasElement;
  const video = document.getElementById('webcamVideo') as HTMLVideoElement;

  const btnModeKeyboard = document.getElementById('btnModeKeyboard') as HTMLButtonElement;
  const btnModeWebcam = document.getElementById('btnModeWebcam') as HTMLButtonElement;
  const btnEnableCam = document.getElementById('btnEnableCam') as HTMLButtonElement;
  const btnMute = document.getElementById('btnMute') as HTMLButtonElement | null;
  const btnPause = document.getElementById('btnPause') as HTMLButtonElement;
  const btnRestart = document.getElementById('btnRestart') as HTMLButtonElement | null;
  const btnRecalibrate = document.getElementById('btnRecalibrate') as HTMLButtonElement;
  const cameraPrompt = document.getElementById('cameraPrompt') as HTMLDivElement;
  const cameraFps = document.getElementById('cameraFps') as HTMLSpanElement;

  const btnSpeedDown = document.getElementById('btnSpeedDown') as HTMLButtonElement | null;
  const btnSpeedUp = document.getElementById('btnSpeedUp') as HTMLButtonElement | null;
  const speedSlider = document.getElementById('speedSlider') as HTMLInputElement | null;
  const speedValue = document.getElementById('speedValue') as HTMLSpanElement | null;
  const speedPresetBtns = document.querySelectorAll<HTMLButtonElement>('.speed-preset-btn');

  const visionDistanceBadge = document.getElementById('visionDistanceBadge') as HTMLDivElement | null;
  const controlsDrawer = document.getElementById('controlsDrawer') as HTMLElement | null;
  const drawerBackdrop = document.getElementById('drawerBackdrop') as HTMLDivElement | null;
  const btnToggleDrawer = document.getElementById('btnToggleDrawer') as HTMLButtonElement | null;
  const btnOpenDrawerSidebar = document.getElementById('btnOpenDrawerSidebar') as HTMLButtonElement | null;
  const btnHeaderHelp = document.getElementById('btnHeaderHelp') as HTMLButtonElement | null;
  const drawerClose = document.getElementById('drawerClose') as HTMLButtonElement | null;

  const gameStage = document.getElementById('gameStage') as HTMLElement | null;
  const btnFullscreen = document.getElementById('btnFullscreen') as HTMLButtonElement | null;
  const btnFullscreenCamera = document.getElementById(
    'btnFullscreenCamera',
  ) as HTMLButtonElement | null;
  const btnSkipCamera = document.getElementById('btnSkipCamera') as HTMLButtonElement | null;
  const toggleAutoFullscreen = document.getElementById(
    'toggleAutoFullscreen',
  ) as HTMLButtonElement | null;
  const btnLang = document.getElementById('btnLang') as HTMLButtonElement | null;
  const btnMasterclass = document.getElementById('btnMasterclass') as HTMLButtonElement | null;

  // Initialize Game Runner (started only when the game stage is reached)
  const game = new GameRunner(gameCanvas);

  // Initialize Detector & HUD
  // Cheaper jump than the shared reference config (see config.ts).
  const detector = new GestureDetector(GAMEPLAY_GESTURE_CONFIG);
  const duckGate = new DuckGate();
  const hud = new CameraHUD(hudCanvas);
  const poseTracker = new PoseTracker();
  // The GPU pose worker deadlocks on some machines (see posePrefs.ts): once it
  // does, stop wasting ~5 s of startup on it in later launches.
  poseTracker.onWorkerHang = () => rememberWorkerFailure(safeStorage());

  // Mode defaults to keyboard on startup: isolate input detector
  detector.pause();

  // Slide-out Controls Drawer logic
  function openDrawer(): void {
    if (!controlsDrawer) return;
    controlsDrawer.classList.add('open');
    drawerBackdrop?.classList.add('open');
    btnToggleDrawer?.setAttribute('aria-expanded', 'true');
    controlsDrawer.setAttribute('aria-hidden', 'false');
  }

  function closeDrawer(): void {
    if (!controlsDrawer) return;
    controlsDrawer.classList.remove('open');
    drawerBackdrop?.classList.remove('open');
    btnToggleDrawer?.setAttribute('aria-expanded', 'false');
    controlsDrawer.setAttribute('aria-hidden', 'true');
  }

  function toggleDrawer(): void {
    if (controlsDrawer?.classList.contains('open')) {
      closeDrawer();
    } else {
      openDrawer();
    }
  }

  btnToggleDrawer?.addEventListener('click', toggleDrawer);
  btnOpenDrawerSidebar?.addEventListener('click', openDrawer);
  btnHeaderHelp?.addEventListener('click', openDrawer);
  drawerClose?.addEventListener('click', closeDrawer);
  drawerBackdrop?.addEventListener('click', closeDrawer);

  // ==========================================================================
  // Fullscreen Mode: maximize the active stage (camera setup panel or game
  // canvas), hide all control & diagnostic panels.
  // Uses the browser Fullscreen API when available, with a CSS-only fallback
  // (body class) for unsupported / blocked environments.
  // ==========================================================================
  const FULLSCREEN_CLASS = 'game-fullscreen-active';
  const CAMERA_FULLSCREEN_CLASS = 'stage-camera-fullscreen';

  // Auto-fullscreen startup flow: enabled by default, remembered between reloads.
  let autoFullscreen = loadAutoFullscreen();
  let currentStage: Stage = initialStage(autoFullscreen);
  let gameStarted = false;

  function isCameraFullscreen(): boolean {
    return document.body.classList.contains(CAMERA_FULLSCREEN_CLASS);
  }

  function isFullscreenActive(): boolean {
    return (
      document.fullscreenElement != null ||
      document.body.classList.contains(FULLSCREEN_CLASS) ||
      isCameraFullscreen()
    );
  }

  function fullscreenButtons(): HTMLButtonElement[] {
    return [btnFullscreen, btnFullscreenCamera].filter(
      (btn): btn is HTMLButtonElement => btn !== null,
    );
  }

  function updateFullscreenButton(): void {
    const active = isFullscreenActive();
    for (const btn of fullscreenButtons()) {
      btn.title = active ? t('fs.titleExit') : t('fs.title');
      btn.setAttribute('aria-label', active ? t('fs.ariaExit') : t('fs.aria'));
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      const labelEl = btn.querySelector('.fs-label');
      if (labelEl) labelEl.textContent = t('fs.label');
    }
  }

  function syncHudBackingStore(): void {
    // Keep the webcam HUD sharp when the camera panel fills the screen,
    // but stay below 720p: a 1280x960 CPU canvas cut the frame rate in half
    const cameraMax = isCameraFullscreen();
    const w = cameraMax ? 960 : 640;
    const h = cameraMax ? 720 : 480;
    if (hudCanvas.width !== w || hudCanvas.height !== h) {
      hudCanvas.width = w;
      hudCanvas.height = h;
    }
  }

  function applyFullscreenDomState(active: boolean): void {
    const cameraExpanded = active && currentStage === 'camera' && autoFullscreen;
    document.body.classList.toggle(CAMERA_FULLSCREEN_CLASS, cameraExpanded);
    document.body.classList.toggle(FULLSCREEN_CLASS, active && !cameraExpanded);
    // The game cabinet is off-screen during the camera setup stage
    gameStage?.setAttribute('aria-hidden', cameraExpanded ? 'true' : 'false');
    if (active) {
      // Diagnostic/control overlays must not linger above the maximized canvas
      closeDrawer();
    }
    // Let the browser settle the new layout, then resync canvas backing store
    requestAnimationFrame(() => {
      syncHudBackingStore();
      game.resize();
    });
    updateFullscreenButton();
  }

  async function enterFullscreen(): Promise<void> {
    if (isFullscreenActive()) return;
    // Request fullscreen on the document root so the maximized surface survives
    // the camera-setup -> game stage handover without re-requesting.
    const target = document.documentElement;
    if (target && typeof target.requestFullscreen === 'function') {
      try {
        await target.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
        // fullscreenchange event applies the DOM state; nothing else to do here
        return;
      } catch {
        // Fullscreen API denied or unavailable — fall back to CSS maximized mode
      }
    }
    applyFullscreenDomState(true);
  }

  // Browsers only allow the native Fullscreen API from a user gesture, so this
  // is called directly from the gesture handlers where the user commits to the
  // camera setup: enabling the webcam or refusing/skipping it.
  function requestNativeFullscreenQuietly(): void {
    if (document.fullscreenElement != null) return;
    // Without an active user gesture the browser rejects the request and logs
    // an error, so bail out instead of spamming the console
    const activation = navigator.userActivation;
    if (activation && !activation.isActive) return;
    const target = document.documentElement;
    if (!target || typeof target.requestFullscreen !== 'function') return;
    try {
      const pending = target.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      if (pending && typeof pending.catch === 'function') pending.catch(() => {});
    } catch {
      // ignore — CSS maximized layout still applies
    }
  }

  async function exitFullscreen(): Promise<void> {
    if (!isFullscreenActive()) return;
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      try {
        await document.exitFullscreen();
        return;
      } catch {
        // ignore — still clear the CSS fallback state below
      }
    }
    applyFullscreenDomState(false);
  }

  function toggleFullscreen(): void {
    if (isFullscreenActive()) {
      void exitFullscreen();
    } else {
      void enterFullscreen();
    }
  }

  document.addEventListener('fullscreenchange', () => {
    applyFullscreenDomState(document.fullscreenElement != null);
  });

  window.addEventListener('resize', () => {
    // Keep canvas crisp after OS-level fullscreen transitions / window changes
    syncHudBackingStore();
    game.resize();
  });

  // --- Stage machine: camera setup panel -> game canvas ---------------------
  function startGameIfNeeded(): void {
    if (gameStarted) return;
    gameStarted = true;
    game.resize();
    game.start();
  }

  function goToStage(event: StageEvent): void {
    const next = nextStage(currentStage, event, autoFullscreen);
    if (next === currentStage) return;
    currentStage = next;
    if (currentStage === 'game') {
      startGameIfNeeded();
      // The game canvas opens maximized as well when auto-fullscreen is on
      applyFullscreenDomState(autoFullscreen);
      if (autoFullscreen) requestNativeFullscreenQuietly();
    } else {
      applyFullscreenDomState(autoFullscreen);
    }
    syncWakeLock();
  }

  btnFullscreen?.addEventListener('click', toggleFullscreen);
  btnFullscreenCamera?.addEventListener('click', toggleFullscreen);

  // Settings: auto-fullscreen toggle (persisted in localStorage)
  if (toggleAutoFullscreen) {
    const syncAutoFullscreenSwitch = () => {
      toggleAutoFullscreen.setAttribute('aria-checked', autoFullscreen ? 'true' : 'false');
    };
    syncAutoFullscreenSwitch();
    toggleAutoFullscreen.addEventListener('click', () => {
      autoFullscreen = !autoFullscreen;
      saveAutoFullscreen(autoFullscreen);
      syncAutoFullscreenSwitch();
      if (!autoFullscreen && currentStage === 'camera') {
        // New behavior disabled mid-setup: return to the classic game layout
        currentStage = 'game';
        startGameIfNeeded();
        applyFullscreenDomState(false);
      }
    });
  }

  // Startup stage: with auto-fullscreen the camera setup panel is shown first,
  // expanded to the whole viewport; otherwise the classic game layout is used.
  if (currentStage === 'game') {
    startGameIfNeeded();
    applyFullscreenDomState(false);
  } else {
    applyFullscreenDomState(autoFullscreen);
  }
  updateFullscreenButton();


  // Pause / Resume toggle button and status
  function updatePauseButton(): void {
    if (!btnPause) return;
    const isPaused = game.state.isPaused;
    if (isPaused) {
      btnPause.innerHTML = `<span class="btn-dot paused"></span><span class="btn-icon">▶️</span><span class="btn-label">${t('dock.resume')}</span><kbd class="kbd-badge">P</kbd>`;
      btnPause.title = t('dock.resumeTitle');
      btnPause.setAttribute('aria-label', t('dock.resumeAria'));
      btnPause.classList.add('paused');
    } else {
      btnPause.innerHTML = `<span class="btn-dot"></span><span class="btn-icon">⏸️</span><span class="btn-label">${t('dock.pause')}</span><kbd class="kbd-badge">P</kbd>`;
      btnPause.title = t('dock.pauseTitle');
      btnPause.setAttribute('aria-label', t('dock.pauseAria'));
      btnPause.classList.remove('paused');
    }
  }

  function togglePause(): void {
    // The level-up insert owns the pause for its few seconds.
    if (game.isCelebrating || game.isReindeerPov) return;
    clearShopResumeTimer();
    const nextPaused = !game.state.isPaused;
    game.state.isPaused = nextPaused;
    autoPausedForPose = false;
    if (nextPaused) {
      detector.pause();
    } else {
      if (btnModeWebcam.classList.contains('active')) {
        detector.resume();
      }
    }
    updatePauseButton();
    syncWakeLock();
  }

  btnPause.addEventListener('click', togglePause);

  // HUD pause / play button: same as P while playing; out of game it starts a
  // fresh run (like R) instead of resuming anything.
  game.onHudPauseClick = () => {
    if (game.state.isGameOver) {
      clearShopResumeTimer();
      game.restart();
      updatePauseButton();
      return;
    }
    togglePause();
  };

  // ==========================================================================
  // In-game shop «Игривый сёрфер»: entry from HUD hover or a locked skin, the
  // run is paused while shopping. From HUD the run resumes on close; from the
  // skin menu we go back to the skin menu, refreshed from storage.
  // ==========================================================================
  function pauseForShop(): void {
    game.state.isPaused = true;
    autoPausedForPose = false;
    detector.pause();
    updatePauseButton();
  }

  function resumeAfterShop(): void {
    game.state.isPaused = false;
    if (btnModeWebcam.classList.contains('active')) {
      detector.resume();
    }
    updatePauseButton();
  }

  /** Pending delayed unpause after a purchase (2 s so the new skin is seen). */
  let shopResumeTimer: number | null = null;
  let purchasedSkin: Skin | null = null;
  let berries3d: Berries3DController | null = null;

  /** Lazily build the «Ягодки-3D» mini-game around the shared camera/wallet. */
  function getBerries3D(): Berries3DController {
    if (berries3d) return berries3d;
    berries3d = createBerries3D({
      doc: document,
      video,
      ensureCamera: async () => {
        if (isWebcamRunning) return true;
        await startCameraTracking({ keepStage: true });
        return isWebcamRunning;
      },
      beginSquats: () => {
        clearShopResumeTimer();
        autoPausedForPose = false;
        game.state.isPaused = true;
        detector.recalibrate();
        duckGate.reset();
        if (detector.state === DetectorState.PAUSED) detector.resume();
        updatePauseButton();
      },
      endSquats: () => {
        duckGate.reset();
        // Caller context (shop) keeps the run paused and the detector off.
        if (shopModal.isOpen() || !btnModeWebcam.classList.contains('active')) {
          detector.pause();
        } else if (game.state.isPaused) {
          detector.pause();
        }
        updatePauseButton();
      },
      onCoinsChanged: () => {
        game.refreshShopState();
        if (shopModal.isOpen()) shopModal.refresh();
      },
      onClosed: () => {
        game.refreshShopState();
        if (shopModal.isOpen()) shopModal.refresh();
      },
    });
    return berries3d;
  }

  function clearShopResumeTimer(): void {
    if (shopResumeTimer !== null) {
      window.clearTimeout(shopResumeTimer);
      shopResumeTimer = null;
    }
  }

  const shopModal = createShopModal(document, {
    onOpen: () => {
      clearShopResumeTimer();
      purchasedSkin = null;
      pauseForShop();
    },
    onClose: (source) => {
      const bought = purchasedSkin;
      purchasedSkin = null;
      const plan = shopReturnPlan(source, bought);
      if (plan.reopenSkinMenu) {
        // Back to the skin menu: it re-reads ownership from storage, so the
        // freshly bought skin is already available for selection.
        game.refreshShopState();
        game.setSkinMenuOpen(true);
      }
      if (plan.applySkin) {
        // A bought skin is applied right away on return from the shop.
        game.refreshShopState();
        game.setSkin(plan.applySkin);
      }
      if (plan.resume === 'now') {
        resumeAfterShop();
      } else if (plan.resume === 'delayed') {
        clearShopResumeTimer();
        shopResumeTimer = window.setTimeout(() => {
          shopResumeTimer = null;
          resumeAfterShop();
        }, plan.resumeDelayMs);
      }
    },
    onPurchase: (skin) => {
      purchasedSkin = skin;
      game.refreshShopState();
    },
    onOpenMinigame: () => {
      void getBerries3D().open({
        from: 'shop',
        onReturn: () => {
          // Returned into the shop: its wallet may have grown while away.
          shopModal.refresh();
        },
      });
    },
  });
  game.onOpenShop = (source) => shopModal.open(source);

  // Level-up congratulation insert and New Year reindeer-duck POV insert both
  // pause the run themselves for a few seconds, then resume automatically.
  const handleCutsceneStart = (): void => {
    clearShopResumeTimer();
    autoPausedForPose = false;
    detector.pause();
    updatePauseButton();
  };
  const handleCutsceneEnd = (): void => {
    if (shopModal.isOpen()) {
      // The shop keeps the run paused until the player returns.
      game.state.isPaused = true;
      updatePauseButton();
      return;
    }
    if (btnModeWebcam.classList.contains('active')) {
      detector.resume();
    }
    updatePauseButton();
  };
  game.onLevelUp = handleCutsceneStart;
  game.onCelebrationEnd = handleCutsceneEnd;
  game.onReindeerPovStart = handleCutsceneStart;
  game.onReindeerPovEnd = handleCutsceneEnd;

  // Fix replay lane de-sync: reset detector lane state on game restart
  game.onRestart = () => {
    if (detector) {
      detector.resetLane();
    }
    updatePauseButton();
  };

  btnRestart?.addEventListener('click', () => {
    clearShopResumeTimer();
    game.restart();
    updatePauseButton();
  });

  // ==========================================================================
  // «Мастеркласс»: auto-pilot. It observes the live game state mutations (PC
  // lanes, speed, positions of spawned obstacles and prizes), picks the most
  // profitable safe path to survive AND earn, and synthesizes real control
  // key presses that travel the normal keyboard input path.
  // ==========================================================================
  let masterclassEnabled = false;
  let masterclassFrame: number | null = null;

  const CONTROL_KEYS: Record<MasterclassCommand, { code: string; key: string }> = {
    left: { code: 'ArrowLeft', key: 'ArrowLeft' },
    right: { code: 'ArrowRight', key: 'ArrowRight' },
    jump: { code: 'Space', key: ' ' },
    duck: { code: 'ArrowDown', key: 'ArrowDown' },
  };

  function pressControlKey(code: string, key: string): void {
    const init = { code, key, bubbles: true, cancelable: true };
    window.dispatchEvent(new KeyboardEvent('keydown', init));
    window.dispatchEvent(new KeyboardEvent('keyup', init));
  }

  // Touch/pen swipes on the game canvas drive the same control keys as the
  // keyboard and Masterclass. Hoverboard (multi-touch) is in the backlog.
  attachSwipeInput({
    target: gameCanvas,
    isEnabled: () =>
      currentStage === 'game' &&
      !game.state.isGameOver &&
      !shopModal.isOpen() &&
      !berries3d?.isOpen() &&
      !controlsDrawer?.classList.contains('open'),
    isBlockedPoint: (x, y) => game.isHudControlAt(x, y),
    onCommand: (command) => {
      const key = CONTROL_KEYS[command];
      pressControlKey(key.code, key.key);
    },
  });

  function updateMasterclassButton(): void {
    if (!btnMasterclass) return;
    btnMasterclass.classList.toggle('active', masterclassEnabled);
    btnMasterclass.setAttribute('aria-pressed', masterclassEnabled ? 'true' : 'false');
  }

  function masterclassTick(): void {
    if (!masterclassEnabled) {
      masterclassFrame = null;
      return;
    }
    const command = decideMasterclassAction(masterclassSnapshot(game.state));
    if (command) {
      const key = CONTROL_KEYS[command];
      pressControlKey(key.code, key.key);
    }
    masterclassFrame = requestAnimationFrame(masterclassTick);
  }

  function setMasterclass(enabled: boolean): void {
    if (enabled === masterclassEnabled) return;
    masterclassEnabled = enabled;
    // Demo scoring: HUD shows the auto-pilot's score/coins/levels for show,
    // but nothing is persisted and everything rolls back on exit.
    if (enabled) game.state.beginUnpersistedRun();
    else game.state.endUnpersistedRun();
    updateMasterclassButton();
    if (enabled && masterclassFrame === null) {
      masterclassFrame = requestAnimationFrame(masterclassTick);
    }
    syncWakeLock();
  }

  btnMasterclass?.addEventListener('click', () => {
    setMasterclass(!masterclassEnabled);
  });
  updateMasterclassButton();

  // ==========================================================================
  // Screen Wake Lock: an active live run or Masterclass must not let the
  // display sleep. Paused, game over, other stages and a hidden tab release
  // the lock; returning to the tab re-acquires it on the next sync.
  // ==========================================================================
  const wakeKeeper = new ScreenWakeKeeper({
    isSupported: () =>
      typeof navigator !== 'undefined' &&
      typeof navigator.wakeLock?.request === 'function',
    request: () => navigator.wakeLock.request('screen'),
  });

  function shouldKeepScreenAwake(): boolean {
    if (currentStage !== 'game') return false;
    if (document.visibilityState === 'hidden') return false;
    if (masterclassEnabled) return true;
    return !game.state.isPaused && !game.state.isGameOver;
  }

  function syncWakeLock(): void {
    void wakeKeeper.setWanted(shouldKeepScreenAwake());
  }

  document.addEventListener('visibilitychange', syncWakeLock);
  // Deep game-loop transitions (cutscenes, game over, shop auto-pause) are
  // polled cheaply: setWanted is idempotent and keeps one lock at most.
  window.setInterval(syncWakeLock, 1000);
  syncWakeLock();

  // Web Audio autoplay unlock on first user interaction
  const unlockAudio = () => {
    game.resumeAudio();
  };
  window.addEventListener('pointerdown', unlockAudio, { passive: true });
  window.addEventListener('keydown', unlockAudio, { passive: true });
  btnEnableCam.addEventListener('click', unlockAudio);

  // Audio mute toggle button
  function updateMuteButton(): void {
    if (btnMute) {
      const icon = game.isMuted ? '🔇' : '🔊';
      btnMute.innerHTML = `<span class="btn-icon">${icon}</span><kbd class="kbd-badge">M</kbd>`;
      btnMute.title = game.isMuted ? t('dock.muteOffTitle') : t('dock.muteOnTitle');
      btnMute.setAttribute('aria-label', game.isMuted ? t('dock.muteOffAria') : t('dock.muteOnAria'));
    }
  }

  if (btnMute) {
    btnMute.addEventListener('click', () => {
      game.toggleMute();
      updateMuteButton();
    });
  }

  // Speed Multiplier Controller logic
  function applySpeed(multiplier: number, syncSlider: boolean = true): void {
    const clamped = Math.max(0.5, Math.min(2.5, Math.round(multiplier * 100) / 100));
    game.setSpeedMultiplier(clamped);
    detector.setSpeedMultiplier(clamped);

    if (speedValue) {
      speedValue.textContent = `${clamped.toFixed(1)}x`;
    }
    if (speedSlider && syncSlider) {
      speedSlider.value = clamped.toString();
    }

    speedPresetBtns.forEach((btn) => {
      const btnSpeed = parseFloat(btn.dataset.speed || '0.5');
      if (Math.abs(btnSpeed - clamped) < 0.04) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
  }

  btnSpeedDown?.addEventListener('click', () => {
    applySpeed(game.speedMultiplier - 0.25, true);
  });

  btnSpeedUp?.addEventListener('click', () => {
    applySpeed(game.speedMultiplier + 0.25, true);
  });

  if (speedSlider) {
    speedSlider.addEventListener('input', () => {
      const val = parseFloat(speedSlider.value);
      applySpeed(val, false);
    });
  }

  speedPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = parseFloat(btn.dataset.speed || '0.5');
      applySpeed(val, true);
    });
  });

  // Vision distance status badge updater
  let lastBadgeKey = '';
  // True while no valid pose has been seen for a while ("no pose" state)
  let poseMissing = false;
  function updateDistanceBadge(): void {
    if (!visionDistanceBadge) return;
    const kb = btnModeKeyboard.classList.contains('active');
    const key = kb ? 'kb' : poseMissing ? 'poseLost' : String(detector.lastDistanceStatus);
    if (key === lastBadgeKey) return;
    lastBadgeKey = key;
    if (kb) {
      visionDistanceBadge.className = 'vision-distance-badge status-standby';
      visionDistanceBadge.innerHTML = `<span class="badge-icon">⌨️</span><span class="badge-text">${t('badge.keyboard')}</span>`;
      return;
    }
    if (key === 'poseLost') {
      visionDistanceBadge.className = 'vision-distance-badge status-unknown';
      visionDistanceBadge.innerHTML = `<span class="badge-icon">🔍</span><span class="badge-text">${t('badge.searching')}</span>`;
      return;
    }

    const status = detector.lastDistanceStatus;
    switch (status) {
      case DistanceStatus.OPTIMAL:
        visionDistanceBadge.className = 'vision-distance-badge status-optimal';
        visionDistanceBadge.innerHTML = `<span class="badge-icon">✓</span><span class="badge-text">${t('badge.distanceOk')}</span>`;
        break;
      case DistanceStatus.TOO_CLOSE:
        visionDistanceBadge.className = 'vision-distance-badge status-close';
        visionDistanceBadge.innerHTML = `<span class="badge-icon">⚠️</span><span class="badge-text">${t('badge.stepBack')}</span>`;
        break;
      case DistanceStatus.TOO_FAR:
        visionDistanceBadge.className = 'vision-distance-badge status-far';
        visionDistanceBadge.innerHTML = `<span class="badge-icon">⚠️</span><span class="badge-text">${t('badge.stepCloser')}</span>`;
        break;
      case DistanceStatus.UNKNOWN:
      default:
        visionDistanceBadge.className = 'vision-distance-badge status-unknown';
        visionDistanceBadge.innerHTML = `<span class="badge-icon">🔍</span><span class="badge-text">${t('badge.searching')}</span>`;
        break;
    }
  }

  let isWebcamRunning = false;
  let lastCameraFrameTime = performance.now();
  let lastLandmarks: Landmark[] | null = null;
  let frameCount = 0;
  let fpsTimer = performance.now();
  let lastSlowLog = 0;
  let lastGestureLog = 0;
  const frameGate = new FrameGate();

  // "No pose" is a state, not a silent continuation: after 2 s without a valid
  // pose the game pauses with the searching hint; a steady pose brings it back.
  const POSE_LOST_PAUSE_MS = 2000;
  const POSE_RECOVER_RESUME_MS = 500;
  // Single dropped detections must not restart the recovery countdown
  const POSE_RECOVER_GRACE_MS = 400;
  let poseLostSince: number | null = null;
  let poseRecoverSince: number | null = null;
  let autoPausedForPose = false;
  let poseLostLogged = false;
  let procMs = 0;
  let uiMs = 0;
  let hudDirty = false;
  let lastPoseFrameAt = 0;
  const widthSamples: Array<{ ts: number; w: number }> = [];

  // Mode switching
  function setMode(mode: 'keyboard' | 'webcam'): void {
    if (mode === 'webcam' && autoFullscreen && currentStage === 'camera') {
      // User committed to the webcam: this gesture may enter native fullscreen
      requestNativeFullscreenQuietly();
    }
    if (mode === 'keyboard') {
      btnModeKeyboard.classList.add('active');
      btnModeWebcam.classList.remove('active');
      detector.pause();
      updateDistanceBadge();
      // Skipping/refusing the camera hands over to the game stage
      goToStage('skipToGame');
    } else {
      btnModeKeyboard.classList.remove('active');
      btnModeWebcam.classList.add('active');
      if (!game.state.isPaused) {
        detector.resume();
      }
      updateDistanceBadge();
      if (!isWebcamRunning) {
        startCameraTracking();
      }
    }
  }

  btnModeKeyboard.addEventListener('click', () => setMode('keyboard'));
  btnModeWebcam.addEventListener('click', () => setMode('webcam'));
  btnEnableCam.addEventListener('click', () => setMode('webcam'));
  // Skip camera setup: no camera, keyboard-only game (gesture also unlocks fullscreen)
  btnSkipCamera?.addEventListener('click', () => setMode('keyboard'));

  // Recalibrate
  btnRecalibrate.addEventListener('click', () => {
    detector.recalibrate();
    duckGate.reset();
  });

  // Global UX Hotkeys: P (pause), R (restart), M (mute), C (recalibrate), F (fullscreen), 1 (keyboard), 2 (webcam), ? (drawer), Esc (close drawer), [/] (speed)
  window.addEventListener('keydown', (e) => {
    if (
      (e.target instanceof HTMLInputElement && e.target !== speedSlider) ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    // The «Ягодки-3D» overlay owns the keyboard: Esc closes it, nothing leaks
    // into the paused game underneath.
    if (berries3d?.isOpen()) {
      if (e.key === 'Escape') {
        e.preventDefault();
        berries3d.close();
      }
      return;
    }
    // The shop modal owns the keyboard: only Esc closes it.
    if (shopModal.isOpen() && e.key !== 'Escape') {
      return;
    }
    if (e.key === 'p' || e.key === 'P') {
      togglePause();
    } else if (e.key === 'r' || e.key === 'R') {
      clearShopResumeTimer();
      game.restart();
      updatePauseButton();
    } else if (e.key === 'm' || e.key === 'M') {
      game.toggleMute();
      updateMuteButton();
    } else if (e.key === 'c' || e.key === 'C') {
      detector.recalibrate();
    } else if (e.key === 'f' || e.key === 'F') {
      toggleFullscreen();
    } else if (e.key === '1') {
      setMode('keyboard');
    } else if (e.key === '2') {
      setMode('webcam');
    } else if (e.key === '?' || e.key === '/') {
      e.preventDefault();
      toggleDrawer();
    } else if (e.key === 'Escape') {
      if (shopModal.isOpen()) {
        shopModal.close();
        return;
      }
      closeDrawer();
      // If fullscreen was activated via the CSS fallback (no Fullscreen API element),
      // Esc also exits the maximized mode. Native fullscreen is dismissed by the browser.
      if (document.fullscreenElement == null && (document.body.classList.contains(FULLSCREEN_CLASS) || isCameraFullscreen())) {
        applyFullscreenDomState(false);
      }
    } else if (e.key === '[') {
      e.preventDefault();
      applySpeed(game.speedMultiplier - 0.25, true);
    } else if (e.key === ']') {
      e.preventDefault();
      applySpeed(game.speedMultiplier + 0.25, true);
    }
  });

  // Initial UI updates
  updatePauseButton();
  updateDistanceBadge();

  // Language switcher (RU default, EN on demand)
  function refreshLanguage(): void {
    applyTranslations(getLang());
    updateFullscreenButton();
    updatePauseButton();
    updateMuteButton();
    shopModal.render();
    berries3d?.refreshTexts();
    lastBadgeKey = '';
    updateDistanceBadge();
  }

  btnLang?.addEventListener('click', () => {
    toggleLang();
    refreshLanguage();
  });

  // Pose delegate preference: ?delegate=cpu|gpu overrides the remembered choice;
  // a CPU fallback is never remembered (see src/posePrefs.ts)
  function safeStorage(): Storage | null {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }
  function preferredPoseDelegate(): 'GPU' | 'CPU' {
    return preferredDelegate(window.location.search, safeStorage());
  }
  function rememberPoseDelegate(): void {
    const d = poseTracker.delegate;
    if (d) rememberDelegate(d, safeStorage());
  }

  // Camera tracking loop
  async function startCameraTracking(options: { keepStage?: boolean } = {}): Promise<void> {
    try {
      cameraPrompt.innerHTML = `<p>${t('cam.init')}</p>`;
      cameraPrompt.classList.remove('hidden');

      if (!poseTracker.isReady) {
        await poseTracker.init(
          undefined,
          undefined,
          preferredPoseDelegate(),
          workerAllowed(window.location.search, safeStorage())
            ? workerDelegateOrder(window.location.search)
            : [],
        );
        rememberPoseDelegate();
      }

      cameraPrompt.innerHTML = `<p>${t('cam.requesting')}</p>`;
      await poseTracker.startWebcam(video);

      isWebcamRunning = true;
      cameraPrompt.classList.add('hidden');
      cameraFps.textContent = `0 FPS · ${poseTracker.delegate ?? 'CPU'}`;
      if (poseDebug) {
        console.info(
          `[cam] video=${video.videoWidth}x${video.videoHeight}, hud=${hudCanvas.width}x${hudCanvas.height}, delegate=${poseTracker.delegate}, worker=${poseTracker.usesWorker}`,
        );
      }
      detector.recalibrate();
      poseTracker.onResult = handlePoseResult;

      requestAnimationFrame(visionLoop);
    } catch (err) {
      console.error('Failed to initialize webcam:', err);
      cameraPrompt.classList.remove('hidden');
      const errorMsg = (err as Error).message || t('cam.errorDenied');
      cameraPrompt.innerHTML = `
        <div class="camera-error-container" style="padding: 10px; text-align: center; max-width: 90%;">
          <div style="font-size: 1.6rem; margin-bottom: 4px;">📷⚠️</div>
          <p style="color: #f43f5e; font-weight: 700; margin-bottom: 6px; font-size: 0.95rem;">${t('cam.errorTitle')}</p>
          <p style="font-size: 0.78rem; color: #cbd5e1; margin-bottom: 10px; line-height: 1.4;">
            ${errorMsg}
          </p>
          <div style="text-align: left; background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(56, 189, 248, 0.2); border-radius: 6px; padding: 8px 12px; font-size: 0.74rem; color: #94a3b8; margin-bottom: 12px; line-height: 1.4;">
            <p style="font-weight: 600; color: #38bdf8; margin-bottom: 4px;">${t('cam.errorHelpTitle')}</p>
            <ol style="margin-left: 16px; margin-bottom: 0; padding-left: 0;">
              <li>${t('cam.errorStep1')}</li>
              <li>${t('cam.errorStep2')}</li>
              <li>${t('cam.errorStep3')}</li>
              <li>${t('cam.errorStep4')}</li>
            </ol>
          </div>
          <div style="display: flex; gap: 8px; justify-content: center;">
            <button id="btnRetryCam" class="btn btn-primary" style="padding: 6px 14px; font-size: 0.8rem;">${t('cam.retry')}</button>
            <button id="btnFallbackKeyboard" class="btn" style="padding: 6px 14px; font-size: 0.8rem;">${t('cam.playKeyboard')}</button>
          </div>
        </div>
      `;
      document.getElementById('btnRetryCam')?.addEventListener('click', () => {
        void startCameraTracking();
      });
      document.getElementById('btnFallbackKeyboard')?.addEventListener('click', () => setMode('keyboard'));
      // Camera refused/unavailable: automatically hand over to the game canvas
      const errName = err instanceof DOMException ? err.name : '';
      const denied =
        errName === 'NotAllowedError' || errName === 'PermissionDeniedError';
      if (!options.keepStage) {
        goToStage(denied ? 'cameraDenied' : 'cameraError');
      }
      setMode('keyboard');
    }
  }

  /**
   * One pose result is processed the moment it is ready (worker callback), not
   * on the next animation frame: polling from rAF added up to 16 ms of dead
   * time to every gesture. HUD redraws and rendering stay on rAF.
   */
  function handlePoseResult(res: PoseResult): void {
    if (!isWebcamRunning) return;
    const now = performance.now();
    const { frame, rawLandmarks, updated, latencyMs } = res;
    const frameDtMs = lastPoseFrameAt > 0 ? now - lastPoseFrameAt : 0;
    if (frame) {
      lastPoseFrameAt = now;
      widthSamples.push({ ts: now, w: frame.shoulderWidth });
      while (widthSamples.length > 0 && now - widthSamples[0].ts > 1000) {
        widthSamples.shift();
      }
    }

    // Calculate Vision FPS (only frames actually processed by pose tracking)
    if (updated) {
      frameCount++;
      hudDirty = true;
      if (now - fpsTimer >= 1000.0) {
        const avgMs = poseTracker.avgDetectMs;
        const hudMs = hud.avgRenderMs;
        const timing = poseDebug
          ? `${avgMs > 0 ? ` · pose ${avgMs.toFixed(0)}ms` : ''}${hudMs > 0 ? ` · hud ${hudMs.toFixed(0)}ms` : ''}`
          : '';
        cameraFps.textContent = `${frameCount} FPS · ${poseTracker.delegate ?? 'CPU'}${timing}`;
        frameCount = 0;
        fpsTimer = now;
      }
    }

    if (frame) {
      const tProc = poseDebug ? performance.now() : 0;
      const wasCalibrating = detector.state === DetectorState.CALIBRATING;
      const rawEvents = detector.processFrame(frame);
      // A jump's half-crouch arrives as DUCK; only a real (deep) tuck is passed
      // on (see duckGate.ts).
      const events = duckGate.push(rawEvents, now, detector.lastDy);
      if (berries3d?.isOpen()) {
        // Mini-game mode: the camera feed feeds squats, not the runner.
        berries3d.handlePose({
          events,
          dy: detector.lastDy,
          poseValid: frame.isValid(detector.config.min_visibility),
          calibrating: detector.state === DetectorState.CALIBRATING,
          duckPending: duckGate.pending,
          nowMs: now,
        });
      } else {
        if (wasCalibrating && detector.state === DetectorState.ACTIVE) {
          // Calibration finished: move on to the game canvas automatically
          goToStage('calibrationDone');
        }
        procMs = poseDebug ? performance.now() - tProc : 0;
        const tUi = poseDebug ? performance.now() : 0;
        updateDistanceBadge();
        uiMs = poseDebug ? performance.now() - tUi : 0;
        for (const ev of events) {
          hud.showGestureBanner(ev);
          if (poseDebug) {
            console.info(
              `[ev] ${ev} dx=${detector.lastDx.toFixed(2)} dy=${detector.lastDy.toFixed(2)} vel=${detector.lastVelY.toFixed(2)} lane=${detector.currentLane} t=${frame.timestamp.toFixed(2)}`,
            );
          }

          switch (ev) {
            case GestureEvent.LANE_LEFT:
              game.state.moveLeft();
              game.playCarveSound();
              break;
            case GestureEvent.LANE_RIGHT:
              game.state.moveRight();
              game.playCarveSound();
              break;
            case GestureEvent.JUMP:
              game.state.jump();
              game.sounds.playJump();
              break;
            case GestureEvent.DUCK:
              game.state.duck();
              game.sounds.playDuck();
              break;
            case GestureEvent.HOVERBOARD:
              game.state.activateHoverboard();
              break;
          }
        }
      }
    } else if (berries3d?.isOpen()) {
      // No usable pose this frame: still drive the mini-game hints.
      berries3d.handlePose({
        events: [],
        dy: 0,
        poseValid: false,
        calibrating: detector.state === DetectorState.CALIBRATING,
        duckPending: duckGate.pending,
        nowMs: now,
      });
    }

    if (updated) lastLandmarks = rawLandmarks;

    // "No pose" state: pause the game and show the hint instead of running
    // blind (journal: minutes of hVis=0.00 with the game silently continuing).
    if (detector.state === DetectorState.ACTIVE && btnModeWebcam.classList.contains('active') && !berries3d?.isOpen()) {
      const poseValid = !!frame && frame.isValid(detector.config.min_visibility);
      if (poseValid) {
        poseLostSince = null;
        poseMissing = false;
        poseLostLogged = false;
        if (autoPausedForPose) {
          if (poseRecoverSince === null) {
            poseRecoverSince = now;
          } else if (now - poseRecoverSince >= POSE_RECOVER_RESUME_MS) {
            autoPausedForPose = false;
            poseRecoverSince = null;
            game.state.isPaused = false;
            updatePauseButton();
          }
        }
      } else {
        poseMissing = true;
        if (poseLostSince === null) poseLostSince = now;
        if (poseRecoverSince !== null && now - poseLostSince > POSE_RECOVER_GRACE_MS) {
          poseRecoverSince = null;
        }
        if (
          !autoPausedForPose &&
          !game.state.isPaused &&
          now - poseLostSince >= POSE_LOST_PAUSE_MS
        ) {
          autoPausedForPose = true;
          game.state.isPaused = true;
          // The detector stays ACTIVE on purpose: pausing it would stop the
          // only source of landmark frames and the person could never be
          // seen again to resume the game.
          updatePauseButton();
          if (poseDebug && !poseLostLogged) {
            poseLostLogged = true;
            console.info(
              `[g] pose lost for ${((now - poseLostSince) / 1000).toFixed(1)}s -> auto-pause`,
            );
          }
        }
      }
      updateDistanceBadge();
    }

    // Gesture telemetry for tuning on a real body (?debug=1 / dev only)
    if (
      poseDebug &&
      updated &&
      detector.state === DetectorState.ACTIVE &&
      now - lastGestureLog > 250
    ) {
      lastGestureLog = now;
      const vis = (i: number): string => {
        const v = lastLandmarks?.[i]?.visibility;
        return typeof v === 'number' ? v.toFixed(2) : '--';
      };
      const valid = frame && frame.isValid(detector.config.min_visibility) ? 1 : 0;
      const lsw = frame ? frame.shoulderWidth.toFixed(2) : '--';
      let wMin = Infinity;
      let wMax = -Infinity;
      for (const s of widthSamples) {
        if (s.w < wMin) wMin = s.w;
        if (s.w > wMax) wMax = s.w;
      }
      const lswRange =
        widthSamples.length > 0 ? `${wMin.toFixed(2)}-${wMax.toFixed(2)}` : '--';
      console.info(
        `[g] valid=${valid} sVis=${vis(11)}/${vis(12)} hVis=${vis(23)}/${vis(24)} lsw=${lsw}[${lswRange}] dx=${detector.lastDx.toFixed(2)} dy=${detector.lastDy.toFixed(2)} vel=${detector.lastVelY.toFixed(2)} lane=${detector.currentLane} sw=${detector.baseSw.toFixed(2)}/${detector.scaleSw.toFixed(2)} dt=${frameDtMs.toFixed(0)} lat=${latencyMs.toFixed(0)} rejWin=${poseTracker.landmarksRejected} pose=${poseTracker.avgDetectMs.toFixed(0)}`,
      );
    }
    if (traceEnabled && frame) {
      const ls = lastLandmarks;
      const rawShY =
        ls && ls[11] && ls[12] ? (ls[11].y + ls[12].y) / 2 : Number.NaN;
      const rawSw =
        ls && ls[11] && ls[12] ? Math.abs(ls[11].x - ls[12].x) : Number.NaN;
      console.info(
        `[t] t=${frame.timestamp.toFixed(2)} rShY=${rawShY.toFixed(4)} shY=${frame.shoulderCenterY.toFixed(4)} rSw=${rawSw.toFixed(3)} sw=${frame.shoulderWidth.toFixed(3)} dx=${detector.lastDx.toFixed(3)} dy=${detector.lastDy.toFixed(3)} vel=${detector.lastVelY.toFixed(2)} lane=${detector.currentLane} rej=${poseTracker.landmarksRejected} raw=${res.rawLandmarks ? 1 : 0}`,
      );
    }
  }

  function visionLoop(now: number): void {
    if (!isWebcamRunning) return;

    const tLoop = poseDebug ? performance.now() : 0;
    const dt = (now - lastCameraFrameTime) / 1000.0;
    lastCameraFrameTime = now;

    const tDetect = poseDebug ? performance.now() : 0;
    // Every new camera frame is processed by the pose tracker. Dropping pose
    // frames to save time is a false economy: gesture detection (jump/duck
    // velocity, lane steps) needs a steady sample stream, so pacing is only
    // applied to the cosmetic HUD redraw below. With a worker the result is
    // delivered through `poseTracker.onResult` the moment it is ready; the
    // main-thread fallback returns it synchronously from `detect`.
    const res = poseTracker.detect(now);
    if (res.updated) handlePoseResult(res);
    // Keep HUD pacing in step with the measured inference cost (ignore the
    // warm-up spike of the very first frames)
    if (poseTracker.avgDetectMs < 500) {
      frameGate.setCostEstimate(poseTracker.avgDetectMs);
    }
    const detectMs = poseDebug ? performance.now() - tDetect : 0;

    // Redraw the HUD only when a new camera frame arrived (or while a gesture
    // banner is fading), never while the game canvas covers the camera, and at
    // a pace capped by the inference cost so the HUD never steals pose time.
    let hudMs = 0;
    const hudVisible = !document.body.classList.contains(FULLSCREEN_CLASS);
    if (hudVisible && (hudDirty || hud.needsRender) && frameGate.shouldProcess(now)) {
      const tHud = poseDebug ? performance.now() : 0;
      hud.render(video, lastLandmarks, detector, dt);
      hudDirty = false;
      hudMs = poseDebug ? performance.now() - tHud : 0;
    }

    // Diagnostics (dev or ?debug): report frames that missed the 30 fps budget
    if (poseDebug) {
      const loopMs = performance.now() - tLoop;
      if (loopMs > 35 && now - lastSlowLog > 1000) {
        lastSlowLog = now;
        console.info(
          `[slow] loop ${loopMs.toFixed(0)}ms: pose ${detectMs.toFixed(0)}, proc ${procMs.toFixed(0)}, ui ${uiMs.toFixed(0)}, hud ${hudMs.toFixed(0)}`,
        );
      }
    }
    requestAnimationFrame(visionLoop);
  }
});
