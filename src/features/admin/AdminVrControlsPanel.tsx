import React, { useEffect, useState } from 'react';
import {
  Glasses,
  Layers,
  Lock,
  Monitor,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  VrEligibilityMode,
  VrHeadsetTierId,
  VrPackageOption,
  VrRealityConfig,
  VrWorkspaceConfig,
} from '../../models/types';
import {
  saveVrRealityConfigAdmin,
  saveVrWorkspaceConfigAdmin,
  VR_FUTURE_COMPATIBILITY_SPEC,
  VR_TIER_SPECS,
} from '../../services/vrConfigService';
import { GlassSurface, NeonPillButton, NeonToggleSwitch } from '../../components/ui';

const ELIGIBILITY_OPTIONS: ReadonlyArray<{ value: VrEligibilityMode; label: string; desc: string }> = [
  { value: 'none', label: 'Locked (No Users)', desc: 'Fail-closed: blocks everyone including admins.' },
  { value: 'admins_only', label: 'Super Admins Only', desc: 'Restricts policy checks strictly to verified Super Admins.' },
  { value: 'allowlist', label: 'UID Allowlist', desc: 'Allows only explicitly listed Firebase UIDs (and Super Admins).' },
  { value: 'trial_or_paid', label: 'Trial or Paid Entitlement', desc: 'Requires an active trial or package in vrAccess.' },
  { value: 'all_users', label: 'All Signed-In Users', desc: 'Allows all signed-in accounts when the feature is enabled.' },
];

function parseUidAllowlist(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 200);
}

function parseEnvironments(raw: string, fallback: string[]): string[] {
  const list = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
  return list.length > 0 ? list : fallback;
}

