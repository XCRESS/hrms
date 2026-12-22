import { useId } from 'react';
import { cn } from '@/lib/utils';

const MARIGOLD = '#F97316';
const MARIGOLD_LIGHT = '#FBBF24';
const LEAF = '#4D7C0F';

const BULBS = ['#EF4444', '#FACC15', '#22C55E', '#60A5FA'];
const PINE = '#15803D';
const PINE_DARK = '#166534';

export const festiveButtonClass =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-festive-button-from to-festive-button-to px-5 py-2.5 text-sm font-bold text-festive-button-ink shadow-[0_0_18px_color-mix(in_srgb,var(--festive-button-from)_35%,transparent)] transition-shadow hover:shadow-[0_0_26px_color-mix(in_srgb,var(--festive-button-from)_55%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-festive-accent focus-visible:ring-offset-2 focus-visible:ring-offset-festive-raised disabled:opacity-60';

/** calm: one faint glow, for surfaces where the content rather than the decoration needs attention. */
export function FestiveBackdrop({ calm = false }: { calm?: boolean }) {
  if (calm) {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-festive-surface">
        <div className="absolute -left-24 -top-28 size-72 rounded-full bg-festive-primary/[0.07] blur-[90px]" />
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_var(--tw-gradient-stops))] from-festive-dusk via-festive-raised to-festive-shade" />
      <div className="absolute -left-20 -top-24 size-64 rounded-full bg-festive-primary/25 blur-[80px]" />
      <div className="absolute -bottom-24 -right-20 size-64 rounded-full bg-festive-deep/25 blur-[80px]" />
      <div className="absolute left-1/2 top-1/2 h-32 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-festive-gold/10 blur-[70px]" />
    </div>
  );
}

export function MarigoldToran({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg aria-hidden="true" className={cn('pointer-events-none absolute inset-x-0 top-0 z-[2] h-6 w-full', className)}>
      <defs>
        <pattern id={id} width="64" height="24" patternUnits="userSpaceOnUse">
          {Array.from({ length: 8 }, (_, i) => (
            <circle key={i} cx={i * 8 + 4} cy="4" r="3.6" fill={i % 2 ? MARIGOLD_LIGHT : MARIGOLD} />
          ))}
          <circle cx="36" cy="10.5" r="3" fill={MARIGOLD_LIGHT} />
          <circle cx="36" cy="16" r="2.6" fill={MARIGOLD} />
          <path d="M36 18.5c2.2 1.4 2.2 4 0 5.5-2.2-1.5-2.2-4.1 0-5.5Z" fill={LEAF} />
        </pattern>
      </defs>
      <rect width="100%" height="24" fill={`url(#${id})`} />
    </svg>
  );
}

export function ChristmasLights({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg aria-hidden="true" className={cn('pointer-events-none absolute inset-x-0 top-0 z-[2] h-6 w-full', className)}>
      <defs>
        <pattern id={id} width="56" height="24" patternUnits="userSpaceOnUse">
          <path d="M0 2Q14 10 28 2Q42 10 56 2" fill="none" stroke="#1F3B2A" strokeWidth="1.5" />
          {[7, 21, 35, 49].map((x, i) => (
            <g key={x}>
              <ellipse cx={x} cy="11.5" rx="5" ry="6" fill={BULBS[i]} opacity="0.25" />
              <rect x={x - 1.5} y="4.5" width="3" height="2.5" rx="0.5" fill="#3F3F46" />
              <ellipse cx={x} cy="11" rx="2.8" ry="4" fill={BULBS[i]} />
              <ellipse cx={x - 0.9} cy="9.6" rx="0.8" ry="1.3" fill="#FFFFFF" opacity="0.55" />
            </g>
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="24" fill={`url(#${id})`} />
    </svg>
  );
}

export function GlowingDiya({ className = 'size-11' }: { className?: string }) {
  return (
    <div className={cn('relative shrink-0', className)}>
      <div className="absolute inset-0 animate-pulse rounded-full bg-[#F97316] opacity-40 blur-lg motion-reduce:animate-none" />
      <svg viewBox="0 0 32 40" className="relative z-10 size-full" aria-hidden="true">
        <g
          className="animate-[diya-flicker_1.8s_ease-in-out_infinite] motion-reduce:animate-none"
          style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}
        >
          <path d="M16 3C19.5 9.5 21.5 13 21.5 17.2a5.5 5.5 0 0 1-11 0C10.5 13 12.5 9.5 16 3Z" fill={MARIGOLD} />
          <path d="M16 9.5c1.5 3.2 2.5 5.2 2.5 7.6a2.5 2.5 0 0 1-5 0c0-2.4 1-4.4 2.5-7.6Z" fill="#FFE7A3" />
        </g>
        <path d="M3 24.5Q16 22 29 24.5 27 36.5 16 36.5T3 24.5Z" fill="#9A3412" />
        <ellipse cx="16" cy="24.5" rx="13" ry="2.4" fill="#5C1A08" />
        <circle cx="10" cy="30" r="1.1" fill={MARIGOLD_LIGHT} />
        <circle cx="16" cy="31.5" r="1.1" fill={MARIGOLD_LIGHT} />
        <circle cx="22" cy="30" r="1.1" fill={MARIGOLD_LIGHT} />
      </svg>
    </div>
  );
}

export function GlowingTree({ className = 'size-11' }: { className?: string }) {
  return (
    <div className={cn('relative shrink-0', className)}>
      <div className="absolute inset-0 animate-pulse rounded-full bg-[#FACC15] opacity-30 blur-lg motion-reduce:animate-none" />
      <svg viewBox="0 0 32 40" className="relative z-10 size-full" aria-hidden="true">
        <rect x="14" y="33" width="4" height="4.5" rx="0.6" fill="#78350F" />
        <path d="M16 19 29 33H3Z" fill={PINE_DARK} />
        <path d="M16 13 26 25H6Z" fill={PINE} />
        <path d="M16 8 23 17H9Z" fill={PINE_DARK} />
        <circle cx="13" cy="15.5" r="1" fill={BULBS[0]} />
        <circle cx="19.5" cy="22" r="1.1" fill={BULBS[1]} />
        <circle cx="11" cy="23" r="1.1" fill={BULBS[3]} />
        <circle cx="16" cy="26.5" r="1" fill={BULBS[0]} />
        <circle cx="21.5" cy="30" r="1.2" fill={BULBS[0]} />
        <circle cx="11.5" cy="30.5" r="1.2" fill={BULBS[1]} />
        <polygon
          points="16,1 17,3.62 19.8,3.76 17.62,5.53 18.35,8.24 16,6.7 13.65,8.24 14.38,5.53 12.2,3.76 15,3.62"
          fill="#FDE047"
          className="animate-[star-twinkle_2.4s_ease-in-out_infinite] motion-reduce:animate-none"
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        />
      </svg>
    </div>
  );
}
