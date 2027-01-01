import { describe, expect, it } from 'vitest';
import { applyMoves, AUF, invertMoves, isSolved, multiply } from './cube';
import { layersOf, moveCount, parseAlgorithm, withoutSetup } from './notation';

const turns = (text: string) => parseAlgorithm(text)!.turns;
/** Equal apart from top turns before and after. */
const same = (a: string, b: string) => AUF.some((auf) => isSolved(applyMoves(turns(b), multiply(applyMoves(invertMoves(turns(a))), auf))));
const exact = (text: string) => turns(text).join(' ');

describe('notation', () => {
  it('follows the cube through whole-cube turns', () => {
    expect([exact('x U'), exact('y R'), exact('z U'), exact("x' U"), exact('y2 R'), exact("z' U")]).toEqual(['F', 'B', 'L', 'B', 'L', 'R']);
  });

  it('agrees with known equal algorithms', () => {
    // H perm with middle turns and with outer turns
    expect(same('M2 U M2 U2 M2 U M2', 'R2 U2 R U2 R2 U2 R2 U2 R U2 R2')).toBe(true);
    // the same corner swap, with the cube tilted and not
    expect(same("x R' U R' D2 R U' R' D2 R2 x'", "R' F R' B2 R F' R' B2 R2")).toBe(true);
    expect(same("r U R' U'", "Rw U R' U'")).toBe(true);
    expect(same('M2 U M2 U2 M2 U M2', "R U R' U'")).toBe(false);
    for (const [a, b] of [['r', "R M'"], ['l', 'L M'], ['u', "U E'"], ['d', 'D E'], ['f', 'F S'], ['b', "B S'"]])
      expect(isSolved(applyMoves([...turns(a), ...invertMoves(turns(b))]))).toBe(true);
  });

  it('tidies text and keeps grouping', () => {
    expect(parseAlgorithm("RU’R2'  ( U F )")!.text).toBe("R U' R2 (U F)");
    expect(exact("(R U')2")).toBe("R U' R U'");
    expect(exact("[R U] R'")).toBe("R U R'");
  });

  it('rejects what it cannot read', () => {
    for (const bad of ['', 'x', 'R U Q', '(R U', 'R) U', 'R4', 'hello', '()']) expect(parseAlgorithm(bad)).toBeNull();
  });

  it('removes only the top turns before the first move', () => {
    const cases = { "U R U R'": "R U R'", "(U') R U": 'R U', "(U2 R U) R'": "(R U) R'", 'U U2 R': 'R', 'Uw R': 'Uw R', 'y U R': 'y U R' };
    for (const [input, out] of Object.entries(cases)) expect(withoutSetup(input)).toBe(out);
    // A repeated group is written out first, so only its first top turn goes.
    expect(withoutSetup(parseAlgorithm("(U R')2 F")!.text)).toBe("(R') (U R') F");
  });

  it('describes an algorithm', () => {
    expect(moveCount("y (R U) r' M2")).toBe(4);
    expect(layersOf("y D R U2 Rw'")).toBe('RUDr');
  });
});
