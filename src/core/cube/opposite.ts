import { AUF_MOVES, applyMoves, invertMoves, stateKey } from './cube';
import { caseSolvedBy, viewState, type Angle, type ZbllCase } from './cases';
import { parseAlgorithm, withoutSetup } from './notation';

const opposites = new Map<ZbllCase, ZbllCase>();
/** The case whose algorithms make `c` on a solved cube, as Ua and Ub do for each other. Some cases are their own opposite. */
export function oppositeCase(c: ZbllCase): ZbllCase {
  let opposite = opposites.get(c);
  if (!opposite) {
    opposite = caseSolvedBy(invertMoves(parseAlgorithm(c.algorithms[0])!.turns))!;
    opposites.set(c, opposite);
  }
  return opposite;
}

const QUARTERS = ['', '2', "'"];
const ROTATIONS = ['', ...['x', 'y', 'z'].flatMap((r) => QUARTERS.map((q) => r + q))];
const ALL_ROTATIONS = [...ROTATIONS, ...ROTATIONS.slice(1).flatMap((a) => ROTATIONS.slice(1).map((b) => `${a} ${b}`))];

const FACES = 'URFDLB';
/** Which face each place holds after `text`, in the order of FACES. */
const heldAfter = (text: string) =>
  parseAlgorithm(`${text} ${[...FACES].join(' ')}`)!
    .turns.slice(-6)
    .join('');
const rotationTo = new Map<string, string>();
for (const r of ALL_ROTATIONS) if (!rotationTo.has(heldAfter(r))) rotationTo.set(heldAfter(r), r);

/** Turns of the whole cube that bring it back to how it was held before `algorithm`. */
function holdBack(algorithm: string): string {
  const held = heldAfter(algorithm);
  return rotationTo.get([...FACES].map((f) => FACES[held.indexOf(f)]).join(''))!;
}

/** `algorithm` done backwards. It solves the opposite case. Finger grouping is kept. */
export function reverseText(algorithm: string): string {
  const parts = `${algorithm} ${holdBack(algorithm)}`.match(/[()]|[A-Za-z]+[2']?/g)!;
  const reversed = parts.reverse().map((p) => (p === '(' ? ')' : p === ')' ? '(' : p.endsWith('2') ? p : p.endsWith("'") ? p.slice(0, -1) : `${p}'`));
  // Turning the whole cube at the end is not needed, and the side it starts from is worked out for each viewing angle.
  const text = parseAlgorithm(reversed.join(' '))!.text.replace(/( [xyz][2']?)+$/, '').replace(/^y[2']? /, '');
  return parseAlgorithm(withoutSetup(text))!.text;
}

/** Scrambles a solved cube to `c` as seen from `angle`, using an algorithm of its opposite case. */
export function scrambleWith(c: ZbllCase, algorithm: string, angle: Angle): string {
  const target = stateKey(viewState(c, angle));
  const { turns } = parseAlgorithm(algorithm)!;
  const back = holdBack(algorithm);
  // Without a first turn when possible.
  for (const first of AUF_MOVES)
    for (const last of AUF_MOVES) {
      if (stateKey(applyMoves([first, ...turns, last].filter(Boolean))) !== target) continue;
      const end = [back, last].filter(Boolean).join(' ');
      return [first && `(${first})`, algorithm, end && `(${end})`].filter(Boolean).join(' ');
    }
  throw new Error(`${algorithm} does not scramble to ${c.id}`);
}
