import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

describe('Fullscreen Mode: Canvas Maximization & Overlay Toggle Button', () => {
  const root = path.resolve(__dirname, '..');
  const html = fs.readFileSync(path.resolve(root, 'index.html'), 'utf-8');
  const css = fs.readFileSync(path.resolve(root, 'src/style.css'), 'utf-8');
  const main = fs.readFileSync(path.resolve(root, 'src/main.ts'), 'utf-8');

  describe('1. Fullscreen Toggle Button DOM', () => {
    it('has a #btnFullscreen button with the "Полный экран" label', () => {
      expect(html).toContain('id="btnFullscreen"');
      expect(html).toContain('Полный экран');
    });

    it('button is placed inside the game cabinet (overlaid on top of the canvas)', () => {
      expect(html).toMatch(
        /<section[^>]*id="gameStage"[\s\S]*?<canvas id="gameCanvas"[\s\S]*?<button[^>]*id="btnFullscreen"/
      );
    });

    it('button exposes accessibility attributes (aria-label, aria-pressed, tooltip title)', () => {
      const btnMatch = html.match(/<button[^>]*id="btnFullscreen"[\s\S]*?>/);
      expect(btnMatch).not.toBeNull();
      const btnTag = btnMatch![0];
      expect(btnTag).toContain('aria-label');
      expect(btnTag).toContain('aria-pressed="false"');
      expect(btnTag).toContain('title=');
    });
  });

  describe('2. Overlay Button Styling (transparent -> hover highlight)', () => {
    it('#btnFullscreen is absolutely positioned at the top-right corner over the canvas', () => {
      expect(css).toMatch(/\.btn-fullscreen-overlay\s*\{[\s\S]*?position:\s*absolute;[\s\S]*?top:[\s\S]*?right:[\s\S]*?z-index:/);
    });

    it('button is transparent until hovered (low opacity + transparent background)', () => {
      const block = css.match(/\.btn-fullscreen-overlay\s*\{([^}]*)\}/);
      expect(block).not.toBeNull();
      expect(block![1]).toMatch(/background:\s*transparent/);
      expect(block![1]).toMatch(/opacity:\s*0(\.0+\d+)?;/);
    });

    it('button becomes highlighted on hover and keyboard focus', () => {
      expect(css).toMatch(/\.btn-fullscreen-overlay:hover,[\s\S]*?\.btn-fullscreen-overlay:focus-visible\s*\{[\s\S]*?opacity:\s*1;/);
    });

    it('button shows expand/collapse icon states toggled by fullscreen class', () => {
      expect(css).toContain('.fs-icon-expand');
      expect(css).toContain('.fs-icon-collapse');
      expect(css).toMatch(/body\.game-fullscreen-active \.btn-fullscreen-overlay \.fs-icon-expand\s*\{\s*display:\s*none;/);
    });
  });

  describe('3. Fullscreen Layout: Panels Hidden, Canvas Fills Screen', () => {
    const FULLSCREEN_CLASS = 'game-fullscreen-active';

    it('hides header, sidebar diagnostics, command dock and footer in fullscreen', () => {
      for (const selector of [
        '.arcade-header',
        '.sidebar.arcade-station',
        '.command-dock',
        'footer.arcade-footer',
        '.controls-drawer',
        '.drawer-backdrop',
      ]) {
        expect(css).toContain(`body.${FULLSCREEN_CLASS} ${selector}`);
      }
      const hideBlock = css.match(new RegExp(`body\\.${FULLSCREEN_CLASS}[\\s\\S]*?\\{[^}]*display:\\s*none\\s*!important;`));
      expect(hideBlock).not.toBeNull();
    });

    it('game stage fills the entire viewport when fullscreen is active', () => {
      expect(css).toMatch(new RegExp(`body\\.${FULLSCREEN_CLASS} main\\.arcade-stage\\s*\\{[\\s\\S]*?position:\\s*fixed;[\\s\\S]*?inset:\\s*0;`));
      expect(css).toMatch(new RegExp(`body\\.${FULLSCREEN_CLASS} \\.game-container\\.arcade-cabinet\\s*\\{[\\s\\S]*?width:\\s*100%;[\\s\\S]*?height:\\s*100%;`));
    });

    it('native :fullscreen state also hides the command dock chrome', () => {
      expect(css).toMatch(/:fullscreen[\s\S]*?#commandDock[\s\S]*?display:\s*none/);
    });
  });

  describe('4. Runtime Wiring in main.ts', () => {
    it('requests browser Fullscreen API on the game stage element', () => {
      expect(main).toContain("getElementById('gameStage')");
      expect(main).toContain('requestFullscreen');
      expect(main).toContain('document.exitFullscreen');
      expect(main).toContain("'fullscreenchange'");
    });

    it('toggles the fullscreen body class and resizes the canvas backing store', () => {
      expect(main).toContain('FULLSCREEN_CLASS');
      expect(main).toContain('classList.toggle(FULLSCREEN_CLASS');
      expect(main).toContain('game.resize()');
    });

    it('binds click on #btnFullscreen and registers the F hotkey', () => {
      expect(main).toContain("getElementById('btnFullscreen')");
      expect(main).toMatch(/btnFullscreen\?\.addEventListener\('click',\s*toggleFullscreen\)/);
      expect(main).toMatch(/e\.key === 'f' \|\| e\.key === 'F'[\s\S]*?toggleFullscreen\(\)/);
    });

    it('updates tooltip / aria state of the toggle button', () => {
      expect(main).toContain('updateFullscreenButton');
      expect(main).toContain("setAttribute('aria-pressed'");
    });
  });

  describe('5. Hotkey Documentation', () => {
    it('controls drawer lists the F fullscreen hotkey', () => {
      expect(html).toMatch(/kbd class="kbd-badge">F<\/kbd>[\s\S]*?fullscreen/i);
    });
  });
});
