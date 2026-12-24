import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import {
  DICTIONARY,
  DEFAULT_LANG,
  LANGS,
  getLang,
  setLang,
  toggleLang,
  t,
  translate,
} from '../src/i18n';

describe('i18n dictionary: Russian / English message catalog', () => {
  beforeEach(() => setLang('ru'));
  afterEach(() => setLang('ru'));

  it('defaults to Russian', () => {
    expect(DEFAULT_LANG).toBe('ru');
    expect(getLang()).toBe('ru');
    expect(LANGS).toContain('ru');
    expect(LANGS).toContain('en');
  });

  it('provides a non-empty translation for every key in both languages', () => {
    const keys = Object.keys(DICTIONARY);
    expect(keys.length).toBeGreaterThan(50);
    for (const key of keys) {
      const entry = DICTIONARY[key];
      expect(entry.ru.trim().length, `ru missing for ${key}`).toBeGreaterThan(0);
      expect(entry.en.trim().length, `en missing for ${key}`).toBeGreaterThan(0);
    }
  });

  it('Russian catalog is actually translated (not a copy of English)', () => {
    const sameAsEnglish = Object.entries(DICTIONARY)
      .filter(([, entry]) => entry.ru === entry.en)
      .map(([key]) => key);
    // A few brand/proper names may legitimately match; the bulk must differ.
    expect(sameAsEnglish.length).toBeLessThan(Object.keys(DICTIONARY).length * 0.1);
  });

  it('t() resolves Russian by default and English after switching', () => {
    expect(t('dock.pause')).toBe('Пауза');
    expect(t('fs.label')).toBe('Полный экран');

    setLang('en');
    expect(getLang()).toBe('en');
    expect(t('dock.pause')).toBe('Pause');
    expect(t('fs.label')).toBe('Fullscreen');

    toggleLang();
    expect(getLang()).toBe('ru');
    expect(t('dock.pause')).toBe('Пауза');
  });

  it('translate() honours an explicit language argument', () => {
    expect(translate('dock.pause', 'en')).toBe('Pause');
    expect(translate('dock.pause', 'ru')).toBe('Пауза');
  });

  it('falls back to the key itself for unknown keys', () => {
    expect(t('no.such.key')).toBe('no.such.key');
  });

  it('interpolates {vars} placeholders', () => {
    expect(translate('hud.score', 'ru', { score: 42 })).toContain('42');
    expect(translate('hud.score', 'en', { score: 42 })).toContain('SCORE');
    expect(translate('gameOver.finalScore', 'ru', { score: 7 })).toContain('7');
  });

  it('every data-i18n* key used in index.html exists in the dictionary', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf-8');
    const keys = new Set<string>();
    const re = /data-i18n(?:-html|-title|-aria)?="([^"]+)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      keys.add(m[1]);
    }
    expect(keys.size).toBeGreaterThan(30);
    const missing = [...keys].filter((k) => !(k in DICTIONARY));
    expect(missing).toEqual([]);
  });

  it('index.html exposes a language toggle button', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf-8');
    expect(html).toContain('id="btnLang"');
    expect(html).toContain('id="langLabel"');
  });

  it('index.html declares Russian as the page language', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf-8');
    expect(html).toMatch(/<html[^>]*lang="ru"/);
  });

  it('GitHub links point to the actual project repository', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf-8');
    expect(html).toContain('https://github.com/dmitry-figo/IRLSurfer');
    expect(html.toLowerCase()).not.toContain('oj102');
  });
});
