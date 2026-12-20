import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Gamepad2,
  Globe,
  Headphones,
  Lock,
  LogOut,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  RefreshCw,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import {
  AppUser,
  GamingInvite,
  GamingRoom,
  GamingRoomPlayer,
  GamingRoomState,
} from '../../models/types';
import {
  cancelGamingInvite,
  leaveGamingRoom,
  resolveGamingPlayerConnection,
  sendGamingInvite,
  subscribeGamingRoom,
  subscribeGamingRoomPlayers,
  subscribeGamingRoomState,
  syncGamingRoomState,
  updateMyGamingPlayerPresence,
} from '../../services/gamingRoomService';
import { dispatchCrossDeviceNotification } from '../../services/notificationService';
import {
  GamingVoiceManager,
  GamingVoiceSnapshot,
} from '../../services/gamingVoiceService';
import { hasTurnConfigured } from '../../services/rtcConfig';
import { getCategoryById, getGameById, isGamePlayable } from './gameRegistry';
import { CategoryIcon } from './GamingIcons';
import { GamingInviteModal } from './GamingInviteModal';

const INITIAL_VOICE_SNAPSHOT: GamingVoiceSnapshot = {
  active: false,
  micEnabled: false,
  muted: false,
  speaking: false,
  connectionStatus: 'idle',
  peerStates: {},
  connectedPeerCount: 0,
  turnConfigured: hasTurnConfigured(),
  error: null,
};

