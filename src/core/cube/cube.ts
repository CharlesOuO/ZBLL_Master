/** 3×3 state: where each cubie sits and how it is twisted. */
export interface Cube {
  cp: number[]; // corners: URF UFL ULB UBR DFR DLF DBL DRB
  co: number[];
  ep: number[]; // edges: UR UF UL UB DR DF DL DB FR FL BL BR
  eo: number[];
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const flips = (...at: number[]) => range(12).map((i) => (at.includes(i) ? 1 : 0));
const still = Array<number>(8).fill(0);

export const solved = (): Cube => ({ cp: range(8), co: [...still], ep: range(12), eo: flips() });

const TURNS: Record<string, Cube> = {
  U: { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: still, ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: flips() },
  R: { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: flips() },
  F: { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: flips(1, 5, 8, 9) },
  D: { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: still, ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: flips() },
  L: { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: flips() },
  B: { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: flips(3, 7, 10, 11) },
};

/** The state reached by doing `a`, then `b`. */
export const multiply = (a: Cube, b: Cube): Cube => ({
  cp: b.cp.map((i) => a.cp[i]),
  co: b.cp.map((i, k) => (a.co[i] + b.co[k]) % 3),
  ep: b.ep.map((i) => a.ep[i]),
  eo: b.ep.map((i, k) => (a.eo[i] + b.eo[k]) % 2),
});

/** Splits notation into face turns. Returns null if anything is not understood. */
export function parseMoves(text: string): string[] | null {
  const clean = text.replace(/’/g, "'").replace(/[()\s]/g, '');
  const moves = clean.match(/[URFDLB](2'?|')?/g);
  return moves && moves.join('') === clean ? moves.map((m) => m.replace("2'", '2')) : null;
}

export const applyMoves = (moves: string[], from: Cube = solved()): Cube =>
  moves.reduce((cube, move) => {
    const turns = move[1] === '2' ? 2 : move[1] === "'" ? 3 : 1;
    for (let i = 0; i < turns; i++) cube = multiply(cube, TURNS[move[0]]);
    return cube;
  }, from);

export const invertMoves = (moves: string[]): string[] =>
  [...moves].reverse().map((m) => (m[1] === '2' ? m : m[1] === "'" ? m[0] : `${m}'`));

export const stateKey = (c: Cube) => [c.cp, c.co, c.ep, c.eo].map((x) => x.join('')).join('|');

/** The top layer turned 0, 1, 2 or 3 quarter turns clockwise, and the move that undoes or makes it. */
export const AUF: Cube[] = [[], ['U'], ['U2'], ["U'"]].map((m) => applyMoves(m));
export const AUF_MOVES = ['', 'U', 'U2', "U'"] as const;

const SOLVED_KEYS = new Set(AUF.map(stateKey));
/** Solved apart from a final turn of the top layer. */
export const isSolved = (c: Cube) => SOLVED_KEYS.has(stateKey(c));
