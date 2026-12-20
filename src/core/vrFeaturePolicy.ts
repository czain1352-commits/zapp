/**
 * Shared pure VR governance policy, validators, and access evaluators.
 * Used identically by Express server routes (Node 22 ESM), Vite client code,
 * and automated security tests. Zero browser or Firebase SDK dependencies.
 */

export type VrFeatureKey = 'vrRealityCall' | 'vrWorkspace';

export type VrEligibilityMode =
  | 'none'
  | 'admins_only'
  | 'allowlist'
  | 'trial_or_paid'
  | 'all_users';

export type VrHeadsetTier = 'vr_lite' | 'vr_plus' | 'vr_ultimate';

export interface VrPackagePolicy {
  id: string;
  name: string;
  tier: VrHeadsetTier;
  priceUsd: number;
  durationDays: number;
  features: string[];
  active: boolean;
}

export interface VrRealityPolicy {
  enabled: boolean;
  showComingSoonPreview: boolean;
  freeAccessEnabled: boolean;
  trialEnabled: boolean;
  rewardAccessEnabled: boolean;
  eligibilityMode: VrEligibilityMode;
  allowedUids: string[];
  trialDurationDays: number;
  invitePointsForTrial: number;
  zappPointsForTrial: number;
  enabledTiers: VrHeadsetTier[];
  availableEnvironments: string[];
  packages: VrPackagePolicy[];
  paymentProviderReady: boolean;
  updatedByUid: string;
}

export interface VrWorkspacePolicy {
  enabled: boolean;
  showComingSoonPreview: boolean;
  freeAccessEnabled: boolean;
  trialEnabled: boolean;
  rewardAccessEnabled: boolean;
  eligibilityMode: VrEligibilityMode;
  allowedUids: string[];
  trialDurationDays: number;
  invitePointsForWorkspace: number;
  zappPointsForWorkspace: number;
  screenSharingEnabled: boolean;
  spatialAudioEnabled: boolean;
  webXrRequired: boolean;
  maxParticipants: number;
  enabledTiers: VrHeadsetTier[];
  availableEnvironments: string[];
  packages: VrPackagePolicy[];
  paymentProviderReady: boolean;
  updatedByUid: string;
}

export interface VrUserAccessSnapshot {
  uid: string;
  trialStatus: 'eligible' | 'active' | 'used';
  activePackageId: string;
  tier: VrHeadsetTier | 'none';
  expiresAtMs: number;
}

export interface VrCompatibilityComponentSpec {
  id: 'headsets' | 'webxr' | 'environments' | 'screen_sharing' | 'spatial_audio';
  title: string;
  status: 'planned_locked';
  hardwareTested: false;
  notes: string;
}

export const VR_FUTURE_COMPATIBILITY_SPEC: ReadonlyArray<VrCompatibilityComponentSpec> = [
  {
    id: 'headsets',
    title: 'Compatible VR Headsets',
    status: 'planned_locked',
    hardwareTested: false,
    notes: 'Tiered architecture prepared for mobile viewers, mid-tier headsets, and standalone WebXR headsets. Not yet hardware-tested.',
  },
  {
    id: 'webxr',
    title: 'WebXR Session Support',
    status: 'planned_locked',
    hardwareTested: false,
    notes: 'Interface reserved for navigator.xr (immersive-vr / inline) capability detection when activated in the future.',
  },
  {
    id: 'environments',
    title: 'Immersive Environments',
    status: 'planned_locked',
    hardwareTested: false,
    notes: 'Configurable environment allowlist stored separately for VR Reality Call and VR Workspace.',
  },
  {
    id: 'screen_sharing',
    title: 'VR Workspace Screen Sharing',
    status: 'planned_locked',
    hardwareTested: false,
    notes: 'Default-OFF policy flag prepared for future WebRTC display-capture streams inside VR Workspace.',
  },
  {
    id: 'spatial_audio',
    title: 'Spatial Audio',
    status: 'planned_locked',
    hardwareTested: false,
    notes: 'Default-OFF policy flag prepared for future Web Audio HRTF positional sound where supported by browser/headset.',
  },
];

export const ALLOWED_VR_ELIGIBILITY_MODES: ReadonlyArray<VrEligibilityMode> = [
  'none',
  'admins_only',
  'allowlist',
  'trial_or_paid',
  'all_users',
];

