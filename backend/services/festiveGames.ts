import { z } from 'zod';
import { ValidationError } from '../utils/errors.js';

interface FestiveGame<R> {
  resultSchema: z.ZodType<R>;
  /** Finishes faster than this are rejected as implausible. */
  minDurationMs: number;
  /** Game-token lifetime; a finish after this is rejected. */
  maxDurationMs: number;
  /** Rejects results the server-measured duration can't account for. */
  isPlausible?(result: R, elapsedMs: number): boolean;
  /** Scores are always computed here from the result and the server-measured duration, never trusted from the client. */
  score(result: R, elapsedMs: number): number;
}

export interface FestiveGameRules {
  maxDurationMs: number;
  /** stats is the parsed result. Throws ValidationError for a malformed or implausible one. */
  evaluate(result: unknown, elapsedMs: number): { score: number; stats: unknown };
}

const defineGame = <R>(game: FestiveGame<R>): FestiveGameRules => ({
  maxDurationMs: game.maxDurationMs,
  evaluate: (result, elapsedMs) => {
    const parsed = game.resultSchema.safeParse(result);
    if (!parsed.success) throw new ValidationError('Invalid game result');
    if (elapsedMs < game.minDurationMs || game.isPlausible?.(parsed.data, elapsedMs) === false) {
      throw new ValidationError('Finished too fast');
    }
    return { score: game.score(parsed.data, elapsedMs), stats: parsed.data };
  },
});

const MITHAI_PAIRS = 8;

const mithaiMatch: FestiveGame<{ moves: number }> = {
  resultSchema: z.object({ moves: z.number().int().min(MITHAI_PAIRS).max(500) }),
  minDurationMs: 8000,
  maxDurationMs: 30 * 60_000,
  score: ({ moves }, elapsedMs) =>
    Math.max(100, 1000 - 15 * (moves - MITHAI_PAIRS) - 2 * Math.floor(elapsedMs / 1000)),
};

// Mirrors frontend lib/blockParty.ts.
const BLOCK_PARTY_POINTS = { 1: 100, 2: 300, 3: 500, 4: 800 } as const;
const BLOCK_PARTY_LINES_PER_LEVEL = 3;
const BLOCK_PARTY_MAX_LEVEL = 10;
// Twice as fast as the quickest soft-drop play manages.
const BLOCK_PARTY_MIN_MS_PER_LINE = 400;

const blockPartyLevel = (lines: number) =>
  Math.min(BLOCK_PARTY_MAX_LEVEL, Math.floor(lines / BLOCK_PARTY_LINES_PER_LEVEL) + 1);

const blockParty: FestiveGame<{ clears: (1 | 2 | 3 | 4)[] }> = {
  /** clears: lines removed by each clearing lock, in order. Level and score are replayed from them. */
  resultSchema: z.object({ clears: z.array(z.literal([1, 2, 3, 4])).min(1).max(2500) }),
  minDurationMs: 2000,
  maxDurationMs: 2 * 60 * 60_000,
  isPlausible: ({ clears }, elapsedMs) =>
    clears.reduce((sum, n) => sum + n, 0) * BLOCK_PARTY_MIN_MS_PER_LINE <= elapsedMs,
  score: ({ clears }) => {
    let lines = 0;
    let total = 0;
    for (const n of clears) {
      total += BLOCK_PARTY_POINTS[n] * blockPartyLevel(lines);
      lines += n;
    }
    return total;
  },
};

export const FESTIVE_GAME_KEYS = ['mithai-match', 'block-party'] as const;

export type FestiveGameKey = (typeof FESTIVE_GAME_KEYS)[number];

export const FESTIVE_GAMES: Record<FestiveGameKey, FestiveGameRules> = {
  'mithai-match': defineGame(mithaiMatch),
  'block-party': defineGame(blockParty),
};
