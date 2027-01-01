/**
 * DOM controller of the «Ягодки-3D» mini-game.
 *
 * Everything the mini-game needs from the host is injected through
 * `Berries3DHost`: the shared webcam `<video>` (same stream, no second camera
 * request), the CV start/stop hooks (the host owns the detector + DuckGate),
 * and the shared surfcoin wallet via `loadWallet`/`saveWallet`.
 *
 * The return path is generic: whoever opens the mini-game passes an
 * `onReturn` callback (the shop does so today); `Вернуться` closes the
 * overlay and hands control back to that caller.
 */

import { GestureEvent } from '../../src/detector';
import { getLang } from '../../src/i18n';
import { loadWallet, saveWallet } from '../../src/shop';
import {
  SquatSession,
  berriesTexts,
  formatSquatCount,
  squatDepth,
  squatHintKind,
  squatHintText,
  type BerriesLang,
  type BerriesTexts,
  type SquatHintKind,
} from './logic';
import { CHERRIES_SVG } from './markup';
import { ensureBerries3DStyles } from './styles';

export interface Berries3DHost {
  doc: Document;
  /** Shared webcam video element owned by the host runtime. */
  video: HTMLVideoElement;
  /** Make sure the shared webcam + pose tracker are running. */
  ensureCamera(): Promise<boolean>;
  /** Mini-game takes over the detector (recalibrate, resume, pause the run). */
  beginSquats(): void;
  /** Mini-game is done: restore detector/pause state for the caller context. */
  endSquats(): void;
  /** Shared wallet balance changed (mirror it into the shop/game UI). */
  onCoinsChanged?(balance: number): void;
  /** Overlay closed; `from` is the caller context passed to `open`. */
  onClosed?(from: string | null): void;
  now?(): number;
  /** Exposed for style-injection-free unit use (defaults to document). */
  lang?: BerriesLang;
}

export interface BerriesOpenOptions {
  /** Caller context label ('shop', …) — used for generic return handling. */
  from?: string;
  /** Invoked after the overlay closes so the caller can restore itself. */
  onReturn?: () => void;
}

export interface BerriesPoseInfo {
  events: GestureEvent[];
  dy: number;
  poseValid: boolean;
  calibrating: boolean;
  duckPending: boolean;
  nowMs?: number;
}

export interface Berries3DController {
  isOpen(): boolean;
  open(options?: BerriesOpenOptions): Promise<void>;
  close(): void;
  handlePose(info: BerriesPoseInfo): void;
  /** Re-read the UI language (host language switcher). */
  refreshTexts(): void;
}

interface BerriesDom {
  root: HTMLDivElement;
  shell: HTMLDivElement;
  backBtn: HTMLButtonElement;
  title: HTMLHeadingElement;
  hud: HTMLDivElement;
  iconWrap: HTMLSpanElement;
  countEl: HTMLSpanElement;
  stage: HTMLDivElement;
  videoEl: HTMLVideoElement;
  hintEl: HTMLDivElement;
  meterFill: HTMLDivElement;
  techTitle: HTMLDivElement;
  techList: HTMLUListElement;
  walletEl: HTMLSpanElement;
  panel: HTMLDivElement;
  panelText: HTMLDivElement;
  retryBtn: HTMLButtonElement;
}

function currentLang(host: Berries3DHost): BerriesLang {
  if (host.lang) return host.lang;
  return getLang() === 'en' ? 'en' : 'ru';
}

