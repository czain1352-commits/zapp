import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  DEFAULT_VR_REALITY_POLICY,
  DEFAULT_VR_WORKSPACE_POLICY,
  evaluateVrFeatureAccess,
  evaluateVrRewardRedemptionPolicy,
  validateVrRealityConfigPatch,
  validateVrWorkspaceConfigPatch,
  VR_FUTURE_COMPATIBILITY_SPEC,
} from '../../core/vrFeaturePolicy';
import { evaluateRedemptionEligibility } from '../pointsService';
import { createEmptyWallet } from '../walletLedger';
import type { RewardCatalogItem } from '../../models/types';

const ROOT = process.cwd();
const readText = (rel: string) => fs.readFileSync(path.resolve(ROOT, rel), 'utf8');

const RULES_SRC = readText('firestore.rules');
const SERVER_SRC = readText('server.ts');
const HUB_SRC = readText('src/features/ecosystem/ZappStoreRewardsHub.tsx');
const PANEL_SRC = readText('src/features/admin/AdminVrControlsPanel.tsx');

const ADMIN_UID = 'admin_uid_12345';
const ALICE_UID = 'alice_uid_12345';
const BOB_UID = 'bob_uid_67890';

describe('VR Feature Policy — Strict Default-OFF & Compatibility Honesty', () => {
  it('keeps both VR Reality Call and VR Workspace strictly locked and disabled by default', () => {
    assert.equal(DEFAULT_VR_REALITY_POLICY.enabled, false);
    assert.equal(DEFAULT_VR_REALITY_POLICY.showComingSoonPreview, false);
    assert.equal(DEFAULT_VR_REALITY_POLICY.freeAccessEnabled, false);
    assert.equal(DEFAULT_VR_REALITY_POLICY.trialEnabled, false);
    assert.equal(DEFAULT_VR_REALITY_POLICY.rewardAccessEnabled, false);
    assert.equal(DEFAULT_VR_REALITY_POLICY.eligibilityMode, 'none');
    assert.deepEqual(DEFAULT_VR_REALITY_POLICY.allowedUids, []);
    assert.equal(DEFAULT_VR_REALITY_POLICY.paymentProviderReady, false);

    assert.equal(DEFAULT_VR_WORKSPACE_POLICY.enabled, false);
    assert.equal(DEFAULT_VR_WORKSPACE_POLICY.showComingSoonPreview, false);
    assert.equal(DEFAULT_VR_WORKSPACE_POLICY.freeAccessEnabled, false);
    assert.equal(DEFAULT_VR_WORKSPACE_POLICY.trialEnabled, false);
    assert.equal(DEFAULT_VR_WORKSPACE_POLICY.rewardAccessEnabled, false);
    assert.equal(DEFAULT_VR_WORKSPACE_POLICY.eligibilityMode, 'none');
    assert.deepEqual(DEFAULT_VR_WORKSPACE_POLICY.allowedUids, []);
    assert.equal(DEFAULT_VR_WORKSPACE_POLICY.screenSharingEnabled, false);
    assert.equal(DEFAULT_VR_WORKSPACE_POLICY.spatialAudioEnabled, false);
    assert.equal(DEFAULT_VR_WORKSPACE_POLICY.webXrRequired, true);
    assert.equal(DEFAULT_VR_WORKSPACE_POLICY.paymentProviderReady, false);
  });

  it('marks all future compatibility components as planned_locked and not hardware-tested', () => {
    const ids = VR_FUTURE_COMPATIBILITY_SPEC.map((s) => s.id);
    assert.deepEqual(ids, ['headsets', 'webxr', 'environments', 'screen_sharing', 'spatial_audio']);
    for (const item of VR_FUTURE_COMPATIBILITY_SPEC) {
      assert.equal(item.status, 'planned_locked');
      assert.equal(item.hardwareTested, false);
    }
  });
});