export const ALLOWED_VR_TIERS: ReadonlyArray<VrHeadsetTier> = [
  'vr_lite',
  'vr_plus',
  'vr_ultimate',
];

const VALID_UID_RE = /^[a-zA-Z0-9_-]{4,128}$/;
const VALID_PKG_ID_RE = /^[a-zA-Z0-9_-]{2,64}$/;

export const DEFAULT_VR_REALITY_PACKAGES: VrPackagePolicy[] = [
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

export const DEFAULT_VR_WORKSPACE_PACKAGES: VrPackagePolicy[] = [
  {
    id: 'pkg_ws_starter_30',
    name: 'VR Workspace Starter',
    tier: 'vr_plus',
    priceUsd: 12.99,
    durationDays: 30,
    features: ['Shared focus room (planned)', 'Future screen-sharing support', 'Manual renewal only (no auto-charge)'],
    active: false,
  },
  {
    id: 'pkg_ws_team_30',
    name: 'VR Workspace Team',
    tier: 'vr_ultimate',
    priceUsd: 24.99,
    durationDays: 30,
    features: ['Up to 16 seats (planned)', 'Spatial audio architecture', 'Future WebXR headset support'],
    active: false,
  },
];

/**
 * STRICT DEFAULT-OFF POLICY: VR Reality Call is LOCKED and HIDDEN by default.
 */
export const DEFAULT_VR_REALITY_POLICY: VrRealityPolicy = {
  enabled: false,
  showComingSoonPreview: false,
  freeAccessEnabled: false,
  trialEnabled: false,
  rewardAccessEnabled: false,
  eligibilityMode: 'none',
  allowedUids: [],
  trialDurationDays: 7,
  invitePointsForTrial: 1,
  zappPointsForTrial: 250,
  enabledTiers: ['vr_lite', 'vr_plus', 'vr_ultimate'],
  availableEnvironments: ['Forest', 'Beach', 'Mountains', 'Modern Room', 'Alpine Lake', 'Starlit Terrace'],
  packages: DEFAULT_VR_REALITY_PACKAGES,
  paymentProviderReady: false,
  updatedByUid: '',
};

/**
 * STRICT DEFAULT-OFF POLICY: VR Workspace is LOCKED and HIDDEN by default.
 */
export const DEFAULT_VR_WORKSPACE_POLICY: VrWorkspacePolicy = {
  enabled: false,
  showComingSoonPreview: false,
  freeAccessEnabled: false,
  trialEnabled: false,
  rewardAccessEnabled: false,
  eligibilityMode: 'none',
  allowedUids: [],
  trialDurationDays: 7,
  invitePointsForWorkspace: 2,
  zappPointsForWorkspace: 500,
  screenSharingEnabled: false,
  spatialAudioEnabled: false,
  webXrRequired: true,
  maxParticipants: 4,
  enabledTiers: ['vr_plus', 'vr_ultimate'],
  availableEnvironments: ['Modern Studio', 'Executive Room', 'Quiet Library', 'Focus Pod'],
  packages: DEFAULT_VR_WORKSPACE_PACKAGES,
  paymentProviderReady: false,
  updatedByUid: '',
};

function sanitizeString(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function validateIntInRange(
  raw: unknown,
  field: string,
  min: number,
  max: number,
): { ok: true; value: number } | { ok: false; error: string } {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return { ok: false, error: `${field} must be a valid number.` };
  }
  const rounded = Math.round(raw);
  if (rounded < min || rounded > max) {
    return { ok: false, error: `${field} must be between ${min} and ${max}.` };
  }
  return { ok: true, value: rounded };
}

function validateUidList(
  raw: unknown,
): { ok: true; value: string[] } | { ok: false; error: string } {
  if (raw === undefined) return { ok: true, value: [] };
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'allowedUids must be an array of Firebase user UIDs.' };
  }
  if (raw.length > 200) {
    return { ok: false, error: 'allowedUids cannot exceed 200 entries.' };
  }
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') {
      return { ok: false, error: 'Every entry in allowedUids must be a string.' };
    }
    const clean = item.trim();
    if (!clean) continue;
    if (!VALID_UID_RE.test(clean)) {
      return { ok: false, error: `Invalid user UID in allowedUids: "${clean.slice(0, 24)}".` };
    }
    if (!seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return { ok: true, value: out };
}

