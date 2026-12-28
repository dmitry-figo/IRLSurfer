import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  drawSkinMenuButtonHint,
  hoverSkinMenuHint,
  skinButtonHint,
  skinMenuButtonHintRect,
  skinMenuLayout,
} from '../src/skinMenu';
import { setLang, t } from '../src/i18n';

function mockCtx(): { ctx: CanvasRenderingContext2D; texts: string[] } {
  const texts: string[] = [];
  const target: Record<string, unknown> = {
    fillText(text: string) {
      texts.push(String(text));
    },
  };
  const ctx = new Proxy(target, {
    get(obj, prop) {
      if (prop in obj) return obj[prop as string];
      return () => {};
    },
    set(obj, prop, value) {
      obj[prop as string] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, texts };
}

describe('Skin button hint ("Скин") in the top HUD bar', () => {
  beforeEach(() => setLang('ru'));

  it('localizes the hint as Скин / Skin', () => {
    expect(t('hud.skin')).toBe('Скин');
    setLang('en');
    expect(t('hud.skin')).toBe('Skin');
    setLang('ru');
  });

  it('names both the word Скин and the active skin in the hint', () => {
    expect(skinButtonHint('winter')).toBe('Скин: Зима');
    expect(skinButtonHint('newyear')).toBe('Скин: Новый год');
    expect(skinButtonHint('christmas')).toBe('Скин: Рождество');
    expect(skinButtonHint('classic')).toBe('Скин: Калифорния');
    setLang('en');
    expect(skinButtonHint('winter')).toBe('Skin: Winter');
    expect(skinButtonHint('classic')).toBe('Skin: California');
    setLang('ru');
  });

  it('widens the chip for longer skin names', () => {
    const layout = skinMenuLayout();
    const short = skinMenuButtonHintRect(layout, 'winter');
    const long = skinMenuButtonHintRect(layout, 'classic');
    expect(long.w).toBeGreaterThan(short.w);
    // both chips start at the hat button's left edge and stay on screen
    const b = layout.button;
    expect(short.x).toBe(b.x);
    expect(long.x).toBe(b.x);
    expect(short.x).toBeGreaterThanOrEqual(4);
    expect(long.x).toBeGreaterThanOrEqual(4);
  });

  it('places the hint chip right under the hat button, clear of it', () => {
    const layout = skinMenuLayout();
    const hint = skinMenuButtonHintRect(layout, 'winter');
    const b = layout.button;
    expect(hint.y).toBeGreaterThanOrEqual(b.y + b.h);
    expect(hint.h).toBeGreaterThan(0);
    // aligned with the hat button's left edge, never pushed off screen
    expect(hint.x).toBeGreaterThanOrEqual(4);
    expect(hint.x).toBeLessThanOrEqual(b.x);
    expect(hint.w).toBeGreaterThanOrEqual(b.w);
  });

  it('draws exactly one caption with Скин + the active skin name', () => {
    const layout = skinMenuLayout();
    const ru = mockCtx();
    drawSkinMenuButtonHint(ru.ctx, layout, 'winter');
    expect(ru.texts).toEqual(['Скин: Зима']);

    const ruClassic = mockCtx();
    drawSkinMenuButtonHint(ruClassic.ctx, layout, 'classic');
    expect(ruClassic.texts).toEqual(['Скин: Калифорния']);

    setLang('en');
    const en = mockCtx();
    drawSkinMenuButtonHint(en.ctx, layout, 'newyear');
    expect(en.texts).toEqual(['Skin: New Year']);
    setLang('ru');
  });

  it('is wired into the in-game HUD and shows only while hovered', () => {
    const src = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(src).toContain('drawSkinMenuButtonHint');
    expect(src).toContain('hoverSkinMenuHint');
    // pointer position is tracked on the canvas
    expect(src).toMatch(/addEventListener\(\s*'mousemove'/);
    expect(src).toMatch(/addEventListener\(\s*'mouseleave'/);
    // the hint is only drawn while the pointer is over the button / hint chip
    expect(src).toMatch(/if\s*\(hovered\)\s*\{\s*drawSkinMenuButtonHint/);
  });

  it('treats the hat button and its hint chip as the hover area', () => {
    const layout = skinMenuLayout();
    const b = layout.button;
    const hint = skinMenuButtonHintRect(layout, 'winter');
    // on the button itself
    expect(hoverSkinMenuHint(layout, 'winter', b.x + b.w / 2, b.y + b.h / 2)).toBe(true);
    // on the hint chip below it (keeps the chip from flickering)
    expect(
      hoverSkinMenuHint(layout, 'winter', hint.x + hint.w / 2, hint.y + hint.h / 2),
    ).toBe(true);
    // right of the button (score text) and far away in the playfield
    expect(hoverSkinMenuHint(layout, 'winter', b.x + b.w + 40, b.y + b.h / 2)).toBe(false);
    expect(hoverSkinMenuHint(layout, 'winter', 600, 420)).toBe(false);
    // the wide «Скин: Калифорния» chip extends the hover area on its own skin
    const wide = skinMenuButtonHintRect(layout, 'classic');
    const spotX = wide.x + wide.w - 4;
    expect(hoverSkinMenuHint(layout, 'classic', spotX, wide.y + wide.h / 2)).toBe(true);
  });
});
