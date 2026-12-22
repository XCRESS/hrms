import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type TouchEvent } from 'react';
import { Crown, Gauge, Loader2, Pause, Play, RotateCcw, Rows3, Sparkles, Star, Trophy } from 'lucide-react';
import { useFestiveLeaderboard, useFinishFestiveGame, useStartFestiveGame } from '@/hooks/queries';
import {
  ROWS,
  SHAPES,
  createGame,
  dropIntervalMs,
  ghostY,
  step,
  type BlockPartyAction,
  type BlockPartyState,
  type Cell,
  type PieceType,
} from '@/lib/blockParty';
import { cn } from '@/lib/utils';
import { festiveButtonClass } from './decor';
import { GameLeaderboard, LeaderboardToggle, StatPill, gradientTextClass, overlayCardClass } from './gameChrome';

const GAME = 'block-party' as const;
const LEADERBOARD_LIMIT = 500;
const SWIPE_STEP_PX = 25;
const LEVEL_UP_MS = 1600;

const PIECE_COLORS: Record<PieceType, string> = {
  I: 'from-cyan-400 to-cyan-600',
  J: 'from-blue-500 to-blue-700',
  L: 'from-orange-400 to-orange-600',
  O: 'from-yellow-300 to-yellow-500',
  S: 'from-green-400 to-green-600',
  T: 'from-purple-400 to-purple-600',
  Z: 'from-red-400 to-red-600',
};

const KEY_ACTIONS: Record<string, BlockPartyAction> = {
  ArrowLeft: { type: 'move', dx: -1 },
  ArrowRight: { type: 'move', dx: 1 },
  ArrowDown: { type: 'down' },
  ArrowUp: { type: 'rotate' },
};

type Phase = 'idle' | 'loading' | 'playing' | 'done';
type DisplayCell = Cell | 'ghost';

const blockClass = (type: PieceType) =>
  cn('rounded-[2px] border border-black/10 bg-gradient-to-br shadow-[inset_0_2px_0_rgba(255,255,255,0.4)]', PIECE_COLORS[type]);

function displayGrid(game: BlockPartyState, showPiece: boolean): DisplayCell[][] {
  const cells: DisplayCell[][] = game.grid.map((row) => [...row]);
  if (!showPiece) return cells;
  const { piece } = game;
  const paint = (top: number, value: DisplayCell) =>
    piece.shape.forEach((row, y) =>
      row.forEach((filled, x) => {
        const cy = top + y;
        if (!filled || cy < 0 || cy >= ROWS) return;
        if (value === 'ghost' && cells[cy][piece.x + x]) return;
        cells[cy][piece.x + x] = value;
      })
    );
  paint(ghostY(game), 'ghost');
  paint(piece.y, piece.type);
  return cells;
}

function NextPiece({ type }: { type: PieceType | undefined }) {
  if (!type) return null;
  const shape = SHAPES[type].filter((row) => row.some(Boolean));
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-sm">
      <span className="text-festive-ink/70">Next</span>
      <span className="grid gap-px" style={{ gridTemplateColumns: `repeat(${shape[0].length}, 0.5rem)` }} aria-hidden="true">
        {shape.flatMap((row, y) =>
          row.map((filled, x) => <span key={`${y}-${x}`} className={cn('size-2', filled ? blockClass(type) : '')} />)
        )}
      </span>
    </div>
  );
}

