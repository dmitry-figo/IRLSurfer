/**
 * Scoped styles of the «Ягодки-3D» mini-game (overlay + shop promo card).
 * Kept inside the mini-game folder so the host page CSS is untouched.
 */
export const BERRIES3D_STYLE_ID = 'berries3dStyles';

export const BERRIES3D_STYLES = `
.b3d-root {
  position: fixed;
  inset: 0;
  z-index: 1150;
  display: none;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: radial-gradient(circle at 50% 30%, rgba(24, 16, 48, 0.92), rgba(3, 7, 14, 0.96));
  backdrop-filter: blur(3px);
}
.b3d-root.open { display: flex; }
.b3d-shell {
  width: min(900px, 96vw);
  max-height: 94vh;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #161033 0%, #0a1020 100%);
  border: 3px solid var(--arcade-chassis-border, #1e3a5f);
  border-radius: var(--radius-lg, 16px);
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(244, 63, 94, 0.18);
  overflow: hidden;
}
.b3d-header {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 16px;
  background: linear-gradient(180deg, #241a4d 0%, #160f33 100%);
  border-bottom: 2px solid var(--arcade-chassis-border, #1e3a5f);
}
.b3d-back {
  padding: 8px 14px;
  border-radius: var(--radius-sm, 8px);
  border: 2px solid #4c3a8a;
  background: #2a1f58;
  color: #ede9fe;
  font-weight: 700;
  font-size: 0.85rem;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.b3d-back:hover,
.b3d-back:focus-visible { background: #3b2a78; border-color: #a78bfa; }
.b3d-title {
  margin: 0;
  font-family: var(--font-logo, inherit);
  font-size: 1.3rem;
  color: #fff;
  letter-spacing: 0.3px;
}
.b3d-hud {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 16px;
  border-radius: 999px;
  background: rgba(225, 29, 72, 0.16);
  border: 2px solid rgba(244, 63, 94, 0.55);
  color: #ffe4e6;
  font-family: var(--font-display, inherit);
  font-size: 1.25rem;
  font-weight: 800;
  line-height: 1;
}
.b3d-hud .b3d-cherries { font-size: 1.5rem; filter: drop-shadow(0 2px 4px rgba(225, 29, 72, 0.5)); }
.b3d-count { min-width: 2.2em; text-align: center; }
.b3d-stage {
  position: relative;
  width: 100%;
  aspect-ratio: 4 / 3;
  max-height: 58vh;
  background: #02050b;
  overflow: hidden;
}
.b3d-video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transform: scaleX(-1);
  background: #02050b;
}
.b3d-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px;
  pointer-events: none;
  background: linear-gradient(180deg, transparent 45%, rgba(3, 7, 14, 0.82) 100%);
}
.b3d-hint {
  align-self: center;
  max-width: 92%;
  padding: 9px 18px;
  border-radius: 999px;
  background: rgba(9, 17, 32, 0.86);
  border: 2px solid rgba(56, 189, 248, 0.45);
  color: #e0f2fe;
  font-weight: 700;
  font-size: 0.95rem;
  text-align: center;
  transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
}
.b3d-hint--almost { border-color: #f59e0b; color: #fde68a; background: rgba(69, 26, 3, 0.86); }
.b3d-hint--deep { border-color: #a78bfa; color: #ede9fe; }
.b3d-hint--counted {
  border-color: #4ade80;
  color: #dcfce7;
  background: rgba(6, 78, 59, 0.9);
  box-shadow: 0 0 18px rgba(74, 222, 128, 0.55);
}
.b3d-hint--noPose { border-color: #f43f5e; color: #ffe4e6; }
.b3d-meter {
  align-self: center;
  width: min(340px, 70%);
  height: 10px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.28);
  overflow: hidden;
}
.b3d-meter-fill {
  height: 100%;
  width: 0%;
  border-radius: inherit;
  background: linear-gradient(90deg, #38bdf8 0%, #a78bfa 60%, #4ade80 100%);
  transition: width 0.08s linear;
}
.b3d-footer {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  padding: 10px 16px;
  background: linear-gradient(180deg, #120d2a 0%, #0a1020 100%);
  border-top: 2px solid var(--arcade-chassis-border, #1e3a5f);
}
.b3d-technique {
  flex: 1 1 320px;
  min-width: 0;
  font-size: 0.78rem;
  color: #cbd5e1;
}
.b3d-technique-title {
  font-weight: 800;
  color: #c4b5fd;
  text-transform: uppercase;
  letter-spacing: 0.7px;
  font-size: 0.72rem;
  margin-bottom: 3px;
}
.b3d-technique ul { margin: 0; padding-left: 18px; line-height: 1.45; }
.b3d-wallet {
  padding: 6px 14px;
  border-radius: var(--radius-md, 10px);
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.45);
  color: #fde68a;
  font-family: var(--font-display, inherit);
  font-weight: 800;
  font-size: 1rem;
  white-space: nowrap;
}
.b3d-panel {
  position: absolute;
  inset: 0;
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 24px;
  text-align: center;
  color: #e2e8f0;
  background: rgba(3, 7, 14, 0.9);
  pointer-events: auto;
}
.b3d-panel--visible { display: flex; }
.b3d-panel-text { max-width: 420px; font-weight: 700; line-height: 1.45; }
.b3d-retry {
  padding: 8px 20px;
  border-radius: var(--radius-sm, 8px);
  border: 2px solid #38bdf8;
  background: #0c4a6e;
  color: #e0f2fe;
  font-weight: 800;
  cursor: pointer;
}
.b3d-retry:hover { background: #075985; }
.b3d-shop-card { border-color: rgba(244, 63, 94, 0.55); }
.b3d-shop-card .shop-card-emoji {
  font-size: 0;
}
.b3d-shop-btn {
  margin-top: auto;
  padding: 9px 14px;
  border-radius: var(--radius-md, 10px);
  border: 2px solid #f43f5e;
  background: linear-gradient(180deg, #fb7185 0%, #be123c 100%);
  color: #fff;
  font-weight: 800;
  font-size: 0.9rem;
  cursor: pointer;
  transition: filter 0.15s ease, transform 0.1s ease;
}
.b3d-shop-btn:hover,
.b3d-shop-btn:focus-visible { filter: brightness(1.12); }
.b3d-shop-btn:active { transform: scale(0.98); }
.b3d-shop-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 0.68rem;
  font-weight: 800;
  background: rgba(244, 63, 94, 0.18);
  border: 1px solid rgba(244, 63, 94, 0.5);
  color: #fecdd3;
}
`;

/** Inject the mini-game stylesheet once per document. */
export function ensureBerries3DStyles(doc: Document): void {
  if (doc.getElementById(BERRIES3D_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = BERRIES3D_STYLE_ID;
  style.textContent = BERRIES3D_STYLES;
  doc.head.appendChild(style);
}
