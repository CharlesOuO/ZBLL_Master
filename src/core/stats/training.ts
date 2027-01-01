import type { ZbllCase } from '../cube/cases';
import { lookAlikes } from '../cube/mirror';
import { familiarityOf, type Familiarity, type Profile } from '../library/library';
import type { Solve } from '../solves/solve';
import { hasEnough, median, slowest, statsByCase, type CaseStats } from './stats';

const DAY = 864e5;
/** A case is due for review after this many days. */
export const REVIEW_DAYS = 7;
const REVIEW_SIZE = 10;
/** Mistakes are counted over this many latest attempts. */
const MISTAKE_WINDOW = 10;

const BY_FAMILIARITY: Record<Familiarity, number> = { learning: 3, new: 2, known: 1.5, mastered: 1 };
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const mistakeShare = (solves: readonly Solve[]) => {
  const last = solves.filter((s) => s.status !== 'misdetected').slice(-MISTAKE_WINDOW);
  return last.length ? last.filter((s) => s.status !== 'valid').length / last.length : 0;
};

/**
 * How often each case should come up. Four plain factors are multiplied:
 * familiarity (1 to 3), speed against your own median (0.5 to 2), time since
 * the last solve (1 to 2) and recent mistakes (1 to 2).
 */
export function smartWeights(pool: readonly ZbllCase[], solves: readonly Solve[], profile: Profile, now: number): Map<string, number> {
  const stats = new Map(statsByCase(solves).map((s) => [s.case.id, s]));
  const typical = median([...stats.values()].filter(hasEnough).map((s) => s.total!));
  return new Map(
    pool.map((c) => {
      const s = stats.get(c.id);
      const speed = s && typical && hasEnough(s) ? clamp(s.total! / typical, 0.5, 2) : 1.25;
      const days = s ? (now - s.solves.at(-1)!.timestamp) / DAY : 14;
      const rest = 1 + clamp(days, 0, 14) / 14;
      return [c.id, BY_FAMILIARITY[familiarityOf(profile, c)] * speed * rest * (1 + (s ? mistakeShare(s.solves) : 0))];
    }),
  );
}

/** Picks by weight, avoiding the previous case when there is a choice. */
export function pickWeighted(pool: readonly ZbllCase[], weights: ReadonlyMap<string, number>, previousId?: string, random: () => number = Math.random): ZbllCase | undefined {
  const others = pool.filter((c) => c.id !== previousId);
  const from = others.length ? others : pool;
  const weight = (c: ZbllCase) => weights.get(c.id) ?? 1;
  let at = random() * from.reduce((sum, c) => sum + weight(c), 0);
  return from.find((c) => (at -= weight(c)) < 0) ?? from.at(-1);
}

/** Selected cases not solved for a week, or never, that have waited longest. */
export function reviewCases(pool: readonly ZbllCase[], solves: readonly Solve[], now: number): ZbllCase[] {
  const last = new Map<string, number>();
  for (const s of solves) last.set(s.caseId, Math.max(s.timestamp, last.get(s.caseId) ?? 0));
  const at = (c: ZbllCase) => last.get(c.id) ?? 0;
  return pool
    .filter((c) => now - at(c) >= REVIEW_DAYS * DAY)
    .sort((a, b) => at(a) - at(b))
    .slice(0, REVIEW_SIZE);
}

/** Up to two cases you mix up or recognise slowly, each with the cases that look most like it. */
export function confusionCases(stats: readonly CaseStats[]): { seeds: ZbllCase[]; cases: ZbllCase[] } {
  const mistakes = (s: CaseStats) => s.solves.filter((x) => x.status === 'misrecognised').length;
  const marked = stats.filter((s) => mistakes(s) > 0).sort((a, b) => mistakes(b) - mistakes(a));
  const seeds = [...new Set([...marked, ...slowest(stats, 'recognition')].map((s) => s.case))].slice(0, 2);
  return { seeds, cases: [...new Set(seeds.flatMap((c) => [c, ...lookAlikes(c).slice(0, 4)]))] };
}
