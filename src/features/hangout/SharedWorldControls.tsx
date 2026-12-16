import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Globe2,
  LogOut,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Sun,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import {
  AppUser,
  SharedWorldEnvironmentKind,
  SharedWorldEnvironmentSelection,
  SharedWorldParticipantStatus,
  SharedWorldSession,
} from '../../models/types';
import {
  getCachedWorldManifest,
  getWorldThumbnailFast,
} from '../../services/realityWorldCache';
import {
  clampSharedWorldSelection,
  getSharedWorldLabel,
  getSharedWorldParticipantSummary,
  isUserInvitedToSharedWorld,
  isUserJoinedInSharedWorld,
} from '../../services/sharedWorldService';
import { getPresetById, getPresetThumbnailDataUrl, REALITY_PRESETS } from '../reality/backgroundLibrary';
import { clampWorld3dCamera } from '../reality/realityTypes';
import { getWorld3dById, WORLDS_3D_PRESETS } from '../reality/worlds3dMeta';

export interface SharedWorldControllerProps {
  session: SharedWorldSession | null;
  myUid: string;
  isJoined: boolean;
  isInvited: boolean;
  previousWorld: SharedWorldEnvironmentSelection | null;
  peerUsers: AppUser[];
  /** Active call participant UIDs (used to mark who is live in call & eligible for world invites) */
  callPeerUids: string[];
  usersMap: Record<string, AppUser>;
  isVideoOn: boolean;
  isBusy: boolean;
  isGroupCall: boolean;
  onStartOrChangeWorld: (
    selection: SharedWorldEnvironmentSelection,
    inviteTargetUids: string[],
  ) => void;
  onAcceptInvite: () => void;
  onDeclineInvite: () => void;
  onInviteFriends: (peerUids: string[]) => void;
  onLeaveSharedWorld: () => void;
  onReturnToNormalCall: () => void;
  onRejoinPreviousWorld: () => void;
  onEnableCamera?: () => void;
}

const STATUS_BADGE: Record<
  SharedWorldParticipantStatus | 'normal',
  { label: string; tone: string }
> = {
  joined: {
    label: 'In World',
    tone: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
  },
  invited: {
    label: 'Invited',
    tone: 'bg-amber-500/20 text-amber-200 border-amber-400/35',
  },
  declined: {
    label: 'Declined',
    tone: 'bg-rose-500/20 text-rose-200 border-rose-400/35',
  },
  left: {
    label: 'Left World',
    tone: 'bg-slate-500/25 text-slate-200 border-white/15',
  },
  normal: {
    label: 'Normal Call',
    tone: 'bg-white/10 text-white/75 border-white/15',
  },
};

