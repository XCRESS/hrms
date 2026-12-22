import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Crown, Loader2, Play, Repeat2, RotateCcw, Sparkles, Timer, Trophy } from 'lucide-react';
import { useFestiveLeaderboard, useFinishFestiveGame, useStartFestiveGame } from '@/hooks/queries';
import {
  MISMATCH_DELAY_MS,
  MITHAI_IDS,
  MITHAI_LABELS,
  cardSrcSet,
  createDeck,
  describeFlip,
  isComplete,
  matchReducer,
  type MatchState,
  type MithaiId,
} from '@/lib/mithaiMatch';
import { cn } from '@/lib/utils';
import { festiveButtonClass } from './decor';
import { GameLeaderboard, LeaderboardToggle, StatPill, gradientTextClass, overlayCardClass } from './gameChrome';

const GAME = 'mithai-match' as const;
const LEADERBOARD_LIMIT = 500;
const CARD_SIZES = '(min-width: 768px) 140px, 22vw';
const ARROW_STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 };
const ZERO_WIDTH = '​';

type Phase = 'idle' | 'loading' | 'playing' | 'done';

function preloadCards(): Promise<void> {
  const ids: (MithaiId | 'card-back')[] = [...MITHAI_IDS, 'card-back'];
  return Promise.all(
    ids.map((id) => {
      const img = new Image();
      img.sizes = CARD_SIZES;
      img.srcset = cardSrcSet(id);
      // A broken image shouldn't block play; the card just renders empty.
      return img.decode().catch(() => undefined);
    })
  ).then(() => undefined);
}

const formatTime = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function CardImage({ id, className }: { id: MithaiId | 'card-back'; className?: string }) {
  return (
    <img
      src={`/games/mithai-match/${id}-256.webp`}
      srcSet={cardSrcSet(id)}
      sizes={CARD_SIZES}
      alt=""
      draggable={false}
      className={cn('absolute inset-0 size-full rounded-[11%] object-cover [backface-visibility:hidden]', className)}
    />
  );
}

