import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  buildSoftDesignCssVars,
  clampSoftDesignConfig,
  createConfigForStyle,
  DEFAULT_SOFT_DESIGN_CONFIG,
  getSoftDesignStyleById,
  loadSoftDesignConfig,
  resolveSoftDesignColors,
  saveSoftDesignConfig,
  SOFT_COLOR_PALETTES,
  SOFT_DESIGN_STORAGE_KEY,
  SOFT_DESIGN_STYLES,
} from '../../theme/softDesignPresets';
import { SoftDesignStyleId } from '../../theme/softDesignTypes';

const REQUIRED_STYLES: SoftDesignStyleId[] = [
  'plush',
  'cotton',
  'velvet',
  'wool',
  'sponge',
  'clay',
  'jelly',
  'feather',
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

describe('Soft Design Studio engine', () => {
  beforeEach(() => {
    installMockLocalStorage();
  });

  it('1. Is strictly disabled by default so original Zapp design remains untouched', () => {
    assert.equal(DEFAULT_SOFT_DESIGN_CONFIG.enabled, false);
    const loaded = loadSoftDesignConfig();
    assert.equal(loaded.enabled, false);
    assert.equal(loaded.styleId, 'plush');
  });

  it('2. Includes all 8 required tactile visual styles with valid SVG textures and colors', () => {
    const ids = SOFT_DESIGN_STYLES.map((s) => s.id);
    assert.deepEqual(ids, REQUIRED_STYLES);

    for (const style of SOFT_DESIGN_STYLES) {
      assert.ok(style.name.length > 3);
      assert.ok(style.textureDataUri.startsWith('url("data:image/svg+xml,'));
      assert.match(style.defaultPrimary, /^#[0-9a-fA-F]{6}$/);
      assert.match(style.defaultSecondary, /^#[0-9a-fA-F]{6}$/);
    }
    assert.ok(SOFT_COLOR_PALETTES.length >= 6);
  });

  it('3. Clamps slider bounds and sanitizes invalid config inputs safely', () => {
    const clamped = clampSoftDesignConfig({
      enabled: true,
      styleId: 'invalid-style' as SoftDesignStyleId,
      buttonSoftness: 999,
      cornerRadius: -5,
      depth3d: -10,
      textureIntensity: 250,
      primaryColor: 'not-a-hex',
    });

    assert.equal(clamped.enabled, true);
    assert.equal(clamped.styleId, 'plush');
    assert.equal(clamped.buttonSoftness, 100);
    assert.equal(clamped.cornerRadius, 8);
    assert.equal(clamped.depth3d, 0);
    assert.equal(clamped.textureIntensity, 100);
    assert.equal(clamped.primaryColor, getSoftDesignStyleById('plush').defaultPrimary);
  });

  it('4. Builds valid CSS custom properties for all 8 styles in both dark and light mode', () => {
    for (const styleId of REQUIRED_STYLES) {
      const cfg = createConfigForStyle(styleId, { enabled: true });
      const darkVars = buildSoftDesignCssVars(cfg, true);
      const lightVars = buildSoftDesignCssVars(cfg, false);

      assert.match(darkVars['--soft-radius'], /^\d+px$/);
      assert.ok(darkVars['--soft-texture-image'].startsWith('url("data:image/svg+xml,'));
      assert.notEqual(darkVars['--soft-primary'], '');
      assert.notEqual(lightVars['--soft-canvas'], darkVars['--soft-canvas']);
    }

    const zeroTexture = buildSoftDesignCssVars(
      createConfigForStyle('wool', { enabled: true, textureIntensity: 0 }),
      true,
    );
    assert.equal(zeroTexture['--soft-texture-image'], 'none');
  });

  it('5. Resolves signature, curated palette, and custom colors accurately', () => {
    const base = createConfigForStyle('clay', { enabled: true });
    assert.equal(
      resolveSoftDesignColors(base, true).primary,
      getSoftDesignStyleById('clay').defaultPrimary,
    );

    const paletteCfg = { ...base, paletteId: 'mint-foam', useCustomColors: false };
    assert.equal(resolveSoftDesignColors(paletteCfg, true).primary, '#10B981');

    const customCfg = {
      ...base,
      useCustomColors: true,
      primaryColor: '#123456',
      secondaryColor: '#654321',
      surfaceTint: '#112233',
    };
    const resolved = resolveSoftDesignColors(customCfg, true);
    assert.equal(resolved.primary, '#123456');
    assert.equal(resolved.secondary, '#654321');
    assert.equal(resolved.card, '#112233');
  });

  it('6. Persists applied theme and restores disabled original state cleanly via localStorage', () => {
    const store = installMockLocalStorage();
    const jelly = createConfigForStyle('jelly', {
      enabled: true,
      cornerRadius: 30,
      depth3d: 90,
    });
    saveSoftDesignConfig(jelly);

    assert.equal(store.has(SOFT_DESIGN_STORAGE_KEY), true);
    const reloaded = loadSoftDesignConfig();
    assert.equal(reloaded.enabled, true);
    assert.equal(reloaded.styleId, 'jelly');
    assert.equal(reloaded.cornerRadius, 30);
    assert.equal(reloaded.depth3d, 90);

    saveSoftDesignConfig({ ...reloaded, enabled: false });
    const afterRestore = loadSoftDesignConfig();
    assert.equal(afterRestore.enabled, false);
    assert.equal(afterRestore.styleId, 'jelly');
  });
});
