import { describe, expect, it } from 'vitest';
import {
  carveSoundForSkin,
  defeatSnowCrunchDue,
  reindeerKickDue,
  snowImpactSound,
  snowLandingTime,
} from '../src/snowAudio';
import {
  BIG_ARC_END,
  BOUNCE_END,
  GENERIC_SPEED,
  KICK_PEAK,
  TUMBLE_END,
} from '../src/defeat';

describe('snow audio cues', () => {
  it('uses squeaky snow carving on all winter skins and whoosh on classic', () => {
    expect(carveSoundForSkin('classic')).toBe('whoosh');
    expect(carveSoundForSkin('christmas')).toBe('snow');
    expect(carveSoundForSkin('newyear')).toBe('snow');
    expect(carveSoundForSkin('winter')).toBe('snow');
  });

  it('has no snow crunch on the classic beach skin', () => {
    expect(snowLandingTime('classic', 'tumble-snow')).toBeNull();
    expect(snowLandingTime('classic', 'bounce-back')).toBeNull();
    expect(snowLandingTime('classic', 'reindeer-throw')).toBeNull();
    expect(defeatSnowCrunchDue('classic', 'bounce-back', 0, 10)).toBe(false);
  });

  it('plays the crunch when the hero lands head-first in the snow', () => {
    const winter = snowLandingTime('winter', 'tumble-snow');
    expect(winter).toBeCloseTo(TUMBLE_END / GENERIC_SPEED, 6);
    expect(snowLandingTime('christmas', 'tumble-snow')).toBeCloseTo(winter!, 6);
    expect(snowLandingTime('newyear', 'reindeer-throw')).toBeCloseTo(BIG_ARC_END, 6);
    expect(snowLandingTime('winter', 'bounce-back')).toBeCloseTo(BOUNCE_END / GENERIC_SPEED, 6);
  });

  it('maps snow impacts to short and long samples', () => {
    // Short hit on the snow: bounce-back landing.
    expect(snowImpactSound('winter', 'bounce-back')).toBe('short');
    expect(snowImpactSound('christmas', 'bounce-back')).toBe('short');
    // Long impact: head-first fall into the snowdrift.
    expect(snowImpactSound('winter', 'tumble-snow')).toBe('long');
    expect(snowImpactSound('newyear', 'tumble-snow')).toBe('long');
    expect(snowImpactSound('newyear', 'reindeer-throw')).toBe('long');
    // Classic beach has no snow.
    expect(snowImpactSound('classic', 'bounce-back')).toBeNull();
    expect(snowImpactSound('classic', 'tumble-snow')).toBeNull();
    expect(snowImpactSound('winter', 'tumble-classic')).toBeNull();
  });

  it('fires the short hoof-kick cue once on reindeer kick impact', () => {
    expect(reindeerKickDue('reindeer-throw', KICK_PEAK - 0.02, KICK_PEAK - 0.005)).toBe(false);
    expect(reindeerKickDue('reindeer-throw', KICK_PEAK - 0.02, KICK_PEAK + 0.01)).toBe(true);
    expect(reindeerKickDue('reindeer-throw', KICK_PEAK, KICK_PEAK + 0.02)).toBe(false);
    expect(reindeerKickDue('tumble-snow', KICK_PEAK - 0.02, KICK_PEAK + 0.01)).toBe(false);
    expect(reindeerKickDue('bounce-back', KICK_PEAK - 0.02, KICK_PEAK + 0.01)).toBe(false);
  });

  it('fires exactly once, on the frame that crosses the landing moment', () => {
    const at = snowLandingTime('winter', 'tumble-snow')!;
    expect(defeatSnowCrunchDue('winter', 'tumble-snow', 0, at - 0.01)).toBe(false);
    expect(defeatSnowCrunchDue('winter', 'tumble-snow', at - 0.01, at + 0.01)).toBe(true);
    expect(defeatSnowCrunchDue('winter', 'tumble-snow', at, at + 0.02)).toBe(false);

    const buried = snowLandingTime('newyear', 'reindeer-throw')!;
    expect(defeatSnowCrunchDue('newyear', 'reindeer-throw', buried - 0.05, buried - 0.01)).toBe(false);
    expect(defeatSnowCrunchDue('newyear', 'reindeer-throw', buried - 0.05, buried + 0.01)).toBe(true);
  });
});
