import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { CHAT_THEME_PRESETS, getChatThemePresetById } from '../../theme/chatThemePresets';
import {
  auditAppPalette,
  auditChatTheme,
  getContrastRatio,
  pickReadableForeground,
} from '../../theme/contrastUtils';
import {
  DEFAULT_LIGHT_PRESET_ID,
  DEFAULT_THEME_ID,
  getPresetById,
  THEME_PRESETS,
} from '../../theme/themePresets';

const ROOT = path.resolve(import.meta.dirname, '../../..');

const EXPECTED_APP_THEMES = [
  'Midnight Sapphire',
  'Royal Violet',
  'Arctic Blue',
  'Emerald Night',
  'Obsidian Silver',
  'Ocean Depth',
  'Aurora',
  'Pearl Light',
  'Graphite Studio',
  'Deep Space',
];

const EXPECTED_CHAT_THEMES = [
  'Midnight Chat',
  'Ocean Blue',
  'Royal Purple',
  'Emerald Messages',
  'Soft Pearl',
  'Graphite',
  'Deep Cyan',
  'Classic Minimal',
];

describe('App Theme Studio presets', () => {
  it('contains the exact 10 curated App Themes with unique IDs and names', () => {
    assert.equal(THEME_PRESETS.length, 10);
    const ids = new Set(THEME_PRESETS.map((t) => t.id));
    const names = THEME_PRESETS.map((t) => t.name);
    assert.equal(ids.size, 10);
    assert.deepEqual(names, EXPECTED_APP_THEMES);
    assert.equal(DEFAULT_THEME_ID, 'midnight-sapphire');
    assert.equal(DEFAULT_LIGHT_PRESET_ID, 'pearl-light');
  });

  it('passes WCAG AA (>= 4.5:1) contrast checks across all 10 App Themes', () => {
    for (const preset of THEME_PRESETS) {
      const audit = auditAppPalette(preset.palette);
      assert.deepEqual(
        audit.warnings,
        [],
        `${preset.name} contrast warnings: ${JSON.stringify(audit.warnings)}`,
      );
      assert.ok(audit.minRatio >= 4.5, `${preset.name} min ratio was ${audit.minRatio}`);
    }
  });

  it('maps retired legacy preset IDs cleanly without breaking saved preferences', () => {
    assert.equal(getPresetById('obsidian-slate').id, 'midnight-sapphire');
    assert.equal(getPresetById('royal-purple').id, 'royal-violet');
    assert.equal(getPresetById('diamond-white').id, 'pearl-light');
    assert.equal(getPresetById('deep-ocean').id, 'ocean-depth');
    assert.equal(getPresetById('unknown-future-id').id, 'midnight-sapphire');
  });
});

describe('Chat Theme Studio presets', () => {
  it('contains the exact 8 curated Chat Themes with unique IDs and names', () => {
    assert.equal(CHAT_THEME_PRESETS.length, 8);
    const ids = new Set(CHAT_THEME_PRESETS.map((t) => t.id));
    const names = CHAT_THEME_PRESETS.map((t) => t.name);
    assert.equal(ids.size, 8);
    assert.deepEqual(names, EXPECTED_CHAT_THEMES);
    assert.equal(getChatThemePresetById('midnight-chat')?.name, 'Midnight Chat');
    assert.equal(getChatThemePresetById('missing-chat-theme'), undefined);
  });

  it('passes WCAG AA (>= 4.5:1) contrast checks across all 8 Chat Themes', () => {
    for (const preset of CHAT_THEME_PRESETS) {
      const audit = auditChatTheme(preset);
      assert.deepEqual(
        audit.warnings,
        [],
        `${preset.name} contrast warnings: ${JSON.stringify(audit.warnings)}`,
      );
      assert.ok(audit.minRatio >= 4.5, `${preset.name} min ratio was ${audit.minRatio}`);
    }
  });
});

describe('Contrast utilities and readability warnings', () => {
  it('auto-selects readable foreground colors for light and dark backgrounds', () => {
    assert.equal(pickReadableForeground('#080E1E', '#111827'), '#FFFFFF');
    assert.equal(pickReadableForeground('#FFFFFF', '#E5E7EB'), '#0F172A');
    assert.ok(getContrastRatio(pickReadableForeground('#2563EB', '#2222AA'), '#2563EB') >= 4.5);
  });

  it('detects low-contrast custom app and chat palettes', () => {
    const badApp = auditAppPalette({
      ...THEME_PRESETS[0].palette,
      text: '#1C2438',
      card: '#141F3B',
    });
    assert.ok(badApp.warnings.length > 0);
    assert.ok(badApp.minRatio < 4.5);

    const badChat = auditChatTheme({
      ...CHAT_THEME_PRESETS[0],
      outgoingText: '#3B82F6',
      outgoingStart: '#2563EB',
    });
    assert.ok(badChat.warnings.length > 0);
    assert.ok(badChat.minRatio < 4.5);
  });
});

describe('Theme separation & splash startup invariants', () => {
  it('ensures ChatThemeQuickModal never mutates the main App Theme', () => {
    const source = fs.readFileSync(
      path.join(ROOT, 'src/features/chat/ChatThemeQuickModal.tsx'),
      'utf8',
    );
    assert.match(source, /applyChatThemePreset/);
    assert.match(source, /CHAT_THEME_PRESETS/);
    assert.equal(/\bapplyThemePreset\b/.test(source), false);
    assert.equal(/\bTHEME_PRESETS\b/.test(source), false);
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
