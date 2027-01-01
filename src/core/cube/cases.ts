import algorithmText from '../../data/algorithms.txt?raw';
import trainerText from '../../data/trainer.txt?raw';
import { parseAlgorithm } from './notation';
import { AUF, AUF_MOVES, applyMoves, invertMoves, isSolved, multiply, parseMoves, solved, stateKey, type Cube } from './cube';

export const SETS = ['U', 'T', 'L', 'Pi', 'H', 'S', 'AS'] as const;
export type SetName = (typeof SETS)[number];
/** Quarter turns clockwise from the base picture of a set. */
export type Angle = 0 | 1 | 2 | 3;

export interface ZbllCase {
  /** Permanent id that saved data refers to. It is not a name: ids starting with S are in set AS and the other way round. */
  id: string;
  set: SetName;
  /** Common name of the corner case, such as BFFB. */
  group: string;
  number: number;
  name: string;
  state: Cube;
  /** Every built-in algorithm: those of ZBLL Trainer first, then the generated ones. */
  algorithms: string[];
  /** From ZBLL Trainer, as people use them. May have wide, middle and whole-cube moves. */
  trainer: string[];
  /** Found by a solver. Plain face turns only. */
  generated: string[];
}

const TWISTS: Record<SetName, number[]> = {
  U: [2, 1, 0, 0],
  T: [1, 2, 0, 0],
  L: [0, 1, 0, 2],
  Pi: [2, 2, 1, 1],
  H: [2, 1, 2, 1],
  S: [1, 0, 1, 1],
  AS: [2, 0, 2, 2],
};
/** Ids were given out before S and AS were told apart correctly, so those two keys are swapped. */
const SET_OF: Record<SetName, SetName> = { U: 'U', T: 'T', L: 'L', Pi: 'Pi', H: 'H', S: 'AS', AS: 'S' };
/** Common group names, in id order. Matched by simulating published algorithms for all 472 cases. */
const GROUPS: Record<SetName, string[]> = {
  U: ['LRFF', 'BFFB', 'LFFR', 'FRLF', 'BBFF', 'FFLR'],
  T: ['BBFF', 'FFLR', 'RFLF', 'FLFR', 'RLFF', 'FBFB'],
  L: ['LRFF', 'LFFB', 'LFFR', 'RFBL', 'LBFF', 'FBRL'],
  Pi: ['LFRF', 'FRLF', 'FBFB', 'BFFB', 'RFFL', 'FRFL'],
  H: ['BBFF', 'RFLF', 'RLFF', 'FBFB'],
  S: ['LFRF', 'FRLF', 'FBFB', 'FBBF', 'RFFL', 'FRFL'],
  AS: ['FLFR', 'FBBF', 'FLRF', 'LFFR', 'FBFB', 'LFRF'],
};
/** The groups of a set in the order they are shown. */
export const groupsOf = (set: SetName) => [...new Set(CASES.filter((c) => c.set === set).map((c) => c.group))].sort();

const permutations = (a: number[]): number[][] =>
  a.length < 2 ? [a] : a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
const parity = (p: number[]) => p.reduce((n, x, i) => n + p.slice(i + 1).filter((y) => y < x).length, 0) % 2;

const byState = new Map<string, ZbllCase>();

function enumerate(): ZbllCase[] {
  const algorithms = algorithmText.trim().split(';');
  // One line for each case, in the same order.
  const published = trainerText.trim().split(/\r?\n/);
  const out: ZbllCase[] = [];
  for (const key of SETS) {
    const set = SET_OF[key];
    let group = 0;
    for (const rest of permutations([1, 2, 3])) {
      const corners = [0, ...rest];
      let number = 0;
      for (const edges of permutations([0, 1, 2, 3])) {
        if (parity(corners) !== parity(edges)) continue;
        const base = solved();
        const state: Cube = {
          cp: [...corners, 4, 5, 6, 7],
          co: [...TWISTS[key], 0, 0, 0, 0],
          ep: [...edges, 4, 5, 6, 7, 8, 9, 10, 11],
          eo: base.eo,
        };
        // The same case seen from another side or after a top turn is not a new case.
        if (byState.has(stateKey(state))) continue;
        number++;
        const trainer = published[out.length].split(',').map((a) => parseAlgorithm(a)!.text);
        const generated = [...new Set(algorithms[out.length].split(',').map((a) => parseMoves(a)!.join(' ')))];
        const no = String(number).padStart(2, '0');
        const c: ZbllCase = {
          id: `${key}-${group + 1}-${no}`,
          set,
          group: GROUPS[key][group],
          number,
          name: `${set} ${GROUPS[key][group]} #${no}`,
          state,
          algorithms: [...new Set([...trainer, ...generated])],
          trainer,
          generated,
        };
        out.push(c);
        for (const a of AUF) for (const b of AUF) byState.set(stateKey(multiply(multiply(a, state), b)), c);
      }
      if (number) group++;
    }
  }
  return out;
}

export const CASES: readonly ZbllCase[] = enumerate();
const byId = new Map(CASES.map((c) => [c.id, c]));
export const caseById = (id: string) => byId.get(id);

/** The case an algorithm solves, or undefined if it is not a ZBLL algorithm. */
export const caseSolvedBy = (moves: string[]) => byState.get(stateKey(applyMoves(invertMoves(moves))));

export const viewState = (c: ZbllCase, angle: Angle) => multiply(c.state, AUF[angle]);

/** Top turns needed before `algorithm` when the case is seen from `angle`. */
export function setupTurn(c: ZbllCase, algorithm: string, angle: Angle): number {
  const moves = parseAlgorithm(algorithm)!.turns;
  const from = viewState(c, angle);
  const j = AUF.findIndex((auf) => isSolved(applyMoves(moves, multiply(from, auf))));
  if (j < 0) throw new Error(`${algorithm} does not solve ${c.id}`);
  return j;
}

export function algorithmFrom(c: ZbllCase, algorithm: string, angle: Angle): string {
  const j = setupTurn(c, algorithm, angle);
  return j ? `(${AUF_MOVES[j]}) ${algorithm}` : algorithm;
}

/**
 * A scramble that leaves the case as seen from `angle`. It inverts one of the
 * generated algorithms at random, so the moves give away less about the answer.
 */
export function scrambleFor(c: ZbllCase, angle: Angle, random: () => number = Math.random): string {
  const algorithm = c.generated[Math.floor(random() * c.generated.length)];
  const j = setupTurn(c, algorithm, angle);
  const first = AUF_MOVES[Math.floor(random() * 4)];
  return [first, ...invertMoves(parseMoves(algorithm)!), AUF_MOVES[(4 - j) % 4]].filter(Boolean).join(' ');
}

/** Picks a case from the pool, avoiding the previous one when there is a choice. */
export function pickCase(pool: readonly ZbllCase[], previousId?: string, random: () => number = Math.random): ZbllCase | undefined {
  const others = pool.filter((c) => c.id !== previousId);
  const from = others.length ? others : pool;
  return from[Math.floor(random() * from.length)];
}
