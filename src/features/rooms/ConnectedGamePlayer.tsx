import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Gamepad2,
  Loader2,
  LogOut,
  Maximize2,
  Minimize2,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { GlassSurface, NeonPillButton, SheetModalFrame } from '../../components/ui';
import {
  ALLOWED_SANDBOX_TOKENS,
  ZAPP_GAME_BRIDGE_PROTOCOL,
  type ConnectedGameInviteRecord,
  type ConnectedGameSessionRecord,
  type PublishedGameRecord,
} from '../../core/gameConnectorPolicy';
import type { AppUser } from '../../models/types';
import {
  inviteFriendsToGameSession,
  leaveConnectedGameSession,
  subscribeGameSession,
  subscribePublishedGame,
  subscribeSessionInvites,
} from '../../services/connectedGamesService';
import { dispatchCrossDeviceNotification } from '../../services/notificationService';
import { UniversalGameBridge } from '../gameConnector/UniversalGameBridge';

interface ConnectedGamePlayerProps {
  game: PublishedGameRecord;
  session: ConnectedGameSessionRecord;
  sessionToken: string;
  launchUrl: string;
  role: 'host' | 'guest';
  currentUser: AppUser;
  friends: AppUser[];
  usersMap: Record<string, AppUser>;
  initialOpenInvite?: boolean;
  onExit: (reason?: string) => void;
}

const INVITE_STATUS_STYLES: Record<ConnectedGameInviteRecord['status'], string> = {
  pending: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  accepted: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  declined: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  expired: 'bg-slate-500/15 text-slate-300 border-slate-500/35',
  cancelled: 'bg-slate-500/15 text-slate-300 border-slate-500/35',
};

