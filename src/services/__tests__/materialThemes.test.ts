import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { auditAppPalette } from '../../theme/contrastUtils';
import {
  MATERIAL_CATEGORIES,
  MATERIAL_SKIN_IDS,
  MATERIAL_THEMES,
  getMaterialThemeById,
  isMaterialSkinId,
} from '../../theme/materialThemes';
import { SIMPLE_THEMES } from '../../theme/themePresets';

const ROOT = path.resolve(import.meta.dirname, '../../..');

const EXPECTED_IDS = [
  'wooden-nature',
  'ocean-material',
  'cloud-material',
  'fire-material',
  'ice-material',
  'crystal-material',
  'galaxy-material',
  'royal-gold',
  'enchanted-forest',
  'marble-material',
  'electric-material',
];

describe('Material Theme Universe (11 Physical Skins)', () => {
  it('registers all 11 material themes with unique IDs, names, categories, and swatches', () => {
    assert.equal(MATERIAL_THEMES.length, 11);
    assert.equal(new Set(MATERIAL_SKIN_IDS).size, 11);
    assert.equal(new Set(MATERIAL_THEMES.map((t) => t.name)).size, 11);
    for (const id of EXPECTED_IDS) {
      assert.equal(isMaterialSkinId(id), true, `Missing material skin ID: ${id}`);
      const def = getMaterialThemeById(id);
      assert.ok(def, `Could not resolve material theme: ${id}`);
      assert.ok(def.swatches.length >= 4, `${id} should have at least 4 swatches`);
      assert.ok(def.materialNotes.length >= 3, `${id} should describe at least 3 material details`);
      assert.equal(SIMPLE_THEMES.some((t) => t.id === id), false);
    }
    assert.equal(isMaterialSkinId('original'), false);
    assert.equal(isMaterialSkinId('unknown-skin'), false);
    assert.ok(MATERIAL_CATEGORIES.length >= 4);
  });

  it('passes WCAG AA (>= 4.5:1) contrast checks across all 11 material theme palettes', () => {
    for (const theme of MATERIAL_THEMES) {
      const audit = auditAppPalette(theme.palette);
      assert.deepEqual(
        audit.warnings,
        [],
        `${theme.name} contrast warnings: ${JSON.stringify(audit.warnings)}`,
      );
      assert.ok(
        audit.minRatio >= 4.5,
        `${theme.name} min contrast ratio was ${audit.minRatio}`,
      );
    }
  });

  it('defines dedicated CSS [data-skin="<id>"] blocks and material layer rules in src/index.css', () => {
    const css = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
    assert.match(css, /\[data-material="true"\]:not\(\[data-skin="wooden-nature"\]\)/);
    for (const id of EXPECTED_IDS) {
      assert.ok(
        css.includes(`[data-skin="${id}"]`),
        `Missing CSS block for [data-skin="${id}"]`,
      );
    }
  });

  it('provides bespoke inline SVG corner ornaments for every material skin in MaterialDecor.tsx', () => {
    const decor = fs.readFileSync(path.join(ROOT, 'src/components/MaterialDecor.tsx'), 'utf8');
    assert.match(decor, /WoodenLeafCorner/);
    for (const id of EXPECTED_IDS.filter((s) => s !== 'wooden-nature')) {
      assert.ok(decor.includes(`'${id}'`), `Missing SVG ornament branch for ${id}`);
    }
  });

  it('wires Material Theme Universe into ThemeProvider, SimpleThemesScreen, ChatThemeQuickModal, and core screens', () => {
    const provider = fs.readFileSync(path.join(ROOT, 'src/theme/ThemeProvider.tsx'), 'utf8');
    const screen = fs.readFileSync(
      path.join(ROOT, 'src/features/personalization/SimpleThemesScreen.tsx'),
      'utf8',
    );
    const modal = fs.readFileSync(
      path.join(ROOT, 'src/features/chat/ChatThemeQuickModal.tsx'),
      'utf8',
    );
    const preview = fs.readFileSync(
      path.join(ROOT, 'src/components/MaterialThemePreviewCard.tsx'),
      'utf8',
    );
    const app = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    const chat = fs.readFileSync(path.join(ROOT, 'src/features/chat/ChatView.tsx'), 'utf8');
    const rooms = fs.readFileSync(path.join(ROOT, 'src/features/rooms/RoomsView.tsx'), 'utf8');
    const incoming = fs.readFileSync(
      path.join(ROOT, 'src/features/hangout/IncomingCallOverlay.tsx'),
      'utf8',
    );
    const profile = fs.readFileSync(path.join(ROOT, 'src/features/profile/ProfileView.tsx'), 'utf8');

    assert.match(provider, /data-material/);
    assert.match(provider, /isMaterialSkin/);
    assert.match(provider, /activeMaterial/);
    assert.match(screen, /MaterialThemePreviewCard/);
    assert.match(screen, /Material Theme Universe/);
    assert.match(screen, /MATERIAL_CATEGORIES/);
    assert.match(modal, /MATERIAL_THEMES/);
    assert.match(preview, /\.\/icons\/zapp-logo\.png/);
    assert.match(app, /MaterialDecorCorner/);
    assert.match(chat, /MaterialDecorCorner/);
    assert.match(rooms, /MaterialDecorCorner/);
    assert.match(incoming, /MaterialDecorCorner/);
    assert.match(profile, /MaterialDecorCorner/);
  });
});
