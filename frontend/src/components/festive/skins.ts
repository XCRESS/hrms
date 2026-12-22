import type { ComponentType } from 'react';
import { Flame, Snowflake, type LucideIcon } from 'lucide-react';
import type { FestivalKey } from '@/lib/festivals';
import { ChristmasLights, GlowingDiya, GlowingTree, MarigoldToran } from './decor';
import type { SkyKind } from './sky';

export interface FestiveSkin {
  sky: SkyKind;
  Garland: ComponentType<{ className?: string }>;
  Emblem: ComponentType<{ className?: string }>;
  BadgeIcon: LucideIcon;
}

export const FESTIVE_SKINS: Record<FestivalKey, FestiveSkin> = {
  diwali: { sky: 'embers', Garland: MarigoldToran, Emblem: GlowingDiya, BadgeIcon: Flame },
  christmas: { sky: 'snow', Garland: ChristmasLights, Emblem: GlowingTree, BadgeIcon: Snowflake },
};
