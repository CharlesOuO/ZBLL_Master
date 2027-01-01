import { describe, expect, it } from 'vitest';
import type { Solve } from '../solves/solve';
import { averageOf, bareAlgorithm, byAlgorithm, deviation, filterSolves, hasEnough, median, NO_FILTER, overview, slowest, statsByCase, ticks, trend } from './stats';

let id = 0;
const solve = (p: Partial<Solve> = {}): Solve => {
  const r = p.recognitionMs ?? 500;
  const e = p.executionMs ?? 1500;
  return {
    id: String(id++), sessionId: '2026-06-01', caseId: 'U-1-01', scramble: 'R', angle: 2, algorithm: '(U) R U R', mode: 'OH', hand: 'left',
    recognitionMs: r, executionMs: e, totalMs: r + e, timestamp: id, timingMethod: 'manual', corrected: false, status: 'valid', ...p,
  };
};
const unsplit = (totalMs: number, p: Partial<Solve> = {}) => solve({ ...p, recognitionMs: undefined, executionMs: undefined, totalMs });
const times = (...t: (number | 'DNF')[]) => t.map((x) => (x === 'DNF' ? unsplit(9999, { status: 'DNF' }) : unsplit(x)));

describe('averages', () => {
  it('drops the best and worst, and lets one DNF be the worst', () => {
    expect(averageOf(times(1, 9000, 2000, 3000, 4000, 1000), 5)).toBe(3000);
    expect(averageOf(times(1000, 2000, 3000, 4000, 'DNF'), 5)).toBe(3000);
    expect(averageOf(times(1000, 2000, 3000, 'DNF', 'DNF'), 5)).toBe('DNF');
    expect(averageOf(times(1000, 2000), 5)).toBeUndefined();
  });

  it('drops five at each end of 100', () => {
    const t = Array.from({ length: 100 }, (_, i) => (i < 5 ? 0 : i >= 95 ? 1e9 : 2000));
    expect(averageOf(times(...t), 100)).toBe(2000);
  });

  it('skips attempts marked as detection or recognition mistakes', () => {
    const all = [...times(1000, 2000, 3000, 4000, 5000), unsplit(1, { status: 'misdetected' }), unsplit(1, { status: 'misrecognised' })];
    expect(averageOf(all, 5)).toBe(3000);
  });

  it('handles small samples', () => {
    expect([median([]), median([3, 1, 2]), median([4, 1, 2, 3])]).toEqual([undefined, 2, 2.5]);
    expect([deviation([5]), deviation([1, 3])]).toEqual([undefined, Math.SQRT2]);
  });
});

it('summarises without treating missing splits as zero', () => {
  const o = overview([solve({ recognitionMs: 400, executionMs: 1000 }), unsplit(3000), unsplit(1, { status: 'DNF' }), unsplit(1, { status: 'misrecognised' }), unsplit(1, { status: 'misdetected' })]);
  expect(o).toEqual({ count: 5, best: 1400, total: 2200, recognition: 400, execution: 1000, success: 0.5 });
  expect(overview([])).toEqual({ count: 0, best: undefined, total: undefined, recognition: undefined, execution: undefined, success: undefined });
});

describe('weak cases', () => {
  const many = (caseId: string, n: number, recognitionMs: number) => Array.from({ length: n }, () => solve({ caseId, recognitionMs }));

  it('ranks only cases with five timed solves', () => {
    const stats = statsByCase([...many('U-1-01', 5, 600), ...many('U-1-02', 5, 900), ...many('U-1-03', 4, 5000), ...Array.from({ length: 9 }, () => unsplit(9000, { caseId: 'U-1-04' }))]);
    expect(slowest(stats, 'recognition').map((s) => s.case.id)).toEqual(['U-1-02', 'U-1-01']);
    expect(stats.filter(hasEnough)).toHaveLength(2);
    expect(stats.find((s) => s.case.id === 'U-1-04')).toMatchObject({ timed: 0, total: 9000, recognition: undefined });
  });

  it('uses the latest solves, so improvement shows', () => {
    expect(statsByCase([...many('U-1-01', 50, 3000), ...many('U-1-01', 20, 700)])[0].recognition).toBe(700);
  });

  it('compares algorithms whatever top turn was shown', () => {
    expect(bareAlgorithm("(U') R U R'")).toBe("R U R'");
    expect(bareAlgorithm("(U R) U'")).toBe("(U R) U'");
    const rows = byAlgorithm([solve({ algorithm: '(U) R U R', executionMs: 1000 }), solve({ algorithm: 'R U R', executionMs: 2000 }), solve({ algorithm: 'L U L' })]);
    expect(rows.map((r) => [r.key, r.count, r.execution])).toEqual([['R U R', 2, 1500], ['L U L', 1, 1500]]);
  });
});

describe('trend', () => {
  const now = new Date(2026, 5, 17, 15).getTime(); // a Wednesday
  const at = (y: number, m: number, d: number, hour = 0) => new Date(y, m, d).getTime() + hour * 36e5;

  it('puts solves in local days', () => {
    const t = trend([solve({ timestamp: at(2026, 5, 17) }), solve({ timestamp: at(2026, 5, 16, 23.9), recognitionMs: 900 }), solve({ timestamp: at(2026, 4, 1) })], 'daily', now);
    expect(t).toHaveLength(14);
    expect(t.slice(-3).map((p) => p.recognition)).toEqual([undefined, 900, 500]);
    expect(t.reduce((a, p) => a + p.count, 0)).toBe(2);
  });

  it('starts weeks on Monday and months on the first', () => {
    expect(new Date(trend([], 'weekly', now).at(-1)!.start)).toEqual(new Date(2026, 5, 15));
    expect(new Date(trend([], 'weekly', new Date(2026, 5, 21, 9).getTime()).at(-1)!.start)).toEqual(new Date(2026, 5, 15));
    const months = trend([solve({ timestamp: at(2026, 4, 31, 23) })], 'monthly', now);
    expect([new Date(months[0].start), months.at(-2)!.count]).toEqual([new Date(2025, 6, 1), 1]);
  });
});

it('filters history, newest first', () => {
  const day = 864e5;
  const all = [solve({ id: 'a', timestamp: day }), solve({ id: 'b', timestamp: 9 * day, status: 'DNF' }), solve({ id: 'c', timestamp: 9.5 * day, caseId: 'T-1-01', sessionId: 's' })];
  const ids = (f: object) => filterSolves(all, { ...NO_FILTER, ...f }, 10 * day).map((s) => s.id).join('');
  expect([ids({}), ids({ days: 7 }), ids({ status: 'DNF' }), ids({ caseId: 'T-1-01' }), ids({ session: 's', status: 'DNF' })]).toEqual(['cba', 'cb', 'b', 'c', '']);
});

it('picks round axis steps', () => {
  expect(ticks(2900)).toEqual([0, 1, 2, 3]);
  expect(ticks(1500)).toEqual([0, 0.5, 1, 1.5]);
  expect(ticks(0)).toEqual([0, 0.1]);
});
