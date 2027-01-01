import { describe, expect, it } from 'vitest';
import { CASES, caseSolvedBy, viewState, type Angle } from './cases';
import { applyMoves, stateKey } from './cube';
import { mirroredAlgorithms } from './mirror';
import { parseAlgorithm } from './notation';
import { oppositeCase, reverseText, scrambleWith } from './opposite';

describe('opposite case', () => {
  it('pairs every case with one case, and back', () => {
    for (const c of CASES) expect(oppositeCase(oppositeCase(c))).toBe(c);
  });

  it('solves the opposite case with every algorithm done backwards', () => {
    for (const c of CASES)
      for (const a of [...c.algorithms, ...mirroredAlgorithms(c)]) {
        const back = reverseText(a);
        expect(caseSolvedBy(parseAlgorithm(back)!.turns), `${a} -> ${back}`).toBe(oppositeCase(c));
        expect(back).not.toMatch(/^[Uy]/);
      }
    expect(reverseText("(R U R') U2 r'")).toBe("x' r U2 (R U' R')");
  });

  it('scrambles to the picture with every algorithm, held the same way at the end', () => {
    for (const c of CASES) {
      const o = oppositeCase(c);
      for (const [i, a] of [...o.algorithms, ...mirroredAlgorithms(o)].entries()) {
        const angle = (i % 4) as Angle;
        const text = scrambleWith(c, a, angle);
        const { turns } = parseAlgorithm(text)!;
        expect(stateKey(applyMoves(turns))).toBe(stateKey(viewState(c, angle)));
        expect(parseAlgorithm(`${text} U F`)!.turns.slice(-2)).toEqual(['U', 'F']);
      }
    }
  });
});