export const SharedWorldBanner: React.FC<{
  controller: SharedWorldControllerProps;
  compact?: boolean;
  darkSurface?: boolean;
}> = ({ controller, compact = false, darkSurface = false }) => {
  const {
    session,
    myUid,
    isJoined,
    isInvited,
    previousWorld,
    peerUsers,
    callPeerUids,
    usersMap,
    isVideoOn,
    isBusy,
    isGroupCall,
    onAcceptInvite,
    onDeclineInvite,
    onInviteFriends,
    onLeaveSharedWorld,
    onReturnToNormalCall,
    onRejoinPreviousWorld,
    onEnableCamera,
    onStartOrChangeWorld,
  } = controller;

  const [showPicker, setShowPicker] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);

  const participantSummary = useMemo(
    () => getSharedWorldParticipantSummary(session, [myUid, ...callPeerUids]),
    [session, myUid, callPeerUids],
  );

  const activeSelection = useMemo(() => {
    if (session && session.status === 'active') {
      return clampSharedWorldSelection(session);
    }
    return previousWorld || clampSharedWorldSelection(null);
  }, [session, previousWorld]);

  const activeLabel = useMemo(() => getSharedWorldLabel(activeSelection), [activeSelection]);
  const inviterUser = session?.pendingInviteFromUid
    ? usersMap[session.pendingInviteFromUid]
    : session?.hostUid
      ? usersMap[session.hostUid]
      : undefined;

  const canRejoin =
    !isJoined &&
    !isInvited &&
    Boolean(previousWorld || (session?.status === 'active' && session.participantStates[myUid]));

  const thumbUrl = useMemo(() => {
    if (activeSelection.environmentKind === 'world3d') {
      return getWorldThumbnailFast(activeSelection.world3dId);
    }
    return getPresetThumbnailDataUrl(getPresetById(activeSelection.presetId));
  }, [activeSelection]);

  const containerCls = darkSurface
    ? 'bg-black/55 border-white/15 text-white backdrop-blur-xl'
    : 'zapp-card border-[var(--zapp-border)] backdrop-blur-xl';

  return (
    <>
      {/* 1. Incoming Shared World Invite (or Late-Joiner Active World Prompt) */}
      {isInvited && session && (
        <div
          role="region"
          aria-label="Shared virtual world invitation"
          className={`rounded-2xl border p-3 sm:p-3.5 shadow-2xl zapp-enter ${containerCls}`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {thumbUrl ? (
                <img
                  src={thumbUrl}
                  alt={activeLabel.title}
                  className="w-14 h-10 rounded-xl object-cover border border-white/20 shrink-0"
                />
              ) : (
                <div className="w-12 h-10 rounded-xl bg-violet-600/30 flex items-center justify-center shrink-0">
                  <Globe2 className="w-5 h-5 text-violet-300" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-violet-400">
                  {session.pendingInviteFromUid
                    ? `${inviterUser?.displayName || 'Participant'} invited you`
                    : 'Shared World Live'}
                </p>
                <p className="text-sm font-bold truncate">{activeLabel.title}</p>
                <p className="text-[11px] opacity-80 truncate">{activeLabel.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isBusy}
                onClick={onDeclineInvite}
                className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95 ${
                  darkSurface
                    ? 'bg-white/15 hover:bg-white/25 text-white'
                    : 'zapp-btn-secondary'
                }`}
              >
                <X className="w-3.5 h-3.5" />
                <span>Decline</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={onAcceptInvite}
                className="zapp-btn-primary h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg transition-all active:scale-95"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Accept</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Active Shared World Control Strip */}
      {isJoined && session && (
        <div
          role="region"
          aria-label="Active shared virtual world controls"
          className={`rounded-2xl border p-3 shadow-2xl space-y-2.5 zapp-enter ${containerCls}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {thumbUrl ? (
                <img
                  src={thumbUrl}
                  alt={activeLabel.title}
                  className="w-11 h-8 rounded-lg object-cover border border-white/20 shrink-0"
                />
              ) : (
                <div className="w-9 h-8 rounded-lg bg-violet-600/30 flex items-center justify-center shrink-0">
                  <Globe2 className="w-4 h-4 text-violet-300" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <p className="text-xs font-bold truncate">Shared World · {activeLabel.title}</p>
                </div>
                <p className="text-[11px] opacity-75 truncate">{activeLabel.subtitle}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {!isVideoOn && onEnableCamera && (
                <button
                  type="button"
                  onClick={onEnableCamera}
                  className="h-8 px-2.5 rounded-lg bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Turn Camera On</span>
                </button>
              )}

              <button
                type="button"
                disabled={isBusy}
                onClick={() => setShowPicker(true)}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-all active:scale-95 ${
                  darkSurface ? 'bg-white/15 hover:bg-white/25 text-white' : 'zapp-btn-secondary'
                }`}
              >
                <RefreshCw className="w-3 h-3" />
                <span>Change World</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => setShowInviteModal(true)}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-all active:scale-95 ${
                  darkSurface ? 'bg-white/15 hover:bg-white/25 text-white' : 'zapp-btn-secondary'
                }`}
              >
                <UserPlus className="w-3 h-3" />
                <span>Invite Friend</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={onLeaveSharedWorld}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-all active:scale-95 ${
                  darkSurface ? 'bg-white/15 hover:bg-white/25 text-amber-200' : 'zapp-btn-secondary text-amber-500'
                }`}
              >
                <LogOut className="w-3 h-3" />
                <span>Leave Shared World</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={onReturnToNormalCall}
                className="h-8 px-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 text-rose-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-all active:scale-95"
              >
                <PhoneCall className="w-3 h-3" />
                <span>Return to Normal Call</span>
              </button>
            </div>
          </div>

          {!compact && participantSummary.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
              {participantSummary.map(({ uid, status }) => {
                const user = usersMap[uid];
                const badge = STATUS_BADGE[status] || STATUS_BADGE.normal;
                return (
                  <span
                    key={uid}
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border text-[10px] font-semibold ${
                      darkSurface
                        ? badge.tone
                        : 'bg-[var(--zapp-surface)] border-[var(--zapp-border)]'
                    }`}
                  >
                    <span className="truncate max-w-[90px]">
                      {user?.displayName || 'Participant'}
                      {uid === myUid ? ' (You)' : ''}
                    </span>
                    <span className="opacity-80">· {badge.label}</span>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. Idle Entry Strip when NOT joined & NOT invited */}
      {!isJoined && !isInvited && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setShowPicker(true)}
            className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border backdrop-blur-md transition-all active:scale-95 ${
              darkSurface
                ? 'bg-black/45 hover:bg-black/65 border-white/20 text-white'
                : 'zapp-btn-secondary'
            }`}
          >
            <Globe2 className="w-3.5 h-3.5 text-violet-400" />
            <span>Enter Shared World</span>
          </button>

          {canRejoin && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onRejoinPreviousWorld}
              className="zapp-btn-primary h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg transition-all active:scale-95"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Rejoin Previous World</span>
            </button>
          )}
        </div>
      )}

      {/* Shared World Picker Modal */}
      {showPicker && (
        <SharedWorldPickerModal
          initialSelection={activeSelection}
          myUid={myUid}
          peerUsers={peerUsers}
          callPeerUids={callPeerUids}
          isChanging={isJoined}
          isGroupCall={isGroupCall}
          isBusy={isBusy}
          onConfirm={(selection, invitedUids) => {
            onStartOrChangeWorld(selection, invitedUids);
            setShowPicker(false);
          }}
          onClose={() => setShowPicker(false)}
        />
      )}

      {/* Invite Friend Modal */}
      {showInviteModal && session && (
        <SharedWorldInviteModal
          myUid={myUid}
          session={session}
          peerUsers={peerUsers}
          callPeerUids={callPeerUids}
          usersMap={usersMap}
          isGroupCall={isGroupCall}
          onInvite={(uids) => {
            onInviteFriends(uids);
            setShowInviteModal(false);
          }}
          onClose={() => setShowInviteModal(false)}
        />
      )}
    </>
  );
};

export const SharedWorldPickerModal: React.FC<{
  initialSelection: SharedWorldEnvironmentSelection;
  myUid: string;
  peerUsers: AppUser[];
  callPeerUids: string[];
  isChanging: boolean;
  isGroupCall: boolean;
  isBusy: boolean;
  onConfirm: (selection: SharedWorldEnvironmentSelection, invitedUids: string[]) => void;
  onClose: () => void;
}> = ({
  initialSelection,
  myUid,
  peerUsers,
  callPeerUids,
  isChanging,
  isGroupCall,
  isBusy,
  onConfirm,
  onClose,
}) => {
  const [kind, setKind] = useState<SharedWorldEnvironmentKind>(initialSelection.environmentKind);
  const [world3dId, setWorld3dId] = useState(initialSelection.world3dId);
  const [presetId, setPresetId] = useState(initialSelection.presetId);
  const [bgBrightness, setBgBrightness] = useState(initialSelection.bgBrightness);
  const [naturalLighting, setNaturalLighting] = useState(initialSelection.naturalLighting);
  const [cameraPose, setCameraPose] = useState(initialSelection.world3dCamera);
  const [selectedPeers, setSelectedPeers] = useState<string[]>(() =>
    callPeerUids.filter((u) => u && u !== myUid),
  );
  const cacheManifest = useMemo(() => getCachedWorldManifest(), []);

  useEffect(() => {
    const cleanPeers = callPeerUids.filter((u) => u && u !== myUid);
    if (cleanPeers.length > 0 && selectedPeers.length === 0) {
      setSelectedPeers(cleanPeers);
    }
  }, [callPeerUids, myUid, selectedPeers.length]);

  const togglePeer = (uid: string) => {
    setSelectedPeers((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid],
    );
  };

  const currentSelection: SharedWorldEnvironmentSelection = clampSharedWorldSelection({
    environmentKind: kind,
    world3dId,
    presetId,
    world3dCamera: cameraPose,
    bgBrightness,
    naturalLighting,
  });
  const label = getSharedWorldLabel(currentSelection);

  const selectablePeers = useMemo(() => {
    const map = new Map<string, AppUser>();
    peerUsers.forEach((u) => {
      if (u.uid !== myUid) map.set(u.uid, u);
    });
    return Array.from(map.values());
  }, [peerUsers, myUid]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose shared virtual world"
      className="fixed inset-0 z-[92] bg-black/70 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="zapp-card w-full sm:max-w-2xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden zapp-enter">
        <header className="px-5 py-4 border-b border-[var(--zapp-border)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold flex items-center gap-2">
              <Globe2 className="w-4 h-4 zapp-icon-accent" />
              <span>{isChanging ? 'Change Shared World' : 'Enter Shared Virtual World'}</span>
            </h3>
            <p className="text-xs text-[var(--zapp-muted)] truncate">
              Selected: {label.title} · Synced cleanly via lightweight state
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shared world picker"
            className="zapp-btn-secondary w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Environment Type Switch */}
          <div className="zapp-surface p-1 rounded-xl border grid grid-cols-3 gap-1">
            {(
              [
                { id: 'world3d', label: '3D Worlds' },
                { id: 'animated', label: 'Animated Scenes' },
                { id: 'replace', label: 'Static Scenes' },
              ] as { id: SharedWorldEnvironmentKind; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setKind(tab.id)}
                className={`py-2 px-2 rounded-lg text-xs font-semibold transition-all ${
                  kind === tab.id
                    ? 'zapp-btn-primary'
                    : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Environment Cards */}
          {kind === 'world3d' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {WORLDS_3D_PRESETS.map((world) => {
                const selected = world3dId === world.id;
                const thumb = getWorldThumbnailFast(world.id);
                const cached = Boolean(cacheManifest[world.id]);
                return (
                  <button
                    key={world.id}
                    type="button"
                    onClick={() => {
                      setWorld3dId(world.id);
                      setPresetId(world.fallbackPresetId);
                      setCameraPose({ ...world.defaultCamera });
                    }}
                    className={`rounded-2xl overflow-hidden border text-left transition-all active:scale-[0.98] ${
                      selected
                        ? 'border-[var(--zapp-primary)] ring-2 ring-[var(--zapp-primary)]/35'
                        : 'border-[var(--zapp-border)] hover:border-[var(--zapp-primary)]/50'
                    }`}
                  >
                    <div className="relative aspect-video bg-black/40">
                      {thumb && (
                        <img
                          src={thumb}
                          alt={world.name}
                          className="w-full h-full object-cover"
                        />
                      )}
                      {cached && (
                        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/60 text-emerald-300 text-[9px] font-bold">
                          Cached
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 bg-[var(--zapp-surface)]">
                      <p className="text-xs font-bold truncate">{world.name}</p>
                      <p className="text-[10px] text-[var(--zapp-muted)] truncate">
                        {world.category}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {REALITY_PRESETS.map((preset) => {
                const selected = presetId === preset.id;
                const thumb = getPresetThumbnailDataUrl(preset);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setPresetId(preset.id)}
                    className={`rounded-2xl overflow-hidden border text-left transition-all active:scale-[0.98] ${
                      selected
                        ? 'border-[var(--zapp-primary)] ring-2 ring-[var(--zapp-primary)]/35'
                        : 'border-[var(--zapp-border)] hover:border-[var(--zapp-primary)]/50'
                    }`}
                  >
                    <div className="aspect-video bg-black/40">
                      {thumb && (
                        <img
                          src={thumb}
                          alt={preset.name}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="p-2.5 bg-[var(--zapp-surface)]">
                      <p className="text-xs font-bold truncate">{preset.name}</p>
                      <p className="text-[10px] text-[var(--zapp-muted)] truncate">
                        {preset.category}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Synchronized Environment Lighting & Camera Angle */}
          <div className="zapp-surface rounded-2xl p-4 border space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 zapp-icon-accent" />
                <span>Shared Environment Settings</span>
              </p>
              {kind === 'world3d' && (
                <button
                  type="button"
                  onClick={() => {
                    const def = getWorld3dById(world3dId).defaultCamera;
                    setCameraPose({ ...def });
                  }}
                  className="text-[11px] font-semibold text-[var(--zapp-accent)] hover:underline"
                >
                  Reset Angle
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--zapp-muted)]">Background Brightness</span>
                  <span className="font-mono font-semibold">{bgBrightness}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={150}
                  value={bgBrightness}
                  onChange={(e) => setBgBrightness(Number(e.target.value))}
                  className="w-full accent-[var(--zapp-primary)]"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--zapp-muted)]">Natural Lighting Match</span>
                  <span className="font-mono font-semibold">{naturalLighting}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={naturalLighting}
                  onChange={(e) => setNaturalLighting(Number(e.target.value))}
                  className="w-full accent-[var(--zapp-primary)]"
                />
              </label>
            </div>

            {kind === 'world3d' && (
              <div className="grid grid-cols-3 gap-2 pt-1">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[var(--zapp-muted)]">Yaw</span>
                    <span className="font-mono">{cameraPose.yaw}°</span>
                  </div>
                  <input
                    type="range"
                    min={-90}
                    max={90}
                    value={cameraPose.yaw}
                    onChange={(e) =>
                      setCameraPose((p) =>
                        clampWorld3dCamera({ ...p, yaw: Number(e.target.value) }),
                      )
                    }
                    className="w-full accent-[var(--zapp-primary)]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[var(--zapp-muted)]">Tilt</span>
                    <span className="font-mono">{cameraPose.pitch}°</span>
                  </div>
                  <input
                    type="range"
                    min={-8}
                    max={30}
                    value={cameraPose.pitch}
                    onChange={(e) =>
                      setCameraPose((p) =>
                        clampWorld3dCamera({ ...p, pitch: Number(e.target.value) }),
                      )
                    }
                    className="w-full accent-[var(--zapp-primary)]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[var(--zapp-muted)]">Zoom</span>
                    <span className="font-mono">{cameraPose.zoom.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.75}
                    max={1.5}
                    step={0.05}
                    value={cameraPose.zoom}
                    onChange={(e) =>
                      setCameraPose((p) =>
                        clampWorld3dCamera({ ...p, zoom: Number(e.target.value) }),
                      )
                    }
                    className="w-full accent-[var(--zapp-primary)]"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Invite Participants */}
          {selectablePeers.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 zapp-icon-accent" />
                <span>
                  {isGroupCall ? 'Invite Call Participants' : 'Participant to Invite'}
                </span>
              </p>
              <div className="divide-y divide-[var(--zapp-border)] border border-[var(--zapp-border)] rounded-xl overflow-hidden">
                {selectablePeers.map((u) => {
                  const checked = selectedPeers.includes(u.uid);
                  const inCallNow = callPeerUids.includes(u.uid);
                  return (
                    <label
                      key={u.uid}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--zapp-surface)]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar photoUrl={u.photoUrl} name={u.displayName} size="xs" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{u.displayName}</p>
                          <p className="text-[10px] text-[var(--zapp-muted)]">
                            {inCallNow ? 'Active in call' : 'Room member (late join ready)'}
                          </p>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePeer(u.uid)}
                        className="accent-[var(--zapp-primary)] w-4 h-4"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <footer className="px-5 py-4 border-t border-[var(--zapp-border)] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onConfirm(currentSelection, selectedPeers)}
            className="zapp-btn-primary h-10 px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isChanging ? 'Update Shared World' : 'Invite & Enter World'}</span>
          </button>
        </footer>
      </div>
    </div>
  );
};

export const SharedWorldInviteModal: React.FC<{
  myUid: string;
  session: SharedWorldSession;
  peerUsers: AppUser[];
  callPeerUids: string[];
  usersMap: Record<string, AppUser>;
  isGroupCall: boolean;
  onInvite: (peerUids: string[]) => void;
  onClose: () => void;
}> = ({
  myUid,
  session,
  peerUsers,
  callPeerUids,
  usersMap,
  isGroupCall,
  onInvite,
  onClose,
}) => {
  const candidates = useMemo(() => {
    const map = new Map<string, AppUser>();
    peerUsers.forEach((u) => {
      if (u.uid !== myUid) map.set(u.uid, u);
    });
    callPeerUids.forEach((uid) => {
      if (uid !== myUid && usersMap[uid]) map.set(uid, usersMap[uid]);
    });
    return Array.from(map.values()).filter(
      (u) => session.participantStates[u.uid] !== 'joined',
    );
  }, [peerUsers, callPeerUids, usersMap, myUid, session.participantStates]);

  const [picked, setPicked] = useState<string[]>(() => candidates.map((c) => c.uid));

  const toggle = (uid: string) => {
    setPicked((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid],
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Invite friend to shared world"
      className="fixed inset-0 z-[93] bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="zapp-card w-full max-w-md rounded-3xl p-5 space-y-4 border shadow-2xl zapp-enter">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold flex items-center gap-2">
            <UserPlus className="w-4 h-4 zapp-icon-accent" />
            <span>Invite Friend to Shared World</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite dialog"
            className="zapp-btn-secondary w-8 h-8 rounded-xl flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {candidates.length === 0 ? (
          <p className="text-xs text-[var(--zapp-muted)] py-3">
            {isGroupCall
              ? 'All room members on this call are already in the shared world.'
              : 'Your call partner has already joined this shared world.'}
          </p>
        ) : (
          <div className="divide-y divide-[var(--zapp-border)] border border-[var(--zapp-border)] rounded-xl max-h-60 overflow-y-auto">
            {candidates.map((u) => {
              const st = session.participantStates[u.uid] || 'normal';
              return (
                <label
                  key={u.uid}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--zapp-surface)]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar photoUrl={u.photoUrl} name={u.displayName} size="xs" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{u.displayName}</p>
                      <p className="text-[10px] text-[var(--zapp-muted)]">
                        {st === 'declined'
                          ? 'Previously declined'
                          : st === 'left'
                            ? 'Left shared world'
                            : st === 'invited'
                              ? 'Invitation pending'
                              : callPeerUids.includes(u.uid)
                                ? 'In normal call view'
                                : 'Can join when entering call'}
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={picked.includes(u.uid)}
                    onChange={() => toggle(u.uid)}
                    className="accent-[var(--zapp-primary)] w-4 h-4"
                  />
                </label>
              );
            })}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="zapp-btn-secondary h-9 px-4 rounded-xl text-xs font-semibold"
          >
            Close
          </button>
          {candidates.length > 0 && (
            <button
              type="button"
              disabled={picked.length === 0}
              onClick={() => onInvite(picked)}
              className="zapp-btn-primary h-9 px-4 rounded-xl text-xs font-semibold disabled:opacity-40"
            >
              Send Invite
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export function useSharedWorldFlags(params: {
  session: SharedWorldSession | null;
  myUid: string;
  isActiveInCall: boolean;
}) {
  return {
    isJoined: isUserJoinedInSharedWorld(params.session, params.myUid),
    isInvited: isUserInvitedToSharedWorld(
      params.session,
      params.myUid,
      params.isActiveInCall,
    ),
  };
}
