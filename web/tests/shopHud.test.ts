import { describe, it, expect, beforeEach } from 'vitest';
import {
  coinsIndicatorRect,
  drawShopHoverButton,
  hoverShopEntry,
  shopButtonRect,
} from '../src/shopHud';
import { HUD_X, skinMenuLayout, hudScoreX } from '../src/skinMenu';
import { layoutHud } from '../src/hudLayout';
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

const layout = () => {
  const menu = skinMenuLayout();
  return layoutHud({
    hudX: HUD_X,
    hudW: 768,
    scoreX: hudScoreX(menu),
    scoreW: 100,
    coinsW: 140,
    levelTextW: 30,
    bestW: 110,
    comboTextW: 60,
  });
};

describe('HUD "Монеты" shop entry', () => {
  beforeEach(() => setLang('ru'));

  it('labels the hover button «В магазин»', () => {
    expect(t('shop.open')).toContain('В магазин');
    setLang('en');
    expect(t('shop.open')).toContain('shop');
    setLang('ru');
  });

  it('covers the coins indicator and places the button right under it', () => {
    const l = layout();
    const hudY = 12;
    const coins = coinsIndicatorRect(l, hudY, 140);
    expect(coins.x).toBeLessThanOrEqual(l.starfishX);
    expect(coins.x + coins.w).toBeGreaterThanOrEqual(l.starfishX + 140);
    const btn = shopButtonRect(l, hudY, 120);
    expect(btn.y).toBeGreaterThanOrEqual(hudY + 50);
    expect(btn.x).toBeGreaterThanOrEqual(coins.x);
    expect(btn.x + btn.w).toBeLessThanOrEqual(HUD_X + 768);
  });

  it('reveals the button only while hovering the coins indicator or the button', () => {
    const l = layout();
    const hudY = 12;
    const coins = coinsIndicatorRect(l, hudY, 140);
    const btn = shopButtonRect(l, hudY, 120);
    const inCoins = { x: coins.x + coins.w / 2, y: coins.y + coins.h / 2 };
    const inBtn = { x: btn.x + btn.w / 2, y: btn.y + btn.h / 2 };
    expect(hoverShopEntry(l, hudY, 140, 120, inCoins.x, inCoins.y)).toBe(true);
    expect(hoverShopEntry(l, hudY, 140, 120, inBtn.x, inBtn.y)).toBe(true);
    expect(hoverShopEntry(l, hudY, 140, 120, 700, 400)).toBe(false);
    expect(hoverShopEntry(l, hudY, 140, 120, 10, 10)).toBe(false);
  });

  it('draws the hover button caption without throwing', () => {
    const l = layout();
    const btn = shopButtonRect(l, 12, 120);
    const { ctx, texts } = mockCtx();
    expect(() => drawShopHoverButton(ctx, btn)).not.toThrow();
    expect(texts).toEqual([t('shop.open')]);
  });
});
