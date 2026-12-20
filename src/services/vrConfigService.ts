import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { resolveApiUrl } from '../core/apiOrigin';
import {
  COLLECTIONS,
  VR_CONFIG_DOC_ID,
  VR_WORKSPACE_CONFIG_DOC_ID,
} from '../core/constants';
import { auth, db, handleFirestoreError, OperationType } from '../core/firebase';
import {
  DEFAULT_VR_REALITY_PACKAGES,
  DEFAULT_VR_REALITY_POLICY,
  DEFAULT_VR_WORKSPACE_POLICY,
  validateVrRealityConfigPatch,
  validateVrWorkspaceConfigPatch,
  VR_FUTURE_COMPATIBILITY_SPEC,
} from '../core/vrFeaturePolicy';
import type {
  VrAccessDecision,
  VrFeatureKey,
} from '../core/vrFeaturePolicy';
import {
  VrHeadsetTierId,
  VrPackageOption,
  VrRealityConfig,
  VrUserAccess,
  VrWorkspaceConfig,
} from '../models/types';
import { recordAdminAuditLog } from './adminAuthService';

export { VR_FUTURE_COMPATIBILITY_SPEC };

export interface VrTierSpecification {
  id: VrHeadsetTierId;
  name: string;
  hardwareClass: string;
  capabilities: string[];
  honestLimitation: string;
}

export const VR_TIER_SPECS: ReadonlyArray<VrTierSpecification> = [
  {
    id: 'vr_lite',
    name: 'VR Lite',
    hardwareClass: 'Smartphone-compatible VR viewer',
    capabilities: [
      'Split-screen immersive video call presentation',
      'Basic head-rotation orientation tracking',
      'Compatible 360-degree immersive backdrops',
    ],
    honestLimitation:
      'Uses standard 2D camera feed with background segmentation where supported; does not generate volumetric 3D bodies. Not yet hardware-tested.',
  },
  {
    id: 'vr_plus',
    name: 'VR Plus',
    hardwareClass: 'Mid-tier tethered & mobile VR headsets',
    capabilities: [
      'Higher-resolution stereoscopic call stage',
      'Expanded realistic environments (Forest, Beach, Mountains, Modern Room)',
      'Spatial directional audio where supported by headset',
    ],
    honestLimitation:
      'Life-size planar video presence with segmentation; true volumetric capture requires dedicated depth sensors. Not yet hardware-tested.',
  },
  {
    id: 'vr_ultimate',
    name: 'VR Ultimate',
    hardwareClass: 'Standalone WebXR VR headsets',
    capabilities: [
      'Native WebXR immersive session architecture',
      '6DoF positional tracking inside realistic 3D rooms',
      'Spatial audio and custom comfortable viewer distance scaling',
    ],
    honestLimitation:
      'True volumetric live human reconstruction requires specialized multi-camera capture hardware outside standard phones. Not yet hardware-tested.',
  },
];

export const DEFAULT_VR_PACKAGES: VrPackageOption[] = DEFAULT_VR_REALITY_PACKAGES.map((p) => ({
  ...p,
  features: [...p.features],
}));

/**
 * STRICT DEFAULT-OFF: VR Reality Call starts LOCKED and HIDDEN from ordinary users.
 */
export const DEFAULT_VR_REALITY_CONFIG: VrRealityConfig = {
  ...DEFAULT_VR_REALITY_POLICY,
  enabledTiers: [...DEFAULT_VR_REALITY_POLICY.enabledTiers],
  availableEnvironments: [...DEFAULT_VR_REALITY_POLICY.availableEnvironments],
  packages: DEFAULT_VR_PACKAGES.map((p) => ({ ...p, features: [...p.features] })),
  allowedUids: [],
};

/**
 * STRICT DEFAULT-OFF: VR Workspace starts LOCKED and HIDDEN from ordinary users.
 */
export const DEFAULT_VR_WORKSPACE_CONFIG: VrWorkspaceConfig = {
  ...DEFAULT_VR_WORKSPACE_POLICY,
  enabledTiers: [...DEFAULT_VR_WORKSPACE_POLICY.enabledTiers],
  availableEnvironments: [...DEFAULT_VR_WORKSPACE_POLICY.availableEnvironments],
  packages: DEFAULT_VR_WORKSPACE_POLICY.packages.map((p) => ({ ...p, features: [...p.features] })),
  allowedUids: [],
};

export const EMPTY_VR_USER_ACCESS = (uid: string): VrUserAccess => ({
  uid,
  trialStatus: 'eligible',
  activePackageId: '',
  activePackageName: '',
  tier: 'none',
  expiresAtMs: 0,
  renewalStatus: 'none',
  purchaseHistoryCount: 0,
});

