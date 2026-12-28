import { describe, it, expect, beforeEach } from 'vitest';
import {
  HUD_H,
  HUD_X,
  HUD_Y,
  SKIN_MENU_ORDER,
  drawHatIcon,
  drawSkinMenu,
  drawSkinMenuButton,
  hitSkinMenu,
  hudScoreX,
  skinMenuHint,
  skinMenuLayout,
} from '../src/skinMenu';
import { setLang } from '../src/i18n';
import { Skin } from '../src/skins';

function mockCtx(): { ctx: CanvasRenderingContext2D; texts: string[] } {
  const texts: string[] = [];
  const target: Record<string, unknown> = {
    fillText(text: string) {
      texts.push(String(text));
    },
  };
  const ctx = new Proxy(target, {
    get(obj, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
        return () => ({ addColorStop() {} });
      }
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

describe('Skin menu (in-game hat switcher)', () => {
  beforeEach(() => setLang('ru'));

  it('lists hats top to bottom: Winter, New Year, Christmas, California', () => {
    expect(SKIN_MENU_ORDER).toEqual(['winter', 'newyear', 'christmas', 'classic']);
    const layout = skinMenuLayout();
    expect(layout.items.map((i) => i.skin)).toEqual([
      'winter',
      'newyear',
      'christmas',
      'classic',
    ]);
    // stacked strictly top to bottom, no overlaps
    for (let i = 1; i < layout.items.length; i++) {
      expect(layout.items[i].rect.y).toBeGreaterThanOrEqual(
        layout.items[i - 1].rect.y + layout.items[i - 1].rect.h,
      );
    }
  });

  it('shows the localized skin name as the hint', () => {
    expect(skinMenuHint('winter')).toBe('Зима');
    expect(skinMenuHint('newyear')).toBe('Новый год');
    expect(skinMenuHint('christmas')).toBe('Рождество');
    expect(skinMenuHint('classic')).toBe('Калифорния');
    setLang('en');
    expect(skinMenuHint('winter')).toBe('Winter');
    expect(skinMenuHint('classic')).toBe('California');
    setLang('ru');
  });

  it('keeps the hat button inside the top scoreboard bar and opens the menu below it', () => {
    const layout = skinMenuLayout();
    const b = layout.button;
    expect(b.x).toBeGreaterThanOrEqual(HUD_X);
    expect(b.y).toBeGreaterThanOrEqual(HUD_Y);
    expect(b.y + b.h).toBeLessThanOrEqual(HUD_Y + HUD_H);
    // the menu drops down under the HUD bar, all rows inside the menu panel
    expect(layout.menu.y).toBeGreaterThanOrEqual(HUD_Y + HUD_H);
    for (const item of layout.items) {
      expect(item.rect.x).toBeGreaterThanOrEqual(layout.menu.x);
      expect(item.rect.x + item.rect.w).toBeLessThanOrEqual(layout.menu.x + layout.menu.w);
      expect(item.rect.y).toBeGreaterThanOrEqual(layout.menu.y);
      expect(item.rect.y + item.rect.h).toBeLessThanOrEqual(layout.menu.y + layout.menu.h);
    }
    // the score text starts to the right of the hat button
    expect(hudScoreX(layout)).toBeGreaterThan(b.x + b.w);
  });

  it('hit-tests the hat button and every menu row', () => {
    const layout = skinMenuLayout();
    const b = layout.button;
    expect(hitSkinMenu(layout, b.x + b.w / 2, b.y + b.h / 2)).toEqual({ kind: 'button' });
    for (const item of layout.items) {
      const cx = item.rect.x + item.rect.w / 2;
      const cy = item.rect.y + item.rect.h / 2;
      expect(hitSkinMenu(layout, cx, cy)).toEqual({ kind: 'item', skin: item.skin });
    }
    // padding inside the panel and clicks far away activate nothing
    expect(hitSkinMenu(layout, layout.menu.x + 2, layout.menu.y + layout.menu.h / 2)).toBeNull();
    expect(hitSkinMenu(layout, layout.button.x + layout.button.w / 2, layout.menu.y - 2)).toBeNull();
    expect(hitSkinMenu(layout, 700, 500)).toBeNull();
    expect(hitSkinMenu(layout, 0, 0)).toBeNull();
  });

  it('draws a hat icon for every skin without throwing', () => {
    const skins: Skin[] = ['classic', 'christmas', 'newyear', 'winter'];
    for (const skin of skins) {
      const { ctx } = mockCtx();
      expect(() => drawHatIcon(ctx, skin, 40, 34, 24)).not.toThrow();
    }
  });

  it('draws the closed/open button and the open menu with all four hints', () => {
    const layout = skinMenuLayout();
    const closed = mockCtx();
    expect(() =>
      drawSkinMenuButton(closed.ctx, 'winter', layout.button, false),
    ).not.toThrow();
    expect(closed.texts).toHaveLength(0);

    const open = mockCtx();
    expect(() => drawSkinMenu(open.ctx, layout, 'newyear', true)).not.toThrow();
    expect(open.texts).toEqual(['Зима', 'Новый год', 'Рождество', 'Калифорния']);

    const hidden = mockCtx();
    drawSkinMenu(hidden.ctx, layout, 'newyear', false);
    expect(hidden.texts).toHaveLength(0);
  });
});
