/**
 * Main Web Runtime Coordinator.
 * Connects MediaPipe WASM pose tracking, pure TypeScript GestureDetector,
 * camera HUD, and HTML5 Canvas arcade runner.
 */

import { GestureDetector, DistanceStatus, GestureEvent } from './detector';
import { GameRunner } from './game';
import { CameraHUD } from './hud';
import { PoseTracker } from './pose';
import { getLang, toggleLang, t } from './i18n';
import { applyTranslations } from './i18n-dom';

// Apply the localized UI as early as possible: the module script is deferred,
// so the DOM is already parsed and Russian (default) is painted first.
applyTranslations(getLang());

window.addEventListener('DOMContentLoaded', async () => {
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
  const btnLang = document.getElementById('btnLang') as HTMLButtonElement | null;

  // Initialize Game Runner
  const game = new GameRunner(gameCanvas);
  game.start();

  // Initialize Detector & HUD
  const detector = new GestureDetector();
  const hud = new CameraHUD(hudCanvas);
  const poseTracker = new PoseTracker();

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
  // Fullscreen Mode: maximize the game canvas, hide all control & diagnostic panels.
  // Uses the browser Fullscreen API when available, with a CSS-only fallback
  // (body class) for unsupported / blocked environments.
  // ==========================================================================
  const FULLSCREEN_CLASS = 'game-fullscreen-active';

  function isFullscreenActive(): boolean {
    return document.fullscreenElement != null || document.body.classList.contains(FULLSCREEN_CLASS);
  }

  function updateFullscreenButton(): void {
    if (!btnFullscreen) return;
    const active = isFullscreenActive();
    btnFullscreen.title = active ? t('fs.titleExit') : t('fs.title');
    btnFullscreen.setAttribute('aria-label', active ? t('fs.ariaExit') : t('fs.aria'));
    btnFullscreen.setAttribute('aria-pressed', active ? 'true' : 'false');
    const labelEl = btnFullscreen.querySelector('.fs-label');
    if (labelEl) labelEl.textContent = t('fs.label');
  }

  function applyFullscreenDomState(active: boolean): void {
    document.body.classList.toggle(FULLSCREEN_CLASS, active);
    if (active) {
      // Diagnostic/control overlays must not linger above the maximized canvas
      closeDrawer();
    }
    // Let the browser settle the new layout, then resync canvas backing store
    requestAnimationFrame(() => game.resize());
    updateFullscreenButton();
  }

  async function enterFullscreen(): Promise<void> {
    if (isFullscreenActive()) return;
    if (gameStage && typeof gameStage.requestFullscreen === 'function') {
      try {
        await gameStage.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
        // fullscreenchange event applies the DOM state; nothing else to do here
        return;
      } catch {
        // Fullscreen API denied or unavailable — fall back to CSS maximized mode
      }
    }
    applyFullscreenDomState(true);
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
    game.resize();
  });

  btnFullscreen?.addEventListener('click', toggleFullscreen);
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
    const nextPaused = !game.state.isPaused;
    game.state.isPaused = nextPaused;
    if (nextPaused) {
      detector.pause();
    } else {
      if (btnModeWebcam.classList.contains('active')) {
        detector.resume();
      }
    }
    updatePauseButton();
  }

  btnPause.addEventListener('click', togglePause);

  // Fix replay lane de-sync: reset detector lane state on game restart
  game.onRestart = () => {
    if (detector) {
      detector.resetLane();
    }
    updatePauseButton();
  };

  btnRestart?.addEventListener('click', () => {
    game.restart();
    updatePauseButton();
  });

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
  function updateDistanceBadge(): void {
    if (!visionDistanceBadge) return;
    if (btnModeKeyboard.classList.contains('active')) {
      visionDistanceBadge.className = 'vision-distance-badge status-standby';
      visionDistanceBadge.innerHTML = `<span class="badge-icon">⌨️</span><span class="badge-text">${t('badge.keyboard')}</span>`;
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
  let frameCount = 0;
  let fpsTimer = performance.now();

  // Mode switching
  function setMode(mode: 'keyboard' | 'webcam'): void {
    if (mode === 'keyboard') {
      btnModeKeyboard.classList.add('active');
      btnModeWebcam.classList.remove('active');
      detector.pause();
      updateDistanceBadge();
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

  // Recalibrate
  btnRecalibrate.addEventListener('click', () => {
    detector.recalibrate();
  });

  // Global UX Hotkeys: P (pause), R (restart), M (mute), C (recalibrate), F (fullscreen), 1 (keyboard), 2 (webcam), ? (drawer), Esc (close drawer), [/] (speed)
  window.addEventListener('keydown', (e) => {
    if (
      (e.target instanceof HTMLInputElement && e.target !== speedSlider) ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    if (e.key === 'p' || e.key === 'P') {
      togglePause();
    } else if (e.key === 'r' || e.key === 'R') {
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
      closeDrawer();
      // If fullscreen was activated via the CSS fallback (no Fullscreen API element),
      // Esc also exits the maximized mode. Native fullscreen is dismissed by the browser.
      if (document.fullscreenElement == null && document.body.classList.contains(FULLSCREEN_CLASS)) {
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
    updateDistanceBadge();
  }

  btnLang?.addEventListener('click', () => {
    toggleLang();
    refreshLanguage();
  });

  // Camera tracking loop
  async function startCameraTracking(): Promise<void> {
    try {
      cameraPrompt.innerHTML = `<p>${t('cam.init')}</p>`;
      cameraPrompt.classList.remove('hidden');

      if (!poseTracker.isReady) {
        await poseTracker.init();
      }

      cameraPrompt.innerHTML = `<p>${t('cam.requesting')}</p>`;
      await poseTracker.startWebcam(video);

      isWebcamRunning = true;
      cameraPrompt.classList.add('hidden');
      detector.recalibrate();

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
      document.getElementById('btnRetryCam')?.addEventListener('click', startCameraTracking);
      document.getElementById('btnFallbackKeyboard')?.addEventListener('click', () => setMode('keyboard'));
    }
  }

  function visionLoop(now: number): void {
    if (!isWebcamRunning) return;

    const dt = (now - lastCameraFrameTime) / 1000.0;
    lastCameraFrameTime = now;

    // Calculate Vision FPS
    frameCount++;
    if (now - fpsTimer >= 1000.0) {
      cameraFps.textContent = `${frameCount} FPS`;
      frameCount = 0;
      fpsTimer = now;
    }

    const { frame, rawLandmarks } = poseTracker.detect(now);

    if (frame) {
      const events = detector.processFrame(frame);
      updateDistanceBadge();
      for (const ev of events) {
        hud.showGestureBanner(ev);

        switch (ev) {
          case GestureEvent.LANE_LEFT:
            game.state.moveLeft();
            break;
          case GestureEvent.LANE_RIGHT:
            game.state.moveRight();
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

    hud.render(video, rawLandmarks, detector, dt);
    requestAnimationFrame(visionLoop);
  }
});
