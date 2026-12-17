import React from 'react';
import {
  Blocks,
  Car,
  Compass,
  Crown,
  Flag,
  Flame,
  Gauge,
  Grid3X3,
  Link2,
  Map,
  Mountain,
  Puzzle,
  Shield,
  Target,
  Zap,
} from 'lucide-react';
import { GamingCategoryDefinition, GamingGameDefinition } from './gameRegistry';

export const CategoryIcon: React.FC<{
  iconKey: GamingCategoryDefinition['iconKey'];
  className?: string;
}> = ({ iconKey, className = 'w-6 h-6' }) => {
  switch (iconKey) {
    case 'puzzle':
      return <Puzzle className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'gauge':
      return <Gauge className={className} />;
    case 'chess':
      return <Crown className={className} />;
    case 'flame':
      return <Flame className={className} />;
    default:
      return <Puzzle className={className} />;
  }
};

export const GameSlotIcon: React.FC<{
  iconKey: GamingGameDefinition['iconKey'];
  className?: string;
}> = ({ iconKey, className = 'w-5 h-5' }) => {
  switch (iconKey) {
    case 'grid':
      return <Grid3X3 className={className} />;
    case 'blocks':
      return <Blocks className={className} />;
    case 'link':
      return <Link2 className={className} />;
    case 'map':
      return <Map className={className} />;
    case 'mountain':
      return <Mountain className={className} />;
    case 'car':
      return <Car className={className} />;
    case 'flag':
      return <Flag className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'bolt':
      return <Zap className={className} />;
    case 'target':
      return <Target className={className} />;
    default:
      return <Grid3X3 className={className} />;
  }
};