export const GamingRoomView: React.FC<{
  roomId: string;
  currentUser: AppUser;
  friends: AppUser[];
  usersMap: Record<string, AppUser>;
  blockedUids: Set<string>;
  outgoingInvites: GamingInvite[];
  relayOnlyIce: boolean;
  hasActiveZappCall: boolean;
  onExitedRoom: (reason?: string) => void;
  onNotify: (msg: string) => void;
}> = ({
  roomId,
  currentUser,
  friends,
  usersMap,
  blockedUids,
  outgoingInvites,
  relayOnlyIce,
  hasActiveZappCall,
  onExitedRoom,
  onNotify,
}) => {
  const [room, setRoom] = useState<GamingRoom | null>(null);
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [players, setPlayers] = useState<GamingRoomPlayer[]>([]);
  const [roomState, setRoomState] = useState<GamingRoomState | null>(null);
  const [networkOnline, setNetworkOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [clockTick, setClockTick] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceSnap, setVoiceSnap] = useState<GamingVoiceSnapshot>(INITIAL_VOICE_SNAPSHOT);

  const voiceManagerRef = useRef<GamingVoiceManager | null>(null);

  // Subscribe to room metadata, player presence list, and synchronized game state
  useEffect(() => {
    setLoadingRoom(true);
    const unsubRoom = subscribeGamingRoom(roomId, (nextRoom) => {
      setRoom(nextRoom);
      setLoadingRoom(false);
      if (!nextRoom || nextRoom.status === 'closed' || !nextRoom.members.includes(currentUser.uid)) {
        if (voiceManagerRef.current) {
          void voiceManagerRef.current.stop();
        }
        onExitedRoom(
          !nextRoom || nextRoom.status === 'closed'
            ? 'This multiplayer room has closed.'
            : 'You are no longer a member of this room.',
        );
      }
    });
    const unsubPlayers = subscribeGamingRoomPlayers(roomId, setPlayers);
    const unsubState = subscribeGamingRoomState(roomId, setRoomState);

    return () => {
      unsubRoom();
      unsubPlayers();
      unsubState();
    };
  }, [roomId, currentUser.uid, onExitedRoom]);

  // Presence heartbeat & network reconnection tracking while inside the room
  useEffect(() => {
    const syncConnected = () => {
      setNetworkOnline(true);
      void updateMyGamingPlayerPresence(roomId, currentUser.uid, {
        connectionStatus: 'connected',
      });
    };

    const handleOffline = () => {
      setNetworkOnline(false);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void updateMyGamingPlayerPresence(roomId, currentUser.uid, {
          connectionStatus: 'connected',
        });
      }
    };

    syncConnected();
    const heartbeat = setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        void updateMyGamingPlayerPresence(roomId, currentUser.uid, {
          connectionStatus: 'connected',
        });
      }
      setClockTick((t) => t + 1);
    }, 25_000);

    window.addEventListener('online', syncConnected);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(heartbeat);
      window.removeEventListener('online', syncConnected);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [roomId, currentUser.uid]);

  // Isolated Gaming Voice Manager lifecycle (auto-cleanup on unmount or room change)
  useEffect(() => {
    const mgr = new GamingVoiceManager(
      roomId,
      currentUser.uid,
      {
        onStateChange: setVoiceSnap,
      },
      {
        relayOnly: relayOnlyIce,
        blockedUids,
      },
    );
    voiceManagerRef.current = mgr;
    setVoiceSnap(mgr.getSnapshot());

    return () => {
      void mgr.stop();
      if (voiceManagerRef.current === mgr) {
        voiceManagerRef.current = null;
      }
    };
    // Only recreate manager when roomId, currentUser.uid, or relayOnlyIce changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, currentUser.uid, relayOnlyIce]);

  useEffect(() => {
    voiceManagerRef.current?.updateBlockedUids(blockedUids);
  }, [blockedUids]);

  // Do not interfere if user starts a Zapp direct or group voice/video call
  useEffect(() => {
    if (hasActiveZappCall && voiceManagerRef.current?.getSnapshot().active) {
      void voiceManagerRef.current.stop();
      onNotify('Gaming Voice Chat paused because a Zapp Call is active.');
    }
  }, [hasActiveZappCall, onNotify]);

  const myPlayer = useMemo(
    () => players.find((p) => p.uid === currentUser.uid) || null,
    [players, currentUser.uid],
  );

  const pendingRoomInvites = useMemo(
    () => outgoingInvites.filter((inv) => inv.roomId === roomId && inv.status === 'pending'),
    [outgoingInvites, roomId],
  );

  const handleCopyRoomCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      onNotify(`Room code ${room.code} copied.`);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      onNotify(`Room code: ${room.code}`);
    }
  };

  const handleToggleReady = async () => {
    const nextReady = !myPlayer?.ready;
    await updateMyGamingPlayerPresence(roomId, currentUser.uid, {
      ready: nextReady,
      connectionStatus: 'connected',
    });
  };

  const handleStartVoice = async () => {
    if (hasActiveZappCall) {
      onNotify('Finish your active Zapp Call before starting Gaming Voice Chat.');
      return;
    }
    if (!voiceManagerRef.current) return;
    setVoiceBusy(true);
    try {
      const res = await voiceManagerRef.current.start();
      if (!res.started && res.error) {
        onNotify(res.error);
      }
    } finally {
      setVoiceBusy(false);
    }
  };

  const handleStopVoice = async () => {
    if (!voiceManagerRef.current) return;
    setVoiceBusy(true);
    try {
      await voiceManagerRef.current.stop();
    } finally {
      setVoiceBusy(false);
    }
  };

  const handleToggleMute = async () => {
    if (!voiceManagerRef.current || !voiceSnap.active) return;
    await voiceManagerRef.current.setMuted(!voiceSnap.muted);
  };

  const handleToggleMic = async () => {
    if (!voiceManagerRef.current || !voiceSnap.active) return;
    setVoiceBusy(true);
    try {
      const res = await voiceManagerRef.current.setMicEnabled(!voiceSnap.micEnabled);
      if (!res.ok && res.error) {
        onNotify(res.error);
      }
    } finally {
      setVoiceBusy(false);
    }
  };

  const handleSetVoiceVolume = useCallback((volumePct: number) => {
    const normalized = Math.max(0, Math.min(1, volumePct / 100));
    voiceManagerRef.current?.setOutputVolume(normalized);
  }, []);

  const handleLeaveRoom = async () => {
    setLeaving(true);
    try {
      if (voiceManagerRef.current) {
        await voiceManagerRef.current.stop();
      }
      await leaveGamingRoom(roomId, currentUser.uid);
      onExitedRoom();
    } finally {
      setLeaving(false);
    }
  };

  const handleSyncState = useCallback(
    async (patch: { phase?: GamingRoomState['phase']; payload: Record<string, unknown> }) => {
      if (!room) return;
      await syncGamingRoomState({
        roomId: room.id,
        gameId: room.gameId,
        myUid: currentUser.uid,
        existingState: roomState,
        phase: patch.phase || roomState?.phase || 'waiting',
        payload: patch.payload,
      });
    },
    [room, currentUser.uid, roomState],
  );

  if (loadingRoom || !room) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col items-center justify-center text-center gap-3">
        <RefreshCw className="w-6 h-6 animate-spin zapp-icon-accent" />
        <p className="text-sm font-medium text-[var(--zapp-muted)]">
          Connecting to multiplayer room...
        </p>
      </div>
    );
  }

  const category = getCategoryById(room.categoryId);
  const selectedGame = getGameById(room.gameId);
  const playableGame = isGamePlayable(selectedGame);
  const isHost = room.hostUid === currentUser.uid;
  const hostUser = usersMap[room.hostUid] || players.find((p) => p.uid === room.hostUid);
  const readyCount = players.filter((p) => p.ready).length;
  const voiceActiveCount = players.filter((p) => p.voiceActive).length;

  // Trigger clockTick evaluation cleanly for staleness checks
  const nowMs = clockTick >= 0 ? Date.now() : Date.now();

  const voiceStatusLabel =
    voiceSnap.connectionStatus === 'connected'
      ? voiceSnap.connectedPeerCount > 0
        ? `Connected (${voiceSnap.connectedPeerCount} peer${voiceSnap.connectedPeerCount > 1 ? 's' : ''})`
        : 'Voice Active · Waiting for players'
      : voiceSnap.connectionStatus === 'connecting'
        ? 'Connecting WebRTC audio...'
        : voiceSnap.connectionStatus === 'reconnecting'
          ? 'Reconnecting voice...'
          : voiceSnap.connectionStatus === 'error'
            ? 'Microphone / connection issue'
            : 'Voice chat off';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 space-y-6 zapp-enter">
      {/* Reconnection Banner */}
      {!networkOnline && (
        <div className="zapp-card rounded-2xl border border-amber-500/40 px-4 py-3 flex items-center gap-3 text-xs font-medium text-amber-500">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>
            Internet connection lost. Waiting to reconnect you automatically to {room.name}...
          </span>
        </div>
      )}

      {/* Room Header Bar */}
      <div className="zapp-card rounded-2xl border p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start gap-4 min-w-0">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-md"
            style={{
              background: `linear-gradient(135deg, ${category.accentFrom}, ${category.accentTo})`,
            }}
          >
            <CategoryIcon iconKey={category.iconKey} className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--zapp-muted)]">
              <span className="inline-flex items-center gap-1 font-medium">
                {room.mode === 'private' ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <Globe className="w-3.5 h-3.5" />
                )}
                {room.mode === 'private' ? 'Private Room' : 'Quick Match'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{category.title}</span>
              <span aria-hidden="true">·</span>
              <span>
                Host: {hostUser?.displayName || (isHost ? currentUser.displayName : 'Player')}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight font-display truncate mt-1">
              {room.name}
            </h1>
            <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-[var(--zapp-muted)]">
              <button
                type="button"
                onClick={() => void handleCopyRoomCode()}
                className="inline-flex items-center gap-1.5 font-mono font-semibold text-[var(--zapp-text)] hover:text-[var(--zapp-accent)] transition-colors"
              >
                <span>ID: {room.code}</span>
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5 opacity-70" />
                )}
              </button>
              <span aria-hidden="true">·</span>
              <span>
                {room.members.length} / {room.maxPlayers} players
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-500 font-medium">
                <Wifi className="w-3.5 h-3.5" />
                {networkOnline ? 'Synced' : 'Reconnecting'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowInviteModal(true)}
            className="zapp-btn-primary h-11 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            <span>Invite Friend</span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleReady()}
            className="zapp-btn-secondary h-11 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
          >
            <CheckCircle2
              className={`w-4 h-4 ${myPlayer?.ready ? 'text-emerald-500' : 'opacity-60'}`}
            />
            <span>{myPlayer?.ready ? 'Ready' : 'Mark Ready'}</span>
          </button>

          <button
            type="button"
            disabled={leaving}
            onClick={() => void handleLeaveRoom()}
            className="zapp-btn-secondary h-11 px-4 rounded-xl text-sm font-semibold text-rose-500 inline-flex items-center gap-2 disabled:opacity-50"
          >
            <LogOut className="w-4 h-4" />
            <span>{leaving ? 'Leaving...' : 'Leave Room'}</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Room Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Game Launch Area (Future Game Mount Surface) */}
        <section className="lg:col-span-8 space-y-6">
          <div className="zapp-card rounded-2xl border p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--zapp-border)] pb-4">
              <div>
                <p className="text-xs font-medium text-[var(--zapp-muted)]">
                  Game Launch Area · State Rev #{roomState?.revision || 1}
                </p>
                <h2 className="text-lg font-bold tracking-tight mt-0.5">
                  {selectedGame ? selectedGame.name : `${category.title} Multiplayer Lobby`}
                </h2>
              </div>
              <span className="text-xs font-medium text-[var(--zapp-muted)]">
                {readyCount} / {Math.max(players.length, room.members.length)} players ready
              </span>
            </div>

            {playableGame && selectedGame?.component ? (
              <selectedGame.component
                room={room}
                players={players}
                roomState={roomState}
                currentUser={currentUser}
                isHost={isHost}
                networkOnline={networkOnline}
                voiceControls={{
                  snapshot: voiceSnap,
                  busy: voiceBusy,
                  hasActiveZappCall,
                  onStartVoice: handleStartVoice,
                  onStopVoice: handleStopVoice,
                  onToggleMute: handleToggleMute,
                  onToggleMic: handleToggleMic,
                  onSetVoiceVolume: handleSetVoiceVolume,
                }}
                onOpenInviteModal={() => setShowInviteModal(true)}
                onSyncState={handleSyncState}
              />
            ) : (
              <div className="py-10 px-4 text-center space-y-4">
                <div
                  className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center text-white shadow-lg"
                  style={{
                    background: `linear-gradient(135deg, ${category.accentFrom}, ${category.accentTo})`,
                  }}
                >
                  <Gamepad2 className="w-8 h-8" />
                </div>

                <div className="space-y-1.5 max-w-md mx-auto">
                  <h3 className="text-base font-bold">
                    {selectedGame
                      ? `${selectedGame.name} — Coming Soon`
                      : 'Shared Multiplayer Room Ready'}
                  </h3>
                  <p className="text-sm text-[var(--zapp-muted)] leading-relaxed">
                    {selectedGame
                      ? 'This title has not been installed yet. Multiplayer room sync, friend invites, and live WebRTC voice chat are active now — game launch unlocks once this module is built.'
                      : 'Your multiplayer lobby, friend invitation flow, presence sync, and WebRTC voice chat are live. Individual games from all five categories will plug directly into this launch area.'}
                  </p>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="zapp-btn-secondary h-11 px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 opacity-60 cursor-not-allowed"
                  >
                    <Clock className="w-4 h-4" />
                    <span>Launch Game · Coming Soon</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInviteModal(true)}
                    className="zapp-btn-primary h-11 px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Invite Friend to Test Room</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Shared Voice Chat Panel */}
          <div className="zapp-card rounded-2xl border p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                    voiceSnap.active
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : 'bg-[var(--zapp-surface)] zapp-icon-accent'
                  }`}
                >
                  <Headphones className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold">Room Voice Chat</h2>
                  <p className="text-xs text-[var(--zapp-muted)] truncate mt-0.5">
                    {voiceStatusLabel} · {voiceActiveCount} in voice ·{' '}
                    {voiceSnap.turnConfigured ? 'STUN + TURN Relay Ready' : 'STUN Configured'}
                  </p>
                </div>
              </div>

              {voiceSnap.active ? (
                <button
                  type="button"
                  disabled={voiceBusy}
                  onClick={() => void handleStopVoice()}
                  className="h-11 px-4 rounded-xl text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white inline-flex items-center justify-center gap-2 shrink-0 transition-colors disabled:opacity-50"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>End Voice Chat</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={voiceBusy || hasActiveZappCall}
                  onClick={() => void handleStartVoice()}
                  className="zapp-btn-primary h-11 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
                >
                  <Radio className="w-4 h-4" />
                  <span>{voiceBusy ? 'Starting...' : 'Start Voice Chat'}</span>
                </button>
              )}
            </div>

            {hasActiveZappCall && (
              <div className="text-xs text-amber-500 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  A Zapp Voice/Video Call is currently active. Gaming Voice Chat stays isolated and paused until your Zapp call ends.
                </span>
              </div>
            )}

            {voiceSnap.error && (
              <div className="text-xs text-rose-500 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{voiceSnap.error}</span>
              </div>
            )}

            {voiceSnap.active && (
              <div className="pt-4 border-t border-[var(--zapp-border)] flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={voiceBusy}
                  onClick={() => void handleToggleMic()}
                  className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors ${
                    voiceSnap.micEnabled
                      ? 'zapp-btn-secondary'
                      : 'bg-rose-500/15 text-rose-500 border-rose-500/30'
                  }`}
                >
                  {voiceSnap.micEnabled ? (
                    <>
                      <Mic className="w-4 h-4 text-emerald-500" />
                      <span>Mic: ON</span>
                    </>
                  ) : (
                    <>
                      <MicOff className="w-4 h-4" />
                      <span>Mic: OFF</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={!voiceSnap.micEnabled}
                  onClick={() => void handleToggleMute()}
                  className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors disabled:opacity-40 ${
                    voiceSnap.muted
                      ? 'bg-amber-500/15 text-amber-500 border-amber-500/30'
                      : 'zapp-btn-secondary'
                  }`}
                >
                  {voiceSnap.muted ? (
                    <>
                      <VolumeX className="w-4 h-4" />
                      <span>Unmute</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 zapp-icon-accent" />
                      <span>Mute</span>
                    </>
                  )}
                </button>

                <span className="text-xs text-[var(--zapp-muted)] ml-auto">
                  {voiceSnap.speaking
                    ? 'Speaking...'
                    : voiceSnap.muted || !voiceSnap.micEnabled
                      ? 'Microphone muted'
                      : 'Listening'}
                </span>
              </div>
            )}

            {!voiceSnap.turnConfigured && (
              <p className="text-[11px] text-[var(--zapp-muted)] leading-relaxed pt-1">
                WebRTC uses STUN servers by default. For players on strict mobile or corporate routers, configure TURN server credentials (VITE_TURN_URL, VITE_TURN_USERNAME, VITE_TURN_CREDENTIAL) for reliable cross-network relay.
              </p>
            )}
          </div>
        </section>

        {/* Right Column: Live Player Roster & Pending Invites */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="zapp-card rounded-2xl border p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 zapp-icon-accent" />
                <h2 className="text-sm font-bold">
                  Players ({room.members.length}/{room.maxPlayers})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowInviteModal(true)}
                className="text-xs font-semibold text-[var(--zapp-accent)] hover:underline"
              >
                + Invite
              </button>
            </div>

            <div className="divide-y divide-[var(--zapp-border)]">
              {room.members.map((memberUid) => {
                const p = players.find((item) => item.uid === memberUid);
                const profile = usersMap[memberUid];
                const displayName =
                  p?.displayName ||
                  profile?.displayName ||
                  (memberUid === currentUser.uid ? currentUser.displayName : 'Player');
                const photoUrl =
                  p?.photoUrl ||
                  profile?.photoUrl ||
                  (memberUid === currentUser.uid ? currentUser.photoUrl : '');
                const connStatus = p
                  ? resolveGamingPlayerConnection(p, nowMs)
                  : memberUid === currentUser.uid && networkOnline
                    ? 'connected'
                    : 'reconnecting';
                const memberIsHost = memberUid === room.hostUid;

                return (
                  <div key={memberUid} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <UserAvatar photoUrl={photoUrl} name={displayName} size="sm" />
                        <span
                          aria-label={connStatus}
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--zapp-card)] ${
                            connStatus === 'connected'
                              ? 'bg-emerald-500'
                              : connStatus === 'reconnecting'
                                ? 'bg-amber-500'
                                : 'bg-zinc-500'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-semibold truncate">
                            {displayName}
                            {memberUid === currentUser.uid ? ' (You)' : ''}
                          </p>
                          {memberIsHost && (
                            <Crown
                              aria-label="Room host"
                              className="w-3.5 h-3.5 text-amber-500 shrink-0"
                            />
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                          {connStatus === 'connected'
                            ? 'Online'
                            : connStatus === 'reconnecting'
                              ? 'Reconnecting...'
                              : 'Offline'}
                          {p?.ready ? ' · Ready' : ' · Not ready'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {p?.voiceActive && (
                        <span
                          title={
                            p.voiceMuted
                              ? 'In voice chat (muted)'
                              : p.voiceSpeaking
                                ? 'Speaking'
                                : 'In voice chat'
                          }
                          className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                            p.voiceSpeaking
                              ? 'bg-emerald-500/20 text-emerald-500'
                              : p.voiceMuted
                                ? 'bg-[var(--zapp-surface)] text-rose-500'
                                : 'bg-[var(--zapp-surface)] zapp-icon-accent'
                          }`}
                        >
                          {p.voiceMuted ? (
                            <MicOff className="w-3.5 h-3.5" />
                          ) : (
                            <Mic className="w-3.5 h-3.5" />
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pending Outgoing Invitations for this room */}
          {pendingRoomInvites.length > 0 && (
            <div className="zapp-card rounded-2xl border p-5 space-y-3">
              <h3 className="text-sm font-bold">
                Pending Invites ({pendingRoomInvites.length})
              </h3>
              <div className="divide-y divide-[var(--zapp-border)]">
                {pendingRoomInvites.map((inv) => {
                  const target = usersMap[inv.toUid];
                  return (
                    <div key={inv.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          photoUrl={target?.photoUrl}
                          name={target?.displayName || 'Friend'}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">
                            {target?.displayName || 'Friend'}
                          </p>
                          <p className="text-[11px] text-[var(--zapp-muted)]">Waiting for reply</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void cancelGamingInvite(inv.id)}
                        aria-label="Cancel invitation"
                        className="zapp-btn-secondary w-7 h-7 rounded-lg flex items-center justify-center shrink-0 hover:text-rose-500"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => onExitedRoom()}
            className="w-full zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Gaming Dashboard (Stay in Room)</span>
          </button>
        </aside>
      </div>

      {showInviteModal && (
        <GamingInviteModal
          room={room}
          friends={friends}
          blockedUids={blockedUids}
          outgoingInvites={outgoingInvites}
          onInviteFriend={async (friendUid) => {
            await sendGamingInvite({
              room,
              fromUid: currentUser.uid,
              toUid: friendUid,
            });
            void dispatchCrossDeviceNotification({
              recipientUids: [friendUid],
              senderUid: currentUser.uid,
              senderName: currentUser.displayName,
              kind: 'game_invite',
              title: `Game Invite · ${room.name}`,
              body: `${currentUser.displayName} invited you to play (Room ${room.code})`,
              targetType: 'gaming',
              targetId: room.id,
              tag: `zapp-game-${room.id}`,
            });
            onNotify('Game invitation sent!');
          }}
          onClose={() => setShowInviteModal(false)}
        />
      )}
    </div>
  );
};
