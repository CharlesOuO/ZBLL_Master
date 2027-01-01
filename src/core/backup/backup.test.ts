import { describe, expect, it } from 'vitest';
import { CASES } from '../cube/cases';
import { addCustom, createLibrary, setKnownMs, setPreference, setSelected } from '../library/library';
import { DEFAULT_SETTINGS } from '../settings';
import type { Solve } from '../solves/solve';
import { mergeBackup, parseBackup, solvesToCsv, type Backup } from './backup';

const c = CASES[0];
const own = `y ${c.algorithms[0]}`;
const solve = (id: string, p: Partial<Solve> = {}): Solve => ({
  id, sessionId: '2026-06-01', caseId: c.id, scramble: "R U R'", angle: 2, algorithm: '(U) R', mode: 'OH', hand: 'left', recognitionMs: 500, executionMs: 1500,
  totalMs: 2000, timestamp: 1e12, timingMethod: 'microphone', corrected: false, status: 'valid', ...p,
});
const { recognitionMs: _r, executionMs: _e, ...unsplit } = solve('u', { totalMs: 3000 });
const lib = setPreference(addCustom(createLibrary(null), c.id, own), '2H-left', c.id, { main: own, saved: [own], notes: '看左邊' });
const make = (p: Partial<Backup> = {}): Backup => ({
  app: 'zbll-lab', version: 1, exportedAt: 5, solves: [solve('a'), unsplit], library: lib,
  settings: { theme: 'dark', timer: { ...DEFAULT_SETTINGS, decimals: 2 }, config: { sensitivity: 70, debounceMs: 80, minHighShare: 0.3 }, ignoreMs: 200, offsetMs: -10 }, ...p,
});
const parse = (x: unknown) => {
  const r = parseBackup(JSON.stringify(x));
  if (!r.ok) throw new Error(r.reason);
  return r;
};

describe('backup', () => {
  it('comes back the same', () => {
    expect(parse(make())).toEqual({ ok: true, skipped: 0, backup: make() });
  });

  it('keeps the limit for known cases', () => {
    const limited = make({ library: setKnownMs(lib, 'OH-left', 4500) });
    expect(parse(limited).backup).toEqual(limited);
    const odd = JSON.parse(JSON.stringify(limited));
    odd.library.profiles['OH-left'].knownMs = -3;
    expect(parse(odd).backup.library.profiles['OH-left'].knownMs).toBeUndefined();
    const merge = (mine?: number) => mergeBackup(make({ library: setKnownMs(lib, 'OH-left', mine) }), limited).library.profiles['OH-left'].knownMs;
    expect([merge(), merge(3000)]).toEqual([4500, 3000]);
  });

  it('refuses files that are not a backup', () => {
    for (const bad of ['', 'hello', '[]', 'null', '{}', '{"app":"zbll-lab","version":2,"solves":[]}', '{"app":"zbll-lab","version":1}']) expect(parseBackup(bad).ok).toBe(false);
  });

  it('skips damaged entries and keeps the rest', () => {
    const broken = make() as never as { solves: unknown[]; library: { custom: object; profiles: Record<string, unknown> }; settings: object };
    const r = parse({
      ...broken,
      solves: [...broken.solves, null, solve('x', { caseId: 'nope' }), { ...solve('y'), totalMs: 'fast' }, solve('z', { totalMs: -1 })],
      library: { custom: { [c.id]: [own, "R U R' U'", 5] }, profiles: { ...broken.library.profiles, 'OH-left': { selected: [c.id, 'nope', c.id, 3], cases: { [c.id]: { main: 'R', familiarity: 'expert' } } } } },
      settings: { timer: { mode: 'feet', angles: { U: 9 } }, offsetMs: 9999 },
    });
    expect(r.skipped).toBe(6);
    expect(r.backup.solves.map((s) => s.id)).toEqual(['a', 'u']);
    expect(r.backup.library.custom).toEqual({ [c.id]: [own] });
    expect(r.backup.library.profiles['OH-left']).toEqual({ selected: [c.id], cases: { [c.id]: {} } });
    expect(r.backup.settings).toMatchObject({ timer: DEFAULT_SETTINGS, offsetMs: undefined });
  });

  it('merges without changing current values, and twice is the same as once', () => {
    let mine = setPreference(createLibrary(null), '2H-left', c.id, { saved: [c.algorithms[0]] });
    mine = setSelected(mine, 'OH-left', CASES, false);
    const current = make({ solves: [solve('a', { totalMs: 9, recognitionMs: 4, executionMs: 5 }), solve('b')], library: mine, settings: { theme: 'light' } });
    const merged = mergeBackup(current, make());
    expect(merged.solves.map((s) => [s.id, s.totalMs])).toEqual([['a', 9], ['b', 2000], ['u', 3000]]);
    expect(merged.library.profiles['2H-left'].cases[c.id]).toEqual({ main: own, saved: [c.algorithms[0], own], notes: '看左邊' });
    expect(merged.library.profiles['OH-left'].selected).toEqual([]);
    expect(merged.settings).toEqual({ theme: 'light' });
    expect(mergeBackup(merged, make())).toEqual(merged);
  });

  it('writes CSV with empty cells for parts that were not measured', () => {
    const rows = solvesToCsv([solve('a', { algorithm: 'R, "U"' }), unsplit]).split('\r\n');
    expect(rows[1]).toBe(`2001-09-09T01:46:40.000Z,2026-06-01,${c.name},OH,left,0.500,1.500,2.000,valid,microphone,false,3,R U R',"R, ""U"""`);
    expect(rows[2]).toContain('left,,,3.000,');
  });
});
