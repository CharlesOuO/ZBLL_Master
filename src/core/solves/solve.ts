import type { Measured, TimingMethod } from '../timer/machine';
import type { Angle } from '../cube/cases';

export type SolveMode = 'OH' | '2H';
export type Hand = 'left' | 'right';
export const STATUSES = ['valid', 'DNF', 'misrecognised', 'misdetected'] as const;
export type SolveStatus = (typeof STATUSES)[number];

export interface Solve {
  id: string;
  sessionId: string;
  caseId: string;
  scramble: string;
  angle: Angle;
  /** The algorithm as it was at the time, so later changes do not rewrite history. */
  algorithm: string;
  mode: SolveMode;
  hand: Hand;
  /** Missing means not measured, never zero. */
  recognitionMs?: number;
  executionMs?: number;
  totalMs: number;
  timestamp: number;
  timingMethod: TimingMethod;
  corrected: boolean;
  status: SolveStatus;
}

export type Times = Pick<Solve, 'recognitionMs' | 'executionMs' | 'totalMs'>;

export const timesOf = ({ recognitionMs, executionMs, totalMs }: Measured): Times => ({ recognitionMs, executionMs, totalMs });

/**
 * Changes one part. If the other part is unknown, the total is trusted and the
 * rest becomes the other part. Otherwise the total is the sum of both.
 */
export function editTime(t: Times, part: 'recognitionMs' | 'executionMs', ms: number): Times {
  const other = part === 'recognitionMs' ? 'executionMs' : 'recognitionMs';
  const otherMs = t[other] ?? Math.max(0, t.totalMs - ms);
  return { ...t, [part]: ms, [other]: otherMs, totalMs: ms + otherMs };
}

export const formatMs = (ms: number | undefined, decimals: number) => (ms === undefined ? '–' : (ms / 1000).toFixed(decimals));

/** Practice days double as sessions. Uses local time. */
export function sessionFor(timestamp: number): string {
  const d = new Date(timestamp);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}
