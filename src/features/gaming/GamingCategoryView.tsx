import React from 'react';
import { ArrowLeft, Clock, Lock, Mic, Play, Shuffle } from 'lucide-react';
import { AuroraHeroBanner, GlassSurface, NeonPillButton } from '../../components/ui';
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
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 space-y-8 zapp-enter">
      {/* Category Header */}
      <div className="space-y-4">
        <NeonPillButton
          variant="secondary"
          size="sm"
          onClick={onBack}
          leadingIcon={<ArrowLeft className="w-4 h-4" />}
        >
          Back to Gaming World
        </NeonPillButton>

        <AuroraHeroBanner bordered radius="3xl" padding="lg" className="shadow-xl">
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 text-white">
            <div className="flex items-start gap-4 min-w-0">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-lg border border-white/20"
                style={{
                  background: `linear-gradient(135deg, ${category.accentFrom}, ${category.accentTo})`,
                }}
              >
                <CategoryIcon iconKey={category.iconKey} className="w-7 h-7" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-cyan-200/85 tabular-nums">
                  Gaming World · {games.length} {games.length === 1 ? 'title' : 'titles'} ·{' '}
                  {playableCount} playable
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-display mt-1 zapp-title-glow">
                  {category.title}
                </h1>
                <p className="text-sm text-cyan-50/80 mt-1.5 max-w-2xl leading-relaxed">
                  {category.description}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <NeonPillButton
                variant="primary"
                size="md"
                onClick={() => onCreatePrivateRoom('lobby')}
                leadingIcon={<Lock className="w-4 h-4" />}
              >
                Create Private Room
              </NeonPillButton>
              <NeonPillButton
                variant="secondary"
                size="md"
                disabled={quickMatchBusy}
                loading={quickMatchBusy}
                onClick={() => onQuickMatch('lobby')}
                leadingIcon={<Shuffle className="w-4 h-4 text-cyan-300" />}
              >
                {quickMatchBusy ? 'Matching...' : 'Quick Match'}
              </NeonPillButton>
            </div>
          </div>
        </AuroraHeroBanner>
      </div>

      {/* Scalable Game Cards Grid */}
      <section aria-labelledby="category-games-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h2 id="category-games-heading" className="text-lg font-bold font-display tracking-tight">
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
              <GlassSurface
                key={game.id}
                as="article"
                variant="elevated"
                radius="3xl"
                padding="lg"
                className="flex flex-col justify-between gap-5 transition-all hover:-translate-y-0.5 hover:border-cyan-400/45"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-md"
                        style={{
                          background: `linear-gradient(135deg, ${category.accentFrom}, ${category.accentTo})`,
                        }}
                      >
                        <GameSlotIcon iconKey={game.iconKey} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold font-display truncate">{game.name}</h3>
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

                <div className="pt-4 border-t border-[var(--zapp-border)]/70 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-[var(--zapp-muted)]">
                    {playable ? (
                      <>
                        <Mic className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="font-medium text-emerald-400">Ready to Play</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        <span className="font-medium">Coming Soon</span>
                      </>
                    )}
                  </div>

                  {playable ? (
                    <NeonPillButton
                      variant="primary"
                      size="sm"
                      onClick={() => onPlayGame(game)}
                      leadingIcon={<Play className="w-3.5 h-3.5" />}
                    >
                      Play
                    </NeonPillButton>
                  ) : (
                    <NeonPillButton
                      variant="secondary"
                      size="sm"
                      disabled
                      aria-disabled="true"
                      leadingIcon={<Play className="w-3.5 h-3.5" />}
                    >
                      Play · Coming Soon
                    </NeonPillButton>
                  )}
                </div>
              </GlassSurface>
            );
          })}
        </div>
      </section>
    </div>
  );
};