function validateTiers(
  raw: unknown,
  fallback: VrHeadsetTier[],
): { ok: true; value: VrHeadsetTier[] } | { ok: false; error: string } {
  if (raw === undefined) return { ok: true, value: [...fallback] };
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'enabledTiers must be an array.' };
  }
  if (raw.length > 3) {
    return { ok: false, error: 'enabledTiers cannot contain more than 3 tiers.' };
  }
  const seen = new Set<VrHeadsetTier>();
  for (const item of raw) {
    if (typeof item !== 'string' || !ALLOWED_VR_TIERS.includes(item as VrHeadsetTier)) {
      return { ok: false, error: `Invalid VR tier: "${String(item).slice(0, 24)}".` };
    }
    seen.add(item as VrHeadsetTier);
  }
  return { ok: true, value: Array.from(seen) };
}

function validateEnvironments(
  raw: unknown,
  fallback: string[],
): { ok: true; value: string[] } | { ok: false; error: string } {
  if (raw === undefined) return { ok: true, value: [...fallback] };
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'availableEnvironments must be an array.' };
  }
  if (raw.length > 20) {
    return { ok: false, error: 'availableEnvironments cannot exceed 20 environments.' };
  }
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') {
      return { ok: false, error: 'Every environment name must be a string.' };
    }
    const clean = sanitizeString(item, 60);
    if (clean) out.push(clean);
  }
  return { ok: true, value: out };
}

function validatePackages(
  raw: unknown,
  fallback: VrPackagePolicy[],
): { ok: true; value: VrPackagePolicy[] } | { ok: false; error: string } {
  if (raw === undefined) return { ok: true, value: fallback.map((p) => ({ ...p, features: [...p.features] })) };
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'packages must be an array.' };
  }
  if (raw.length > 10) {
    return { ok: false, error: 'packages cannot exceed 10 items.' };
  }
  const out: VrPackagePolicy[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Each package must be an object.' };
    }
    const pkg = item as Record<string, unknown>;
    const id = sanitizeString(pkg.id, 64);
    if (!VALID_PKG_ID_RE.test(id)) {
      return { ok: false, error: 'Each package must have a valid alphanumeric id.' };
    }
    if (seenIds.has(id)) {
      return { ok: false, error: `Duplicate package id: "${id}".` };
    }
    seenIds.add(id);

    const name = sanitizeString(pkg.name, 80);
    if (!name) {
      return { ok: false, error: `Package "${id}" requires a name.` };
    }
    if (typeof pkg.tier !== 'string' || !ALLOWED_VR_TIERS.includes(pkg.tier as VrHeadsetTier)) {
      return { ok: false, error: `Package "${id}" has an invalid tier.` };
    }
    if (typeof pkg.priceUsd !== 'number' || !Number.isFinite(pkg.priceUsd) || pkg.priceUsd < 0 || pkg.priceUsd > 10_000) {
      return { ok: false, error: `Package "${id}" priceUsd must be between 0 and 10000.` };
    }
    const durCheck = validateIntInRange(pkg.durationDays, `Package "${id}" durationDays`, 1, 365);
    if (!durCheck.ok) return durCheck;
    if (typeof pkg.active !== 'boolean') {
      return { ok: false, error: `Package "${id}" active flag must be a boolean.` };
    }
    const features = Array.isArray(pkg.features)
      ? pkg.features
          .filter((f): f is string => typeof f === 'string')
          .map((f) => sanitizeString(f, 120))
          .filter(Boolean)
          .slice(0, 12)
      : [];

    out.push({
      id,
      name,
      tier: pkg.tier as VrHeadsetTier,
      priceUsd: Math.round(pkg.priceUsd * 100) / 100,
      durationDays: durCheck.value,
      features,
      active: pkg.active,
    });
  }
  return { ok: true, value: out };
}

function validateEligibilityMode(
  raw: unknown,
  fallback: VrEligibilityMode,
): { ok: true; value: VrEligibilityMode } | { ok: false; error: string } {
  if (raw === undefined) return { ok: true, value: fallback };
  if (typeof raw !== 'string' || !ALLOWED_VR_ELIGIBILITY_MODES.includes(raw as VrEligibilityMode)) {
    return { ok: false, error: 'Invalid eligibilityMode.' };
  }
  return { ok: true, value: raw as VrEligibilityMode };
}

