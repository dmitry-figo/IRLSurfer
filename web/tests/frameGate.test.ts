import { describe, it, expect } from 'vitest';
import { FrameGate } from '../src/frameGate';

describe('FrameGate', () => {
  it('passes every frame when inference is fast', () => {
    const gate = new FrameGate();
    gate.setCostEstimate(9);
    expect(gate.intervalMs).toBe(0);
    expect(gate.shouldProcess(16)).toBe(true);
    expect(gate.shouldProcess(32)).toBe(true);
    expect(gate.shouldProcess(48)).toBe(true);
  });

  it('throttles to every other frame when inference is slow', () => {
    const gate = new FrameGate();
    gate.setCostEstimate(40);
    expect(gate.intervalMs).toBeGreaterThan(33);
    // 30 Hz camera feed: 33 ms between frames -> every second one is skipped
    expect(gate.shouldProcess(0)).toBe(true);
    expect(gate.shouldProcess(33)).toBe(false);
    expect(gate.shouldProcess(66)).toBe(true);
    expect(gate.shouldProcess(99)).toBe(false);
    expect(gate.shouldProcess(132)).toBe(true);
  });

  it('recovers full rate once inference gets fast again', () => {
    const gate = new FrameGate();
    gate.setCostEstimate(40);
    expect(gate.shouldProcess(0)).toBe(true);
    gate.setCostEstimate(10);
    expect(gate.intervalMs).toBe(0);
    expect(gate.shouldProcess(16)).toBe(true);
    expect(gate.shouldProcess(33)).toBe(true);
  });

  it('always allows the first frame after reset', () => {
    const gate = new FrameGate();
    gate.setCostEstimate(40);
    expect(gate.shouldProcess(0)).toBe(true);
    gate.reset();
    expect(gate.shouldProcess(10)).toBe(true);
  });

  it('threshold boundary: 25 ms stays full rate, above throttles', () => {
    const gate = new FrameGate();
    gate.setCostEstimate(25);
    expect(gate.intervalMs).toBe(0);
    gate.setCostEstimate(25.1);
    expect(gate.intervalMs).toBeGreaterThan(33);
  });
});
