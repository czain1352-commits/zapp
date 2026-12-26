import React from 'react';
import {
  Blocks,
  Brain,
  Calculator,
  Clock,
  Cog,
  Crown,
  Eye,
  Fingerprint,
  FlaskConical,
  Globe,
  Grid2x2,
  Layers,
  Route,
  Search,
  Shapes,
  ShieldAlert,
  Type,
  Users,
  Video,
} from 'lucide-react';
import { getBrainGameCategory } from './GameRegistry';
import type { BrainGameDefinition, BrainGameIconKey } from './GameTypes';

export const BrainGameIcon: React.FC<{ iconKey: BrainGameIconKey; className?: string }> = ({
  iconKey,
  className = 'w-5 h-5',
}) => {
  switch (iconKey) {
    case 'blocks':
      return <Blocks className={className} />;
    case 'brain':
      return <Brain className={className} />;
    case 'type':
      return <Type className={className} />;
    case 'calculator':
      return <Calculator className={className} />;
    case 'search':
      return <Search className={className} />;
    case 'grid':
      return <Grid2x2 className={className} />;
    case 'shapes':
      return <Shapes className={className} />;
    case 'fingerprint':
      return <Fingerprint className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'flask':
      return <FlaskConical className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'route':
      return <Route className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'cog':
      return <Cog className={className} />;
    case 'eye':
      return <Eye className={className} />;
    case 'shield_alert':
      return <ShieldAlert className={className} />;
  }
};

export interface GameCardProps {
  game: BrainGameDefinition;
  onSelect: (game: BrainGameDefinition) => void;
}

export const GameCard: React.FC<GameCardProps> = ({ game, onSelect }) => {
  const category = getBrainGameCategory(game.categoryId);
  const modeSummary = game.supportedModes.map((m) => (m === 'ffa' ? '2–4P' : m.toUpperCase())).join(' · ');

  return (
    <button
      type="button"
      onClick={() => onSelect(game)}
      className={`zapp-glass group w-full min-h-[146px] text-left p-4 rounded-2xl border transition-all motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zapp-accent)] flex flex-col justify-between gap-3 ${
        game.implemented
          ? 'border-[var(--zapp-accent)]/55 shadow-[0_0_20px_rgba(34,211,238,0.14)] hover:border-[var(--zapp-accent)]'
          : 'border-[var(--zapp-border)] hover:border-[var(--zapp-accent)]/40'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm"
          style={{
            background: `linear-gradient(135deg, ${category.accentFrom}, ${category.accentTo})`,
          }}
        >
          <BrainGameIcon iconKey={game.iconKey} className="w-5 h-5" />
        </div>

        <div className="flex items-center gap-1.5 text-[11px] font-medium shrink-0 pt-0.5">
          <span className="font-mono text-[var(--zapp-text-muted)] tabular-nums">
            #{String(game.order).padStart(2, '0')}
          </span>
          <span aria-hidden="true" className="text-[var(--zapp-text-muted)]/60">·</span>
          <span
            className={
              game.implemented
                ? 'font-semibold text-emerald-400'
                : 'text-[var(--zapp-text-muted)]'
            }
          >
            {game.implemented ? 'Playable' : 'Planned'}
          </span>
        </div>
      </div>

      <div className="space-y-1">
        <h4 className="font-semibold text-sm leading-snug text-[var(--zapp-text)] group-hover:text-[var(--zapp-accent)] transition-colors">
          {game.title}
        </h4>
        <p className="text-xs text-[var(--zapp-muted)] leading-relaxed line-clamp-2">
          {game.shortDescription}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--zapp-border)]/60 text-[11px] text-[var(--zapp-muted)]">
        <span className="inline-flex items-center gap-1 font-medium text-[var(--zapp-text)]/80">
          <Users className="w-3.5 h-3.5 shrink-0" />
          {modeSummary}
        </span>
        <span className="inline-flex items-center gap-2 shrink-0 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {game.estimatedMinutes}m
          </span>
          {game.supportsVoiceVideo && (
            <Video className="w-3.5 h-3.5 text-[var(--zapp-accent)]" aria-label="Supports voice and video" />
          )}
        </span>
      </div>
    </button>
  );
};
