import { describe, expect, it } from 'vitest';
import { CASES } from '../cube/cases';
import type { Profile } from '../library/library';
import type { Solve } from '../solves/solve';
import { statsByCase } from './stats';
import { confusionCases, pickWeighted, reviewCases, smartWeights } from './training';

const now = 1e12;
const DAY = 864e5;
const pool = CASES.slice(0, 4);
const [a, b, c, d] = pool;
const profile = (cases: Profile['cases'] = {}): Profile => ({ selected: [], cases });
const some = (x: { id: string }, n: number, totalMs: number, daysAgo = 0, p: Partial<Solve> = {}) =>
  Array.from({ length: n }, () => ({ caseId: x.id, status: 'valid', recognitionMs: totalMs / 4, executionMs: (totalMs * 3) / 4, totalMs, timestamp: now - daysAgo * DAY, ...p }) as Solve);

describe('smart training', () => {
  it('weighs each factor on its own', () => {
    const w = (solves: Solve[], p = profile()) => smartWeights(pool, solves, p, now);
    const base = [...some(a, 5, 2000), ...some(b, 5, 2000), ...some(c, 5, 2000)];
    const even = w(base);
    expect(even.get(a.id)).toBe(even.get(b.id));
    expect(even.get(d.id)! > even.get(a.id)!).toBe(true); // never practised
    expect(w([...base.slice(5), ...some(a, 5, 4000)]).get(a.id)).toBe(even.get(a.id)! * 2); // slow
    expect(w([...base.slice(5), ...some(a, 5, 2000, 30)]).get(a.id)).toBe(even.get(a.id)! * 2); // long ago
    expect(w(base, profile({ [a.id]: { familiarity: 'mastered' } })).get(a.id)).toBe(even.get(a.id)! / 2);
    expect(w([...base, ...some(a, 5, 2000, 0, { status: 'DNF' })]).get(a.id)).toBe(even.get(a.id)! * 1.5); // mistakes
    expect(w([...base, ...some(a, 5, 2000, 0, { status: 'misdetected' })]).get(a.id)).toBe(even.get(a.id)); // not the solver's fault
  });

  it('picks in proportion to the weights and avoids repeats', () => {
    const weights = new Map([[a.id, 3], [b.id, 1], [c.id, 0], [d.id, 0]]);
    const at = (r: number) => pickWeighted(pool, weights, undefined, () => r);
    expect([at(0), at(0.74), at(0.76), at(0.999)]).toEqual([a, a, b, b]);
    expect(pickWeighted(pool, weights, a.id, () => 0)).toBe(b);
    expect(pickWeighted([a], weights, a.id)).toBe(a);
    expect(pickWeighted([], weights)).toBeUndefined();
  });

  it('reviews what has waited a week, longest first', () => {
    expect(reviewCases(pool, [...some(a, 1, 1, 8), ...some(b, 1, 1, 20), ...some(b, 1, 1, 9), ...some(c, 1, 1, 6)], now)).toEqual([d, b, a]);
  });

  it('mixes a confused case with its look-alikes', () => {
    const r = confusionCases(statsByCase([...some(a, 6, 9000), ...some(b, 1, 1000, 0, { status: 'misrecognised' })]));
    expect(r.seeds).toEqual([b, a]);
    expect(r.cases).toContain(b);
    expect(r.cases.length).toBeGreaterThan(3);
    expect(new Set(r.cases).size).toBe(r.cases.length);
    expect(confusionCases([])).toEqual({ seeds: [], cases: [] });
  });
});
