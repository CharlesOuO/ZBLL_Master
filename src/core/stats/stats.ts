import { caseById, type Angle, type ZbllCase } from '../cube/cases';
import type { Solve } from '../solves/solve';

/** Cases with fewer timed solves than this are not ranked. */
export const MIN_SAMPLES = 5;
/** Rankings look at the latest solves, so old weaknesses fade out. */
export const RECENT = 20;

type Part = 'recognitionMs' | 'executionMs' | 'totalMs';

export const mean = (x: readonly number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : undefined);
export function median(x: readonly number[]): number | undefined {
  if (!x.length) return undefined;
  const s = [...x].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
/** Sample standard deviation. Undefined for fewer than two values. */
export function deviation(x: readonly number[]): number | undefined {
  if (x.length < 2) return undefined;
  const m = mean(x)!;
  return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1));
}

/** Measured values of one part. Parts that were not measured are left out, never counted as zero. */
export const values = (solves: readonly Solve[], part: Part) => solves.map((s) => s[part]).filter((t) => t !== undefined);
export const validOnly = (solves: readonly Solve[]) => solves.filter((s) => s.status === 'valid');

/**
 * Average of the last n attempts as in competition: the best and worst 5% (at
 * least one each) are dropped and a DNF is the worst time. Solves marked
 * misrecognised or misdetected do not count as attempts.
 */
export function averageOf(solves: readonly Solve[], n: number): number | 'DNF' | undefined {
  const last = solves.filter((s) => s.status === 'valid' || s.status === 'DNF').slice(-n);
  if (last.length < n) return undefined;
  const trim = Math.ceil(n * 0.05);
  const times = last.map((s) => (s.status === 'DNF' ? Infinity : s.totalMs)).sort((a, b) => a - b);
  const result = mean(times.slice(trim, n - trim))!;
  return Number.isFinite(result) ? result : 'DNF';
}

export function overview(solves: readonly Solve[]) {
  const valid = validOnly(solves);
  const judged = solves.filter((s) => s.status !== 'misdetected').length;
  const totals = values(valid, 'totalMs');
  return {
    count: solves.length,
    best: totals.length ? totals.reduce((a, b) => Math.min(a, b)) : undefined,
    total: mean(totals),
    recognition: mean(values(valid, 'recognitionMs')),
    execution: mean(values(valid, 'executionMs')),
    /** Share of attempts that were solved with the right case. */
    success: judged ? valid.length / judged : undefined,
  };
}

export interface CaseStats {
  case: ZbllCase;
  solves: Solve[];
  valid: Solve[];
  /** Valid solves with a split. */
  timed: number;
  /** Medians of the latest solves. */
  recognition?: number;
  execution?: number;
  total?: number;
  best?: number;
  last?: number;
}

export function statsByCase(solves: readonly Solve[]): CaseStats[] {
  const groups = new Map<string, Solve[]>();
  for (const s of solves) {
    const list = groups.get(s.caseId);
    list ? list.push(s) : groups.set(s.caseId, [s]);
  }
  return [...groups].flatMap(([id, list]) => {
    const c = caseById(id);
    if (!c) return [];
    const valid = validOnly(list);
    const split = valid.filter((s) => s.recognitionMs !== undefined);
    const recent = split.slice(-RECENT);
    const totals = values(valid, 'totalMs');
    return {
      case: c,
      solves: list,
      valid,
      timed: split.length,
      recognition: median(values(recent, 'recognitionMs')),
      execution: median(values(recent, 'executionMs')),
      total: median(totals.slice(-RECENT)),
      best: totals.length ? Math.min(...totals) : undefined,
      last: totals.at(-1),
    };
  });
}

export const hasEnough = (s: CaseStats) => s.timed >= MIN_SAMPLES;

/** Slowest cases in one part, among those with enough solves. */
export const slowest = (stats: readonly CaseStats[], part: 'recognition' | 'execution', n = 5) =>
  stats
    .filter(hasEnough)
    .sort((a, b) => b[part]! - a[part]!)
    .slice(0, n);

export const PERIODS = ['daily', 'weekly', 'monthly'] as const;
export type Period = (typeof PERIODS)[number];
const BUCKETS: Record<Period, number> = { daily: 14, weekly: 12, monthly: 12 };

export interface TrendPoint {
  /** Start of the day, week (Monday) or month, local time. */
  start: number;
  count: number;
  recognition?: number;
  execution?: number;
}

/** Medians for the last days, weeks or months, oldest first. Periods without solves stay in the list. */
export function trend(solves: readonly Solve[], period: Period, now: number): TrendPoint[] {
  const n = BUCKETS[period];
  const today = new Date(now);
  // Calendar steps, not fixed lengths, so clock changes do not shift a day.
  const startOf = (back: number) => {
    const [y, m, d] = [today.getFullYear(), today.getMonth(), today.getDate()];
    if (period === 'monthly') return new Date(y, m - back, 1).getTime();
    if (period === 'weekly') return new Date(y, m, d - ((today.getDay() + 6) % 7) - back * 7).getTime();
    return new Date(y, m, d - back).getTime();
  };
  const split = validOnly(solves).filter((s) => s.recognitionMs !== undefined);
  return Array.from({ length: n }, (_, i) => {
    const start = startOf(n - 1 - i);
    const end = startOf(n - 2 - i);
    const inside = split.filter((s) => s.timestamp >= start && s.timestamp < end);
    return { start, count: inside.length, recognition: median(values(inside, 'recognitionMs')), execution: median(values(inside, 'executionMs')) };
  });
}

/** The algorithm without the top turn the app put in front of it. */
export const bareAlgorithm = (shown: string) => shown.replace(/^\(U[2']?\) /, '');

export interface Comparison<K> {
  key: K;
  count: number;
  recognition?: number;
  execution?: number;
}
function compare<K>(valid: readonly Solve[], keyOf: (s: Solve) => K): Comparison<K>[] {
  const keys = [...new Set(valid.map(keyOf))];
  return keys
    .map((key) => {
      const mine = valid.filter((s) => keyOf(s) === key);
      return { key, count: mine.length, recognition: median(values(mine, 'recognitionMs')), execution: median(values(mine, 'executionMs')) };
    })
    .sort((a, b) => b.count - a.count);
}
export const byAlgorithm = (valid: readonly Solve[]) => compare(valid, (s) => bareAlgorithm(s.algorithm));
export const byAngle = (valid: readonly Solve[]) => compare<Angle>(valid, (s) => s.angle);

export interface HistoryFilter {
  caseId: string;
  status: string;
  session: string;
  /** Days back from now. 0 means all time. */
  days: number;
}
export const NO_FILTER: HistoryFilter = { caseId: '', status: '', session: '', days: 0 };

/** Newest first. */
export const filterSolves = (solves: readonly Solve[], f: HistoryFilter, now: number) =>
  solves
    .filter(
      (s) =>
        (!f.caseId || s.caseId === f.caseId) &&
        (!f.status || s.status === f.status) &&
        (!f.session || s.sessionId === f.session) &&
        (!f.days || now - s.timestamp < f.days * 864e5),
    )
    .reverse();

/** Axis steps from zero that cover `max` with round numbers, in seconds. */
export function ticks(maxMs: number): number[] {
  const max = Math.max(maxMs / 1000, 0.1);
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
  const step = steps.find((s) => max / s <= 4) ?? 5000;
  return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => +(i * step).toFixed(1));
}
