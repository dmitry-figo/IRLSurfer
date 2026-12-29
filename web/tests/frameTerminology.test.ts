import { describe, it, expect, beforeEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { DICTIONARY, setLang, t } from '../src/i18n';

/**
 * The outer frame (player shell + CV controller) must stay game-agnostic:
 * no surfer/game-specific wording there. Surfer flavour lives inside the game
 * canvas only (hud, obs, float, gameOver dictionaries).
 */
const EXTERNAL_PREFIXES = [
  'header.',
  'settings.',
  'dock.',
  'badge.',
  'camera.',
  'prompt.',
  'cam.',
  'decal.',
  'gesture.',
  'drawer.',
  'hotkey.',
  'tips.',
  'banner.',
  'hud.status',
  'hud.lane',
  'hud.dist',
  'hud.alert',
  'hud.cruise',
];

const SURFER_OR_GAME_SPECIFIC = /сёрф|серф|surfer|ныр|волнов|carve|tuck|swell|driftwood|полос/i;

describe('Outer frame keeps generic person/player terminology', () => {
  beforeEach(() => setLang('ru'));

  it('external frame keys never mention the surfer or game-specific actions', () => {
    const offenders: string[] = [];
    for (const [key, entry] of Object.entries(DICTIONARY)) {
      if (!EXTERNAL_PREFIXES.some((p) => key.startsWith(p))) continue;
      if (SURFER_OR_GAME_SPECIFIC.test(entry.ru) || SURFER_OR_GAME_SPECIFIC.test(entry.en)) {
        offenders.push(`${key}: ${entry.ru} | ${entry.en}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('reports a person (not a surfer) as tracked by the CV controller', () => {
    expect(t('hud.statusActive')).toMatch(/человек|игрок/i);
    setLang('en');
    expect(t('hud.statusActive')).toMatch(/person|player/i);
  });

  it('describes webcam gestures in neutral terms', () => {
    expect(t('gesture.duck')).not.toMatch(/ныр|tuck/i);
    setLang('en');
    expect(t('gesture.duck')).not.toMatch(/surf|tuck/i);
    expect(t('banner.jump')).not.toMatch(/swell/i);
    expect(t('banner.left')).not.toMatch(/carve/i);
    expect(t('prompt.badge')).not.toMatch(/surf/i);
  });

  it('does not use a surfer emoji in the outer controls drawer', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf-8');
    expect(html).not.toContain('🏄');
  });
});
