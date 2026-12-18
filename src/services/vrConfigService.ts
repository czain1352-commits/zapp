import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS, VR_CONFIG_DOC_ID } from '../core/constants';
import { auth, db, handleFirestoreError, OperationType } from '../core/firebase';
import {
  VrHeadsetTierId,
  VrPackageOption,
  VrRealityConfig,
  VrUserAccess,
} from '../models/types';
import { recordAdminAuditLog } from './adminAuthService';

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
      'Uses standard 2D camera feed with background segmentation where supported; does not generate volumetric 3D bodies.',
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
      'Life-size planar video presence with segmentation; true volumetric capture requires dedicated depth sensors.',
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
      'True volumetric live human reconstruction requires specialized multi-camera capture hardware outside standard phones.',
  },
];

export const DEFAULT_VR_PACKAGES: VrPackageOption[] = [
  {
    id: 'pkg_vr_lite_30',
    name: 'VR Lite Monthly',
    tier: 'vr_lite',
    priceUsd: 4.99,
    durationDays: 30,
    features: ['Smartphone VR viewer mode', '360° Forest, Beach & Mountain scenes', 'Manual renewal only (no auto-charge)'],
    active: true,
  },
  {
    id: 'pkg_vr_plus_30',
    name: 'VR Plus Monthly',
    tier: 'vr_plus',
    priceUsd: 9.99,
    durationDays: 30,
    features: ['All VR Lite capabilities', 'Spatial audio where supported', 'Full realistic environment library'],
    active: true,
  },
  {
    id: 'pkg_vr_ultimate_30',
    name: 'VR Ultimate Monthly',
    tier: 'vr_ultimate',
    priceUsd: 16.99,
    durationDays: 30,
    features: ['Standalone headset WebXR mode', '6DoF positional environments', 'Priority quality & comfort controls'],
    active: true,
  },
];

/**
 * STRICT DEFAULT: VR Reality Call starts LOCKED and HIDDEN from ordinary users.
 */
export const DEFAULT_VR_REALITY_CONFIG: VrRealityConfig = {
  enabled: false,
  showComingSoonPreview: false,
  freeAccessEnabled: false,
  trialDurationDays: 7,
  invitePointsForTrial: 1,
  zappPointsForTrial: 250,
  enabledTiers: ['vr_lite', 'vr_plus', 'vr_ultimate'],
  availableEnvironments: ['Forest', 'Beach', 'Mountains', 'Modern Room', 'Alpine Lake', 'Starlit Terrace'],
  packages: DEFAULT_VR_PACKAGES,
  paymentProviderReady: false,
  updatedByUid: '',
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

export function subscribeVrRealityConfig(
  onData: (config: VrRealityConfig) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.APP_CONFIG}/${VR_CONFIG_DOC_ID}`;
  return onSnapshot(
    doc(db, COLLECTIONS.APP_CONFIG, VR_CONFIG_DOC_ID),
    (snap) => {
      if (!snap.exists()) {
        onData({ ...DEFAULT_VR_REALITY_CONFIG });
        return;
      }
      const raw = snap.data() as Partial<VrRealityConfig>;
      onData({
        ...DEFAULT_VR_REALITY_CONFIG,
        ...raw,
        enabled: raw.enabled === true,
        showComingSoonPreview: raw.showComingSoonPreview === true,
        freeAccessEnabled: raw.freeAccessEnabled === true,
        enabledTiers: Array.isArray(raw.enabledTiers)
          ? raw.enabledTiers
          : DEFAULT_VR_REALITY_CONFIG.enabledTiers,
        availableEnvironments: Array.isArray(raw.availableEnvironments)
          ? raw.availableEnvironments
          : DEFAULT_VR_REALITY_CONFIG.availableEnvironments,
        packages: Array.isArray(raw.packages)
          ? raw.packages
          : DEFAULT_VR_REALITY_CONFIG.packages,
      });
    },
    () => {
      // Fail closed (locked & hidden) if unreadable
      onData({ ...DEFAULT_VR_REALITY_CONFIG });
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

export async function saveVrRealityConfigAdmin(
  next: Omit<VrRealityConfig, 'updatedByUid' | 'updatedAt'>,
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  const path = `${COLLECTIONS.APP_CONFIG}/${VR_CONFIG_DOC_ID}`;
  const clean: Omit<VrRealityConfig, 'updatedAt'> = {
    enabled: Boolean(next.enabled),
    showComingSoonPreview: Boolean(next.showComingSoonPreview),
    freeAccessEnabled: Boolean(next.freeAccessEnabled),
    trialDurationDays: Math.max(1, Math.min(90, Math.round(next.trialDurationDays || 7))),
    invitePointsForTrial: Math.max(1, Math.min(50, Math.round(next.invitePointsForTrial || 1))),
    zappPointsForTrial: Math.max(0, Math.min(100_000, Math.round(next.zappPointsForTrial || 250))),
    enabledTiers: next.enabledTiers.slice(0, 3),
    availableEnvironments: next.availableEnvironments.slice(0, 20),
    packages: next.packages.slice(0, 10),
    paymentProviderReady: Boolean(next.paymentProviderReady),
    updatedByUid: user.uid,
  };

  try {
    await setDoc(doc(db, COLLECTIONS.APP_CONFIG, VR_CONFIG_DOC_ID), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    await recordAdminAuditLog({
      action: 'update_vr_config',
      targetType: 'vr_config',
      targetId: VR_CONFIG_DOC_ID,
      summary: `Updated VR Reality Call config (enabled=${clean.enabled}, comingSoon=${clean.showComingSoonPreview}, trialDays=${clean.trialDurationDays})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