const PackageEditor: React.FC<{
  packages: VrPackageOption[];
  onChange: (next: VrPackageOption[]) => void;
  prefix: string;
}> = ({ packages, onChange, prefix }) => {
  const updatePkg = (index: number, patch: Partial<VrPackageOption>) => {
    onChange(packages.map((pkg, i) => (i === index ? { ...pkg, ...patch } : pkg)));
  };

  const addPackage = () => {
    if (packages.length >= 10) return;
    const id = `pkg_${prefix}_${Date.now().toString(36).slice(-5)}`;
    onChange([
      ...packages,
      {
        id,
        name: 'Future VR Package',
        tier: 'vr_lite',
        priceUsd: 9.99,
        durationDays: 30,
        features: ['Planned feature (inactive until launch)'],
        active: false,
      },
    ]);
  };

  const removePackage = (index: number) => {
    onChange(packages.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold">Future Package &amp; Pricing Settings</p>
          <p className="text-[11px] text-[var(--zapp-muted)]">
            Configuration only — no charges are processed until a verified payment provider is integrated.
          </p>
        </div>
        <button
          type="button"
          disabled={packages.length >= 10}
          onClick={addPackage}
          className="h-8 px-3 rounded-lg border border-[var(--zapp-border)] bg-[var(--zapp-surface)] text-xs font-medium inline-flex items-center gap-1 disabled:opacity-50"
        >
          <Plus className="w-3.5 h-3.5" /> Add Package
        </button>
      </div>

      {packages.length === 0 ? (
        <p className="text-xs text-[var(--zapp-muted)] p-3 rounded-xl border border-dashed border-[var(--zapp-border)]">
          No future packages configured.
        </p>
      ) : (
        <div className="space-y-2.5">
          {packages.map((pkg, idx) => (
            <div
              key={pkg.id}
              className="p-3.5 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
            >
              <div className="md:col-span-4 space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Package Name ({pkg.id})</label>
                <input
                  type="text"
                  maxLength={80}
                  value={pkg.name}
                  onChange={(e) => updatePkg(idx, { name: e.target.value })}
                  className="zapp-input w-full h-9 px-2.5 rounded-lg text-xs"
                />
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Tier</label>
                <select
                  value={pkg.tier}
                  onChange={(e) => updatePkg(idx, { tier: e.target.value as VrHeadsetTierId })}
                  className="zapp-input w-full h-9 px-2 rounded-lg text-xs"
                >
                  <option value="vr_lite">VR Lite</option>
                  <option value="vr_plus">VR Plus</option>
                  <option value="vr_ultimate">VR Ultimate</option>
                </select>
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Price (USD)</label>
                <input
                  type="number"
                  min="0"
                  max="10000"
                  step="0.01"
                  value={pkg.priceUsd}
                  onChange={(e) => updatePkg(idx, { priceUsd: Number(e.target.value) })}
                  className="zapp-input w-full h-9 px-2.5 rounded-lg text-xs"
                />
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="text-[11px] text-[var(--zapp-muted)]">Days</label>
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={pkg.durationDays}
                  onChange={(e) => updatePkg(idx, { durationDays: Number(e.target.value) || 30 })}
                  className="zapp-input w-full h-9 px-2.5 rounded-lg text-xs"
                />
              </div>
              <div className="md:col-span-2 flex items-center justify-between gap-2 h-9">
                <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pkg.active}
                    onChange={(e) => updatePkg(idx, { active: e.target.checked })}
                    className="h-3.5 w-3.5"
                  />
                  Active
                </label>
                <button
                  type="button"
                  aria-label={`Remove package ${pkg.name}`}
                  onClick={() => removePackage(idx)}
                  className="p-1.5 rounded-lg border border-[var(--zapp-border)] text-[var(--zapp-muted)] hover:text-red-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const AdminVrControlsPanel: React.FC<{
  vrConfig: VrRealityConfig;
  vrWorkspaceConfig: VrWorkspaceConfig;
  onSaved?: () => void;
  onNotify?: (msg: string) => void;
}> = ({ vrConfig, vrWorkspaceConfig, onSaved, onNotify }) => {
  // Reality Call draft
  const [realityDraft, setRealityDraft] = useState<Omit<VrRealityConfig, 'updatedByUid' | 'updatedAt'>>({
    enabled: vrConfig.enabled,
    showComingSoonPreview: vrConfig.showComingSoonPreview,
    freeAccessEnabled: vrConfig.freeAccessEnabled,
    trialEnabled: vrConfig.trialEnabled ?? false,
    rewardAccessEnabled: vrConfig.rewardAccessEnabled ?? false,
    eligibilityMode: vrConfig.eligibilityMode ?? 'none',
    allowedUids: vrConfig.allowedUids ?? [],
    trialDurationDays: vrConfig.trialDurationDays,
    invitePointsForTrial: vrConfig.invitePointsForTrial,
    zappPointsForTrial: vrConfig.zappPointsForTrial,
    enabledTiers: vrConfig.enabledTiers,
    availableEnvironments: vrConfig.availableEnvironments,
    packages: vrConfig.packages,
    paymentProviderReady: vrConfig.paymentProviderReady,
  });
  const [realityEnvInput, setRealityEnvInput] = useState(vrConfig.availableEnvironments.join(', '));
  const [realityUidInput, setRealityUidInput] = useState((vrConfig.allowedUids ?? []).join(', '));
  const [savingReality, setSavingReality] = useState(false);

  // Workspace draft
  const [workspaceDraft, setWorkspaceDraft] = useState<Omit<VrWorkspaceConfig, 'updatedByUid' | 'updatedAt'>>({
    enabled: vrWorkspaceConfig.enabled,
    showComingSoonPreview: vrWorkspaceConfig.showComingSoonPreview,
    freeAccessEnabled: vrWorkspaceConfig.freeAccessEnabled,
    trialEnabled: vrWorkspaceConfig.trialEnabled,
    rewardAccessEnabled: vrWorkspaceConfig.rewardAccessEnabled,
    eligibilityMode: vrWorkspaceConfig.eligibilityMode,
    allowedUids: vrWorkspaceConfig.allowedUids,
    trialDurationDays: vrWorkspaceConfig.trialDurationDays,
    invitePointsForWorkspace: vrWorkspaceConfig.invitePointsForWorkspace,
    zappPointsForWorkspace: vrWorkspaceConfig.zappPointsForWorkspace,
    screenSharingEnabled: vrWorkspaceConfig.screenSharingEnabled,
    spatialAudioEnabled: vrWorkspaceConfig.spatialAudioEnabled,
    webXrRequired: vrWorkspaceConfig.webXrRequired,
    maxParticipants: vrWorkspaceConfig.maxParticipants,
    enabledTiers: vrWorkspaceConfig.enabledTiers,
    availableEnvironments: vrWorkspaceConfig.availableEnvironments,
    packages: vrWorkspaceConfig.packages,
    paymentProviderReady: vrWorkspaceConfig.paymentProviderReady,
  });
  const [workspaceEnvInput, setWorkspaceEnvInput] = useState(vrWorkspaceConfig.availableEnvironments.join(', '));
  const [workspaceUidInput, setWorkspaceUidInput] = useState(vrWorkspaceConfig.allowedUids.join(', '));
  const [savingWorkspace, setSavingWorkspace] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setRealityDraft({
      enabled: vrConfig.enabled,
      showComingSoonPreview: vrConfig.showComingSoonPreview,
      freeAccessEnabled: vrConfig.freeAccessEnabled,
      trialEnabled: vrConfig.trialEnabled ?? false,
      rewardAccessEnabled: vrConfig.rewardAccessEnabled ?? false,
      eligibilityMode: vrConfig.eligibilityMode ?? 'none',
      allowedUids: vrConfig.allowedUids ?? [],
      trialDurationDays: vrConfig.trialDurationDays,
      invitePointsForTrial: vrConfig.invitePointsForTrial,
      zappPointsForTrial: vrConfig.zappPointsForTrial,
      enabledTiers: vrConfig.enabledTiers,
      availableEnvironments: vrConfig.availableEnvironments,
      packages: vrConfig.packages,
      paymentProviderReady: vrConfig.paymentProviderReady,
    });
    setRealityEnvInput(vrConfig.availableEnvironments.join(', '));
    setRealityUidInput((vrConfig.allowedUids ?? []).join(', '));
  }, [vrConfig]);

  useEffect(() => {
    setWorkspaceDraft({
      enabled: vrWorkspaceConfig.enabled,
      showComingSoonPreview: vrWorkspaceConfig.showComingSoonPreview,
      freeAccessEnabled: vrWorkspaceConfig.freeAccessEnabled,
      trialEnabled: vrWorkspaceConfig.trialEnabled,
      rewardAccessEnabled: vrWorkspaceConfig.rewardAccessEnabled,
      eligibilityMode: vrWorkspaceConfig.eligibilityMode,
      allowedUids: vrWorkspaceConfig.allowedUids,
      trialDurationDays: vrWorkspaceConfig.trialDurationDays,
      invitePointsForWorkspace: vrWorkspaceConfig.invitePointsForWorkspace,
      zappPointsForWorkspace: vrWorkspaceConfig.zappPointsForWorkspace,
      screenSharingEnabled: vrWorkspaceConfig.screenSharingEnabled,
      spatialAudioEnabled: vrWorkspaceConfig.spatialAudioEnabled,
      webXrRequired: vrWorkspaceConfig.webXrRequired,
      maxParticipants: vrWorkspaceConfig.maxParticipants,
      enabledTiers: vrWorkspaceConfig.enabledTiers,
      availableEnvironments: vrWorkspaceConfig.availableEnvironments,
      packages: vrWorkspaceConfig.packages,
      paymentProviderReady: vrWorkspaceConfig.paymentProviderReady,
    });
    setWorkspaceEnvInput(vrWorkspaceConfig.availableEnvironments.join(', '));
    setWorkspaceUidInput(vrWorkspaceConfig.allowedUids.join(', '));
  }, [vrWorkspaceConfig]);

  const toggleRealityTier = (tierId: VrHeadsetTierId) => {
    setRealityDraft((prev) => {
      const has = prev.enabledTiers.includes(tierId);
      const next = has ? prev.enabledTiers.filter((t) => t !== tierId) : [...prev.enabledTiers, tierId];
      return { ...prev, enabledTiers: next.length > 0 ? next : ['vr_lite'] };
    });
  };

  const toggleWorkspaceTier = (tierId: VrHeadsetTierId) => {
    setWorkspaceDraft((prev) => {
      const has = prev.enabledTiers.includes(tierId);
      const next = has ? prev.enabledTiers.filter((t) => t !== tierId) : [...prev.enabledTiers, tierId];
      return { ...prev, enabledTiers: next.length > 0 ? next : ['vr_plus'] };
    });
  };

  const handleSaveReality = async () => {
    setErrorMsg(null);
    setSavingReality(true);
    try {
      const res = await saveVrRealityConfigAdmin({
        ...realityDraft,
        allowedUids: parseUidAllowlist(realityUidInput),
        availableEnvironments: parseEnvironments(realityEnvInput, ['Forest', 'Beach', 'Mountains', 'Modern Room']),
      });
      onNotify?.(
        res.savedVia === 'server'
          ? 'VR Reality Call controls validated and saved via server.'
          : 'VR Reality Call controls saved via Firestore Rules.',
      );
      onSaved?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save VR Reality Call controls.';
      setErrorMsg(msg);
      onNotify?.(msg);
    } finally {
      setSavingReality(false);
    }
  };

  const handleSaveWorkspace = async () => {
    setErrorMsg(null);
    setSavingWorkspace(true);
    try {
      const res = await saveVrWorkspaceConfigAdmin({
        ...workspaceDraft,
        allowedUids: parseUidAllowlist(workspaceUidInput),
        availableEnvironments: parseEnvironments(workspaceEnvInput, ['Modern Studio', 'Executive Room']),
      });
      onNotify?.(
        res.savedVia === 'server'
          ? 'VR Workspace controls validated and saved via server.'
          : 'VR Workspace controls saved via Firestore Rules.',
      );
      onSaved?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save VR Workspace controls.';
      setErrorMsg(msg);
      onNotify?.(msg);
    } finally {
      setSavingWorkspace(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-amber-500" />
        <div className="text-xs space-y-1">
          <p className="font-semibold">Strict Default-OFF Governance Active</p>
          <p className="text-[var(--zapp-muted)]">
            Both <strong>VR Reality Call</strong> and <strong>VR Workspace</strong> are locked and disabled by default.
            All policy updates are validated server-side (<code className="font-mono">PUT /api/admin/vr/config/:feature</code>),
            enforced in Firestore Security Rules, and written to immutable audit logs. Disabling a flag blocks new sessions immediately.
            No paid charges or live VR streams are executed in this build.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-xs text-red-500 font-medium">
          {errorMsg}
        </div>
      )}

      {/* 1. VR REALITY CALL */}
      <GlassSurface as="section" variant="base" radius="3xl" padding="md" className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Glasses className="w-5 h-5 zapp-icon-accent" />
              <h2 className="text-lg font-semibold">1. VR Reality Call — Feature Flag</h2>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-[var(--zapp-border)] bg-[var(--zapp-surface)]">
                {realityDraft.enabled ? 'Enabled (Architecture Only)' : 'LOCKED · OFF'}
              </span>
            </div>
            <p className="text-xs text-[var(--zapp-muted)]">
              Document: <code className="font-mono">appConfig/vrRealityCall</code> · Ordinary users cannot access or redeem VR rewards while disabled.
            </p>
          </div>
          <NeonPillButton
            size="sm"
            variant="primary"
            disabled={savingReality}
            loading={savingReality}
            onClick={() => void handleSaveReality()}
          >
            {savingReality ? 'Saving...' : 'Save VR Reality Call'}
          </NeonPillButton>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            {
              label: 'Availability Enabled',
              desc: 'Master kill switch. Keep OFF until live WebXR calling is tested.',
              checked: realityDraft.enabled,
              onChange: (v: boolean) => setRealityDraft((p) => ({ ...p, enabled: v })),
            },
            {
              label: 'Show Coming Soon Preview',
              desc: 'When OFF, ordinary users see zero VR Reality Call tabs or previews.',
              checked: realityDraft.showComingSoonPreview,
              onChange: (v: boolean) => setRealityDraft((p) => ({ ...p, showComingSoonPreview: v })),
            },
            {
              label: 'Free Trial Eligible',
              desc: 'Required alongside Availability to allow VR trial rewards.',
              checked: Boolean(realityDraft.trialEnabled),
              onChange: (v: boolean) => setRealityDraft((p) => ({ ...p, trialEnabled: v })),
            },
            {
              label: 'Reward-Based Access',
              desc: 'Allows redeeming Invite or Zapp Points for VR rewards once enabled.',
              checked: Boolean(realityDraft.rewardAccessEnabled),
              onChange: (v: boolean) => setRealityDraft((p) => ({ ...p, rewardAccessEnabled: v })),
            },
            {
              label: 'Free Access Override',
              desc: 'Allows eligible accounts to enter without a paid package once enabled.',
              checked: realityDraft.freeAccessEnabled,
              onChange: (v: boolean) => setRealityDraft((p) => ({ ...p, freeAccessEnabled: v })),
            },
            {
              label: 'Payment Provider Ready',
              desc: 'Flag only — paid checkout remains disabled until verified billing ships.',
              checked: realityDraft.paymentProviderReady,
              onChange: (v: boolean) => setRealityDraft((p) => ({ ...p, paymentProviderReady: v })),
            },
          ].map((item) => (
            <div
              key={item.label}
              className="p-3.5 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-start justify-between gap-3"
            >
              <div>
                <p className="text-xs font-semibold">{item.label}</p>
                <p className="text-[11px] text-[var(--zapp-muted)] mt-0.5">{item.desc}</p>
              </div>
              <NeonToggleSwitch
                checked={item.checked}
                onChange={item.onChange}
                ariaLabel={item.label}
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium">Eligibility Mode</label>
            <select
              value={realityDraft.eligibilityMode ?? 'none'}
              onChange={(e) =>
                setRealityDraft((p) => ({ ...p, eligibilityMode: e.target.value as VrEligibilityMode }))
              }
              className="zapp-input w-full h-10 px-2.5 rounded-xl text-xs"
            >
              {ELIGIBILITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Trial Duration (days)</label>
            <input
              type="number"
              min="1"
              max="90"
              value={realityDraft.trialDurationDays}
              onChange={(e) =>
                setRealityDraft((p) => ({ ...p, trialDurationDays: Number(e.target.value) || 7 }))
              }
              className="zapp-input w-full h-10 px-3 rounded-xl text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Invite Points per Trial</label>
            <input
              type="number"
              min="1"
              max="50"
              value={realityDraft.invitePointsForTrial}
              onChange={(e) =>
                setRealityDraft((p) => ({ ...p, invitePointsForTrial: Number(e.target.value) || 1 }))
              }
              className="zapp-input w-full h-10 px-3 rounded-xl text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Zapp Points per Trial</label>
            <input
              type="number"
              min="0"
              max="100000"
              value={realityDraft.zappPointsForTrial}
              onChange={(e) =>
                setRealityDraft((p) => ({ ...p, zappPointsForTrial: Number(e.target.value) || 0 }))
              }
              className="zapp-input w-full h-10 px-3 rounded-xl text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium">Allowed User UIDs (comma/newline-separated, max 200)</label>
            <textarea
              rows={2}
              placeholder="Used when Eligibility Mode is UID Allowlist"
              value={realityUidInput}
              onChange={(e) => setRealityUidInput(e.target.value)}
              className="zapp-input w-full p-2.5 rounded-xl text-xs font-mono resize-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Available Environments (comma-separated)</label>
            <textarea
              rows={2}
              value={realityEnvInput}
              onChange={(e) => setRealityEnvInput(e.target.value)}
              className="zapp-input w-full p-2.5 rounded-xl text-xs resize-none"
            />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold">Headset Tier Architecture</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {VR_TIER_SPECS.map((tier) => {
              const selected = realityDraft.enabledTiers.includes(tier.id);
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => toggleRealityTier(tier.id)}
                  className={`p-3.5 rounded-xl border text-left transition-colors ${
                    selected
                      ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)]'
                      : 'border-[var(--zapp-border)] opacity-60'
                  }`}
                >
                  <p className="text-xs font-bold">{tier.name}</p>
                  <p className="text-[11px] text-[var(--zapp-muted)] mt-0.5">{tier.hardwareClass}</p>
                </button>
              );
            })}
          </div>
        </div>

        <PackageEditor
          prefix="vr"
          packages={realityDraft.packages}
          onChange={(next) => setRealityDraft((p) => ({ ...p, packages: next }))}
        />
      </GlassSurface>

      {/* 2. VR WORKSPACE */}
      <GlassSurface as="section" variant="base" radius="3xl" padding="md" className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Monitor className="w-5 h-5 zapp-icon-accent" />
              <h2 className="text-lg font-semibold">2. VR Workspace — Feature Flag</h2>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-[var(--zapp-border)] bg-[var(--zapp-surface)] inline-flex items-center gap-1">
                <Lock className="w-3 h-3" />
                {workspaceDraft.enabled ? 'Enabled (Architecture Only)' : 'LOCKED · HIDDEN · OFF'}
              </span>
            </div>
            <p className="text-xs text-[var(--zapp-muted)]">
              Document: <code className="font-mono">appConfig/vrWorkspace</code> · Completely hidden from ordinary users. No workspace session code is active.
            </p>
          </div>
          <NeonPillButton
            size="sm"
            variant="primary"
            disabled={savingWorkspace}
            loading={savingWorkspace}
            onClick={() => void handleSaveWorkspace()}
          >
            {savingWorkspace ? 'Saving...' : 'Save VR Workspace'}
          </NeonPillButton>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            {
              label: 'Availability Enabled',
              desc: 'Master kill switch for future VR Workspace launch. Default OFF.',
              checked: workspaceDraft.enabled,
              onChange: (v: boolean) => setWorkspaceDraft((p) => ({ ...p, enabled: v })),
            },
            {
              label: 'Show Coming Soon Preview',
              desc: 'Reserved flag. Keep OFF while VR Workspace is not launched.',
              checked: workspaceDraft.showComingSoonPreview,
              onChange: (v: boolean) => setWorkspaceDraft((p) => ({ ...p, showComingSoonPreview: v })),
            },
            {
              label: 'Free Trial Eligible',
              desc: 'Allow future Workspace trial eligibility when launched.',
              checked: workspaceDraft.trialEnabled,
              onChange: (v: boolean) => setWorkspaceDraft((p) => ({ ...p, trialEnabled: v })),
            },
            {
              label: 'Reward-Based Access',
              desc: 'Allow future Workspace access via verified points rewards.',
              checked: workspaceDraft.rewardAccessEnabled,
              onChange: (v: boolean) => setWorkspaceDraft((p) => ({ ...p, rewardAccessEnabled: v })),
            },
            {
              label: 'Free Access Override',
              desc: 'Allow eligible accounts without a paid package once enabled.',
              checked: workspaceDraft.freeAccessEnabled,
              onChange: (v: boolean) => setWorkspaceDraft((p) => ({ ...p, freeAccessEnabled: v })),
            },
            {
              label: 'Payment Provider Ready',
              desc: 'Future pricing only — no charges occur until verified billing ships.',
              checked: workspaceDraft.paymentProviderReady,
              onChange: (v: boolean) => setWorkspaceDraft((p) => ({ ...p, paymentProviderReady: v })),
            },
            {
              label: 'Screen Sharing (Planned)',
              desc: 'Default OFF policy flag for WebRTC display capture in VR Workspace.',
              checked: workspaceDraft.screenSharingEnabled,
              onChange: (v: boolean) => setWorkspaceDraft((p) => ({ ...p, screenSharingEnabled: v })),
            },
            {
              label: 'Spatial Audio (Planned)',
              desc: 'Default OFF policy flag for Web Audio HRTF positional sound.',
              checked: workspaceDraft.spatialAudioEnabled,
              onChange: (v: boolean) => setWorkspaceDraft((p) => ({ ...p, spatialAudioEnabled: v })),
            },
            {
              label: 'Require WebXR Support',
              desc: 'Default ON: requires future browser/headset WebXR capability check.',
              checked: workspaceDraft.webXrRequired,
              onChange: (v: boolean) => setWorkspaceDraft((p) => ({ ...p, webXrRequired: v })),
            },
          ].map((item) => (
            <div
              key={item.label}
              className="p-3.5 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-start justify-between gap-3"
            >
              <div>
                <p className="text-xs font-semibold">{item.label}</p>
                <p className="text-[11px] text-[var(--zapp-muted)] mt-0.5">{item.desc}</p>
              </div>
              <NeonToggleSwitch
                checked={item.checked}
                onChange={item.onChange}
                ariaLabel={item.label}
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium">Eligibility Mode</label>
            <select
              value={workspaceDraft.eligibilityMode}
              onChange={(e) =>
                setWorkspaceDraft((p) => ({ ...p, eligibilityMode: e.target.value as VrEligibilityMode }))
              }
              className="zapp-input w-full h-10 px-2.5 rounded-xl text-xs"
            >
              {ELIGIBILITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Trial Duration (days)</label>
            <input
              type="number"
              min="1"
              max="90"
              value={workspaceDraft.trialDurationDays}
              onChange={(e) =>
                setWorkspaceDraft((p) => ({ ...p, trialDurationDays: Number(e.target.value) || 7 }))
              }
              className="zapp-input w-full h-10 px-3 rounded-xl text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Invite Points</label>
            <input
              type="number"
              min="1"
              max="50"
              value={workspaceDraft.invitePointsForWorkspace}
              onChange={(e) =>
                setWorkspaceDraft((p) => ({ ...p, invitePointsForWorkspace: Number(e.target.value) || 2 }))
              }
              className="zapp-input w-full h-10 px-3 rounded-xl text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Zapp Points</label>
            <input
              type="number"
              min="0"
              max="100000"
              value={workspaceDraft.zappPointsForWorkspace}
              onChange={(e) =>
                setWorkspaceDraft((p) => ({ ...p, zappPointsForWorkspace: Number(e.target.value) || 0 }))
              }
              className="zapp-input w-full h-10 px-3 rounded-xl text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Max Participants (2–16)</label>
            <input
              type="number"
              min="2"
              max="16"
              value={workspaceDraft.maxParticipants}
              onChange={(e) =>
                setWorkspaceDraft((p) => ({ ...p, maxParticipants: Number(e.target.value) || 4 }))
              }
              className="zapp-input w-full h-10 px-3 rounded-xl text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium">Allowed User UIDs (comma/newline-separated, max 200)</label>
            <textarea
              rows={2}
              placeholder="Used when Eligibility Mode is UID Allowlist"
              value={workspaceUidInput}
              onChange={(e) => setWorkspaceUidInput(e.target.value)}
              className="zapp-input w-full p-2.5 rounded-xl text-xs font-mono resize-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Workspace Environments (comma-separated)</label>
            <textarea
              rows={2}
              value={workspaceEnvInput}
              onChange={(e) => setWorkspaceEnvInput(e.target.value)}
              className="zapp-input w-full p-2.5 rounded-xl text-xs resize-none"
            />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold">Target Headset Tiers</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {VR_TIER_SPECS.map((tier) => {
              const selected = workspaceDraft.enabledTiers.includes(tier.id);
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => toggleWorkspaceTier(tier.id)}
                  className={`p-3.5 rounded-xl border text-left transition-colors ${
                    selected
                      ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)]'
                      : 'border-[var(--zapp-border)] opacity-60'
                  }`}
                >
                  <p className="text-xs font-bold">{tier.name}</p>
                  <p className="text-[11px] text-[var(--zapp-muted)] mt-0.5">{tier.hardwareClass}</p>
                </button>
              );
            })}
          </div>
        </div>

        <PackageEditor
          prefix="ws"
          packages={workspaceDraft.packages}
          onChange={(next) => setWorkspaceDraft((p) => ({ ...p, packages: next }))}
        />
      </GlassSurface>

      {/* 3. FUTURE COMPATIBILITY ARCHITECTURE */}
      <GlassSurface as="section" variant="base" radius="3xl" padding="md" className="space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 zapp-icon-accent" />
          <h3 className="text-base font-semibold">Future VR Compatibility Architecture</h3>
        </div>
        <p className="text-xs text-[var(--zapp-muted)]">
          Metadata prepared for future hardware and WebXR integration. Every item below is planned and locked — none are claimed as launched or hardware-tested.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--zapp-border)] text-left text-[var(--zapp-muted)]">
                <th className="py-2 pr-4 font-semibold">Component</th>
                <th className="py-2 pr-4 font-semibold">Status</th>
                <th className="py-2 pr-4 font-semibold">Hardware Tested</th>
                <th className="py-2 font-semibold">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--zapp-border)]">
              {VR_FUTURE_COMPATIBILITY_SPEC.map((spec) => (
                <tr key={spec.id}>
                  <td className="py-2.5 pr-4 font-semibold whitespace-nowrap">{spec.title}</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">Planned · Locked</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">No</td>
                  <td className="py-2.5 text-[var(--zapp-muted)]">{spec.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassSurface>
    </div>
  );
};
