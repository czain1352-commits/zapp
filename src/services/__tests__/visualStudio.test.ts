import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  buildVisualStudioCssVars,
  clampVisualStudioConfig,
  createConfigForVisualStyle,
  createSavedVisualCombination,
  DEFAULT_VISUAL_STUDIO_CONFIG,
  GLASS_DESIGN_STYLES,
  loadVisualStudioConfig,
  resolveVisualStudioColors,
  saveVisualStudioConfig,
  VISUAL_BACKGROUND_EFFECTS,
  VISUAL_STUDIO_STORAGE_KEY,
} from '../../theme/visualStudioPresets';
import { SOFT_DESIGN_STYLES } from '../../theme/softDesignPresets';
import { GlassDesignStyleId, VisualBackgroundEffectId } from '../../theme/visualStudioTypes';

const REQUIRED_GLASS_STYLES: GlassDesignStyleId[] = [
  'liquid-glass',
  'frosted-glass',
  'crystal-glass',
  'aurora-glass',
  'rainbow-glass',
  'dark-glass',
  'ice-glass',
  'soft-glass',
];

const REQUIRED_BG_EFFECTS: VisualBackgroundEffectId[] = [
  'none',
  'nature',
  'ocean',
  'clouds',
  'rain',
  'leaves',
  'snowfall',
  'aurora',
  'fireflies',
];

function installMockLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
  (globalThis as unknown as { window?: { localStorage: typeof mockStorage } }).window = {
    localStorage: mockStorage,
  };
  return store;
}

describe('Zapp Visual Studio (Soft & Plush + Glass & Transparent + Backgrounds)', () => {
  beforeEach(() => {
    installMockLocalStorage();
  });

  it('1. Keeps original Zapp design untouched by default (enabled: false)', () => {
    assert.equal(DEFAULT_VISUAL_STUDIO_CONFIG.enabled, false);
    const loaded = loadVisualStudioConfig();
    assert.equal(loaded.enabled, false);
  });

  it('2. Includes all 8 Soft & Plush styles, all 8 Glass styles, and all 9 environmental backgrounds', () => {
    assert.equal(SOFT_DESIGN_STYLES.length, 8);
    assert.deepEqual(
      GLASS_DESIGN_STYLES.map((g) => g.id),
      REQUIRED_GLASS_STYLES,
    );
    assert.deepEqual(
      VISUAL_BACKGROUND_EFFECTS.map((e) => e.id),
      REQUIRED_BG_EFFECTS,
    );
  });

  it('3. Produces transparent rgba glass surfaces & blur tokens so backgrounds remain visible', () => {
    for (const glassId of REQUIRED_GLASS_STYLES) {
      const cfg = createConfigForVisualStyle(glassId, { enabled: true });
      assert.equal(cfg.category, 'glass');

      const colors = resolveVisualStudioColors(cfg, true);
      assert.ok(colors.card.startsWith('rgba('));
      assert.ok(colors.surface.startsWith('rgba('));
      assert.ok(colors.nav.startsWith('rgba('));

      const vars = buildVisualStudioCssVars(cfg, true);
      assert.match(vars['--vs-glass-blur'], /^\d+px$/);
      assert.ok(vars['--vs-glass-sheen'].startsWith('linear-gradient('));
    }
  });

  it('4. Caps blur and disables heavy motion cleanly in Low-Performance Mode', () => {
    const heavyGlass = createConfigForVisualStyle('frosted-glass', {
      enabled: true,
      glassBlur: 28,
      depth3d: 95,
      lowPerformanceMode: true,
    });
    const vars = buildVisualStudioCssVars(heavyGlass, true);
    assert.equal(vars['--vs-glass-blur'], '8px');
    assert.equal(vars['--vs-anim-duration'], '0ms');
  });

  it('5. Clamps background brightness/blur, transparency, and saves/reloads custom combinations', () => {
    const clamped = clampVisualStudioConfig({
      enabled: true,
      category: 'glass',
      styleId: 'aurora-glass',
      glassTransparency: 999,
      glassBlur: 120,
      background: {
        source: 'animated',
        effectId: 'snowfall',
        imageDataUrl: null,
        mediaId: null,
        mediaLabel: null,
        brightness: 500,
        blur: 99,
      },
    });
    assert.equal(clamped.glassTransparency, 90);
    assert.equal(clamped.glassBlur, 28);
    assert.equal(clamped.background.brightness, 140);
    assert.equal(clamped.background.blur, 24);

    const combo = createSavedVisualCombination('Aurora Winter', clamped);
    const withSaved = { ...clamped, savedCombinations: [combo] };
    const store = installMockLocalStorage();
    saveVisualStudioConfig(withSaved);

    assert.equal(store.has(VISUAL_STUDIO_STORAGE_KEY), true);
    const reloaded = loadVisualStudioConfig();
    assert.equal(reloaded.enabled, true);
    assert.equal(reloaded.styleId, 'aurora-glass');
    assert.equal(reloaded.savedCombinations.length, 1);
    assert.equal(reloaded.savedCombinations[0].name, 'Aurora Winter');
    assert.equal(reloaded.savedCombinations[0].background.effectId, 'snowfall');

    // Restore Original Design disables without wiping saved combinations
    saveVisualStudioConfig({ ...reloaded, enabled: false });
    const restored = loadVisualStudioConfig();
    assert.equal(restored.enabled, false);
    assert.equal(restored.savedCombinations.length, 1);
  });
});