export function createBerries3D(host: Berries3DHost): Berries3DController {
  const doc = host.doc;
  ensureBerries3DStyles(doc);

  let dom: BerriesDom | null = null;
  let open = false;
  let session: SquatSession | null = null;
  let fromContext: string | null = null;
  let onReturnCb: (() => void) | null = null;
  let cameraError = false;
  let cameraStarting = false;
  let hintKind: SquatHintKind = 'noPose';
  let depthRatio = 0;
  let celebrateTimer: ReturnType<typeof setTimeout> | null = null;
  let openingToken = 0;

  const clock = (): number => host.now?.() ?? performance.now();

  function texts(): BerriesTexts {
    return berriesTexts(currentLang(host));
  }

  function buildDom(): BerriesDom {
    const root = doc.createElement('div');
    root.id = 'berries3dRoot';
    root.className = 'b3d-root';
    root.setAttribute('aria-hidden', 'true');

    const shell = doc.createElement('div');
    shell.className = 'b3d-shell';
    shell.setAttribute('role', 'dialog');
    shell.setAttribute('aria-modal', 'true');

    const header = doc.createElement('header');
    header.className = 'b3d-header';

    const backBtn = doc.createElement('button');
    backBtn.id = 'berries3dBack';
    backBtn.type = 'button';
    backBtn.className = 'b3d-back';
    backBtn.addEventListener('click', () => closeOverlay());

    const title = doc.createElement('h2');
    title.id = 'berries3dTitle';
    title.className = 'b3d-title';

    const hud = doc.createElement('div');
    hud.className = 'b3d-hud';
    const iconWrap = doc.createElement('span');
    iconWrap.className = 'b3d-icon';
    iconWrap.innerHTML = CHERRIES_SVG;
    const countEl = doc.createElement('span');
    countEl.id = 'berries3dCount';
    countEl.className = 'b3d-count';
    hud.appendChild(iconWrap);
    hud.appendChild(countEl);

    header.appendChild(backBtn);
    header.appendChild(title);
    header.appendChild(hud);

    const stage = doc.createElement('div');
    stage.className = 'b3d-stage';

    const videoEl = doc.createElement('video');
    videoEl.id = 'berries3dVideo';
    videoEl.className = 'b3d-video';
    videoEl.muted = true;
    videoEl.autoplay = true;
    videoEl.playsInline = true;

    const overlay = doc.createElement('div');
    overlay.className = 'b3d-overlay';

    const hintEl = doc.createElement('div');
    hintEl.id = 'berries3dHint';
    hintEl.className = 'b3d-hint';
    hintEl.setAttribute('aria-live', 'polite');

    const meter = doc.createElement('div');
    meter.className = 'b3d-meter';
    const meterFill = doc.createElement('div');
    meterFill.id = 'berries3dMeterFill';
    meterFill.className = 'b3d-meter-fill';
    meter.appendChild(meterFill);

    overlay.appendChild(hintEl);
    overlay.appendChild(meter);

    const panel = doc.createElement('div');
    panel.id = 'berries3dPanel';
    panel.className = 'b3d-panel';
    const panelText = doc.createElement('div');
    panelText.className = 'b3d-panel-text';
    const retryBtn = doc.createElement('button');
    retryBtn.id = 'berries3dRetry';
    retryBtn.type = 'button';
    retryBtn.className = 'b3d-retry';
    retryBtn.addEventListener('click', () => {
      void attemptCamera();
    });
    panel.appendChild(panelText);
    panel.appendChild(retryBtn);

    stage.appendChild(videoEl);
    stage.appendChild(overlay);
    stage.appendChild(panel);

    const footer = doc.createElement('footer');
    footer.className = 'b3d-footer';
    const technique = doc.createElement('div');
    technique.className = 'b3d-technique';
    const techTitle = doc.createElement('div');
    techTitle.className = 'b3d-technique-title';
    const techList = doc.createElement('ul');
    technique.appendChild(techTitle);
    technique.appendChild(techList);

    const walletEl = doc.createElement('span');
    walletEl.id = 'berries3dWallet';
    walletEl.className = 'b3d-wallet';

    footer.appendChild(technique);
    footer.appendChild(walletEl);

    shell.appendChild(header);
    shell.appendChild(stage);
    shell.appendChild(footer);
    root.appendChild(shell);
    doc.body.appendChild(root);

    return {
      root,
      shell,
      backBtn,
      title,
      hud,
      iconWrap,
      countEl,
      stage,
      videoEl,
      hintEl,
      meterFill,
      techTitle,
      techList,
      walletEl,
      panel,
      panelText,
      retryBtn,
    };
  }

  function ensureDom(): BerriesDom {
    if (!dom) dom = buildDom();
    return dom;
  }

  function renderTexts(): void {
    if (!dom) return;
    const t = texts();
    dom.backBtn.textContent = t.back;
    dom.backBtn.title = t.back;
    dom.title.textContent = t.title;
    dom.shell.setAttribute('aria-label', t.title);
    dom.hud.setAttribute('aria-label', t.hudAria);
    dom.techTitle.textContent = t.techniqueTitle;
    dom.techList.innerHTML = '';
    for (const line of t.technique) {
      const li = doc.createElement('li');
      li.textContent = line;
      dom.techList.appendChild(li);
    }
    dom.retryBtn.textContent = t.retry;
  }

  function renderCount(): void {
    if (!dom || !session) return;
    dom.countEl.textContent = formatSquatCount(session.count);
    dom.walletEl.textContent = texts().wallet.replace('{coins}', String(session.balance));
  }

  function renderHint(): void {
    if (!dom) return;
    if (cameraError) {
      dom.panelText.textContent = texts().cameraError;
      dom.retryBtn.style.display = '';
    } else if (cameraStarting) {
      dom.panelText.textContent = texts().cameraStarting;
      dom.retryBtn.style.display = 'none';
    }
    dom.panel.classList.toggle('b3d-panel--visible', cameraError || cameraStarting);

    const kind: SquatHintKind = cameraError || cameraStarting ? 'noPose' : hintKind;
    dom.hintEl.textContent = squatHintText(kind, currentLang(host));
    dom.hintEl.className = `b3d-hint b3d-hint--${kind}`;
    dom.meterFill.style.width = `${Math.round(Math.min(1, Math.max(0, depthRatio)) * 100)}%`;
  }

  function attachStream(): void {
    if (!dom) return;
    const stream = host.video.srcObject;
    if (stream && dom.videoEl.srcObject !== stream) {
      dom.videoEl.srcObject = stream;
    }
    const p = dom.videoEl.play?.();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }

  async function attemptCamera(): Promise<void> {
    const token = ++openingToken;
    cameraError = false;
    cameraStarting = true;
    renderHint();
    let ok = false;
    try {
      ok = await host.ensureCamera();
    } catch {
      ok = false;
    }
    if (!open || token !== openingToken) return;
    cameraStarting = false;
    cameraError = !ok;
    if (ok) attachStream();
    else if (dom) dom.videoEl.srcObject = null;
    renderHint();
  }

  function clearCelebrateTimer(): void {
    if (celebrateTimer !== null) {
      clearTimeout(celebrateTimer);
      celebrateTimer = null;
    }
  }

  async function openOverlay(options: BerriesOpenOptions = {}): Promise<void> {
    if (open) return;
    ensureDom();
    const d = dom as BerriesDom;
    open = true;
    fromContext = options.from ?? null;
    onReturnCb = options.onReturn ?? null;
    hintKind = 'noPose';
    depthRatio = 0;
    cameraError = false;
    cameraStarting = false;

    session = new SquatSession({
      load: () => loadWallet(),
      save: (balance) => saveWallet(balance),
    });

    renderTexts();
    renderCount();
    renderHint();
    d.root.classList.add('open');
    d.root.setAttribute('aria-hidden', 'false');

    host.beginSquats();
    await attemptCamera();
  }

  function closeOverlay(): void {
    if (!open) return;
    open = false;
    openingToken++;
    clearCelebrateTimer();
    const d = dom;
    if (d) {
      d.root.classList.remove('open');
      d.root.setAttribute('aria-hidden', 'true');
      d.videoEl.srcObject = null;
    }
    const from = fromContext;
    const cb = onReturnCb;
    fromContext = null;
    onReturnCb = null;
    session = null;
    host.endSquats();
    host.onClosed?.(from);
    cb?.();
  }

  function flashCounted(): void {
    clearCelebrateTimer();
    celebrateTimer = setTimeout(() => {
      celebrateTimer = null;
      if (open) {
        hintKind = 'ready';
        renderHint();
      }
    }, 1200);
  }

  function handlePose(info: BerriesPoseInfo): void {
    if (!open || !session || !dom) return;
    const now = info.nowMs ?? clock();

    for (const ev of info.events) {
      if (ev !== GestureEvent.DUCK) continue;
      const result = session.registerDeepSquat(info.dy, now);
      if (!result.counted) continue;
      renderCount();
      flashCounted();
      host.onCoinsChanged?.(result.balance);
    }

    depthRatio = squatDepth(info.dy);
    hintKind = squatHintKind({
      poseValid: info.poseValid,
      calibrating: info.calibrating,
      dy: info.dy,
      duckPending: info.duckPending,
      nowMs: now,
      lastCountedAtMs: session.lastCountedAt,
    });
    renderHint();
  }

  function refreshTexts(): void {
    if (!open) return;
    renderTexts();
    renderCount();
    renderHint();
  }

  return {
    isOpen: () => open,
    open: openOverlay,
    close: closeOverlay,
    handlePose,
    refreshTexts,
  };
}