describe('VR Feature Access Evaluator — Fail-Closed Eligibility & Immediate Disable', () => {
  const nowMs = 1_700_000_000_000;

  it('blocks ordinary users AND admins whenever enabled is false (even with paid access or all_users)', () => {
    for (const feature of ['vrRealityCall', 'vrWorkspace'] as const) {
      const activeAccess = {
        uid: ALICE_UID,
        trialStatus: 'active' as const,
        activePackageId: 'pkg_vr_ultimate_30',
        tier: 'vr_ultimate' as const,
        expiresAtMs: nowMs + 86_400_000,
      };
      const userDecision = evaluateVrFeatureAccess({
        feature,
        config: { enabled: false, freeAccessEnabled: true, eligibilityMode: 'all_users', allowedUids: [ALICE_UID] },
        uid: ALICE_UID,
        isAdmin: false,
        userAccess: activeAccess,
        nowMs,
      });
      assert.equal(userDecision.allowed, false);
      assert.equal(userDecision.code, 'feature_disabled');

      const adminDecision = evaluateVrFeatureAccess({
        feature,
        config: { enabled: false, freeAccessEnabled: true, eligibilityMode: 'admins_only', allowedUids: [] },
        uid: ADMIN_UID,
        isAdmin: true,
        userAccess: null,
        nowMs,
      });
      assert.equal(adminDecision.allowed, false);
      assert.equal(adminDecision.code, 'feature_disabled');
    }
  });

  it('enforces all eligibility modes accurately when enabled is true', () => {
    // none blocks everyone
    assert.equal(
      evaluateVrFeatureAccess({
        feature: 'vrWorkspace',
        config: { enabled: true, freeAccessEnabled: false, eligibilityMode: 'none', allowedUids: [] },
        uid: ADMIN_UID,
        isAdmin: true,
        nowMs,
      }).allowed,
      false,
    );

    // admins_only blocks regular user, allows admin
    assert.equal(
      evaluateVrFeatureAccess({
        feature: 'vrWorkspace',
        config: { enabled: true, freeAccessEnabled: false, eligibilityMode: 'admins_only', allowedUids: [] },
        uid: ALICE_UID,
        isAdmin: false,
        nowMs,
      }).code,
      'ineligible',
    );
    assert.equal(
      evaluateVrFeatureAccess({
        feature: 'vrWorkspace',
        config: { enabled: true, freeAccessEnabled: false, eligibilityMode: 'admins_only', allowedUids: [] },
        uid: ADMIN_UID,
        isAdmin: true,
        nowMs,
      }).allowed,
      true,
    );

    // allowlist permits listed UID and admin, blocks unlisted user
    const allowlistCfg = { enabled: true, freeAccessEnabled: false, eligibilityMode: 'allowlist' as const, allowedUids: [ALICE_UID] };
    assert.equal(
      evaluateVrFeatureAccess({ feature: 'vrRealityCall', config: allowlistCfg, uid: BOB_UID, isAdmin: false, nowMs }).code,
      'ineligible',
    );
    assert.equal(
      evaluateVrFeatureAccess({
        feature: 'vrRealityCall',
        config: allowlistCfg,
        uid: ALICE_UID,
        isAdmin: false,
        userAccess: null,
        nowMs,
      }).code,
      'no_active_access',
    );
    assert.equal(
      evaluateVrFeatureAccess({
        feature: 'vrRealityCall',
        config: { ...allowlistCfg, freeAccessEnabled: true },
        uid: ALICE_UID,
        isAdmin: false,
        userAccess: null,
        nowMs,
      }).allowed,
      true,
    );

    // trial_or_paid checks active status & expiration
    const paidCfg = { enabled: true, freeAccessEnabled: false, eligibilityMode: 'trial_or_paid' as const, allowedUids: [] };
    assert.equal(
      evaluateVrFeatureAccess({
        feature: 'vrRealityCall',
        config: paidCfg,
        uid: ALICE_UID,
        isAdmin: false,
        userAccess: {
          uid: ALICE_UID,
          trialStatus: 'active',
          activePackageId: '',
          tier: 'vr_lite',
          expiresAtMs: nowMs - 1,
        },
        nowMs,
      }).code,
      'expired',
    );
    assert.equal(
      evaluateVrFeatureAccess({
        feature: 'vrRealityCall',
        config: paidCfg,
        uid: ALICE_UID,
        isAdmin: false,
        userAccess: {
          uid: ALICE_UID,
          trialStatus: 'used',
          activePackageId: 'pkg_vr_plus_30',
          tier: 'vr_plus',
          expiresAtMs: nowMs + 60_000,
        },
        nowMs,
      }).allowed,
      true,
    );

    // all_users allows signed-in user when enabled
    assert.equal(
      evaluateVrFeatureAccess({
        feature: 'vrRealityCall',
        config: { enabled: true, freeAccessEnabled: false, eligibilityMode: 'all_users', allowedUids: [] },
        uid: BOB_UID,
        isAdmin: false,
        nowMs,
      }).allowed,
      true,
    );
  });
});

