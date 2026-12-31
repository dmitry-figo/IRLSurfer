import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  REPORT_SHOP_BTN_H,
  REPORT_SHOP_BTN_W,
  drawReportShopButton,
  reportShopButtonRect,
  reportShopHintRect,
  hoverReportShopEntry,
} from '../src/shopHud';
import { shopReturnPlan } from '../src/shop';
import { setLang, t } from '../src/i18n';
import { GameState } from '../src/game';

function mockCtx(): { ctx: CanvasRenderingContext2D; texts: string[] } {
  const texts: string[] = [];
  const target: Record<string, unknown> = {
    fillText(text: string) {
      texts.push(String(text));
    },
    measureText(text: string) {
      return { width: String(text).length * 8 };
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

describe('Final report: cart shop entry inside the coins line', () => {
  it('labels the button with a supermarket cart icon and the urgent hint', () => {
    setLang('ru');
    expect(t('gameOver.shopBtn')).toBe('🛒');
    expect(t('gameOver.shopHint')).toBe('Срочно в магазин за покупками!');
    setLang('en');
    expect(t('gameOver.shopBtn')).toBe('🛒');
    expect(t('gameOver.shopHint').length).toBeGreaterThan(0);
    setLang('ru');
  });

  it('places the cart button right after the coins amount on the same line', () => {
    const cardX = 140;
    const cardY = 90;
    const cardW = 520;
    const textCenterX = cardX + cardW / 2;
    const coinsTextW = 280;
    const lineY = cardY + 144;
    const btn = reportShopButtonRect(textCenterX, coinsTextW, lineY);
    expect(btn.w).toBe(REPORT_SHOP_BTN_W);
    expect(btn.h).toBe(REPORT_SHOP_BTN_H);
    // immediately after the amount
    expect(btn.x).toBeGreaterThanOrEqual(textCenterX + coinsTextW / 2);
    expect(btn.x - (textCenterX + coinsTextW / 2)).toBeLessThanOrEqual(16);
    // vertically centered on the coins text line
    const btnMidY = btn.y + btn.h / 2;
    expect(Math.abs(btnMidY - (lineY - 6))).toBeLessThanOrEqual(6);
    // stays inside the card
    expect(btn.x + btn.w).toBeLessThanOrEqual(cardX + cardW);
  });

  it('clamps the hover tooltip inside the report card', () => {
    const cardX = 140;
    const cardW = 520;
    const btn = reportShopButtonRect(cardX + cardW / 2, 460, 234);
    const hint = reportShopHintRect(btn, cardX, cardW);
    expect(hint.x).toBeGreaterThanOrEqual(cardX);
    expect(hint.x + hint.w).toBeLessThanOrEqual(cardX + cardW);
    expect(hint.y).toBeGreaterThanOrEqual(btn.y + btn.h);
  });

  it('shows the hint only while hovering the button or its tooltip', () => {
    const btn = reportShopButtonRect(400, 280, 234);
    const hint = reportShopHintRect(btn, 140, 520);
    const insideBtn = { x: btn.x + btn.w / 2, y: btn.y + btn.h / 2 };
    const insideHint = { x: hint.x + hint.w / 2, y: hint.y + hint.h / 2 };
    expect(hoverReportShopEntry(btn, hint, insideBtn.x, insideBtn.y)).toBe(true);
    expect(hoverReportShopEntry(btn, hint, insideHint.x, insideHint.y)).toBe(true);
    expect(hoverReportShopEntry(btn, hint, 5, 5)).toBe(false);
    expect(hoverReportShopEntry(null, null, insideBtn.x, insideBtn.y)).toBe(false);
  });

  it('draws the cart icon always and the hint text only on hover', () => {
    setLang('ru');
    const btn = reportShopButtonRect(400, 280, 234);
    const hint = reportShopHintRect(btn, 140, 520);

    const idle = mockCtx();
    drawReportShopButton(idle.ctx, btn, hint, false);
    expect(idle.texts).toContain('🛒');
    expect(idle.texts.join(' | ')).not.toContain('Срочно в магазин за покупками!');

    const hover = mockCtx();
    drawReportShopButton(hover.ctx, btn, hint, true);
    expect(hover.texts).toContain('🛒');
    expect(hover.texts.join(' | ')).toContain('Срочно в магазин за покупками!');
  });

  it('returns to the summary after shopping (no run to resume, no skin menu)', () => {
    expect(shopReturnPlan('gameOver', null)).toEqual({
      applySkin: null,
      resume: 'none',
      resumeDelayMs: 0,
      reopenSkinMenu: false,
    });
    expect(shopReturnPlan('gameOver', 'winter')).toEqual({
      applySkin: 'winter',
      resume: 'none',
      resumeDelayMs: 0,
      reopenSkinMenu: false,
    });
  });

  it('wires the report cart button into the game click handler', () => {
    const src = readFileSync(path.resolve(__dirname, '../src/game.ts'), 'utf-8');
    expect(src).toContain('this._reportShopRect');
    expect(src).toContain('this._reportShopHintRect');
    expect(src).toContain("this.onOpenShop?.('gameOver')");
    expect(src).toContain('drawReportShopButton(');
    expect(src).toContain('reportShopButtonRect(');
    // only clickable while the summary panel is shown
    const reset = src.indexOf('this._reportShopRect = null;');
    const gated = src.indexOf('showsScorePanel(this.state.defeatElapsed)', reset);
    expect(reset).toBeGreaterThan(0);
    expect(gated).toBeGreaterThan(reset);
    expect(new GameState().isGameOver).toBe(false);
  });
});
