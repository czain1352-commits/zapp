import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Clock,
  ExternalLink,
  Gamepad2,
  Loader2,
  Play,
  Star,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { GlassSurface, SearchPillInput } from '../../components/ui';
import type {
  ConnectedGameInviteRecord,
  ConnectedGameSessionRecord,
  PublishedGameRecord,
} from '../../core/gameConnectorPolicy';
import type { AppUser } from '../../models/types';
import {
  createConnectedGameSession,
  getCachedMyGameInvites,
  getCachedPublishedGames,
  hasCachedPublishedGames,
  joinConnectedGameSession,
  respondToGameInvite,
  subscribeMyGameInvites,
  subscribePublishedGames,
} from '../../services/connectedGamesService';
import { ConnectedGamePlayer } from './ConnectedGamePlayer';

interface ConnectedGamesHubProps {
  currentUser: AppUser;
  friends: AppUser[];
  usersMap: Record<string, AppUser>;
  onBackMobile?: () => void;
}

type HubFilter = 'all' | 'featured' | 'multiplayer';

interface ActiveLaunchState {
  game: PublishedGameRecord;
  session: ConnectedGameSessionRecord;
  sessionToken: string;
  launchUrl: string;
  role: 'host' | 'guest';
  openInviteModal: boolean;
}

const COVER_GRADIENTS = [
  'from-cyan-600/70 via-blue-700/60 to-indigo-900/80',
  'from-emerald-600/70 via-teal-700/60 to-slate-900/80',
  'from-violet-600/70 via-purple-700/60 to-slate-900/80',
  'from-rose-600/70 via-fuchsia-700/60 to-slate-900/80',
];