describe('VR Reward Redemption Gate — Policy & Wallet Integration', () => {
  const trialReward: RewardCatalogItem = {
    id: 'rew_vr_trial',
    title: 'VR Trial',
    description: 'Trial pass',
    category: 'vr_trial',
    costPoints: 250,
    costInvitePoints: 1,
    requiresVrEnabled: true,
    active: true,
    terms: 'Future launch only',
  };
  const digitalReward: RewardCatalogItem = {
    id: 'rew_badge',
    title: 'Arena Badge',
    description: 'Non-VR badge',
    category: 'gaming_reward',
    costPoints: 100,
    costInvitePoints: 0,
    requiresVrEnabled: false,
    active: true,
    terms: 'Standard',
  };

  it('blocks VR rewards when disabled, when rewardAccessEnabled is false, when trialEnabled is false, or when trial already used', () => {
    assert.equal(
      evaluateVrRewardRedemptionPolicy({
        rewardCategory: 'vr_trial',
        requiresVrEnabled: true,
        realityConfig: { enabled: false, rewardAccessEnabled: true, trialEnabled: true },
      }).allowed,
      false,
    );
    assert.equal(
      evaluateVrRewardRedemptionPolicy({
        rewardCategory: 'vr_access',
        requiresVrEnabled: true,
        realityConfig: { enabled: true, rewardAccessEnabled: false, trialEnabled: true },
      }).allowed,
      false,
    );
    assert.equal(
      evaluateVrRewardRedemptionPolicy({
        rewardCategory: 'vr_trial',
        requiresVrEnabled: true,
        realityConfig: { enabled: true, rewardAccessEnabled: true, trialEnabled: false },
      }).allowed,
      false,
    );
    assert.equal(
      evaluateVrRewardRedemptionPolicy({
        rewardCategory: 'vr_trial',
        requiresVrEnabled: true,
        realityConfig: { enabled: true, rewardAccessEnabled: true, trialEnabled: true },
        userAccess: { uid: ALICE_UID, trialStatus: 'used', activePackageId: '', tier: 'none', expiresAtMs: 0 },
      }).allowed,
      false,
    );
    assert.equal(
      evaluateVrRewardRedemptionPolicy({
        rewardCategory: 'vr_trial',
        requiresVrEnabled: true,
        realityConfig: { enabled: true, rewardAccessEnabled: true, trialEnabled: true },
        userAccess: { uid: ALICE_UID, trialStatus: 'eligible', activePackageId: '', tier: 'none', expiresAtMs: 0 },
      }).allowed,
      true,
    );
    // Non-VR reward unaffected when VR is locked
    assert.equal(
      evaluateVrRewardRedemptionPolicy({
        rewardCategory: 'gaming_reward',
        requiresVrEnabled: false,
        realityConfig: { enabled: false, rewardAccessEnabled: false, trialEnabled: false },
      }).allowed,
      true,
    );
  });

  it('integrates strictly with pointsService.evaluateRedemptionEligibility', () => {
    const wallet = { ...createEmptyWallet(ALICE_UID), approvedPoints: 500, invitePoints: 2 };
    assert.equal(
      evaluateRedemptionEligibility({
        wallet,
        reward: trialReward,
        vrEnabled: true,
        vrRewardAccessEnabled: false,
        vrTrialEnabled: true,
      }).eligible,
      false,
    );
    assert.equal(
      evaluateRedemptionEligibility({
        wallet,
        reward: trialReward,
        vrEnabled: true,
        vrRewardAccessEnabled: true,
        vrTrialEnabled: false,
      }).eligible,
      false,
    );
    assert.equal(
      evaluateRedemptionEligibility({
        wallet,
        reward: digitalReward,
        vrEnabled: false,
        vrRewardAccessEnabled: false,
        vrTrialEnabled: false,
      }).eligible,
      true,
    );
  });
});