function normalizeRealityConfig(raw: Partial<VrRealityConfig> | undefined): VrRealityConfig {
  if (!raw) return { ...DEFAULT_VR_REALITY_CONFIG };
  return {
    ...DEFAULT_VR_REALITY_CONFIG,
    ...raw,
    enabled: raw.enabled === true,
    showComingSoonPreview: raw.showComingSoonPreview === true,
    freeAccessEnabled: raw.freeAccessEnabled === true,
    trialEnabled: raw.trialEnabled === true,
    rewardAccessEnabled: raw.rewardAccessEnabled === true,
    eligibilityMode:
      raw.eligibilityMode === 'none' ||
      raw.eligibilityMode === 'admins_only' ||
      raw.eligibilityMode === 'allowlist' ||
      raw.eligibilityMode === 'trial_or_paid' ||
      raw.eligibilityMode === 'all_users'
        ? raw.eligibilityMode
        : 'none',
    allowedUids: Array.isArray(raw.allowedUids)
      ? raw.allowedUids.filter((u): u is string => typeof u === 'string').slice(0, 200)
      : [],
    enabledTiers: Array.isArray(raw.enabledTiers)
      ? raw.enabledTiers
      : DEFAULT_VR_REALITY_CONFIG.enabledTiers,
    availableEnvironments: Array.isArray(raw.availableEnvironments)
      ? raw.availableEnvironments
      : DEFAULT_VR_REALITY_CONFIG.availableEnvironments,
    packages: Array.isArray(raw.packages)
      ? raw.packages
      : DEFAULT_VR_REALITY_CONFIG.packages,
    paymentProviderReady: raw.paymentProviderReady === true,
  };
}

function normalizeWorkspaceConfig(raw: Partial<VrWorkspaceConfig> | undefined): VrWorkspaceConfig {
  if (!raw) return { ...DEFAULT_VR_WORKSPACE_CONFIG };
  return {
    ...DEFAULT_VR_WORKSPACE_CONFIG,
    ...raw,
    enabled: raw.enabled === true,
    showComingSoonPreview: raw.showComingSoonPreview === true,
    freeAccessEnabled: raw.freeAccessEnabled === true,
    trialEnabled: raw.trialEnabled === true,
    rewardAccessEnabled: raw.rewardAccessEnabled === true,
    eligibilityMode:
      raw.eligibilityMode === 'none' ||
      raw.eligibilityMode === 'admins_only' ||
      raw.eligibilityMode === 'allowlist' ||
      raw.eligibilityMode === 'trial_or_paid' ||
      raw.eligibilityMode === 'all_users'
        ? raw.eligibilityMode
        : 'none',
    allowedUids: Array.isArray(raw.allowedUids)
      ? raw.allowedUids.filter((u): u is string => typeof u === 'string').slice(0, 200)
      : [],
    screenSharingEnabled: raw.screenSharingEnabled === true,
    spatialAudioEnabled: raw.spatialAudioEnabled === true,
    webXrRequired: raw.webXrRequired !== false,
    maxParticipants:
      typeof raw.maxParticipants === 'number' && Number.isFinite(raw.maxParticipants)
        ? Math.max(2, Math.min(16, Math.round(raw.maxParticipants)))
        : DEFAULT_VR_WORKSPACE_CONFIG.maxParticipants,
    enabledTiers: Array.isArray(raw.enabledTiers)
      ? raw.enabledTiers
      : DEFAULT_VR_WORKSPACE_CONFIG.enabledTiers,
    availableEnvironments: Array.isArray(raw.availableEnvironments)
      ? raw.availableEnvironments
      : DEFAULT_VR_WORKSPACE_CONFIG.availableEnvironments,
    packages: Array.isArray(raw.packages)
      ? raw.packages
      : DEFAULT_VR_WORKSPACE_CONFIG.packages,
    paymentProviderReady: raw.paymentProviderReady === true,
  };
}

export function subscribeVrRealityConfig(
  onData: (config: VrRealityConfig) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, COLLECTIONS.APP_CONFIG, VR_CONFIG_DOC_ID),
    (snap) => {
      if (!snap.exists()) {
        onData({ ...DEFAULT_VR_REALITY_CONFIG });
        return;
      }
      onData(normalizeRealityConfig(snap.data() as Partial<VrRealityConfig>));
    },
    () => {
      // Fail closed (locked & hidden) if unreadable
      onData({ ...DEFAULT_VR_REALITY_CONFIG });
    },
  );
}

export function subscribeVrWorkspaceConfig(
  onData: (config: VrWorkspaceConfig) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, COLLECTIONS.APP_CONFIG, VR_WORKSPACE_CONFIG_DOC_ID),
    (snap) => {
      if (!snap.exists()) {
        onData({ ...DEFAULT_VR_WORKSPACE_CONFIG });
        return;
      }
      onData(normalizeWorkspaceConfig(snap.data() as Partial<VrWorkspaceConfig>));
    },
    () => {
      // Fail closed (locked & hidden) if unreadable
      onData({ ...DEFAULT_VR_WORKSPACE_CONFIG });
    },
  );
}