function formatCountdown(expiresAtMs: number, nowMs: number): string {
  const diff = Math.max(0, expiresAtMs - nowMs);
  if (diff <= 0) return 'Expired';
  const m = Math.floor(diff / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export const ConnectedGamesHub: React.FC<ConnectedGamesHubProps> = ({
  currentUser,
  friends,
  usersMap,
  onBackMobile,
}) => {
  const [games, setGames] = useState<PublishedGameRecord[]>(() => getCachedPublishedGames());
  const [invites, setInvites] = useState<ConnectedGameInviteRecord[]>(() =>
    getCachedMyGameInvites(currentUser.uid),
  );
  const [loading, setLoading] = useState(() => !hasCachedPublishedGames());
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<HubFilter>('all');
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [respondingInviteId, setRespondingInviteId] = useState<string | null>(null);
  const [activeLaunch, setActiveLaunch] = useState<ActiveLaunchState | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const unsubGames = subscribePublishedGames(
      (list) => {
        setGames(list);
        setLoading(false);
        setErrorMsg('');
      },
      (err) => {
        setErrorMsg(err.message);
        setLoading(false);
      },
    );
    const unsubInvites = subscribeMyGameInvites(currentUser.uid, (list) => {
      setInvites(list);
    });
    return () => {
      unsubGames();
      unsubInvites();
    };
  }, [currentUser.uid]);

  const hasPendingInvite = invites.some((i) => i.status === 'pending');

  useEffect(() => {
    if (!hasPendingInvite) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasPendingInvite]);

  useEffect(() => {
    if (!noticeMsg) return;
    const t = setTimeout(() => setNoticeMsg(''), 5000);
    return () => clearTimeout(t);
  }, [noticeMsg]);

  const pendingInvites = useMemo(
    () => invites.filter((i) => i.status === 'pending' && i.expiresAtMs > nowMs),
    [invites, nowMs],
  );

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return games.filter((g) => {
      if (filter === 'featured' && !g.featured) return false;
      if (filter === 'multiplayer' && !g.multiplayerSupported) return false;
      if (!q) return true;
      return g.name.toLowerCase().includes(q) || g.description.toLowerCase().includes(q);
    });
  }, [games, search, filter]);

  const featuredGame = useMemo(
    () => games.find((g) => g.featured) || null,
    [games],
  );

  const handlePlayNow = async (game: PublishedGameRecord, openInviteModal = false) => {
    setLaunchingId(game.id);
    setErrorMsg('');
    try {
      const res = await createConnectedGameSession({
        gameId: game.id,
        multiplayer: openInviteModal && game.multiplayerSupported,
        hostName: currentUser.displayName,
      });
      setActiveLaunch({
        game,
        session: res.session,
        sessionToken: res.sessionToken,
        launchUrl: res.launchUrl,
        role: res.role,
        openInviteModal,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not launch this game right now.');
    } finally {
      setLaunchingId(null);
    }
  };

  const handleRespondInvite = async (invite: ConnectedGameInviteRecord, action: 'accept' | 'decline') => {
    setRespondingInviteId(invite.id);
    setErrorMsg('');
    try {
      const res = await respondToGameInvite({ inviteId: invite.id, action });
      if (action === 'decline') {
        setNoticeMsg(`Declined invite to ${invite.gameName}.`);
        return;
      }
      const joinRes = await joinConnectedGameSession(res.sessionId);
      const targetGame =
        joinRes.game || games.find((g) => g.id === res.gameId);
      if (!targetGame) {
        setErrorMsg('This game is no longer available.');
        return;
      }
      setActiveLaunch({
        game: targetGame,
        session: joinRes.session,
        sessionToken: joinRes.sessionToken,
        launchUrl: joinRes.launchUrl,
        role: joinRes.role,
        openInviteModal: false,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not join invited game session.');
    } finally {
      setRespondingInviteId(null);
    }
  };

  if (activeLaunch) {
    return (
      <ConnectedGamePlayer
        game={activeLaunch.game}
        session={activeLaunch.session}
        sessionToken={activeLaunch.sessionToken}
        launchUrl={activeLaunch.launchUrl}
        role={activeLaunch.role}
        currentUser={currentUser}
        friends={friends}
        usersMap={usersMap}
        initialOpenInvite={activeLaunch.openInviteModal}
        onExit={(reason) => {
          setActiveLaunch(null);
          if (reason) setNoticeMsg(reason);
        }}
      />
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden bg-[var(--zapp-bg)]">
      {/* Header */}
      <header className="zapp-glass border-b border-[var(--zapp-border)] px-4 sm:px-6 py-3.5 shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBackMobile && (
            <button
              type="button"
              onClick={onBackMobile}
              aria-label="Back to rooms"
              className="md:hidden w-9 h-9 rounded-full zapp-icon-circle flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center shrink-0">
            <Gamepad2 className="w-5 h-5 text-cyan-400" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-extrabold tracking-tight flex items-center gap-2">
              CONNECTED GAMES
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 tabular-nums">
                {games.length}
              </span>
            </h2>
            <p className="text-[11px] text-[var(--zapp-muted)] truncate">
              Published games ready to launch solo or with Zapp friends in real time.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="flex-1 sm:w-56">
            <SearchPillInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
              placeholder="Search games..."
              aria-label="Search connected games"
            />
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-24 lg:pb-8 space-y-6">
        {noticeMsg && (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center justify-between gap-2">
            <span>{noticeMsg}</span>
            <button type="button" onClick={() => setNoticeMsg('')} aria-label="Dismiss">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-300 flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')} aria-label="Dismiss">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Live Multiplayer Game Invitations */}
        {pendingInvites.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Game Invitations ({pendingInvites.length})
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {pendingInvites.map((inv) => {
                const busy = respondingInviteId === inv.id;
                return (
                  <GlassSurface
                    key={inv.id}
                    variant="elevated"
                    radius="2xl"
                    padding="sm"
                    className="border border-amber-400/35 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] overflow-hidden flex items-center justify-center shrink-0">
                        {inv.gameLogoUrl ? (
                          <img src={inv.gameLogoUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <Gamepad2 className="w-5 h-5 text-amber-300" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">{inv.gameName}</p>
                        <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                          Invited by <span className="text-[var(--zapp-text)] font-medium">{inv.fromName}</span>
                        </p>
                        <p className="text-[10px] text-amber-300 inline-flex items-center gap-1 mt-0.5 tabular-nums">
                          <Clock className="w-3 h-3" /> Expires in {formatCountdown(inv.expiresAtMs, nowMs)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRespondInvite(inv, 'decline')}
                        className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[11px] font-semibold"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRespondInvite(inv, 'accept')}
                        className="zapp-btn-primary h-8 px-3 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                        Join
                      </button>
                    </div>
                  </GlassSurface>
                );
              })}
            </div>
          </section>
        )}

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: `All Games (${games.length})` },
              { id: 'featured', label: `Featured (${games.filter((g) => g.featured).length})` },
              { id: 'multiplayer', label: `Multiplayer (${games.filter((g) => g.multiplayerSupported).length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`h-8 px-3.5 rounded-full text-xs font-semibold border transition-colors ${
                filter === item.id
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                  : 'bg-[var(--zapp-surface)] border-[var(--zapp-border)] text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Featured Spotlight */}
        {featuredGame && filter === 'all' && !search.trim() && (
          <div className="relative rounded-3xl overflow-hidden border border-cyan-400/30 min-h-[210px] flex flex-col justify-end p-5 sm:p-7">
            {featuredGame.coverImageUrl ? (
              <img
                src={featuredGame.coverImageUrl}
                alt=""
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-cyan-600/80 via-blue-700/70 to-slate-950" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/55 to-transparent" />
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2 max-w-xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/25 text-amber-200 border border-amber-400/40 inline-flex items-center gap-1">
                    <Star className="w-3 h-3" /> Featured Game
                  </span>
                  {featuredGame.multiplayerSupported && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/30 text-indigo-100 border border-indigo-400/40 inline-flex items-center gap-1">
                      <Users className="w-3 h-3" /> Multiplayer · Up to {featuredGame.maxPlayers}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-black/40 border border-white/20 overflow-hidden flex items-center justify-center shrink-0">
                    {featuredGame.logoUrl ? (
                      <img src={featuredGame.logoUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Gamepad2 className="w-6 h-6 text-cyan-300" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                      {featuredGame.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-200 line-clamp-2">
                      {featuredGame.description}
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={launchingId === featuredGame.id}
                  onClick={() => void handlePlayNow(featuredGame, false)}
                  className="h-11 px-6 rounded-full bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-extrabold text-xs tracking-wide inline-flex items-center gap-2 shadow-lg transition-colors"
                >
                  {launchingId === featuredGame.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                  PLAY NOW
                </button>
                {featuredGame.multiplayerSupported && (
                  <button
                    type="button"
                    disabled={launchingId === featuredGame.id}
                    onClick={() => void handlePlayNow(featuredGame, true)}
                    className="h-11 px-4 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white font-semibold text-xs inline-flex items-center gap-1.5 backdrop-blur-sm"
                  >
                    <UserPlus className="w-4 h-4" /> Invite
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Games Grid */}
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-[var(--zapp-muted)]">
            <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
            <p className="text-xs">Loading Connected Games…</p>
          </div>
        ) : filteredGames.length === 0 ? (
          <GlassSurface radius="3xl" padding="lg" className="text-center space-y-3 py-12">
            <div className="w-14 h-14 rounded-full zapp-icon-circle flex items-center justify-center mx-auto">
              <Gamepad2 className="w-7 h-7 zapp-icon-accent" />
            </div>
            <h3 className="text-base font-bold">
              {games.length === 0 ? 'No connected games published yet' : 'No matching games found'}
            </h3>
            <p className="text-xs text-[var(--zapp-muted)] max-w-sm mx-auto leading-relaxed">
              {games.length === 0
                ? 'Published games appear here automatically in real time as soon as they are released.'
                : 'Try adjusting your search or filter selection.'}
            </p>
          </GlassSurface>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredGames.map((game, idx) => {
              const busy = launchingId === game.id;
              const fallbackGrad = COVER_GRADIENTS[idx % COVER_GRADIENTS.length];
              return (
                <article
                  key={game.id}
                  className="rounded-3xl overflow-hidden border border-[var(--zapp-border)] bg-[var(--zapp-card)] flex flex-col transition-transform hover:-translate-y-0.5 hover:border-cyan-400/40"
                >
                  {/* Cover Image */}
                  <div className="relative h-36 bg-slate-900 overflow-hidden">
                    {game.coverImageUrl ? (
                      <img
                        src={game.coverImageUrl}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className={`w-full h-full bg-gradient-to-br ${fallbackGrad} flex items-center justify-center`}>
                        <Gamepad2 className="w-12 h-12 text-white/30" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                      {game.featured && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-amber-500/90 text-slate-950 inline-flex items-center gap-0.5">
                          <Star className="w-2.5 h-2.5" /> Featured
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase inline-flex items-center gap-1 ${
                          game.multiplayerSupported
                            ? 'bg-indigo-500/85 text-white'
                            : 'bg-black/60 text-slate-200 border border-white/15'
                        }`}
                      >
                        <Users className="w-2.5 h-2.5" />
                        {game.multiplayerSupported ? `Multiplayer · ${game.maxPlayers}p` : 'Solo'}
                      </span>
                    </div>
                    {game.launchMode !== 'iframe_sandbox' && (
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[9px] font-semibold bg-black/60 text-slate-200 border border-white/15 inline-flex items-center gap-1">
                        <ExternalLink className="w-2.5 h-2.5" />
                        {game.launchMode === 'deep_link' ? 'App' : 'External'}
                      </span>
                    )}
                    {/* Game Icon */}
                    <div className="absolute bottom-2.5 left-3 w-12 h-12 rounded-2xl bg-[var(--zapp-card)] border-2 border-white/20 overflow-hidden flex items-center justify-center shadow-lg">
                      {game.logoUrl ? (
                        <img src={game.logoUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <Gamepad2 className="w-6 h-6 text-cyan-400" />
                      )}
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-4 flex-1 flex flex-col gap-3">
                    <div className="space-y-1 flex-1">
                      <h3 className="text-sm font-extrabold truncate">{game.name}</h3>
                      <p className="text-xs text-[var(--zapp-muted)] line-clamp-2 leading-relaxed">
                        {game.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handlePlayNow(game, false)}
                        className="flex-1 zapp-btn-primary h-10 rounded-full text-xs font-extrabold tracking-wide inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                        PLAY NOW
                      </button>
                      {game.multiplayerSupported && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handlePlayNow(game, true)}
                          title="Start multiplayer session & invite friends"
                          className="zapp-btn-secondary h-10 w-10 rounded-full inline-flex items-center justify-center shrink-0 disabled:opacity-50"
                        >
                          <UserPlus className="w-4 h-4 text-cyan-300" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