function requireBool(
  raw: unknown,
  field: string,
  fallback?: boolean,
): { ok: true; value: boolean } | { ok: false; error: string } {
  if (raw === undefined && fallback !== undefined) return { ok: true, value: fallback };
  if (typeof raw !== 'boolean') {
    return { ok: false, error: `${field} must be a boolean.` };
  }
  return { ok: true, value: raw };
}

export function validateVrRealityConfigPatch(
  rawInput: unknown,
  adminUid: string,
): { ok: true; config: VrRealityPolicy } | { ok: false; error: string } {
  if (!rawInput || typeof rawInput !== 'object') {
    return { ok: false, error: 'Invalid VR Reality Call config payload.' };
  }
  if (!VALID_UID_RE.test(adminUid)) {
    return { ok: false, error: 'Invalid admin UID.' };
  }
  const input = rawInput as Record<string, unknown>;

  const enabled = requireBool(input.enabled, 'enabled');
  if (!enabled.ok) return enabled;
  const showPreview = requireBool(input.showComingSoonPreview, 'showComingSoonPreview', false);
  if (!showPreview.ok) return showPreview;
  const freeAccess = requireBool(input.freeAccessEnabled, 'freeAccessEnabled', false);
  if (!freeAccess.ok) return freeAccess;
  const trialEnabled = requireBool(input.trialEnabled, 'trialEnabled', false);
  if (!trialEnabled.ok) return trialEnabled;
  const rewardAccess = requireBool(input.rewardAccessEnabled, 'rewardAccessEnabled', false);
  if (!rewardAccess.ok) return rewardAccess;
  const paymentReady = requireBool(input.paymentProviderReady, 'paymentProviderReady', false);
  if (!paymentReady.ok) return paymentReady;
  const eligibilityMode = validateEligibilityMode(input.eligibilityMode, 'none');
  if (!eligibilityMode.ok) return eligibilityMode;
  const allowedUids = validateUidList(input.allowedUids);
  if (!allowedUids.ok) return allowedUids;
  const trialDays = validateIntInRange(input.trialDurationDays, 'trialDurationDays', 1, 90);
  if (!trialDays.ok) return trialDays;
  const invitePts = validateIntInRange(input.invitePointsForTrial, 'invitePointsForTrial', 1, 50);
  if (!invitePts.ok) return invitePts;
  const zappPts = validateIntInRange(input.zappPointsForTrial, 'zappPointsForTrial', 0, 100_000);
  if (!zappPts.ok) return zappPts;
  const tiers = validateTiers(input.enabledTiers, DEFAULT_VR_REALITY_POLICY.enabledTiers);
  if (!tiers.ok) return tiers;
  const envs = validateEnvironments(input.availableEnvironments, DEFAULT_VR_REALITY_POLICY.availableEnvironments);
  if (!envs.ok) return envs;
  const packages = validatePackages(input.packages, DEFAULT_VR_REALITY_PACKAGES);
  if (!packages.ok) return packages;

  return {
    ok: true,
    config: {
      enabled: enabled.value,
      showComingSoonPreview: showPreview.value,
      freeAccessEnabled: freeAccess.value,
      trialEnabled: trialEnabled.value,
      rewardAccessEnabled: rewardAccess.value,
      eligibilityMode: eligibilityMode.value,
      allowedUids: allowedUids.value,
      trialDurationDays: trialDays.value,
      invitePointsForTrial: invitePts.value,
      zappPointsForTrial: zappPts.value,
      enabledTiers: tiers.value,
      availableEnvironments: envs.value,
      packages: packages.value,
      paymentProviderReady: paymentReady.value,
      updatedByUid: adminUid,
    },
  };
}

