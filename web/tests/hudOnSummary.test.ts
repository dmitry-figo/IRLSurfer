import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

describe('HUD stays lit during the final report', () => {
  const src = readFileSync(path.resolve(__dirname, '../src/game.ts'), 'utf-8');

  it('draws the summary overlay before the HUD (HUD is never dimmed by it)', () => {
    const renderStart = src.indexOf('  render(): void {');
    const renderEnd = src.indexOf('  private draw', renderStart);
    const renderSrc = src.slice(renderStart, renderEnd > 0 ? renderEnd : undefined);
    const overlayAt = renderSrc.indexOf('this.drawGameOver(ctx, w, h)');
    const hudAt = renderSrc.indexOf('this.drawHUD(ctx, w)');
    expect(overlayAt).toBeGreaterThan(-1);
    expect(hudAt).toBeGreaterThan(-1);
    expect(hudAt).toBeGreaterThan(overlayAt);
  });
});