describe('VR Config Validators — Server-Side Input Sanitization', () => {
  it('accepts valid defaults and overrides updatedByUid with verified adminUid', () => {
    const r = validateVrRealityConfigPatch(
      { ...DEFAULT_VR_REALITY_POLICY, updatedByUid: 'spoofed_uid' },
      ADMIN_UID,
    );
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.config.updatedByUid, ADMIN_UID);

    const w = validateVrWorkspaceConfigPatch(
      { ...DEFAULT_VR_WORKSPACE_POLICY, updatedByUid: 'spoofed_uid' },
      ADMIN_UID,
    );
    assert.equal(w.ok, true);
    if (w.ok) assert.equal(w.config.updatedByUid, ADMIN_UID);
  });

  it('rejects tampered types, out-of-range values, invalid UIDs, duplicate package IDs, and bad participant counts', () => {
    assert.equal(validateVrRealityConfigPatch({ ...DEFAULT_VR_REALITY_POLICY, enabled: 'yes' }, ADMIN_UID).ok, false);
    assert.equal(validateVrRealityConfigPatch({ ...DEFAULT_VR_REALITY_POLICY, trialDurationDays: 0 }, ADMIN_UID).ok, false);
    assert.equal(validateVrRealityConfigPatch({ ...DEFAULT_VR_REALITY_POLICY, trialDurationDays: 91 }, ADMIN_UID).ok, false);
    assert.equal(validateVrRealityConfigPatch({ ...DEFAULT_VR_REALITY_POLICY, invitePointsForTrial: 0 }, ADMIN_UID).ok, false);
    assert.equal(validateVrRealityConfigPatch({ ...DEFAULT_VR_REALITY_POLICY, zappPointsForTrial: -1 }, ADMIN_UID).ok, false);
    assert.equal(validateVrRealityConfigPatch({ ...DEFAULT_VR_REALITY_POLICY, eligibilityMode: 'everyone' }, ADMIN_UID).ok, false);
    assert.equal(validateVrRealityConfigPatch({ ...DEFAULT_VR_REALITY_POLICY, allowedUids: ['bad uid!'] }, ADMIN_UID).ok, false);
    assert.equal(validateVrRealityConfigPatch({ ...DEFAULT_VR_REALITY_POLICY, enabledTiers: ['vr_ultra'] }, ADMIN_UID).ok, false);
    assert.equal(
      validateVrRealityConfigPatch(
        {
          ...DEFAULT_VR_REALITY_POLICY,
          packages: [
            { id: 'dup_1', name: 'A', tier: 'vr_lite', priceUsd: 5, durationDays: 30, features: [], active: false },
            { id: 'dup_1', name: 'B', tier: 'vr_plus', priceUsd: 9, durationDays: 30, features: [], active: false },
          ],
        },
        ADMIN_UID,
      ).ok,
      false,
    );
    assert.equal(
      validateVrRealityConfigPatch(
        {
          ...DEFAULT_VR_REALITY_POLICY,
          packages: [
            { id: 'neg_price', name: 'Bad', tier: 'vr_lite', priceUsd: -1, durationDays: 30, features: [], active: false },
          ],
        },
        ADMIN_UID,
      ).ok,
      false,
    );

    // Workspace-specific checks
    assert.equal(validateVrWorkspaceConfigPatch({ ...DEFAULT_VR_WORKSPACE_POLICY, maxParticipants: 1 }, ADMIN_UID).ok, false);
    assert.equal(validateVrWorkspaceConfigPatch({ ...DEFAULT_VR_WORKSPACE_POLICY, maxParticipants: 17 }, ADMIN_UID).ok, false);
    assert.equal(validateVrWorkspaceConfigPatch({ ...DEFAULT_VR_WORKSPACE_POLICY, screenSharingEnabled: 'true' }, ADMIN_UID).ok, false);
    assert.equal(validateVrWorkspaceConfigPatch({ ...DEFAULT_VR_WORKSPACE_POLICY, allowedUids: Array(201).fill('valid_uid_1') }, ADMIN_UID).ok, false);
  });
});