export function validateVrWorkspaceConfigPatch(
  rawInput: unknown,
  adminUid: string,
): { ok: true; config: VrWorkspacePolicy } | { ok: false; error: string } {
  if (!rawInput || typeof rawInput !== 'object') {
    return { ok: false, error: 'Invalid VR Workspace config payload.' };
  }
  if (!VALID_UID_RE.test(adminUid)) {
    return { ok: false, error: 'Invalid admin UID.' };
  }
  const input = rawInput as Record<string, unknown>;

  const enabled = requireBool(input.enabled, 'enabled');
  if (!enabled.ok) return enabled;
  const showPreview = requireBool(input.showComingSoonPreview, 'showComingSoonPreview', false);
  if (!showPreview.ok) return showPreview;
  const freeAccess = requireBool(input.freeAccessEnabled, 'freeAccessEnabled', false);
  if (!freeAccess.ok) return freeAccess;
  const trialEnabled = requireBool(input.trialEnabled, 'trialEnabled', false);
  if (!trialEnabled.ok) return trialEnabled;
  const rewardAccess = requireBool(input.rewardAccessEnabled, 'rewardAccessEnabled', false);
  if (!rewardAccess.ok) return rewardAccess;
  const screenSharing = requireBool(input.screenSharingEnabled, 'screenSharingEnabled', false);
  if (!screenSharing.ok) return screenSharing;
  const spatialAudio = requireBool(input.spatialAudioEnabled, 'spatialAudioEnabled', false);
  if (!spatialAudio.ok) return spatialAudio;
  const webXrRequired = requireBool(input.webXrRequired, 'webXrRequired', true);
  if (!webXrRequired.ok) return webXrRequired;
  const paymentReady = requireBool(input.paymentProviderReady, 'paymentProviderReady', false);
  if (!paymentReady.ok) return paymentReady;
  const eligibilityMode = validateEligibilityMode(input.eligibilityMode, 'none');
  if (!eligibilityMode.ok) return eligibilityMode;
  const allowedUids = validateUidList(input.allowedUids);
  if (!allowedUids.ok) return allowedUids;
  const trialDays = validateIntInRange(input.trialDurationDays, 'trialDurationDays', 1, 90);
  if (!trialDays.ok) return trialDays;
  const invitePts = validateIntInRange(input.invitePointsForWorkspace, 'invitePointsForWorkspace', 1, 50);
  if (!invitePts.ok) return invitePts;
  const zappPts = validateIntInRange(input.zappPointsForWorkspace, 'zappPointsForWorkspace', 0, 100_000);
  if (!zappPts.ok) return zappPts;
  const maxParticipants = validateIntInRange(input.maxParticipants, 'maxParticipants', 2, 16);
  if (!maxParticipants.ok) return maxParticipants;
  const tiers = validateTiers(input.enabledTiers, DEFAULT_VR_WORKSPACE_POLICY.enabledTiers);
  if (!tiers.ok) return tiers;
  const envs = validateEnvironments(input.availableEnvironments, DEFAULT_VR_WORKSPACE_POLICY.availableEnvironments);
  if (!envs.ok) return envs;
  const packages = validatePackages(input.packages, DEFAULT_VR_WORKSPACE_PACKAGES);
  if (!packages.ok) return packages;

  return {
    ok: true,
    config: {
      enabled: enabled.value,
      showComingSoonPreview: showPreview.value,
      freeAccessEnabled: freeAccess.value,
      trialEnabled: trialEnabled.value,
      rewardAccessEnabled: rewardAccess.value,
      eligibilityMode: eligibilityMode.value,
      allowedUids: allowedUids.value,
      trialDurationDays: trialDays.value,
      invitePointsForWorkspace: invitePts.value,
      zappPointsForWorkspace: zappPts.value,
      screenSharingEnabled: screenSharing.value,
      spatialAudioEnabled: spatialAudio.value,
      webXrRequired: webXrRequired.value,
      maxParticipants: maxParticipants.value,
      enabledTiers: tiers.value,
      availableEnvironments: envs.value,
      packages: packages.value,
      paymentProviderReady: paymentReady.value,
      updatedByUid: adminUid,
    },
  };
}

export interface VrAccessDecision {
  allowed: boolean;
  code: 'ok' | 'feature_disabled' | 'ineligible' | 'no_active_access' | 'expired';
  reason: string;
}

/**
 * Authoritative fail-closed evaluator for both VR Reality Call and VR Workspace.
 * Disabling a feature ALWAYS blocks new sessions immediately.
 */
