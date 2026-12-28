import { describe, it, expect } from 'vitest';
import {
  CAP_BRIM_Y,
  SURFER_SKIN,
  drawStreetCap,
  drawSurferHead,
} from '../src/surferLook';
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
      expect(r.fillRectCalls, 'glasses and cap are drawn as paths, not blocks').toBe(0);
    }
  });

  it('draws big glossy black Wayfarer sunglasses, nose, small mouth and the cap', () => {
    const r = recorder();
    drawSurferHead(r.ctx, 1);
    expect(r.fills).toContain(SURFER_SKIN);
    // two thick black acetate frames + two dark glass insets = glossy Wayfarer
    // (plus the continuous top bar and the bridge)
    expect(r.fills.filter((c) => c === '#0a0a0d')).toHaveLength(4);
    expect(r.fills.filter((c) => c === '#1a1d24')).toHaveLength(2);
    // glossy reflection bands are stroked in semi-transparent white
    expect(r.strokes).toContain('rgba(255, 255, 255, 0.6)');
    expect(r.strokes).toContain('rgba(255, 255, 255, 0.3)');
    expect(r.strokes).toContain('#d97706'); // nose
    expect(r.strokes).toContain('#7c2d12'); // small mouth
    expect(r.fills).toContain('#ef4444'); // cap crown
    expect(r.fills).toContain('#dc2626'); // backwards visor
    // no eye whites or teeth visible around the sunglasses
    expect(r.fills).not.toContain('#ffffff');
  });

  it('keeps the mouth small and compact', () => {
    const spans: Array<{ minX: number; maxX: number; minY: number; maxY: number }> = [];
    let cur = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    let style = '';
    const add = (x: number, y: number) => {
      cur.minX = Math.min(cur.minX, x);
      cur.maxX = Math.max(cur.maxX, x);
      cur.minY = Math.min(cur.minY, y);
      cur.maxY = Math.max(cur.maxY, y);
    };
    const target: Record<string, unknown> = {
      beginPath() {
        cur = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
      },
      moveTo: add,
      lineTo: add,
      quadraticCurveTo(cx: number, cy: number, x: number, y: number) {
        add(cx, cy);
        add(x, y);
      },
      arc() {},
      ellipse() {},
      fill() {},
      stroke() {
        if (style === '#7c2d12' && Number.isFinite(cur.maxX)) spans.push({ ...cur });
      },
    };
    const ctx = new Proxy(target, {
      get(obj, prop) {
        if (prop in obj) return obj[prop as string];
        return () => {};
      },
      set(obj, prop, value) {
        if (prop === 'strokeStyle') style = String(value);
        else obj[prop as string] = value;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;

    drawSurferHead(ctx, 1);
    const mouth = spans.find((s) => s.minY > 3.5);
    expect(mouth, 'mouth stroke present').toBeDefined();
    expect(mouth!.maxX - mouth!.minX).toBeLessThanOrEqual(2.5);
    expect(mouth!.maxY - mouth!.minY).toBeLessThanOrEqual(1.0);
    // centered horizontally on the face (head center is x = 0)
    expect(Math.abs((mouth!.minX + mouth!.maxX) / 2)).toBeLessThanOrEqual(0.25);
  });

  it('stacks head layers top-down: cap → glasses → face, glasses span full width', () => {
    interface Box {
      color: string;
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
    }
    const boxes: Box[] = [];
    let style = '';
    let cur = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    const add = (x: number, y: number) => {
      cur.minX = Math.min(cur.minX, x);
      cur.maxX = Math.max(cur.maxX, x);
      cur.minY = Math.min(cur.minY, y);
      cur.maxY = Math.max(cur.maxY, y);
    };
    const reset = () => {
      cur = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    };
    const target: Record<string, unknown> = {
      beginPath: reset,
      moveTo: add,
      lineTo: add,
      quadraticCurveTo(cx: number, cy: number, x: number, y: number) {
        add(cx, cy);
        add(x, y);
      },
      arc(x: number, y: number, r: number) {
        add(x - r, y - r);
        add(x + r, y + r);
      },
      ellipse(
        x: number,
        y: number,
        rx: number,
        ry: number,
        _rot: number,
        start = 0,
        end = Math.PI * 2,
      ) {
        if (start === Math.PI && end === Math.PI * 2) {
          // upper-half arc: endpoints + top only (the bottom is never drawn)
          add(x - rx, y);
          add(x + rx, y);
          add(x, y - ry);
        } else {
          add(x - rx, y - ry);
          add(x + rx, y + ry);
        }
      },
      clip() {},
      save() {},
      restore() {},
      fill() {
        if (style && Number.isFinite(cur.maxX)) boxes.push({ color: style, ...cur });
      },
      stroke() {
        if (style && Number.isFinite(cur.maxX)) boxes.push({ color: style, ...cur });
      },
    };
    const ctx = new Proxy(target, {
      get(obj, prop) {
        if (prop in obj) return obj[prop as string];
        return () => {};
      },
      set(obj, prop, value) {
        if (prop === 'fillStyle' || prop === 'strokeStyle') style = String(value);
        else obj[prop as string] = value;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;

    drawSurferHead(ctx, 1);

    const black = boxes.filter((b) => b.color === '#0a0a0d');
    expect(black.length).toBeGreaterThanOrEqual(4);
    const glassXMin = Math.min(...black.map((b) => b.minX));
    const glassXMax = Math.max(...black.map((b) => b.maxX));
    const glassTop = Math.min(...black.map((b) => b.minY));
    const glassBottom = Math.max(...black.map((b) => b.maxY));
    // glasses cover the whole face width edge to edge
    expect(glassXMin).toBeLessThanOrEqual(-7.5);
    expect(glassXMax).toBeGreaterThanOrEqual(7.5);

    // cap stays above the glasses (ignoring the backwards visor behind the ear)
    const cap = boxes.filter((b) => ['#ef4444', '#dc2626', '#991b1b', '#b91c1c'].includes(b.color));
    expect(cap.length).toBeGreaterThan(0);
    const capFront = cap.filter((b) => b.maxX > -5.0);
    expect(capFront.length).toBeGreaterThan(0);
    const capFrontBottom = Math.max(...capFront.map((b) => b.maxY));
    expect(capFrontBottom).toBeLessThanOrEqual(glassTop + 0.01);
    expect(capFrontBottom).toBeLessThanOrEqual(CAP_BRIM_Y + 0.01);

    // face (mouth stroke) stays below the glasses
    const mouth = boxes.find((b) => b.color === '#7c2d12' && b.minY > 4.0);
    expect(mouth, 'mouth stroke present').toBeDefined();
    expect(mouth!.minY).toBeGreaterThan(glassBottom);
  });

  it('keeps the cap above the face: nothing below the hairline over the eyes/nose', () => {
    const points: Array<{ x: number; y: number }> = [];
    const target: Record<string, unknown> = {
      moveTo(x: number, y: number) {
        points.push({ x, y });
      },
      lineTo(x: number, y: number) {
        points.push({ x, y });
      },
      quadraticCurveTo(cx: number, cy: number, x: number, y: number) {
        points.push({ x: cx, y: cy }, { x, y });
      },
      ellipse(x: number, y: number, rx: number, ry: number) {
        // upper-half arc extremes: left/right endpoints and the top
        points.push({ x: x - rx, y }, { x: x + rx, y }, { x, y: y - ry });
      },
      arc(x: number, y: number, r: number) {
        points.push({ x, y: y - r }, { x, y: y + r });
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

    drawStreetCap(ctx);
    expect(points.length).toBeGreaterThan(4);
    // the whole cap stays above the eyes/nose/mouth
    for (const p of points) {
      expect(p.y).toBeLessThanOrEqual(CAP_BRIM_Y + 3.1);
    }
    // the only part below the hairline is the backwards visor, behind the head
    for (const p of points) {
      if (p.y > CAP_BRIM_Y) expect(p.x).toBeLessThanOrEqual(-5.5);
    }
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