export default function MithaiMatch({ instanceId }: { instanceId: string }) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [game, setGame] = useState<MatchState>(() => createDeck());
  const [token, setToken] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [announcement, setAnnouncement] = useState('');
  const [focusIndex, setFocusIndex] = useState(0);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [startError, setStartError] = useState(false);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const { data: board, isPending: boardLoading } = useFestiveLeaderboard(instanceId, GAME, LEADERBOARD_LIMIT);
  const startGame = useStartFestiveGame();
  const finishGame = useFinishFestiveGame();

  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = setInterval(() => setElapsed(performance.now() - startedAt), 500);
    return () => clearInterval(timer);
  }, [phase, startedAt]);

  useEffect(() => {
    if (!game.locked) return;
    const timer = setTimeout(() => setGame((g) => matchReducer(g, { type: 'resolve' })), MISMATCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [game.locked]);

  const start = async () => {
    setPhase('loading');
    setStartError(false);
    try {
      // Images first: the server clock starts on the start call, so a slow network mustn't cost time.
      await preloadCards();
      const { token: gameToken } = await startGame.mutateAsync({ instanceId, game: GAME });
      finishGame.reset();
      setToken(gameToken);
      setGame(createDeck());
      setStartedAt(performance.now());
      setElapsed(0);
      setFocusIndex(0);
      setAnnouncement('');
      setPhase('playing');
    } catch {
      setStartError(true);
      setPhase('idle');
    }
  };

  const flip = (id: number, at: number) => {
    const next = matchReducer(game, { type: 'flip', id });
    if (next === game) return;
    setGame(next);

    const text = describeFlip(game, next, id) ?? '';
    // Alternate a zero-width suffix so identical consecutive messages still change the live region.
    setAnnouncement((prev) => (prev.endsWith(ZERO_WIDTH) ? text : `${text}${ZERO_WIDTH}`));
    if (next.moves > game.moves && !next.locked) navigator.vibrate?.(30);

    if (isComplete(next)) {
      setElapsed(at - startedAt);
      setPhase('done');
      if (token) finishGame.mutate({ instanceId, game: GAME, token, result: { moves: next.moves } });
    }
  };

  const onCardKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = ARROW_STEP[e.key];
    if (step === undefined) return;
    const target = index + step;
    if (target < 0 || target >= game.cards.length) return;
    e.preventDefault();
    setFocusIndex(target);
    cardRefs.current[target]?.focus();
  };

  const result = finishGame.data;

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 md:flex-row">
      <section className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatPill icon={<Repeat2 className="size-3.5" />} label="Moves" value={game.moves} />
          <StatPill icon={<Timer className="size-3.5" />} label="Time" value={formatTime(elapsed)} />
          <StatPill icon={<Crown className="size-3.5" />} label="Best" value={board?.me?.score ?? '—'} />
        </div>

        <div className="relative min-h-0 flex-1 [container-type:size]">
          <div className="mx-auto grid aspect-square w-[min(100cqw,100cqh)] grid-cols-4 gap-2 sm:gap-3">
            {game.cards.map((card, i) => {
              const faceUp = card.state !== 'down';
              const matched = card.state === 'matched';
              const label =
                card.state === 'down'
                  ? `Card ${i + 1}, face down`
                  : `${MITHAI_LABELS[card.mithai]}, ${matched ? 'matched' : 'face up'}`;
              return (
                <button
                  key={card.id}
                  ref={(el) => {
                    cardRefs.current[i] = el;
                  }}
                  type="button"
                  tabIndex={i === focusIndex ? 0 : -1}
                  aria-label={label}
                  disabled={phase !== 'playing'}
                  onClick={(e) => {
                    setFocusIndex(i);
                    flip(card.id, e.timeStamp);
                  }}
                  onKeyDown={(e) => onCardKeyDown(e, i)}
                  className={cn(
                    'relative aspect-square touch-manipulation select-none rounded-[11%] transition-[box-shadow,transform] duration-300 [-webkit-tap-highlight-color:transparent] [perspective:600px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-festive-accent focus-visible:ring-offset-2 focus-visible:ring-offset-festive-raised disabled:cursor-default',
                    phase === 'playing' && card.state === 'down' && 'hover:-translate-y-0.5 motion-reduce:hover:translate-y-0',
                    matched && 'shadow-[0_0_0_2px_color-mix(in_srgb,var(--festive-gold)_55%,transparent)]'
                  )}
                >
                  <span
                    className={cn(
                      'absolute inset-0 transition-transform duration-300 [transform-style:preserve-3d] motion-reduce:transition-none motion-reduce:![transform:none]',
                      faceUp && '[transform:rotateY(180deg)]'
                    )}
                  >
                    <CardImage id="card-back" className={cn('motion-reduce:transition-opacity', faceUp && 'motion-reduce:opacity-0')} />
                    <CardImage
                      id={card.mithai}
                      className={cn(
                        '[transform:rotateY(180deg)] motion-reduce:[transform:none] motion-reduce:transition-opacity',
                        !faceUp && 'motion-reduce:opacity-0'
                      )}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          {phase !== 'playing' && (
            <div className="absolute inset-0 flex items-center justify-center bg-festive-shade/40 p-4 backdrop-blur-[2px]">
              <div className={overlayCardClass}>
                {phase === 'loading' && (
                  <p className="flex items-center justify-center gap-2 text-sm">
                    <Loader2 className="size-4 animate-spin text-festive-accent" aria-hidden="true" /> Getting the sweets ready…
                  </p>
                )}

                {phase === 'idle' && (
                  <>
                    <p className="text-xl font-black tracking-tight">
                      <span className={gradientTextClass}>
                        Match all 8 sweets
                      </span>
                    </p>
                    <p className="mt-1 text-sm text-festive-ink/75">Fewer moves and less time score higher.</p>
                    <div className="mt-4 grid grid-cols-8 gap-1" aria-hidden="true">
                      {MITHAI_IDS.map((id) => (
                        <img
                          key={id}
                          src={`/games/mithai-match/${id}-256.webp`}
                          alt=""
                          className="aspect-square w-full rounded-[11%] object-cover"
                        />
                      ))}
                    </div>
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
                      All matched in {game.moves} moves, {formatTime(elapsed)}
                    </p>
                    {result && (
                      <>
                        <p className="mt-1 text-5xl font-black tabular-nums">
                          <span className={gradientTextClass}>
                            {result.score}
                          </span>
                        </p>
                        {result.isPersonalBest ? (
                          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-festive-gold/40 bg-festive-gold/10 px-3 py-1 text-sm font-semibold text-festive-gold">
                            <Sparkles className="size-3.5" aria-hidden="true" /> New personal best · Rank #{result.rank}
                          </p>
                        ) : (
                          <p className="mt-2 text-sm text-festive-ink/75">
                            Best {result.bestScore} · Rank #{result.rank}
                          </p>
                        )}
                      </>
                    )}
                    {token === null && <p className="mt-2 text-sm text-festive-ink/75">Scores are saved for employee accounts.</p>}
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
          {announcement}
        </p>

        <LeaderboardToggle open={showLeaderboard} onToggle={() => setShowLeaderboard((v) => !v)} />
      </section>

      <GameLeaderboard board={board} loading={boardLoading} open={showLeaderboard} />
    </div>
  );
}