function formatRemainingMs(ms: number): string {
  if (ms <= 0) return 'Expired';
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const ConnectedGamePlayer: React.FC<ConnectedGamePlayerProps> = ({
  game,
  session: initialSession,
  sessionToken,
  launchUrl,
  role,
  currentUser,
  friends,
  usersMap,
  initialOpenInvite = false,
  onExit,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const bridgeRef = useRef<UniversalGameBridge | null>(null);

  const [liveGame, setLiveGame] = useState<PublishedGameRecord | null>(game);
  const [liveSession, setLiveSession] = useState<ConnectedGameSessionRecord>(initialSession);
  const [sessionInvites, setSessionInvites] = useState<ConnectedGameInviteRecord[]>([]);
  const [unpublishedNotice, setUnpublishedNotice] = useState<string | null>(null);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [iframeError, setIframeError] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(initialOpenInvite && game.multiplayerSupported);
  const [showLobbyDrawer, setShowLobbyDrawer] = useState(initialSession.multiplayer);
  const [selectedInviteUids, setSelectedInviteUids] = useState<string[]>([]);
  const [inviting, setInviting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const sandboxAttr = useMemo(() => {
    const raw = Array.isArray(game.sandboxPermissions) ? game.sandboxPermissions : [];
    const safe = raw.filter((tok) => ALLOWED_SANDBOX_TOKENS.includes(tok));
    if (!safe.includes('allow-scripts')) safe.unshift('allow-scripts');
    return safe.join(' ');
  }, [game.sandboxPermissions]);

  // Countdown tick for session expiration
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!statusNotice) return;
    const t = setTimeout(() => setStatusNotice(''), 4000);
    return () => clearTimeout(t);
  }, [statusNotice]);

  // Real-time watcher: if Super Admin unpublishes or disables the game mid-session, end safely
  useEffect(() => {
    const unsub = subscribePublishedGame(game.id, (updated) => {
      setLiveGame(updated);
      if (!updated) {
        bridgeRef.current?.notifyRevoked();
        setUnpublishedNotice(
          'This game was unpublished or disabled by the administrator. Your session has been ended safely.',
        );
      }
    });
    return unsub;
  }, [game.id]);

  // Real-time watcher for shared session participants & status
  useEffect(() => {
    const unsub = subscribeGameSession(initialSession.id, (updated) => {
      if (!updated) return;
      setLiveSession(updated);
      if (updated.status === 'game_unpublished') {
        bridgeRef.current?.notifyRevoked();
        setUnpublishedNotice(
          'This game was unpublished by the administrator. Your session has been ended safely.',
        );
      }
    });
    return unsub;
  }, [initialSession.id]);

  // Real-time watcher for session invite statuses
  useEffect(() => {
    if (!game.multiplayerSupported) return;
    const unsub = subscribeSessionInvites(initialSession.id, (items) => {
      setSessionInvites(items);
    });
    return unsub;
  }, [initialSession.id, game.multiplayerSupported]);

  // Bind UniversalGameBridge for embedded HTTPS games
  useEffect(() => {
    if (game.launchMode !== 'iframe_sandbox') return;
    const allowedOrigins =
      game.allowedOrigins && game.allowedOrigins.length > 0
        ? game.allowedOrigins
        : game.externalOrigin
          ? [game.externalOrigin]
          : [];
    if (allowedOrigins.length === 0) return;

    const bridge = new UniversalGameBridge({
      gameId: game.id,
      sessionId: initialSession.id,
      sessionToken,
      expiresAtMs: initialSession.expiresAtMs,
      allowedOrigins,
      onExpired: () => {
        setStatusNotice('Your game session has expired. Start a new session to continue playing.');
      },
    });
    bridge.start();
    bridgeRef.current = bridge;
    return () => {
      bridge.stop();
      bridgeRef.current = null;
    };
  }, [game, initialSession.id, initialSession.expiresAtMs, sessionToken]);

  const sendInitHandshake = useCallback(() => {
    const frameWin = iframeRef.current?.contentWindow;
    if (!frameWin) return;
    const targetOrigin =
      game.externalOrigin ||
      game.allowedOrigins?.[0] ||
      (launchUrl.startsWith('https://') ? new URL(launchUrl).origin : '');
    if (!targetOrigin) return;
    try {
      frameWin.postMessage(
        {
          protocol: ZAPP_GAME_BRIDGE_PROTOCOL,
          type: 'ZAPP_INIT',
          gameId: game.id,
          sessionId: initialSession.id,
          sessionToken,
          role,
          multiplayer: liveSession.multiplayer,
          player: {
            uid: currentUser.uid,
            displayName: currentUser.displayName,
          },
        },
        targetOrigin,
      );
    } catch {
      // Cross-origin frame may not accept handshake; game remains playable via URL params
    }
  }, [game.externalOrigin, game.allowedOrigins, game.id, launchUrl, initialSession.id, sessionToken, role, liveSession.multiplayer, currentUser.uid, currentUser.displayName]);

  const remainingMs = Math.max(0, liveSession.expiresAtMs - nowMs);
  const isSessionEnded =
    Boolean(unpublishedNotice) ||
    liveSession.status === 'closed' ||
    liveSession.status === 'expired' ||
    liveSession.status === 'game_unpublished' ||
    remainingMs <= 0;

  const invitableFriends = useMemo(() => {
    const activeSet = new Set(liveSession.participantUids || []);
    return friends.filter((f) => f.uid !== currentUser.uid && !activeSet.has(f.uid));
  }, [friends, liveSession.participantUids, currentUser.uid]);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fullscreen unsupported in this browser/iframe
    }
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleCopySessionId = async () => {
    try {
      await navigator.clipboard.writeText(liveSession.id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setStatusNotice('Could not copy session ID.');
    }
  };

  const handleSendInvites = async () => {
    if (selectedInviteUids.length === 0) return;
    setInviting(true);
    try {
      const friendNames: Record<string, string> = {};
      for (const uid of selectedInviteUids) {
        const f = friends.find((x) => x.uid === uid);
        if (f) friendNames[uid] = f.displayName;
      }
      await inviteFriendsToGameSession({
        sessionId: liveSession.id,
        toUids: selectedInviteUids,
        fromName: currentUser.displayName,
        friendNames,
      });
      void dispatchCrossDeviceNotification({
        recipientUids: selectedInviteUids,
        senderUid: currentUser.uid,
        senderName: currentUser.displayName,
        kind: 'game_invite',
        title: `${currentUser.displayName} invited you to play ${game.name}`,
        body: 'Open Zapp Rooms → Connected Games to join the shared session.',
        targetType: 'gaming',
        targetId: liveSession.id,
        tag: `zapp-cgame-${liveSession.id}`,
      });
      setStatusNotice(`Invited ${selectedInviteUids.length} friend${selectedInviteUids.length === 1 ? '' : 's'}!`);
      setSelectedInviteUids([]);
      setShowInviteModal(false);
      setShowLobbyDrawer(true);
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Could not send invites.');
    } finally {
      setInviting(false);
    }
  };

  const handleLeaveGame = async () => {
    setLeaving(true);
    try {
      await leaveConnectedGameSession(liveSession.id);
    } catch {
      // Safe exit even if session already expired/closed
    } finally {
      setLeaving(false);
      onExit(unpublishedNotice || undefined);
    }
  };

  const participantList = liveSession.participantUids || [];

  return (
    <div
      ref={containerRef}
      className="flex flex-col h-full w-full bg-[var(--zapp-bg)] text-[var(--zapp-text)] overflow-hidden"
    >
      {/* Top Player Bar */}
      <header className="zapp-glass border-b border-[var(--zapp-border)] px-3 sm:px-5 h-14 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => void handleLeaveGame()}
            disabled={leaving}
            aria-label="Leave game"
            className="w-9 h-9 rounded-full zapp-icon-circle flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="w-9 h-9 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] overflow-hidden flex items-center justify-center shrink-0">
            {game.logoUrl ? (
              <img src={game.logoUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <Gamepad2 className="w-4 h-4 text-cyan-400" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-bold truncate">{game.name}</h2>
              <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                {role}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[10px] text-[var(--zapp-muted)] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" /> {formatRemainingMs(remainingMs)}
              </span>
              {game.multiplayerSupported && (
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3 h-3" /> {participantList.length}/{liveSession.maxPlayers}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {game.multiplayerSupported && !isSessionEnded && (
            <>
              <button
                type="button"
                onClick={() => setShowInviteModal(true)}
                className="zapp-btn-primary h-8 px-2.5 sm:px-3 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Invite Friends</span>
              </button>
              <button
                type="button"
                onClick={() => setShowLobbyDrawer((p) => !p)}
                className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <Users className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Players ({participantList.length})</span>
              </button>
            </>
          )}
          {launchUrl && game.launchMode === 'iframe_sandbox' && !isSessionEnded && (
            <a
              href={launchUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open in new tab"
              className="zapp-btn-secondary w-8 h-8 rounded-lg inline-flex items-center justify-center"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          {game.launchMode === 'iframe_sandbox' && (
            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="hidden sm:inline-flex zapp-btn-secondary w-8 h-8 rounded-lg items-center justify-center"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="button"
            disabled={leaving}
            onClick={() => void handleLeaveGame()}
            className="h-8 px-2.5 sm:px-3 rounded-lg text-[11px] font-semibold bg-rose-500/15 border border-rose-500/35 text-rose-300 hover:bg-rose-500/25 inline-flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Leave Game</span>
          </button>
        </div>
      </header>

      {statusNotice && (
        <div className="px-4 py-2 bg-cyan-500/15 border-b border-cyan-500/30 text-xs text-cyan-200 text-center">
          {statusNotice}
        </div>
      )}

      {/* Main Game Area + Optional Multiplayer Lobby Drawer */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <div className="flex-1 relative flex items-center justify-center bg-black/40 min-w-0">
          {isSessionEnded ? (
            <GlassSurface radius="3xl" padding="lg" className="max-w-md w-full mx-4 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-amber-500/15 border border-amber-500/35 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-7 h-7 text-amber-300" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-bold">
                  {unpublishedNotice
                    ? 'Game Unavailable'
                    : remainingMs <= 0
                      ? 'Session Expired'
                      : 'Session Ended'}
                </h3>
                <p className="text-xs text-[var(--zapp-muted)] leading-relaxed">
                  {unpublishedNotice ||
                    (remainingMs <= 0
                      ? 'This shared game session has reached its time limit. Return to Connected Games to start a fresh session.'
                      : 'This game session has been closed safely.')}
                </p>
              </div>
              <NeonPillButton variant="primary" onClick={() => onExit(unpublishedNotice || undefined)}>
                Back to Connected Games
              </NeonPillButton>
            </GlassSurface>
          ) : game.launchMode === 'iframe_sandbox' ? (
            <>
              {!iframeLoaded && !iframeError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[var(--zapp-bg)]/90 z-10">
                  <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
                  <p className="text-xs font-medium text-[var(--zapp-muted)]">
                    Launching {game.name}…
                  </p>
                </div>
              )}
              {iframeError ? (
                <GlassSurface radius="3xl" padding="lg" className="max-w-md w-full mx-4 text-center space-y-4">
                  <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
                  <div className="space-y-1">
                    <h3 className="text-base font-bold">Embedded Play Unavailable</h3>
                    <p className="text-xs text-[var(--zapp-muted)]">
                      This external game could not be loaded inside the frame (it may block embedding or require a separate tab).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <a
                      href={launchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="zapp-btn-primary h-10 px-5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-4 h-4" /> Open in New Tab
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setIframeError(false);
                        setIframeLoaded(false);
                      }}
                      className="zapp-btn-secondary h-10 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Retry
                    </button>
                  </div>
                </GlassSurface>
              ) : (
                <iframe
                  ref={iframeRef}
                  src={launchUrl}
                  title={game.name}
                  sandbox={sandboxAttr}
                  allow="fullscreen; gamepad; accelerometer; gyroscope; autoplay"
                  onLoad={() => {
                    setIframeLoaded(true);
                    sendInitHandshake();
                  }}
                  onError={() => setIframeError(true)}
                  className="w-full h-full border-0 bg-black"
                />
              )}
            </>
          ) : game.launchMode === 'external_tab' ? (
            <GlassSurface radius="3xl" padding="lg" className="max-w-md w-full mx-4 text-center space-y-4">
              {game.coverImageUrl && (
                <img
                  src={game.coverImageUrl}
                  alt=""
                  className="w-full h-40 object-cover rounded-2xl border border-[var(--zapp-border)]"
                />
              )}
              <div className="space-y-1.5">
                <h3 className="text-lg font-bold">{game.name}</h3>
                <p className="text-xs text-[var(--zapp-muted)]">
                  This game opens in its own dedicated browser tab using your verified shared session.
                </p>
              </div>
              <a
                href={launchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="zapp-btn-primary h-11 px-6 rounded-full text-sm font-semibold inline-flex items-center gap-2"
              >
                <ExternalLink className="w-4 h-4" /> Launch Game Tab
              </a>
              <p className="text-[11px] font-mono text-[var(--zapp-muted)] break-all">
                Session ID: {liveSession.id}
              </p>
            </GlassSurface>
          ) : game.launchMode === 'deep_link' ? (
            <GlassSurface radius="3xl" padding="lg" className="max-w-md w-full mx-4 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center mx-auto">
                <Smartphone className="w-7 h-7 text-cyan-400" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-bold">Open {game.name} App</h3>
                <p className="text-xs text-[var(--zapp-muted)] leading-relaxed">
                  {liveGame?.fallbackMessage || game.fallbackMessage || 'Install the external game app to continue.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {launchUrl && (
                  <a
                    href={launchUrl}
                    className="zapp-btn-primary h-10 px-5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    Open App
                  </a>
                )}
                {game.fallbackUrl && (
                  <a
                    href={game.fallbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="zapp-btn-secondary h-10 px-5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Fallback Link
                  </a>
                )}
              </div>
            </GlassSurface>
          ) : (
            <GlassSurface radius="3xl" padding="lg" className="max-w-md w-full mx-4 text-center space-y-3">
              <Gamepad2 className="w-10 h-10 text-cyan-400 mx-auto" />
              <h3 className="text-base font-bold">{game.name}</h3>
              <p className="text-xs text-[var(--zapp-muted)]">
                Connected API game session is active. Follow your game client instructions to connect with Session ID <code className="font-mono">{liveSession.id}</code>.
              </p>
            </GlassSurface>
          )}
        </div>

        {/* Multiplayer Session Side Panel */}
        {game.multiplayerSupported && showLobbyDrawer && !isSessionEnded && (
          <aside className="w-72 shrink-0 zapp-glass border-l border-[var(--zapp-border)] flex flex-col max-w-[85vw] absolute right-0 inset-y-0 lg:static z-20">
            <div className="p-3.5 border-b border-[var(--zapp-border)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-xs font-bold uppercase tracking-wide flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-cyan-400" />
                  Multiplayer Lobby
                </h3>
                <p className="text-[10px] text-[var(--zapp-muted)] mt-0.5">
                  Shared session · {participantList.length}/{liveSession.maxPlayers} players
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLobbyDrawer(false)}
                aria-label="Close lobby"
                className="w-7 h-7 rounded-full zapp-icon-circle flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {/* Shared Session ID */}
              <div className="rounded-xl p-2.5 bg-[var(--zapp-surface)] border border-[var(--zapp-border)] space-y-1">
                <p className="text-[10px] text-[var(--zapp-muted)] uppercase font-semibold">Shared Session ID</p>
                <div className="flex items-center justify-between gap-2">
                  <code className="text-[11px] font-mono truncate">{liveSession.id}</code>
                  <button
                    type="button"
                    onClick={() => void handleCopySessionId()}
                    className="text-[10px] text-cyan-300 inline-flex items-center gap-1 shrink-0"
                  >
                    {copiedId ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedId ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              {/* Active Participants */}
              <div className="space-y-2">
                <p className="text-[10px] uppercase tracking-wide font-semibold text-[var(--zapp-muted)]">
                  Joined Players
                </p>
                {participantList.map((uid) => {
                  const u = usersMap[uid] || (uid === currentUser.uid ? currentUser : null);
                  const isHost = uid === liveSession.hostUid;
                  return (
                    <div key={uid} className="flex items-center gap-2 p-2 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)]">
                      <UserAvatar photoUrl={u?.photoUrl || ''} name={u?.displayName || 'Player'} size="xs" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">
                          {u?.displayName || (isHost ? liveSession.hostName : 'Player')}
                          {uid === currentUser.uid ? ' (You)' : ''}
                        </p>
                        <p className="text-[10px] text-[var(--zapp-muted)]">{isHost ? 'Host' : 'Guest'}</p>
                      </div>
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                    </div>
                  );
                })}
              </div>

              {/* Invite Statuses */}
              {sessionInvites.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] uppercase tracking-wide font-semibold text-[var(--zapp-muted)]">
                    Invitations ({sessionInvites.length})
                  </p>
                  <div className="space-y-1.5">
                    {sessionInvites.map((inv) => (
                      <div key={inv.id} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)]">
                        <span className="text-xs truncate">{inv.toName || usersMap[inv.toUid]?.displayName || 'Friend'}</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-semibold uppercase border ${INVITE_STATUS_STYLES[inv.status]}`}>
                          {inv.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowInviteModal(true)}
                className="w-full zapp-btn-primary h-9 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" /> Invite Zapp Friends
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Invite Zapp Friends Modal */}
      {showInviteModal && (
        <SheetModalFrame
          open
          title="Invite Zapp Friends"
          subtitle={`Invite friends to join your shared ${game.name} session`}
          leading={<UserPlus className="w-4 h-4 text-cyan-400" />}
          onClose={() => setShowInviteModal(false)}
          maxWidthClass="max-w-md"
        >
          <div className="space-y-4">
            {invitableFriends.length === 0 ? (
              <p className="text-xs text-[var(--zapp-muted)] text-center py-6">
                All of your Zapp friends are already in this session, or add friends first to invite them.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-[var(--zapp-border)] rounded-2xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)]">
                {invitableFriends.map((f) => {
                  const selected = selectedInviteUids.includes(f.uid);
                  return (
                    <button
                      key={f.uid}
                      type="button"
                      onClick={() =>
                        setSelectedInviteUids((prev) =>
                          prev.includes(f.uid) ? prev.filter((x) => x !== f.uid) : [...prev, f.uid],
                        )
                      }
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-white/5 transition-colors text-left"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar photoUrl={f.photoUrl} name={f.displayName} size="xs" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{f.displayName}</p>
                          <p className="text-[11px] text-[var(--zapp-muted)] truncate">@{f.username}</p>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-cyan-500 border-cyan-400 text-slate-950'
                            : 'border-[var(--zapp-border)]'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="zapp-btn-secondary h-9 px-4 rounded-full text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={selectedInviteUids.length === 0 || inviting}
                onClick={() => void handleSendInvites()}
                className="zapp-btn-primary h-9 px-5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                {inviting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                Send Invite{selectedInviteUids.length > 0 ? ` (${selectedInviteUids.length})` : ''}
              </button>
            </div>
          </div>
        </SheetModalFrame>
      )}
    </div>
  );
};
