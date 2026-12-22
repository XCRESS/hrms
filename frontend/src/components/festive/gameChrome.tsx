import type { ReactNode } from 'react';
import { Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EmployeeAvatar } from '@/components/hr/employeeDirectory/components/EmployeeAvatar';
import type { FestiveLeaderboard } from '@/types';

const MEDAL = [
  { text: 'text-[#FCD34D]', ring: 'ring-2 ring-[#FCD34D]' },
  { text: 'text-[#E5E7EB]', ring: 'ring-2 ring-[#E5E7EB]' },
  { text: 'text-[#D97706]', ring: 'ring-2 ring-[#D97706]' },
];

export const overlayCardClass =
  'w-full max-w-sm rounded-2xl border border-white/10 bg-festive-surface/90 p-6 text-center text-festive-ink shadow-2xl backdrop-blur-md';

export const gradientTextClass =
  'bg-gradient-to-r from-festive-highlight via-festive-accent to-festive-pop bg-clip-text text-transparent';

export function StatPill({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-sm">
      <span className="text-festive-ink/50" aria-hidden="true">
        {icon}
      </span>
      <span className="text-festive-ink/70">{label}</span>
      <strong className="tabular-nums text-festive-ink">{value}</strong>
    </div>
  );
}

/** Mobile-only: the leaderboard sits beside the board on md+ and is toggled below it on phones. */
export function LeaderboardToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 py-2 text-sm font-semibold text-festive-ink md:hidden"
    >
      <Trophy className="size-4 text-festive-gold" aria-hidden="true" /> {open ? 'Hide leaderboard' : 'Leaderboard'}
    </button>
  );
}

interface GameLeaderboardProps {
  board: FestiveLeaderboard | undefined;
  loading: boolean;
  open: boolean;
}

export function GameLeaderboard({ board, loading, open }: GameLeaderboardProps) {
  const leaderboard = board?.leaderboard ?? [];
  const meInList = board?.me ? leaderboard.some((row) => row.rank === board.me?.rank) : false;

  return (
    <aside
      className={cn(
        'min-h-0 shrink-0 flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4 max-md:max-h-96 md:flex md:w-72',
        open ? 'flex' : 'hidden'
      )}
    >
      <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-festive-ink">
        <Trophy className="size-4 text-festive-gold" aria-hidden="true" /> Leaderboard
      </h3>
      {loading ? (
        <p className="text-sm text-festive-ink/70">Loading…</p>
      ) : leaderboard.length === 0 ? (
        <p className="text-sm text-festive-ink/70">No scores yet. Finish a game to take the top spot.</p>
      ) : (
        <ol className="-mr-2 min-h-0 flex-1 space-y-2 overflow-y-auto pr-2 text-sm">
          {leaderboard.map((row) => {
            const isMe = board?.me?.rank === row.rank;
            const medal = MEDAL[row.rank - 1];
            return (
              <li
                key={row.rank}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5',
                  isMe ? 'border border-white/15 bg-white/[0.07]' : 'bg-white/[0.03]'
                )}
              >
                <span className={cn('w-4 shrink-0 text-center text-xs font-bold', medal?.text ?? 'text-festive-ink/50')}>
                  {row.rank}
                </span>
                <EmployeeAvatar
                  name={row.name}
                  src={row.avatar ?? undefined}
                  className={cn('size-10 ring-offset-2 ring-offset-festive-surface', medal?.ring)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-festive-ink" title={row.name}>
                    {row.name}
                  </span>
                  {isMe && <span className="block text-xs text-festive-ink/55">You</span>}
                </span>
                <span className="shrink-0 font-bold tabular-nums text-festive-ink">{row.score}</span>
              </li>
            );
          })}
        </ol>
      )}
      {board?.me && !meInList && (
        <p className="mt-3 rounded-xl border border-white/15 bg-white/[0.07] px-3 py-2 text-sm text-festive-ink">
          You: #{board.me.rank} · {board.me.score}
        </p>
      )}
    </aside>
  );
}
