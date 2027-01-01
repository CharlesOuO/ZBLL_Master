import { describe, expect, it } from 'vitest';
import { AUF, applyMoves, isSolved, multiply, parseMoves, stateKey } from './cube';
import { parseAlgorithm } from './notation';
import { algorithmFrom, CASES, caseSolvedBy, groupsOf, pickCase, scrambleFor, SETS, viewState, type Angle } from './cases';

const ANGLES: Angle[] = [0, 1, 2, 3];

describe('cases', () => {
  it('has the standard number of cases in each set', () => {
    expect(SETS.map((s) => CASES.filter((c) => c.set === s).length)).toEqual([72, 72, 72, 72, 40, 72, 72]);
    expect(new Set(CASES.map((c) => c.id)).size).toBe(472);
  });

  it('has only algorithms that solve their own case', () => {
    for (const c of CASES) for (const a of c.algorithms) expect(caseSolvedBy(parseAlgorithm(a)!.turns)).toBe(c);
  });

  it('puts well-known algorithms in the right set', () => {
    const set = (text: string) => caseSolvedBy(parseMoves(text)!)?.set;
    expect(set("R U R' U R U2 R'")).toBe('S');
    expect(set("R U2 R' U' R U' R'")).toBe('AS');
    expect(set("R U2 R' U' R U R' U' R U' R'")).toBe('H');
    expect(set("R U2 R2 U' R2 U' R2 U2 R")).toBe('Pi');
  });

  it('has common names for every group, each used once per set', () => {
    for (const s of SETS) {
      expect(groupsOf(s)).toHaveLength(s === 'H' ? 4 : 6);
      for (const g of groupsOf(s)) expect(CASES.filter((c) => c.set === s && c.group === g).length).toBe(s === 'H' ? (['BBFF', 'FBFB'].includes(g) ? 8 : 12) : 12);
    }
    expect(new Set(CASES.map((c) => c.name)).size).toBe(472);
  });

  it('lists each algorithm once', () => {
    for (const c of CASES) expect(new Set(c.algorithms).size).toBe(c.algorithms.length);
  });

  it('solves every case from every angle with the shown top turn', () => {
    for (const c of CASES)
      for (const angle of ANGLES)
        expect(isSolved(applyMoves(parseAlgorithm(algorithmFrom(c, c.algorithms[0], angle))!.turns, viewState(c, angle)))).toBe(true);
  });

  it('scrambles to the chosen angle, whichever algorithm it inverts', () => {
    let seed = 0;
    const random = () => (seed = (seed + 0.377) % 1);
    for (const c of CASES)
      for (const angle of ANGLES) {
        const state = stateKey(applyMoves(parseMoves(scrambleFor(c, angle, random))!));
        // The whole cube may be seen from any side.
        expect(AUF.some((side) => stateKey(multiply(side, viewState(c, angle))) === state)).toBe(true);
      }
  });

  it('has published algorithms for every case, and plain ones for scrambles', () => {
    expect(CASES.filter((c) => !c.trainer.length || c.algorithms[0] !== c.trainer[0])).toEqual([]);
    expect(CASES.reduce((n, c) => n + c.trainer.length, 0)).toBe(3045);
    for (const c of CASES) for (const a of c.generated) expect(parseMoves(a)).not.toBeNull();
  });

  it('does not repeat a case unless it is the only one', () => {
    const pool = CASES.slice(0, 3);
    for (let i = 0; i < 200; i++) expect(pickCase(pool, pool[0].id)).not.toBe(pool[0]);
    expect(pickCase(pool.slice(0, 1), pool[0].id)).toBe(pool[0]);
    expect(pickCase([])).toBeUndefined();
  });

  it('rejects notation it does not know', () => {
    expect(parseMoves('R U M')).toBeNull();
    expect(parseMoves("(U) R2' U’")).toEqual(['U', 'R2', "U'"]);
  });
});
