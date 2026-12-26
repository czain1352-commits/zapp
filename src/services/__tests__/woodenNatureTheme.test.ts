import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { auditAppPalette } from '../../theme/contrastUtils';
import { SIMPLE_THEMES } from '../../theme/themePresets';
import {
  VISUAL_SKIN_STORAGE_KEY,
  WOODEN_NATURE_COLORS,
  WOODEN_NATURE_ID,
  WOODEN_NATURE_META,
  WOODEN_NATURE_PALETTE,
} from '../../theme/woodenNatureTheme';

const ROOT = path.resolve(import.meta.dirname, '../../..');

describe('Wooden Nature Theme Layer', () => {
  it('defines the exact requested Wooden Nature hex palette', () => {
    assert.equal(WOODEN_NATURE_ID, 'wooden-nature');
    assert.equal(WOODEN_NATURE_COLORS.darkWood, '#663515');
    assert.equal(WOODEN_NATURE_COLORS.naturalWood, '#A85D22');
    assert.equal(WOODEN_NATURE_COLORS.goldenYellow, '#FFCA45');
    assert.equal(WOODEN_NATURE_COLORS.cream, '#FFF0D2');
    assert.equal(WOODEN_NATURE_COLORS.leafGreen, '#398B36');
    assert.equal(WOODEN_NATURE_COLORS.deepBrown, '#382013');
    assert.equal(WOODEN_NATURE_META.swatches.length, 6);
  });

  it('passes WCAG AA (>= 4.5:1) contrast checks across all semantic palette pairs', () => {
    const audit = auditAppPalette(WOODEN_NATURE_PALETTE);
    assert.deepEqual(
      audit.warnings,
      [],
      `Wooden Nature contrast warnings: ${JSON.stringify(audit.warnings)}`,
    );
    assert.ok(audit.minRatio >= 4.5, `Expected minRatio >= 4.5, got ${audit.minRatio}`);
  });

  it('keeps the original 6 simple themes completely intact and separate', () => {
    assert.equal(SIMPLE_THEMES.length, 6);
    assert.equal(SIMPLE_THEMES.some((t) => t.id === WOODEN_NATURE_ID), false);
    assert.equal(VISUAL_SKIN_STORAGE_KEY, 'zapp_visual_skin_v1');
  });

  it('wires persistent visualSkin state and data-skin="wooden-nature" in ThemeProvider', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/theme/ThemeProvider.tsx'), 'utf8');
    assert.match(src, /VISUAL_SKIN_STORAGE_KEY/);
    assert.match(src, /data-skin/);
    assert.match(src, /isWoodenNature/);
    assert.match(src, /setVisualSkin/);
    assert.match(src, /WOODEN_NATURE_PALETTE/);
  });

  it('scopes wood plank, parchment, gold button, bubble, and dock CSS cleanly under [data-skin="wooden-nature"]', () => {
    const css = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
    assert.match(css, /\[data-skin="wooden-nature"\]/);
    assert.match(css, /\.wn-wood-plank/);
    assert.match(css, /\.wn-parchment/);
    assert.match(css, /\.wn-gold-btn/);
    assert.match(css, /\.wn-bubble-in/);
    assert.match(css, /\.wn-bubble-out/);
    assert.match(css, /\.wn-chat-row-selected/);
    assert.match(css, /\.wn-composer-shell/);
    assert.match(css, /\.wn-unread-badge/);
    assert.match(css, /prefers-reduced-motion/);
  });

  it('exposes Wooden Nature preview & switcher in Themes and quick chat theme modal', () => {
    const screen = fs.readFileSync(
      path.join(ROOT, 'src/features/personalization/SimpleThemesScreen.tsx'),
      'utf8',
    );
    const modal = fs.readFileSync(
      path.join(ROOT, 'src/features/chat/ChatThemeQuickModal.tsx'),
      'utf8',
    );
    const preview = fs.readFileSync(
      path.join(ROOT, 'src/components/WoodenNaturePreviewCard.tsx'),
      'utf8',
    );
    assert.match(screen, /WoodenNaturePreviewCard/);
    assert.match(screen, /Use Wooden Nature/);
    assert.match(screen, /Original Zapp Theme/);
    assert.match(modal, /Wooden Nature/);
    assert.match(preview, /\.\/icons\/zapp-logo\.png/);
    assert.equal(preview.includes('WoodenZappLogoMark'), false);
    assert.match(preview, /WoodenLeafCorner/);
    // Guard existing modal rule: no forbidden words
    assert.equal(/CHAT_THEME_PRESETS|gradient|aurora/i.test(modal), false);
  });

  it('applies Wooden Nature visual hooks across App shell, ChatView, ChatComposer, VoiceMessagePlayer, MediaMessageContent, RoomsView, Calls, and ProfileView', () => {
    const app = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    const chat = fs.readFileSync(path.join(ROOT, 'src/features/chat/ChatView.tsx'), 'utf8');
    const composer = fs.readFileSync(path.join(ROOT, 'src/features/chat/ChatComposer.tsx'), 'utf8');
    const voice = fs.readFileSync(path.join(ROOT, 'src/features/chat/VoiceMessagePlayer.tsx'), 'utf8');
    const media = fs.readFileSync(path.join(ROOT, 'src/features/chat/MediaMessageContent.tsx'), 'utf8');
    const rooms = fs.readFileSync(path.join(ROOT, 'src/features/rooms/RoomsView.tsx'), 'utf8');
    const incoming = fs.readFileSync(path.join(ROOT, 'src/features/hangout/IncomingCallOverlay.tsx'), 'utf8');
    const callPanel = fs.readFileSync(path.join(ROOT, 'src/features/hangout/CallPanel.tsx'), 'utf8');
    const profile = fs.readFileSync(path.join(ROOT, 'src/features/profile/ProfileView.tsx'), 'utf8');

    assert.match(app, /WoodenLeafCorner/);
    assert.equal(app.includes('./icons/zapp-logo.png'), false);
    assert.equal(app.includes('WoodenZappLogoMark'), false);
    assert.match(app, /wn-dock-tile-active/);
    assert.match(chat, /wn-chat-row-selected/);
    assert.match(chat, /wn-parchment/);
    assert.match(chat, /wn-wood-plank/);
    assert.match(composer, /wn-composer-shell/);
    assert.match(composer, /wn-gold-btn/);
    assert.match(voice, /isWoodenNature/);
    assert.match(media, /wn-media-frame/);
    assert.match(rooms, /wn-chat-row-selected/);
    assert.match(rooms, /wn-wood-plank/);
    assert.match(rooms, /CONNECTED GAMES/);
    assert.match(incoming, /wn-parchment/);
    assert.match(incoming, /WoodenLeafCorner/);
    assert.match(callPanel, /wn-wood-plank/);
    assert.match(profile, /WoodenLeafCorner/);
  });
});
