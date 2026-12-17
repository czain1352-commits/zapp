import React from 'react';
import { ArrowLeft, Clock, Lock, Mic, Play, Shuffle } from 'lucide-react';
import { GamingCategoryDefinition, GamingGameDefinition, isGamePlayable } from './gameRegistry';
import { CategoryIcon, GameSlotIcon } from './GamingIcons';

export const GamingCategoryView: React.FC<{
  category: GamingCategoryDefinition;
  games: GamingGameDefinition[];
  quickMatchBusy: boolean;
  onBack: () => void;
  onCreatePrivateRoom: (gameId?: string) => void;
  onQuickMatch: (gameId?: string) => void;
  onPlayGame: (game: GamingGameDefinition) => void;
}> = ({
  category,
  games,
  quickMatchBusy,
  onBack,
  onCreatePrivateRoom,
  onQuickMatch,
  onPlayGame,
}) => {
  const playableCount = games.filter((g) => isGamePlayable(g)).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10 space-y-8 zapp-enter">
      {/* Category Header */}
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="zapp-btn-secondary h-10 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Gaming World</span>
        </button>

        <div className="zapp-card rounded-2xl border p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4 min-w-0">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-lg"
              style={{
                background: `linear-gradient(135deg, ${category.accentFrom}, ${category.accentTo})`,
              }}
            >
              <CategoryIcon iconKey={category.iconKey} className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--zapp-muted)]">
                Gaming World · {games.length} {games.length === 1 ? 'title' : 'titles'} ·{' '}
                {playableCount} playable
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-display mt-1">
                {category.title}
              </h1>
              <p className="text-sm text-[var(--zapp-muted)] mt-1.5 max-w-2xl leading-relaxed">
                {category.description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onCreatePrivateRoom('lobby')}
              className="zapp-btn-primary h-11 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
            >
              <Lock className="w-4 h-4" />
              <span>Create Private Room</span>
            </button>
            <button
              type="button"
              disabled={quickMatchBusy}
              onClick={() => onQuickMatch('lobby')}
              className="zapp-btn-secondary h-11 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Shuffle className="w-4 h-4 zapp-icon-accent" />
              <span>{quickMatchBusy ? 'Matching...' : 'Quick Match'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Scalable Game Cards Grid */}
      <section aria-labelledby="category-games-heading" className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="category-games-heading" className="text-lg font-bold tracking-tight">
            Titles in {category.title}
          </h2>
          <p className="text-xs text-[var(--zapp-muted)]">
            Individual games will unlock here as each module is built
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {games.map((game) => {
            const playable = isGamePlayable(game);
            return (
              <article
                key={game.id}
                className="zapp-card rounded-2xl border p-6 flex flex-col justify-between gap-5 transition-transform hover:-translate-y-0.5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${category.accentFrom}, ${category.accentTo})`,
                        }}
                      >
                        <GameSlotIcon iconKey={game.iconKey} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold truncate">{game.name}</h3>
                        <p className="text-xs text-[var(--zapp-muted)] truncate mt-0.5">
                          {game.multiplayerLabel}
                          {game.supportsVoiceChat ? ' · Voice Chat Ready' : ''}
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-[var(--zapp-muted)] leading-relaxed">
                    {game.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-[var(--zapp-border)] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-[var(--zapp-muted)]">
                    {playable ? (
                      <>
                        <Mic className="w-3.5 h-3.5 text-emerald-500" />
                        <span className="font-medium text-emerald-500">Ready to Play</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        <span className="font-medium">Coming Soon</span>
                      </>
                    )}
                  </div>

                  {playable ? (
                    <button
                      type="button"
                      onClick={() => onPlayGame(game)}
                      className="zapp-btn-primary h-10 px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Play</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 opacity-60 cursor-not-allowed"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Play · Coming Soon</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