export function evaluateVrFeatureAccess(params: {
  feature: VrFeatureKey;
  config: Pick<VrRealityPolicy, 'enabled' | 'freeAccessEnabled' | 'eligibilityMode' | 'allowedUids'>;
  uid: string;
  isAdmin: boolean;
  userAccess?: VrUserAccessSnapshot | null;
  nowMs?: number;
}): VrAccessDecision {
  const label = params.feature === 'vrRealityCall' ? 'VR Reality Call' : 'VR Workspace';
  const nowMs = params.nowMs ?? Date.now();

  if (!params.config || params.config.enabled !== true) {
    return {
      allowed: false,
      code: 'feature_disabled',
      reason: `${label} is currently disabled and locked by Super Admin policy.`,
    };
  }

  const mode = params.config.eligibilityMode ?? 'none';
  if (mode === 'none') {
    return {
      allowed: false,
      code: 'ineligible',
      reason: `${label} is not yet open to user accounts.`,
    };
  }
  if (mode === 'admins_only' && !params.isAdmin) {
    return {
      allowed: false,
      code: 'ineligible',
      reason: `${label} is currently restricted to authorized Super Admins.`,
    };
  }
  if (mode === 'allowlist' && !params.isAdmin) {
    const allowedList = Array.isArray(params.config.allowedUids) ? params.config.allowedUids : [];
    if (!allowedList.includes(params.uid)) {
      return {
        allowed: false,
        code: 'ineligible',
        reason: `Your account is not currently on the ${label} access allowlist.`,
      };
    }
  }

  if (mode === 'all_users' || params.config.freeAccessEnabled === true || (mode === 'admins_only' && params.isAdmin)) {
    return { allowed: true, code: 'ok', reason: `${label} policy allows access.` };
  }

  const access = params.userAccess;
  if (!access) {
    return {
      allowed: false,
      code: 'no_active_access',
      reason: `Active ${label} trial or package is required.`,
    };
  }
  const hasEntitlement =
    access.trialStatus === 'active' ||
    Boolean(access.activePackageId && access.tier !== 'none');
  if (!hasEntitlement) {
    return {
      allowed: false,
      code: 'no_active_access',
      reason: `No active ${label} trial or package found for this account.`,
    };
  }
  if (access.expiresAtMs > 0 && access.expiresAtMs <= nowMs) {
    return {
      allowed: false,
      code: 'expired',
      reason: `Your ${label} access period has expired.`,
    };
  }
  return { allowed: true, code: 'ok', reason: `${label} entitlement verified.` };
}

/**
 * Ensures VR rewards can never be redeemed or fulfilled while the target feature
 * is disabled or reward-based access is turned OFF by Super Admin.
 */
export function evaluateVrRewardRedemptionPolicy(params: {
  rewardCategory: string;
  requiresVrEnabled: boolean;
  realityConfig: Pick<VrRealityPolicy, 'enabled' | 'rewardAccessEnabled' | 'trialEnabled'>;
  userAccess?: VrUserAccessSnapshot | null;
}): { allowed: boolean; reason?: string } {
  const isVrCat = params.rewardCategory === 'vr_trial' || params.rewardCategory === 'vr_access';
  if (!isVrCat && !params.requiresVrEnabled) {
    return { allowed: true };
  }
  if (params.realityConfig.enabled !== true) {
    return {
      allowed: false,
      reason: 'VR Reality Call is currently locked and disabled. VR rewards cannot be redeemed yet.',
    };
  }
  if (params.realityConfig.rewardAccessEnabled === false) {
    return {
      allowed: false,
      reason: 'Reward-based VR access is currently disabled by Super Admin.',
    };
  }
  if (params.rewardCategory === 'vr_trial' && params.realityConfig.trialEnabled === false) {
    return {
      allowed: false,
      reason: 'VR free trials are currently disabled by Super Admin.',
    };
  }
  if (
    params.rewardCategory === 'vr_trial' &&
    params.userAccess &&
    (params.userAccess.trialStatus === 'active' || params.userAccess.trialStatus === 'used')
  ) {
    return {
      allowed: false,
      reason:
        params.userAccess.trialStatus === 'active'
          ? 'Your VR trial is already active.'
          : 'You have already redeemed your VR trial.',
    };
  }
  return { allowed: true };
}
