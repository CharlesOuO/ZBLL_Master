import { describe, expect, it } from 'vitest';
import { applyMoves, stateKey } from './cube';
import { CASES, caseSolvedBy, SETS } from './cases';
import { lookAlikes, mirrorCase, mirroredAlgorithms, mirrorText } from './mirror';
import { layersOf, parseAlgorithm } from './notation';

describe('mirror', () => {
  it('follows the table in the spec', () => {
    expect(mirrorText("R R' U U' D F B R2 U2")).toBe("L' L U' U D' F' B' L2 U2");
    expect(mirrorText("(R U) Rw' M E' S x y z2")).toBe("(L' U') Lw M E S' x y' z2");
  });

  it('agrees with the plain face turns of the mirrored cube for every kind of move', () => {
    const all = ['R', 'L', 'U', 'D', 'F', 'B', 'r', 'l', 'u', 'd', 'f', 'b', 'M', 'E', 'S', 'x', 'y', 'z', 'Rw', "r'", 'M2', "x'"];
    for (const move of all) {
      // Moves after it show whether the cube is held the right way.
      const text = `${move} R U2 F' D L B'`;
      const mirroredTurns = parseAlgorithm(text)!.turns.map(mirrorText);
      expect(stateKey(applyMoves(parseAlgorithm(mirrorText(text))!.turns))).toBe(stateKey(applyMoves(mirroredTurns)));
    }
  });

  it('pairs every case with one case, and back', () => {
    for (const c of CASES) expect(mirrorCase(mirrorCase(c))).toBe(c);
    expect(new Set(CASES.map(mirrorCase)).size).toBe(472);
    const setsOf = (s: string) => new Set(CASES.filter((c) => c.set === s).map((c) => mirrorCase(c).set));
    expect(SETS.map((s) => [...setsOf(s)].join())).toEqual(['U', 'T', 'L', 'Pi', 'H', 'AS', 'S']);
  });

  it('gives mirrored algorithms that solve the case they are listed under', () => {
    let n = 0;
    for (const c of CASES)
      for (const a of mirroredAlgorithms(c)) {
        expect(caseSolvedBy(parseAlgorithm(a)!.turns)).toBe(c);
        n++;
      }
    expect(n).toBeGreaterThan(1500);
    // Without any, the published ones must already include them.
    for (const c of CASES) if (!mirroredAlgorithms(c).length) expect(c.algorithms).toEqual(expect.arrayContaining(mirrorCase(c).algorithms.map(mirrorText)));
  });

  it('works on algorithms with wide, middle and whole-cube moves', () => {
    for (const text of ["r U R' U R U2 r'", "M2 U M U2 M' U M2", "x R' U R' D2 R U' R' D2 R2 x'"]) expect(mirrorText(mirrorText(text))).toBe(text);
    const c = CASES[0];
    expect(caseSolvedBy(parseAlgorithm(mirrorText(`y ${c.algorithms[0]}`))!.turns)).toBe(mirrorCase(c));
  });

  it('names left-handed layers the usual way', () => {
    expect([layersOf("L' U L"), layersOf('L R U'), layersOf('D L U')]).toEqual(['LU', 'RUL', 'LUD']);
  });

  it('finds look-alikes inside the group', () => {
    for (const c of CASES) {
      const near = lookAlikes(c);
      expect(near.length).toBeGreaterThan(2);
      expect(near.every((o) => o.group === c.group && o.set === c.set && o !== c)).toBe(true);
    }
  });
});
