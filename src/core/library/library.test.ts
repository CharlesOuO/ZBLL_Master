import { describe, expect, it } from 'vitest';
import { algorithmFrom, CASES, caseSolvedBy, type Angle } from '../cube/cases';
import { mirroredAlgorithms } from '../cube/mirror';
import { parseAlgorithm } from '../cube/notation';
import { oppositeCase } from '../cube/opposite';
import type { Solve } from '../solves/solve';
import { addCustom, addOwn, algorithmsOf, averages, checkAlgorithm, createLibrary, isFamiliar, recentTimes, setKnownMs, mainAlgorithm, prefersMirrored, removeCustom, reversedMain, setMain, setPreference, setSelected } from './library';

const c = CASES[0];
const first = c.algorithms[0];

describe('library', () => {
  it('starts with nothing, or the sets used before', () => {
    expect(createLibrary(null).profiles['OH-left'].selected).toEqual([]);
    expect(createLibrary(null, ['U', 'H']).profiles['2H-right'].selected).toHaveLength(112);
    expect(createLibrary(null, []).profiles['OH-left'].selected).toEqual([]);
  });

  it('keeps an empty selection empty after reloading', () => {
    const lib = setSelected(createLibrary(null), 'OH-left', CASES, false);
    expect(createLibrary(JSON.parse(JSON.stringify(lib)), ['U'])).toEqual(lib);
  });

  it('keeps profiles apart', () => {
    let lib = setPreference(createLibrary(null, ['U']), 'OH-left', c.id, { notes: 'x', main: c.algorithms[1] });
    lib = setSelected(lib, 'OH-left', [c], false);
    expect(mainAlgorithm(lib, 'OH-left', c)).toBe(c.algorithms[1]);
    expect(mainAlgorithm(lib, '2H-left', c)).toBe(first);
    expect(lib.profiles['2H-left'].cases).toEqual({});
    expect(setKnownMs(lib, 'OH-left', 4000).profiles['OH-right'].knownMs).toBeUndefined();
    expect(lib.profiles['2H-left'].selected).toContain(c.id);
    expect(lib.profiles['OH-left'].selected).not.toContain(c.id);
  });

  it('ticks a case in this profile when an algorithm is chosen or typed in', () => {
    for (const lib of [setMain(createLibrary(null), 'OH-left', c, c.algorithms[1]), addOwn(createLibrary(null), 'OH-left', c, `y ${first}`)]) {
      expect(lib.profiles['OH-left'].selected).toEqual([c.id]);
      expect(lib.profiles['2H-left'].selected).toEqual([]);
      // It can still be unticked, and choosing again does not tick it twice.
      expect(setSelected(lib, 'OH-left', [c], false).profiles['OH-left'].selected).toEqual([]);
      expect(setMain(lib, 'OH-left', c, first).profiles['OH-left'].selected).toEqual([c.id]);
    }
  });

  it('accepts only new algorithms that solve the case', () => {
    const lib = createLibrary(null);
    const reason = (input: string) => {
      const r = checkAlgorithm(lib, c, input);
      return r.ok ? r.text : r.reason;
    };
    expect(reason('R U Q')).toMatch('not understood');
    expect(reason("R U R' U'")).toMatch('does not solve any');
    expect(reason(CASES[1].algorithms[0])).toMatch(`solves ${CASES[1].name}`);
    expect(reason(`U ${first}`)).toMatch('already');
    expect(reason(`(U2) y ${first}`)).toBe(`y ${first}`);
  });

  it('shows a custom algorithm with the right top turn from every angle', () => {
    for (const angle of [0, 1, 2, 3] as Angle[]) expect(algorithmFrom(c, `y' ${first}`, angle)).toContain(`y' ${first}`);
  });

  it('falls back when the main algorithm is removed', () => {
    const own = `y ${first}`;
    let lib = addCustom(createLibrary(null), c.id, own);
    lib = setPreference(lib, '2H-left', c.id, { main: own, saved: [own, first] });
    expect(algorithmsOf(lib, c)).toContain(own);
    lib = removeCustom(lib, c.id, own);
    expect(algorithmsOf(lib, c)).not.toContain(own);
    expect(mainAlgorithm(lib, '2H-left', c)).toBe(first);
    expect(lib.profiles['2H-left'].cases[c.id].saved).toEqual([first]);
  });

  it('offers mirrored algorithms without changing the main one', () => {
    const lib = createLibrary(null);
    const [m] = mirroredAlgorithms(c);
    expect(algorithmsOf(lib, c)).toContain(m);
    expect(mainAlgorithm(lib, 'OH-right', c)).toBe(first);
    expect(checkAlgorithm(lib, c, m)).toMatchObject({ ok: false, duplicate: true });
    expect([prefersMirrored('OH', 'left'), prefersMirrored('OH', 'right'), prefersMirrored('2H', 'left'), prefersMirrored('2H', 'right')]).toEqual([false, true, true, false]);
  });

  it('judges familiarity from times alone', () => {
    const at = (...ms: number[]) => ms.map((totalMs) => ({ caseId: c.id, status: 'valid', totalMs }) as Solve);
    const level = (s: Solve[], limit?: number) => isFamiliar(recentTimes(s).get(c.id), limit);
    expect([level([]), level(at(1000, 1000, 1000))]).toEqual([false, false]);
    expect([at(), at(1000, 1000), at(3000, 3900, 4200), at(4000, 4000, 4000)].map((s) => level(s, 4000))).toEqual([false, false, true, false]);
    // Only the latest five count, and only valid ones.
    expect(level(at(20000, 3000, 3000, 3000, 3000, 3000), 4000)).toBe(true);
    expect(level([...at(3000, 3000), { ...at(3000)[0], status: 'misrecognised' }], 4000)).toBe(false);
  });

  it('averages valid solves of one profile', () => {
    const s = (p: Partial<Solve>) => ({ caseId: c.id, mode: 'OH', hand: 'left', status: 'valid', totalMs: 1, ...p }) as Solve;
    const all = [s({ recognitionMs: 400, executionMs: 1000 }), s({ recognitionMs: 600, executionMs: 2000 }), s({}), s({ recognitionMs: 9000, status: 'misdetected' }), s({ recognitionMs: 9000, hand: 'right' })];
    expect(averages(all, c.id, 'OH', 'left')).toEqual({ count: 3, recognitionMs: 500, executionMs: 1500 });
    expect(averages([], c.id, 'OH', 'left')).toEqual({ count: 0, recognitionMs: undefined, executionMs: undefined });
  });
});

