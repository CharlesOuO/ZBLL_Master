import type { DetectorConfig } from './detector';

export type Verdict = 'correct' | 'false' | 'missed';
export const FALSE_CAUSES = ['Picked up the cube', 'Table', 'Voice', 'Keyboard', 'Other'] as const;
export type FalseCause = (typeof FALSE_CAUSES)[number];

export interface Trial {
  id: string;
  at: number;
  verdict: Verdict;
  cause?: FalseCause;
  /** Start press to detected turn. Empty when nothing was detected. */
  detectedMs?: number;
  /** Detected start minus the start marked by hand. */
  errorMs?: number;
  microphone: string;
  noiseDb: number;
  config: DetectorConfig;
  offsetMs?: number;
}

export const median = (values: number[]): number | null => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function summarize(trials: Trial[]) {
  const count = (v: Verdict) => trials.filter((t) => t.verdict === v).length;
  const errors = trials.flatMap((t) => (t.errorMs === undefined ? [] : [Math.abs(t.errorMs)]));
  return {
    total: trials.length,
    correct: count('correct'),
    false: count('false'),
    missed: count('missed'),
    medianError: median(errors),
    marked: errors.length,
  };
}

const quote = (v: unknown) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(trials: Trial[]): string {
  const head = 'time,verdict,cause,detected_ms,error_ms,microphone,noise_db,sensitivity,debounce_ms,min_high_share,offset_ms';
  const rows = trials.map((t) =>
    [
      new Date(t.at).toISOString(),
      t.verdict,
      t.cause,
      t.detectedMs?.toFixed(1),
      t.errorMs?.toFixed(1),
      t.microphone,
      t.noiseDb.toFixed(1),
      t.config.sensitivity,
      t.config.debounceMs,
      t.config.minHighShare,
      t.offsetMs ?? 0,
    ]
      .map(quote)
      .join(','),
  );
  return [head, ...rows].join('\n');
}

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked. The page still works for this visit.
  }
}
