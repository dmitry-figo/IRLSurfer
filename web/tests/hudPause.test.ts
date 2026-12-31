import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  HUD_PAUSE_BTN_SIZE,
  drawHudPauseButton,
  hoverHudPause,
  hudPauseButtonRect,
  hudPauseHintRect,
  hudPauseHintText,
  hudPauseMode,
} from '../src/hudPause';
import { HUD_PAUSE_SLOT_W, layoutHud, speedPillRect } from '../src/hudLayout';
import { setLang, t } from '../src/i18n';

function mockCtx(): { ctx: CanvasRenderingContext2D; ops: string[]; texts: string[] } {
  const ops: string[] = [];
  const texts: string[] = [];
  const target: Record<string, unknown> = {
    fillText(text: string) {
      texts.push(String(text));
      ops.push('fillText');
      return undefined;
    },
  };
  const ctx = new Proxy(target, {
    get(obj, prop) {
      if (prop in obj) return obj[prop as string];
      const fn = (..._args: unknown[]) => {
        ops.push(String(prop));
        return undefined;
      };
      obj[prop as string] = fn;
      return fn;
    },
    set(obj, prop, value) {
      obj[prop as string] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, ops, texts };
}

describe('HUD pause / play button', () => {
  const HUD_X = 16;
  const HUD_W = 768;
  const HUD_Y = 12;

  it('shows pause while playing and play on pause or out of game', () => {
    expect(hudPauseMode(false, false)).toBe('pause');
    expect(hudPauseMode(true, false)).toBe('play');
    expect(hudPauseMode(false, true)).toBe('play');
    expect(hudPauseMode(true, true)).toBe('play');
  });

  it('hints «Приостановить» for pause and «Играть» for play', () => {
    setLang('ru');
    expect(hudPauseHintText('pause')).toBe('Приостановить');
    expect(hudPauseHintText('play')).toBe('Играть');
    setLang('en');
    expect(hudPauseHintText('pause').length).toBeGreaterThan(0);
    expect(hudPauseHintText('play').length).toBeGreaterThan(0);
    setLang('ru');
  });

  it('sits at the right end of the HUD bar, centered vertically', () => {
    const btn = hudPauseButtonRect(HUD_X, HUD_Y, HUD_W);
    expect(btn.w).toBe(HUD_PAUSE_BTN_SIZE);
    expect(btn.h).toBe(HUD_PAUSE_BTN_SIZE);
    expect(btn.x + btn.w).toBeLessThanOrEqual(HUD_X + HUD_W);
    expect(btn.x + btn.w).toBeGreaterThanOrEqual(HUD_X + HUD_W - 16);
    const midY = btn.y + btn.h / 2;
    expect(Math.abs(midY - (HUD_Y + 25))).toBeLessThanOrEqual(1);
  });

  it('keeps the speed pill and hint outside the button slot', () => {
    const l = layoutHud({
      hudX: HUD_X,
      hudW: HUD_W,
      scoreX: 90,
      scoreW: 120,
      coinsW: 90,
      levelTextW: 100,
      bestW: 120,
      comboTextW: 60,
      pauseBtnSlotW: HUD_PAUSE_SLOT_W,
    });
    const pill = speedPillRect(l, HUD_Y);
    const btn = hudPauseButtonRect(HUD_X, HUD_Y, HUD_W);
    expect(pill.x + pill.w).toBeLessThanOrEqual(btn.x - 4);
    expect(l.cruiseX).toBe(pill.x);
  });

  it('clamps the hover tooltip inside the HUD bar and hovers button + tooltip', () => {
    const btn = hudPauseButtonRect(HUD_X, HUD_Y, HUD_W);
    const text = 'Приостановить';
    const hint = hudPauseHintRect(btn, HUD_X, HUD_W, text);
    expect(hint.y).toBeGreaterThan(btn.y + btn.h);
    expect(hint.x).toBeGreaterThanOrEqual(HUD_X);
    expect(hint.x + hint.w).toBeLessThanOrEqual(HUD_X + HUD_W);
    const inBtn = { x: btn.x + btn.w / 2, y: btn.y + btn.h / 2 };
    const inHint = { x: hint.x + hint.w / 2, y: hint.y + hint.h / 2 };
    expect(hoverHudPause(btn, hint, inBtn.x, inBtn.y)).toBe(true);
    expect(hoverHudPause(btn, hint, inHint.x, inHint.y)).toBe(true);
    expect(hoverHudPause(btn, hint, 5, 5)).toBe(false);
  });

  it('draws two pause bars while playing and a play triangle otherwise', () => {
    const btn = hudPauseButtonRect(HUD_X, HUD_Y, HUD_W);
    const hintText = 'Приостановить';
    const hint = hudPauseHintRect(btn, HUD_X, HUD_W, hintText);

    const pause = mockCtx();
    drawHudPauseButton(pause.ctx, btn, hint, 'pause', hintText, false);
    const pauseBars = pause.ops.filter((op) => op === 'fillRect').length;
    expect(pauseBars).toBeGreaterThanOrEqual(2);
    expect(pause.ops).not.toContain('lineTo');
    expect(pause.texts.join(' ')).not.toContain('Приостановить');

    const play = mockCtx();
    drawHudPauseButton(play.ctx, btn, hint, 'play', 'Играть', false);
    expect(play.ops).toContain('lineTo');
    expect(play.ops.filter((op) => op === 'fillRect').length).toBeLessThan(2);

    // hint text appears only on hover
    const hovered = mockCtx();
    drawHudPauseButton(hovered.ctx, btn, hint, 'pause', hintText, true);
    expect(hovered.texts).toContain('Приостановить');
  });

  it('wires the HUD button to the same pause action as the P hotkey', () => {
    const read = (rel: string): string =>
      readFileSync(path.resolve(__dirname, '../src', rel), 'utf-8');
    const gameSrc = read('game.ts');
    const mainSrc = read('main.ts');
    const hudPauseSrc = read('hudPause.ts');
    expect(gameSrc).toContain('hudPauseMode(this.state.isPaused, this.state.isGameOver)');
    expect(gameSrc).toContain('onHudPauseClick');
    expect(hudPauseSrc).toContain("t('hud.pauseHint')");
    expect(hudPauseSrc).toContain("t('hud.playHint')");
    expect(mainSrc).toContain('game.onHudPauseClick');
    expect(mainSrc).toMatch(/onHudPauseClick = \(\) => \{[\s\S]{0,400}togglePause\(\)/);
    expect(mainSrc).toMatch(/onHudPauseClick = \(\) => \{[\s\S]{0,400}game\.restart\(\)/);
    setLang('ru');
    expect(t('hud.pauseHint')).toBe('Приостановить');
    expect(t('hud.playHint')).toBe('Играть');
  });
});