export default function BlockParty({ instanceId }: { instanceId: string }) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [game, setGame] = useState<BlockPartyState>(createGame);
  const [paused, setPaused] = useState(false);
  const [levelUp, setLevelUp] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [startError, setStartError] = useState(false);
  // Input, gravity and touch all step from the latest state, not the last render's.
  const gameRef = useRef(game);
  const boardRef = useRef<HTMLDivElement>(null);
  const touchRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const { data: board, isPending: boardLoading } = useFestiveLeaderboard(instanceId, GAME, LEADERBOARD_LIMIT);
  const startGame = useStartFestiveGame();
  const finishGame = useFinishFestiveGame();

  const playing = phase === 'playing' && !paused;

  const apply = (action: BlockPartyAction) => {
    const prev = gameRef.current;
    const next = step(prev, action);
    if (next === prev) return;
    gameRef.current = next;
    setGame(next);
    if (next.level > prev.level) setLevelUp(true);
    if (next.over) {
      setPhase('done');
      if (token && next.clears.length > 0) {
        finishGame.mutate({ instanceId, game: GAME, token, result: { clears: next.clears } });
      }
    }
  };

  const onGravity = useEffectEvent(() => apply({ type: 'down' }));

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => onGravity(), dropIntervalMs(game.level));
    return () => clearInterval(timer);
  }, [playing, game.level]);

  useEffect(() => {
    if (!levelUp) return;
    const timer = setTimeout(() => setLevelUp(false), LEVEL_UP_MS);
    return () => clearTimeout(timer);
  }, [levelUp, game.level]);

  const start = async () => {
    setPhase('loading');
    setStartError(false);
    try {
      const { token: gameToken } = await startGame.mutateAsync({ instanceId, game: GAME });
      finishGame.reset();
      const fresh = createGame();
      gameRef.current = fresh;
      setGame(fresh);
      setToken(gameToken);
      setPaused(false);
      setLevelUp(false);
      setPhase('playing');
      boardRef.current?.focus();
    } catch {
      setStartError(true);
      setPhase('idle');
    }
  };

  const resume = () => {
    setPaused(false);
    boardRef.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (phase !== 'playing') return;
    if (e.key === 'p' || e.key === 'P') {
      if (paused) resume();
      else setPaused(true);
      return;
    }
    const action = KEY_ACTIONS[e.key];
    if (!action || paused) return;
    e.preventDefault();
    apply(action);
  };

  const onTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY, moved: false };
  };

  const onTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const touch = touchRef.current;
    if (!touch || !playing) return;
    const t = e.touches[0];
    const dx = t.clientX - touch.x;
    if (Math.abs(dx) >= SWIPE_STEP_PX) {
      apply({ type: 'move', dx: dx > 0 ? 1 : -1 });
      touch.x += Math.sign(dx) * SWIPE_STEP_PX;
      touch.moved = true;
    }
    if (t.clientY - touch.y >= SWIPE_STEP_PX) {
      apply({ type: 'down' });
      touch.y += SWIPE_STEP_PX;
      touch.moved = true;
    }
  };

  const onTouchEnd = () => {
    if (touchRef.current && !touchRef.current.moved && playing) apply({ type: 'rotate' });
    touchRef.current = null;
  };

  const result = finishGame.data;
  const cells = displayGrid(game, phase === 'playing');

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 md:flex-row">
      <section
        className="flex min-h-0 flex-1 flex-col gap-3"
        onBlur={(e) => {
          // Leaving the game (other tab, outside click, another window) pauses it.
          if (phase === 'playing' && !e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(true);
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <StatPill icon={<Star className="size-3.5" />} label="Score" value={game.score} />
          <StatPill icon={<Rows3 className="size-3.5" />} label="Lines" value={game.lines} />
          <StatPill icon={<Gauge className="size-3.5" />} label="Level" value={game.level} />
          <StatPill icon={<Crown className="size-3.5" />} label="Best" value={board?.me?.score ?? '—'} />
          {phase === 'playing' && <NextPiece type={game.queue[0]} />}
          {phase === 'playing' && (
            <button
              type="button"
              aria-label={paused ? 'Resume' : 'Pause'}
              onClick={paused ? resume : () => setPaused(true)}
              className="ml-auto rounded-full border border-white/10 bg-white/[0.04] p-1.5 text-festive-ink/70 hover:text-festive-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-festive-accent"
            >
              {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
            </button>
          )}
        </div>

        <div className="relative min-h-0 flex-1 [container-type:size]">
          <div
            ref={boardRef}
            tabIndex={0}
            role="application"
            aria-label="Block Party board. Left and right arrows move, up rotates, down drops, P pauses."
            onKeyDown={onKeyDown}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            className="mx-auto grid aspect-[1/2] h-[min(100cqh,200cqw)] touch-none select-none grid-cols-10 grid-rows-20 gap-px overflow-hidden rounded-xl border border-white/10 bg-festive-shade/70 p-1 outline-none"
          >
            {cells.flatMap((row, y) =>
              row.map((cell, x) => (
                <div
                  key={`${y}-${x}`}
                  className={
                    cell === 'ghost'
                      ? 'rounded-[2px] border-[1.5px] border-dashed border-white/25'
                      : cell
                        ? blockClass(cell)
                        : 'rounded-[2px] border border-white/[0.04]'
                  }
                />
              ))
            )}
          </div>

          {levelUp && phase === 'playing' && (
            <div className="pointer-events-none absolute inset-x-0 top-1/3 flex justify-center">
              <p
                key={game.level}
                className="animate-bounce rounded-full bg-festive-gold px-5 py-1.5 text-lg font-black text-festive-button-ink shadow-[0_0_20px_color-mix(in_srgb,var(--festive-gold)_60%,transparent)] motion-reduce:animate-none"
              >
                Level {game.level}!
              </p>
            </div>
          )}

          {(phase !== 'playing' || paused) && (
            <div className="absolute inset-0 flex items-center justify-center bg-festive-shade/40 p-4 backdrop-blur-[2px]">
              <div className={overlayCardClass}>
                {phase === 'loading' && (
                  <p className="flex items-center justify-center gap-2 text-sm">
                    <Loader2 className="size-4 animate-spin text-festive-accent" aria-hidden="true" /> Wrapping the blocks…
                  </p>
                )}

                {phase === 'playing' && paused && (
                  <>
                    <p className="text-xl font-black tracking-tight">
                      <span className={gradientTextClass}>Paused</span>
                    </p>
                    <button type="button" className={cn(festiveButtonClass, 'mt-5 w-full')} onClick={resume}>
                      <Play className="size-4" aria-hidden="true" /> Resume
                    </button>
                  </>
                )}

                {phase === 'idle' && (
                  <>
                    <p className="text-xl font-black tracking-tight">
                      <span className={gradientTextClass}>Block Party</span>
                    </p>
                    <p className="mt-1 text-sm text-festive-ink/75">Clear lines to score. Every 3 lines speeds things up.</p>
                    <p className="mt-4 text-sm text-festive-ink/75 pointer-coarse:hidden">
                      ← → move · ↑ rotate · ↓ drop · P pause
                    </p>
                    <p className="mt-4 hidden text-sm text-festive-ink/75 pointer-coarse:block">
                      Swipe to move · Tap to rotate · Drag down to drop
                    </p>
                    {startError && (
                      <p className="mt-3 text-sm text-festive-danger">Couldn't start the game. Check your connection and try again.</p>
                    )}
                    <button type="button" className={cn(festiveButtonClass, 'mt-5 w-full')} onClick={start}>
                      <Play className="size-4" aria-hidden="true" /> {startError ? 'Try again' : 'Start'}
                    </button>
                  </>
                )}

                {phase === 'done' && (
                  <>
                    <div className="relative mx-auto mb-3 size-14">
                      <div className="absolute inset-0 animate-pulse rounded-full bg-festive-gold opacity-40 blur-lg motion-reduce:animate-none" />
                      <Trophy className="relative z-10 size-14 text-festive-gold" aria-hidden="true" />
                    </div>
                    <p className="text-sm text-festive-ink/75">
                      {game.lines} lines · level {game.level}
                    </p>
                    <p className="mt-1 text-5xl font-black tabular-nums">
                      <span className={gradientTextClass}>{result?.score ?? game.score}</span>
                    </p>
                    {result &&
                      (result.isPersonalBest ? (
                        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-festive-gold/40 bg-festive-gold/10 px-3 py-1 text-sm font-semibold text-festive-gold">
                          <Sparkles className="size-3.5" aria-hidden="true" /> New personal best · Rank #{result.rank}
                        </p>
                      ) : (
                        <p className="mt-2 text-sm text-festive-ink/75">
                          Best {result.bestScore} · Rank #{result.rank}
                        </p>
                      ))}
                    {token === null && <p className="mt-2 text-sm text-festive-ink/75">Scores are saved for employee accounts.</p>}
                    {token !== null && game.clears.length === 0 && (
                      <p className="mt-2 text-sm text-festive-ink/75">Clear a line to get on the leaderboard.</p>
                    )}
                    {finishGame.isPending && <p className="mt-2 text-sm text-festive-ink/75">Saving your score…</p>}
                    {finishGame.isError && <p className="mt-2 text-sm text-festive-danger">Couldn't save this score.</p>}
                    <button type="button" className={cn(festiveButtonClass, 'mt-5 w-full')} onClick={start}>
                      <RotateCcw className="size-4" aria-hidden="true" /> Play again
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <p className="sr-only" aria-live="polite">
          {phase === 'done' ? `Game over. Score ${game.score}.` : levelUp ? `Level ${game.level}.` : ''}
        </p>

        <LeaderboardToggle open={showLeaderboard} onToggle={() => setShowLeaderboard((v) => !v)} />
      </section>

      <GameLeaderboard board={board} loading={boardLoading} open={showLeaderboard} />
    </div>
  );
}