export function subscribeMyVrAccess(
  uid: string,
  onData: (access: VrUserAccess) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.VR_ACCESS}/${uid}`;
  return onSnapshot(
    doc(db, COLLECTIONS.VR_ACCESS, uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as VrUserAccess) : EMPTY_VR_USER_ACCESS(uid));
    },
    (error) => handleFirestoreError(error, OperationType.GET, path),
  );
}

async function saveConfigViaServerOrStaticFallback(params: {
  feature: VrFeatureKey;
  payload: Record<string, unknown>;
  auditAction: string;
  auditSummary: string;
}): Promise<{ savedVia: 'server' | 'firestore_direct' }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');

  const idToken = await user.getIdToken();
  const configUrl = resolveApiUrl(`/api/admin/vr/config/${params.feature}`);
  if (configUrl) {
    try {
      const resp = await fetch(configUrl, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params.payload),
      });

      if (resp.ok) {
        return { savedVia: 'server' };
      }

      // Only fall back to direct Firestore write when running on static hosting where /api is absent (404)
      if (resp.status !== 404) {
        const errBody = (await resp.json().catch(() => null)) as { error?: string } | null;
        throw new Error(
          errBody?.error || `Server rejected VR configuration update (HTTP ${resp.status}).`,
        );
      }
    } catch (err) {
      // Re-throw explicit HTTP/validation rejections; only fall back on network absence (static GitHub Pages)
      if (err instanceof Error && !(err instanceof TypeError)) {
        throw err;
      }
    }
  }

  const path = `${COLLECTIONS.APP_CONFIG}/${params.feature}`;
  try {
    await setDoc(doc(db, COLLECTIONS.APP_CONFIG, params.feature), {
      ...params.payload,
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
    await recordAdminAuditLog({
      action: params.auditAction,
      targetType: 'vr_config',
      targetId: params.feature,
      summary: params.auditSummary.slice(0, 300),
    });
    return { savedVia: 'firestore_direct' };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveVrRealityConfigAdmin(
  next: Omit<VrRealityConfig, 'updatedByUid' | 'updatedAt'>,
): Promise<{ savedVia: 'server' | 'firestore_direct' }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');

  const validated = validateVrRealityConfigPatch(next, user.uid);
  if (!validated.ok) {
    throw new Error(validated.error);
  }

  const clean = validated.config;
  return saveConfigViaServerOrStaticFallback({
    feature: VR_CONFIG_DOC_ID,
    payload: clean as unknown as Record<string, unknown>,
    auditAction: 'update_vr_config',
    auditSummary: `Updated VR Reality Call flags (enabled=${clean.enabled}, trial=${clean.trialEnabled}, rewardAccess=${clean.rewardAccessEnabled}, mode=${clean.eligibilityMode})`,
  });
}

export async function saveVrWorkspaceConfigAdmin(
  next: Omit<VrWorkspaceConfig, 'updatedByUid' | 'updatedAt'>,
): Promise<{ savedVia: 'server' | 'firestore_direct' }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');

  const validated = validateVrWorkspaceConfigPatch(next, user.uid);
  if (!validated.ok) {
    throw new Error(validated.error);
  }

  const clean = validated.config;
  return saveConfigViaServerOrStaticFallback({
    feature: VR_WORKSPACE_CONFIG_DOC_ID,
    payload: clean as unknown as Record<string, unknown>,
    auditAction: 'update_vr_workspace_config',
    auditSummary: `Updated VR Workspace flags (enabled=${clean.enabled}, trial=${clean.trialEnabled}, rewardAccess=${clean.rewardAccessEnabled}, mode=${clean.eligibilityMode})`,
  });
}

export async function checkVrSessionAuthorizationServer(
  feature: VrFeatureKey,
): Promise<VrAccessDecision & { mode?: string; sessionCreated?: boolean }> {
  const user = auth.currentUser;
  if (!user) {
    return {
      allowed: false,
      code: 'ineligible',
      reason: 'Sign in required.',
      sessionCreated: false,
    };
  }

  const authUrl = resolveApiUrl('/api/vr/session/authorize');
  if (!authUrl) {
    return {
      allowed: false,
      code: 'feature_disabled',
      reason: 'Backend HTTPS origin (VITE_API_BASE_URL) is not configured; VR remains locked.',
      sessionCreated: false,
    };
  }

  try {
    const idToken = await user.getIdToken();
    const resp = await fetch(authUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ feature }),
    });
    const body = (await resp.json().catch(() => null)) as
      | (VrAccessDecision & { mode?: string; sessionCreated?: boolean })
      | null;
    if (body && typeof body.allowed === 'boolean') {
      return body;
    }
    return {
      allowed: false,
      code: 'feature_disabled',
      reason: 'Unable to verify VR authorization from server; access remains locked.',
      sessionCreated: false,
    };
  } catch {
    return {
      allowed: false,
      code: 'feature_disabled',
      reason: 'Server authorization endpoint unavailable; access remains locked.',
      sessionCreated: false,
    };
  }
}