describe('main algorithm of the opposite case', () => {
  const c = CASES[0];
  const o = oppositeCase(c);

  it('is the reverse of the chosen one until one is chosen there', () => {
    let lib = setMain(createLibrary(null), 'OH-left', c, c.algorithms[2]);
    const back = mainAlgorithm(lib, 'OH-left', o);
    expect(caseSolvedBy(parseAlgorithm(back)!.turns)).toBe(o);
    expect(back).toBe(reversedMain(lib, 'OH-left', o));
    expect(mainAlgorithm(lib, '2H-left', o)).toBe(o.algorithms[0]);
    lib = setMain(lib, 'OH-left', o, o.algorithms[1]);
    expect(mainAlgorithm(lib, 'OH-left', o)).toBe(o.algorithms[1]);
    expect(mainAlgorithm(lib, 'OH-left', c)).toBe(c.algorithms[2]);
  });

  it('keeps a reversed algorithm that was chosen', () => {
    for (const a of c.algorithms) {
      let lib = setMain(createLibrary(null), 'OH-left', c, a);
      const back = mainAlgorithm(lib, 'OH-left', o);
      lib = setMain(setMain(lib, 'OH-left', o, back), 'OH-left', c, c.algorithms[0]);
      expect(mainAlgorithm(lib, 'OH-left', o)).toBe(back);
      expect(algorithmsOf(lib, o)).toContain(back);
    }
  });
});
