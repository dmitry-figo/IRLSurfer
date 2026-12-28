import { describe, it, expect } from 'vitest';
import {
  OBSTACLE_SIGN_KEYS,
  SIGN_OPACITY,
  drawObstacleSign,
  signStyle,
  type SignSkin,
} from '../src/obstacleSigns';
import { t } from '../src/i18n';

interface Recorder {
  ctx: CanvasRenderingContext2D;
  fills: string[];
  strokes: string[];
  texts: string[];
  textFills: string[];
  outlined: string[];
  outlineStrokes: string[];
  alphas: number[];
}

function recorder(): Recorder {
  const fills: string[] = [];
  const strokes: string[] = [];
  const texts: string[] = [];
  const textFills: string[] = [];
  const outlined: string[] = [];
  const outlineStrokes: string[] = [];
  const alphas: number[] = [];
  const state: Record<string, unknown> = { fillStyle: '', strokeStyle: '' };
  const target: Record<string, unknown> = {
    fill() {
      fills.push(String(state.fillStyle));
      alphas.push(Number(state.globalAlpha ?? 1));
    },
    stroke() {
      strokes.push(String(state.strokeStyle));
    },
    fillText(text: string) {
      texts.push(text);
      textFills.push(String(state.fillStyle));
    },
    strokeText(text: string) {
      outlined.push(text);
      outlineStrokes.push(String(state.strokeStyle));
    },
    measureText: (text: string) => ({ width: text.length * 8 }),
  };
  const ctx = new Proxy(target, {
    get(obj, prop) {
      if (prop in obj) return obj[prop as string];
      if (prop in state) return state[prop as string];
      return () => {};
    },
    set(obj, prop, value) {
      if (prop === 'fillStyle' || prop === 'strokeStyle' || prop === 'globalAlpha') {
        state[prop as string] = value;
      } else obj[prop as string] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, fills, strokes, texts, textFills, outlined, outlineStrokes, alphas };
}

const WINTER_SKINS: SignSkin[] = ['christmas', 'newyear', 'winter'];
const BANNED_WARM = ['#fed7aa', '#f97316', '#f59e0b', '#fbbf24', '#fde68a', '#fef08a'];

describe('Obstacle hint badges', () => {
  it('maps the three prompts to jump / duck / dodge i18n keys with arrows', () => {
    expect(OBSTACLE_SIGN_KEYS.jump).toBe('obs.leapSign');
    expect(OBSTACLE_SIGN_KEYS.duck).toBe('obs.shackSign');
    expect(OBSTACLE_SIGN_KEYS.dodge).toBe('obs.carveSign');
    for (const kind of Object.keys(OBSTACLE_SIGN_KEYS) as Array<keyof typeof OBSTACLE_SIGN_KEYS>) {
      const ru = t(OBSTACLE_SIGN_KEYS[kind]);
      expect(ru, `${kind} ru label carries arrows`).toMatch(/[▲▼◀▶]/);
    }
  });

  it('gives every skin its own palette without warm colors on winter skins', () => {
    const skins: SignSkin[] = ['classic', 'christmas', 'newyear', 'winter'];
    const plates = new Set(skins.map((skin) => signStyle(skin).plate));
    expect(plates.size).toBe(4);
    for (const skin of WINTER_SKINS) {
      const st = signStyle(skin);
      const all = `${st.plate} ${st.border} ${st.outline} ${st.text}`.toLowerCase();
      for (const warm of BANNED_WARM) {
        expect(all, `${skin} must not use ${warm}`).not.toContain(warm);
      }
    }
  });

  it('classic dodge badge is high-contrast (dark plate, bright border, white text)', () => {
    const st = signStyle('classic');
    expect(st.text).toBe('#ffffff');
    expect(st.plate).toMatch(/rgba\(8, 47, 73/);
    expect(st.border).toBe('#7dd3fc');
  });

  it('draws the badge 30% transparent (70% opaque)', () => {
    expect(SIGN_OPACITY).toBe(0.7);
    const r = recorder();
    drawObstacleSign(r.ctx, '▲ ПРЫЖОК ▲', 60, 40, 1, 'classic');
    expect(r.alphas.length).toBeGreaterThan(0);
    for (const a of r.alphas) expect(a).toBe(0.7);
  });

  it('draws an outlined badge: plate fill, border stroke, stroked + filled text', () => {
    for (const skin of ['classic', 'christmas', 'newyear', 'winter'] as SignSkin[]) {
      const r = recorder();
      const st = signStyle(skin);
      drawObstacleSign(r.ctx, 'ОБХОД ◀▶', 120, 80, 1, skin);
      expect(r.fills).toContain(st.plate);
      expect(r.textFills).toContain(st.text);
      expect(r.strokes).toContain(st.border);
      for (const c of r.outlineStrokes) expect(c).toBe(st.outline);
      expect(r.texts).toEqual(['ОБХОД ◀▶']);
      expect(r.outlined).toEqual(['ОБХОД ◀▶']);
    }
  });
});
