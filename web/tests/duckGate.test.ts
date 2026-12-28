import { describe, it, expect } from 'vitest';
import { GestureEvent } from '../src/detector';
import {
  DuckGate,
  DUCK_DEEP_SW,
  DUCK_DEPTH_WINDOW_MS,
} from '../src/duckGate';

/** One detector frame: events plus the dy (shoulder widths) that produced them. */
function feed(
  gate: DuckGate,
  events: GestureEvent[],
  nowMs: number,
  dy: number,
): GestureEvent[] {
  return gate.push(events, nowMs, dy);
}

describe('DuckGate: only a deep tuck is a duck', () => {
  it('drops the DUCK of a shallow crouch-then-leap pair (journal 14.38.log)', () => {
    const gate = new DuckGate();
    // crouch dips to 0.29 sw, then the leap 0.19 s later
    expect(feed(gate, [GestureEvent.DUCK], 0, -0.29)).toEqual([]);
    expect(feed(gate, [], 70, -0.29)).toEqual([]);
    expect(feed(gate, [], 140, -0.10)).toEqual([]);
    expect(feed(gate, [GestureEvent.JUMP], 190, 0.29)).toEqual([
      GestureEvent.JUMP,
    ]);
    expect(feed(gate, [], 400, 0.30)).toEqual([]);
    expect(gate.pending).toBe(false);
  });

  it('drops a shallow crouch even without a jump following', () => {
    const gate = new DuckGate();
    feed(gate, [GestureEvent.DUCK], 0, -0.25);
    expect(feed(gate, [], 70, -0.30)).toEqual([]);
    // comes back up: the dip is over
    expect(feed(gate, [], 140, -0.18)).toEqual([]);
    expect(feed(gate, [], 300, -0.25)).toEqual([]);
    expect(gate.pending).toBe(false);
  });

  it('a 0.5 sw crouch is not a duck either (a real tuck reads ~0.8 sw)', () => {
    const gate = new DuckGate();
    expect(feed(gate, [GestureEvent.DUCK], 0, -0.24)).toEqual([]);
    expect(feed(gate, [], 70, -0.5)).toEqual([]);
    expect(feed(gate, [], 140, -0.52)).toEqual([]);
    expect(feed(gate, [], 210, -0.3)).toEqual([]);
    // the crouch is still going on (no rollback yet): the DUCK stays pending
    expect(gate.pending).toBe(true);
    // and the 0.8 sw squat it turns into is reported
    expect(feed(gate, [], 400, -0.84)).toEqual([GestureEvent.DUCK]);
    expect(gate.pending).toBe(false);
  });

  it('reports a deep tuck at once, with no delay', () => {
    const gate = new DuckGate();
    expect(feed(gate, [GestureEvent.DUCK], 0, -(DUCK_DEEP_SW + 0.05))).toEqual([
      GestureEvent.DUCK,
    ]);
    expect(feed(gate, [], 70, -0.5)).toEqual([]);
    expect(gate.pending).toBe(false);
  });

  it('reports a tuck as soon as the squat reaches the depth', () => {
    const gate = new DuckGate();
    // detector fires at 0.22 sw, the squat keeps going down
    expect(feed(gate, [GestureEvent.DUCK], 0, -0.24)).toEqual([]);
    expect(feed(gate, [], 70, -0.33)).toEqual([]);
    expect(feed(gate, [], 140, -(DUCK_DEEP_SW + 0.02))).toEqual([
      GestureEvent.DUCK,
    ]);
    expect(feed(gate, [], 210, -0.45)).toEqual([]);
  });

  it('drops a dip that never reaches the depth inside the window', () => {
    const gate = new DuckGate();
    feed(gate, [GestureEvent.DUCK], 0, -0.26);
    expect(feed(gate, [], 70, -0.30)).toEqual([]);
    expect(feed(gate, [], DUCK_DEPTH_WINDOW_MS + 10, -0.28)).toEqual([]);
    expect(gate.pending).toBe(false);
    // a later deep pose belongs to a new attempt, not this one
    expect(feed(gate, [], DUCK_DEPTH_WINDOW_MS + 80, -0.5)).toEqual([]);
  });

  it('passes lane events through untouched', () => {
    const gate = new DuckGate();
    expect(feed(gate, [GestureEvent.LANE_LEFT], 0, 0)).toEqual([
      GestureEvent.LANE_LEFT,
    ]);
    feed(gate, [GestureEvent.DUCK], 100, -0.24);
    expect(feed(gate, [GestureEvent.LANE_RIGHT], 150, -0.24)).toEqual([
      GestureEvent.LANE_RIGHT,
    ]);
  });

  it('reset() drops a pending duck', () => {
    const gate = new DuckGate();
    feed(gate, [GestureEvent.DUCK], 0, -0.26);
    gate.reset();
    expect(feed(gate, [], 70, -0.5)).toEqual([]);
    expect(gate.pending).toBe(false);
  });
});