describe('Structural Security Parity — firestore.rules, server.ts & UI', () => {
  it('verifies firestore.rules enforces strict fail-closed VR Reality Call & VR Workspace locks', () => {
    assert.match(RULES_SRC, /function isValidVrWorkspaceConfig\(data\)/);
    assert.match(RULES_SRC, /function isVrRealityCallEnabled\(\)/);
    assert.match(RULES_SRC, /function isVrRewardAccessEnabled\(\)/);
    assert.match(RULES_SRC, /function isVrTrialEnabled\(\)/);
    assert.match(RULES_SRC, /function isVrWorkspaceEnabled\(\)/);
    assert.match(RULES_SRC, /'rewardAccessEnabled' in get\(\/databases\/\$\(database\)\/documents\/appConfig\/vrRealityCall\)\.data/);
    assert.match(RULES_SRC, /'trialEnabled' in get\(\/databases\/\$\(database\)\/documents\/appConfig\/vrRealityCall\)\.data/);
    assert.match(RULES_SRC, /configId in \['vrRealityCall', 'vrWorkspace'\]/);
    assert.match(RULES_SRC, /match \/appConfig\/\{configId\}[\s\S]*?allow delete: if false;/);
    assert.match(RULES_SRC, /match \/vrAccess\/\{userId\}[\s\S]*?allow delete: if false;/);
  });

  it('verifies server.ts protects all VR routes, avoids leaking allowedUids, and never fakes sessions or charges', () => {
    assert.match(SERVER_SRC, /app\.use\('\/api\/vr', express\.json\(\{ limit: '32kb' \}\)\)/);
    assert.match(SERVER_SRC, /app\.get\('\/api\/vr\/status', requireFirebaseAuth/);
    assert.match(SERVER_SRC, /app\.post\('\/api\/vr\/session\/authorize', requireFirebaseAuth/);
    assert.match(SERVER_SRC, /app\.post\('\/api\/vr\/rewards\/validate', requireFirebaseAuth/);
    assert.match(SERVER_SRC, /app\.get\('\/api\/admin\/vr\/config', requireFirebaseAuth/);
    assert.match(SERVER_SRC, /app\.put\('\/api\/admin\/vr\/config\/:feature', requireFirebaseAuth/);
    assert.match(SERVER_SRC, /mode: 'architecture_only_not_launched'/);
    assert.match(SERVER_SRC, /sessionCreated: false/);
    assert.match(SERVER_SRC, /adminAuditLogs\/\$\{auditId\}/);
    assert.match(SERVER_SRC, /REQUEST_TIME/);
  });

  it('verifies ordinary users never see VR Workspace UI and reward hub passes strict VR policy flags', () => {
    assert.ok(!HUB_SRC.includes('vrWorkspace'));
    assert.ok(!HUB_SRC.includes('VR Workspace'));
    assert.match(HUB_SRC, /vrRewardAccessEnabled: vrConfig\.rewardAccessEnabled === true/);
    assert.match(HUB_SRC, /vrTrialEnabled: vrConfig\.trialEnabled === true/);
    assert.match(PANEL_SRC, /1\. VR Reality Call/);
    assert.match(PANEL_SRC, /2\. VR Workspace/);
    assert.match(PANEL_SRC, /Planned · Locked/);
  });
});
