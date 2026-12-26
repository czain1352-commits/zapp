import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  auditAppPalette,
  getContrastRatio,
  pickReadableForeground,
} from '../../theme/contrastUtils';
import {
  DEFAULT_THEME_ID,
  getSimpleThemeById,
  resolveSimpleThemePalette,
  SIMPLE_THEMES,
} from '../../theme/themePresets';
import { detectSystemColorScheme } from '../../theme/ThemeProvider';

const ROOT = path.resolve(import.meta.dirname, '../../..');

const EXPECTED_THEMES = [
  { id: 'classic-blue', name: 'Classic Blue' },
  { id: 'whatsapp-green', name: 'WhatsApp Green' },
  { id: 'ocean-teal', name: 'Ocean Teal' },
  { id: 'royal-purple', name: 'Royal Purple' },
  { id: 'rose-pink', name: 'Rose Pink' },
  { id: 'fresh-mint', name: 'Fresh Mint' },
];

describe('Simple 6-Theme System', () => {
  it('contains exactly the 6 simple colorful themes with unique IDs and names', () => {
    assert.equal(SIMPLE_THEMES.length, 6);
    const ids = new Set(SIMPLE_THEMES.map((t) => t.id));
    const names = new Set(SIMPLE_THEMES.map((t) => t.name));
    assert.equal(ids.size, 6);
    assert.equal(names.size, 6);
    assert.deepEqual(
      SIMPLE_THEMES.map((t) => ({ id: t.id, name: t.name })),
      EXPECTED_THEMES,
    );
    assert.equal(DEFAULT_THEME_ID, 'classic-blue');
  });

  it('passes WCAG AA (>= 4.5:1) contrast checks across all 12 theme palettes (6 themes × Light & Dark)', () => {
    for (const theme of SIMPLE_THEMES) {
      for (const isDark of [false, true]) {
        const modeLabel = isDark ? 'Dark' : 'Light';
        const resolved = resolveSimpleThemePalette(theme.id, isDark);
        const audit = auditAppPalette(resolved.palette);
        assert.deepEqual(
          audit.warnings,
          [],
          `${theme.name} (${modeLabel}) contrast warnings: ${JSON.stringify(audit.warnings)}`,
        );
        assert.ok(
          audit.minRatio >= 4.5,
          `${theme.name} (${modeLabel}) min contrast ratio was ${audit.minRatio}`,
        );
      }
    }
  });

  it('maps retired legacy theme and world IDs cleanly to the 6 simple themes', () => {
    assert.equal(getSimpleThemeById('midnight-sapphire').id, 'classic-blue');
    assert.equal(getSimpleThemeById('pearl-light').id, 'classic-blue');
    assert.equal(getSimpleThemeById('royal-violet').id, 'royal-purple');
    assert.equal(getSimpleThemeById('ocean-world').id, 'ocean-teal');
    assert.equal(getSimpleThemeById('forest-world').id, 'fresh-mint');
    assert.equal(getSimpleThemeById('fire-world').id, 'rose-pink');
    assert.equal(getSimpleThemeById('unknown-future-id').id, 'classic-blue');
    assert.equal(getSimpleThemeById(undefined).id, 'classic-blue');
  });
});

describe('Contrast utilities', () => {
  it('auto-selects readable foreground colors for light and dark backgrounds', () => {
    assert.equal(pickReadableForeground('#0F172A', '#111827'), '#FFFFFF');
    assert.equal(pickReadableForeground('#FFFFFF', '#E5E7EB'), '#0F172A');
    assert.ok(getContrastRatio(pickReadableForeground('#0077B6', '#1111AA'), '#0077B6') >= 4.5);
  });

  it('detects low-contrast palettes reliably', () => {
    const badPalette = auditAppPalette({
      ...SIMPLE_THEMES[0].dark,
      text: '#1C2438',
      card: '#1C283D',
    });
    assert.ok(badPalette.warnings.length > 0);
    assert.ok(badPalette.minRatio < 4.5);
  });
});

describe('System Theme detection, UI simplification, and splash invariants', () => {
  it('detects dark/light OS preference and falls back safely to Light Mode', () => {
    const darkMock = {
      matchMedia: () => ({ matches: true }) as unknown as MediaQueryList,
    };
    const lightMock = {
      matchMedia: () => ({ matches: false }) as unknown as MediaQueryList,
    };
    const unsupportedMock = {};

    assert.deepEqual(detectSystemColorScheme(darkMock), {
      supported: true,
      prefersDark: true,
    });
    assert.deepEqual(detectSystemColorScheme(lightMock), {
      supported: true,
      prefersDark: false,
    });
    assert.deepEqual(detectSystemColorScheme(unsupportedMock), {
      supported: false,
      prefersDark: false,
    });
  });

  it('wires live prefers-color-scheme listener and cleans legacy storage keys in ThemeProvider', () => {
    const source = fs.readFileSync(path.join(ROOT, 'src/theme/ThemeProvider.tsx'), 'utf8');
    assert.match(source, /prefers-color-scheme: dark/);
    assert.match(source, /addEventListener\('change'/);
    assert.match(source, /addListener\(listener\)/);
    assert.match(source, /zapp_visual_studio_v1/);
    assert.match(source, /zapp_world_theme_active_v1/);
    assert.match(source, /zapp_world_custom_themes_v1/);
    assert.equal(/VisualStudio|WorldThemeStudio|worldThemes|softDesign/.test(source), false);
  });

  it('exposes only Themes in PersonalizationHub without Visual Studio or complex studios', () => {
    const source = fs.readFileSync(
      path.join(ROOT, 'src/features/personalization/PersonalizationHub.tsx'),
      'utf8',
    );
    assert.match(source, /SimpleThemesScreen/);
    assert.equal(
      /ZappVisualStudioPanel|WorldThemesStudio|ThemeStudioPanels|Glow Studio|Motion Studio|Ultra Background/.test(
        source,
      ),
      false,
    );
  });

  it('keeps SimpleThemesScreen focused on title, 3 modes, 6 cards, Apply, and Reset', () => {
    const source = fs.readFileSync(
      path.join(ROOT, 'src/features/personalization/SimpleThemesScreen.tsx'),
      'utf8',
    );
    assert.match(source, />\s*Themes\s*</);
    assert.match(source, /Light Mode/);
    assert.match(source, /Dark Mode/);
    assert.match(source, /System Theme/);
    assert.match(source, /Apply Theme/);
    assert.match(source, /Reset to Default/);
    assert.match(source, /SIMPLE_THEMES/);
  });

  it('keeps ChatThemeQuickModal aligned to SIMPLE_THEMES and applySimpleTheme', () => {
    const source = fs.readFileSync(
      path.join(ROOT, 'src/features/chat/ChatThemeQuickModal.tsx'),
      'utf8',
    );
    assert.match(source, /SIMPLE_THEMES/);
    assert.match(source, /applySimpleTheme/);
    assert.equal(/CHAT_THEME_PRESETS|gradient|aurora/i.test(source), false);
  });

  it('preserves Zapp logo, #1a1f6b fallback, single splash, and zero artificial delay in index.html', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.match(html, /\.\/icons\/zapp-logo\.png/);
    assert.match(html, /#1a1f6b/);
    assert.match(html, /var MIN_BEFORE_FADE_MS = 0;/);
    const splashCount = (html.match(/id="zapp-boot-splash"/g) || []).length;
    assert.equal(splashCount, 1);
  });
});
