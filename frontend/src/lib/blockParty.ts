export const ROWS = 20;
export const COLS = 10;
// Mirrored by backend services/festiveGames.ts, which replays `clears` to score the game.
const SPEED_CURVE = [800, 720, 630, 550, 470, 380, 300, 220, 150, 110];
const LINES_PER_LEVEL = 3;
const POINTS = { 1: 100, 2: 300, 3: 500, 4: 800 } as const;

export const PIECE_TYPES = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'] as const;
export type PieceType = (typeof PIECE_TYPES)[number];
export type ClearSize = keyof typeof POINTS;
export type Cell = PieceType | null;
type Shape = number[][];

export const SHAPES: Record<PieceType, Shape> = {
  I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
  J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
  L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
  O: [[1, 1], [1, 1]],
  S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
  T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
  Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
};

export interface Piece {
  type: PieceType;
  shape: Shape;
  x: number;
  y: number;
}

export interface BlockPartyState {
  grid: Cell[][];
  piece: Piece;
  queue: PieceType[];
  bag: PieceType[];
  score: number;
  lines: number;
  level: number;
  /** Lines removed by each clearing lock, in order. This is what the server scores. */
  clears: ClearSize[];
  over: boolean;
}

export type BlockPartyAction = { type: 'move'; dx: -1 | 1 } | { type: 'rotate' } | { type: 'down' };

export const levelFor = (lines: number) => Math.min(SPEED_CURVE.length, Math.floor(lines / LINES_PER_LEVEL) + 1);
export const dropIntervalMs = (level: number) => SPEED_CURVE[level - 1];

const emptyRow = (): Cell[] => Array(COLS).fill(null);

/** 7-bag randomizer: every piece once per bag, so droughts can't happen. */
const shuffledBag = (): PieceType[] => {
  const bag = [...PIECE_TYPES];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
};

const spawn = (type: PieceType): Piece => {
  const shape = SHAPES[type];
  return { type, shape, x: Math.floor(COLS / 2) - Math.ceil(shape[0].length / 2), y: 0 };
};

const takeNext = (queue: PieceType[], bag: PieceType[]) => {
  let nextBag = [...bag];
  const nextQueue = [...queue];
  while (nextQueue.length < 4) {
    if (nextBag.length === 0) nextBag = shuffledBag();
    nextQueue.push(nextBag.pop()!);
  }
  const type = nextQueue.shift()!;
  return { piece: spawn(type), queue: nextQueue, bag: nextBag };
};

const collides = (grid: Cell[][], piece: Piece, dx = 0, dy = 0, shape = piece.shape) =>
  shape.some((row, y) =>
    row.some((filled, x) => {
      if (!filled) return false;
      const gx = piece.x + x + dx;
      const gy = piece.y + y + dy;
      return gx < 0 || gx >= COLS || gy >= ROWS || (gy >= 0 && grid[gy][gx] !== null);
    })
  );

const rotate = (shape: Shape): Shape => shape[0].map((_, i) => shape.map((row) => row[i]).reverse());

export function createGame(): BlockPartyState {
  const { piece, queue, bag } = takeNext([], []);
  return {
    grid: Array.from({ length: ROWS }, emptyRow),
    piece,
    queue,
    bag,
    score: 0,
    lines: 0,
    level: 1,
    clears: [],
    over: false,
  };
}

function lock(state: BlockPartyState): BlockPartyState {
  const { piece } = state;
  const grid = state.grid.map((row) => [...row]);
  let toppedOut = false;
  piece.shape.forEach((row, y) =>
    row.forEach((filled, x) => {
      if (!filled) return;
      if (piece.y + y < 0) toppedOut = true;
      else grid[piece.y + y][piece.x + x] = piece.type;
    })
  );

  const kept = grid.filter((row) => row.some((cell) => cell === null));
  const cleared = ROWS - kept.length;
  const next: BlockPartyState = { ...state, grid: [...Array.from({ length: cleared }, emptyRow), ...kept] };
  if (cleared > 0) {
    const size = cleared as ClearSize;
    next.score += POINTS[size] * state.level;
    next.lines += size;
    next.level = levelFor(next.lines);
    next.clears = [...state.clears, size];
  }
  if (toppedOut) return { ...next, over: true };

  const { piece: spawned, queue, bag } = takeNext(state.queue, state.bag);
  if (collides(next.grid, spawned)) return { ...next, over: true };
  return { ...next, piece: spawned, queue, bag };
}

/** Returns the same object when the action changes nothing. */
export function step(state: BlockPartyState, action: BlockPartyAction): BlockPartyState {
  if (state.over) return state;
  const { grid, piece } = state;
  switch (action.type) {
    case 'move':
      return collides(grid, piece, action.dx) ? state : { ...state, piece: { ...piece, x: piece.x + action.dx } };
    case 'rotate': {
      const shape = rotate(piece.shape);
      const kick = [0, 1, -1].find((dx) => !collides(grid, piece, dx, 0, shape));
      return kick === undefined ? state : { ...state, piece: { ...piece, shape, x: piece.x + kick } };
    }
    case 'down':
      return collides(grid, piece, 0, 1) ? lock(state) : { ...state, piece: { ...piece, y: piece.y + 1 } };
  }
}

/** Row the active piece would land on. */
export function ghostY({ grid, piece }: BlockPartyState): number {
  let dy = 0;
  while (!collides(grid, piece, 0, dy + 1)) dy++;
  return piece.y + dy;
}
