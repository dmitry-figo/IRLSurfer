import { describe, it, expect } from 'vitest';
import { SURFER_SKIN, drawStreetCap, drawSurferHead } from '../src/surferLook';
import { drawHatIcon, skinMenuLayout } from '../src/skinMenu';

interface Recorder {
  ctx: CanvasRenderingContext2D;
  fills: string[];
  strokes: string[];
  fillsAfterBegin: string[];
  fillRectCalls: number;
}

function recorder(): Recorder {
  const fills: string[] = [];
  const strokes: string[] = [];
  const fillsAfterBegin: string[] = [];
  const state: Record<string, unknown> = { fillStyle: '', strokeStyle: '' };
  let fillRectCalls = 0;
  const target: Record<string, unknown> = {
    fill() {
      fills.push(String(state.fillStyle));
      fillsAfterBegin.push(String(state.fillStyle));
    },
    stroke() {
      strokes.push(String(state.strokeStyle));
    },
    fillRect() {
      fillRectCalls++;
    },
    fillText() {},
  };
  const ctx = new Proxy(target, {
    get(obj, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
        return () => ({ addColorStop() {} });
      }
      if (prop in obj) return obj[prop as string];
      if (prop in state) return state[prop as string];
      return () => {};
    },
    set(obj, prop, value) {
      if (prop === 'fillStyle' || prop === 'strokeStyle') state[prop as string] = value;
      else obj[prop as string] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, fills, strokes, fillsAfterBegin, fillRectCalls };
}

describe('California surfer head & backwards cap', () => {
  it('draws head with no black glass/strap rectangles', () => {
    for (const scale of [1, 6.5 / 7.5]) {
      const r = recorder();
      expect(() => drawSurferHead(r.ctx, scale)).not.toThrow();
      expect(r.fillRectCalls, 'no rectangular blocks on the face/cap').toBe(0);
      expect(r.fills).not.toContain('#0f172a');
      expect(r.strokes).not.toContain('#0f172a');
    }
  });

  it('marks the face with skin, eye, brow/nose/smile strokes and the cap', () => {
    const r = recorder();
    drawSurferHead(r.ctx, 1);
    expect(r.fills).toContain(SURFER_SKIN);
    expect(r.fills).toContain('#1f2937'); // eye
    expect(r.strokes).toContain('#d97706'); // nose
    expect(r.strokes).toContain('#7c2d12'); // brow & smile
    expect(r.fills).toContain('#ef4444'); // cap crown
    expect(r.fills).toContain('#dc2626'); // backwards visor
  });

  it('leaves no animated hair blobs above/on the face', () => {
    const r = recorder();
    drawSurferHead(r.ctx, 1);
    // only the face, ear, eye, cheek and cap are painted: no yellow blobs at all
    expect(r.fills).not.toContain('#fcd34d');
    expect(r.fills).not.toContain('#fef08a');
    expect(r.fills.filter((c) => c === '#fed7aa')).toHaveLength(1);
    expect(r.fills.filter((c) => c === '#fcd9b6')).toHaveLength(1);
  });

  it('skin menu shows the exact same backwards cap (shared art, no dark box)', () => {
    const cap = recorder();
    drawStreetCap(cap.ctx);
    expect(cap.fillRectCalls).toBe(0);
    expect(cap.fills).toContain('#ef4444');
    expect(cap.fills).toContain('#dc2626');

    const icon = recorder();
    drawHatIcon(icon.ctx, 'classic', 40, 34, 24);
    expect(icon.fillRectCalls).toBe(0);
    expect(icon.fills).toContain('#ef4444');
    expect(icon.fills).toContain('#dc2626');
    // the hair/skin of the head must not leak into the cap icon
    expect(icon.fills).not.toContain('#fcd34d');
    expect(icon.fills).not.toContain(SURFER_SKIN);

    // and the geometry of the dropdown is untouched
    expect(skinMenuLayout().items).toHaveLength(4);
  });
});
