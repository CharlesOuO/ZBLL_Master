import type { DetectorConfig } from '../audioDetection/detector';
import { caseById, SETS, type Angle } from '../cube/cases';
import { addCustom, algorithmsOf, checkAlgorithm, createLibrary, PROFILE_IDS, type CasePreference, type Library } from '../library/library';
import { DEFAULT_SETTINGS, type TimerSettings } from '../settings';
import { sessionFor, STATUSES, type Solve, type SolveStatus } from '../solves/solve';

export interface BackupSettings {
  theme?: 'light' | 'dark';
  timer?: TimerSettings;
  config?: DetectorConfig;
  ignoreMs?: number;
  offsetMs?: number;
}
export interface Backup {
  app: 'zbll-lab';
  version: 1;
  exportedAt: number;
  solves: Solve[];
  library: Library;
  settings: BackupSettings;
}

export type ParsedBackup = { ok: true; backup: Backup; skipped: number } | { ok: false; reason: string };

type Loose = Record<string, unknown>;
const record = (x: unknown): Loose => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Loose) : {});
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const oneOf = <T>(x: unknown, allowed: readonly T[]): T | undefined => (allowed.includes(x as T) ? (x as T) : undefined);
const within = (x: unknown, min: number, max: number) => (typeof x === 'number' && x >= min && x <= max ? x : undefined);
/** Longest time accepted, one day. */
const MAX_MS = 864e5;

function readSolve(raw: unknown): Solve | null {
  const s = record(raw);
  const mode = oneOf(s.mode, ['OH', '2H'] as const);
  const hand = oneOf(s.hand, ['left', 'right'] as const);
  const angle = oneOf<Angle>(s.angle, [0, 1, 2, 3]);
  const status = oneOf<SolveStatus>(s.status, STATUSES);
  const totalMs = within(s.totalMs, 0, MAX_MS);
  const timestamp = within(s.timestamp, 0, 8.64e15);
  if (typeof s.id !== 'string' || !s.id || typeof s.caseId !== 'string' || !caseById(s.caseId)) return null;
  if (!mode || !hand || angle === undefined || !status || totalMs === undefined || timestamp === undefined) return null;
  const recognitionMs = within(s.recognitionMs, 0, MAX_MS);
  const executionMs = within(s.executionMs, 0, MAX_MS);
  const split = recognitionMs !== undefined && executionMs !== undefined;
  return {
    id: s.id,
    sessionId: typeof s.sessionId === 'string' ? s.sessionId : sessionFor(timestamp),
    caseId: s.caseId,
    scramble: typeof s.scramble === 'string' ? s.scramble : '',
    angle,
    algorithm: typeof s.algorithm === 'string' ? s.algorithm : '',
    mode,
    hand,
    ...(split && { recognitionMs, executionMs }),
    totalMs: split ? recognitionMs + executionMs : totalMs,
    timestamp,
    timingMethod: oneOf(s.timingMethod, ['microphone', 'manual'] as const) ?? 'manual',
    corrected: s.corrected === true,
    status,
  };
}

/** Keeps what is valid. Algorithms are simulated again, so a file cannot bring in one that fails. */
function readLibrary(raw: unknown): { library: Library; skipped: number } {
  const source = record(raw);
  let library = createLibrary(null);
  let skipped = 0;
  for (const [id, texts] of Object.entries(record(source.custom))) {
    const c = caseById(id);
    for (const text of list(texts)) {
      const check = c && typeof text === 'string' ? checkAlgorithm(library, c, text) : null;
      if (check?.ok) library = addCustom(library, id, check.text);
      // The app may list it by itself by now. Then nothing is lost.
      else if (!check?.duplicate) skipped++;
    }
  }
  const profiles = { ...library.profiles };
  for (const id of PROFILE_IDS) {
    const stored = record(source.profiles)[id];
    if (!stored) continue;
    const p = record(stored);
    const cases: Record<string, CasePreference> = {};
    for (const [caseId, rawPref] of Object.entries(record(p.cases))) {
      const c = caseById(caseId);
      if (!c) {
        skipped++;
        continue;
      }
      const known = algorithmsOf(library, c);
      const r = record(rawPref);
      const pref: CasePreference = {};
      const main = oneOf(r.main, known);
      const saved = known.filter((a) => list(r.saved).includes(a));
      if (main) pref.main = main;
      if (saved.length) pref.saved = saved;
      if (typeof r.notes === 'string' && r.notes) pref.notes = r.notes;
      cases[caseId] = pref;
    }
    const selected = Array.isArray(p.selected) ? [...new Set(p.selected)].filter((x): x is string => typeof x === 'string' && !!caseById(x)) : profiles[id].selected;
    const knownMs = within(p.knownMs, 1, MAX_MS);
    profiles[id] = { selected, cases, ...(knownMs !== undefined && { knownMs }) };
  }
  return { library: { ...library, profiles }, skipped };
}

function readSettings(raw: unknown): BackupSettings {
  const s = record(raw);
  const out: BackupSettings = {};
  const theme = oneOf(s.theme, ['light', 'dark'] as const);
  if (theme) out.theme = theme;
  if (s.timer) {
    const t = record(s.timer);
    const angles = record(t.angles);
    out.timer = {
      size: oneOf(t.size, ['small', 'medium', 'large'] as const) ?? DEFAULT_SETTINGS.size,
      decimals: oneOf(t.decimals, [1, 2, 3] as const) ?? DEFAULT_SETTINGS.decimals,
      mode: oneOf(t.mode, ['OH', '2H'] as const) ?? DEFAULT_SETTINGS.mode,
      hand: oneOf(t.hand, ['left', 'right'] as const) ?? DEFAULT_SETTINGS.hand,
      split: oneOf(t.split, ['microphone', 'manual'] as const) ?? DEFAULT_SETTINGS.split,
      angles: Object.fromEntries(SETS.map((x) => [x, oneOf<Angle>(angles[x], [0, 1, 2, 3]) ?? DEFAULT_SETTINGS.angles[x]])) as TimerSettings['angles'],
    };
  }
  const c = record(s.config);
  const sensitivity = within(c.sensitivity, 0, 100);
  const debounceMs = within(c.debounceMs, 0, 2000);
  const minHighShare = within(c.minHighShare, 0, 1);
  if (sensitivity !== undefined && debounceMs !== undefined && minHighShare !== undefined) out.config = { sensitivity, debounceMs, minHighShare };
  out.ignoreMs = within(s.ignoreMs, 0, 5000);
  out.offsetMs = within(s.offsetMs, -100, 100);
  return out;
}

export function parseBackup(text: string): ParsedBackup {
  let raw: Loose;
  try {
    raw = record(JSON.parse(text));
  } catch {
    return { ok: false, reason: 'This file could not be read. Choose a .json backup made by Zbll Master.' };
  }
  if (raw.app !== 'zbll-lab') return { ok: false, reason: 'This is not a Zbll Master backup.' };
  if (raw.version !== 1) return { ok: false, reason: 'This backup was made by a newer version. Update the app first.' };
  if (!Array.isArray(raw.solves)) return { ok: false, reason: 'This backup is damaged: it has no list of solves.' };
  const solves = new Map<string, Solve>();
  let skipped = 0;
  for (const item of raw.solves) {
    const s = readSolve(item);
    if (s) solves.set(s.id, s);
    else skipped++;
  }
  const lib = readLibrary(raw.library);
  return {
    ok: true,
    skipped: skipped + lib.skipped,
    backup: {
      app: 'zbll-lab',
      version: 1,
      exportedAt: within(raw.exportedAt, 0, 8.64e15) ?? 0,
      solves: [...solves.values()],
      library: lib.library,
      settings: readSettings(raw.settings),
    },
  };
}

/** Adds what is missing. Wherever both have a value, the current one stays. */
export function mergeBackup(current: Backup, incoming: Backup): Backup {
  const have = new Set(current.solves.map((s) => s.id));
  let library = current.library;
  for (const [id, texts] of Object.entries(incoming.library.custom))
    for (const text of texts) {
      const check = checkAlgorithm(library, caseById(id)!, text);
      if (check.ok) library = addCustom(library, id, check.text);
    }
  const profiles = { ...library.profiles };
  for (const id of PROFILE_IDS) {
    const mine = profiles[id].cases;
    const cases = { ...mine };
    for (const [caseId, pref] of Object.entries(incoming.library.profiles[id].cases)) {
      const known = algorithmsOf(library, caseById(caseId)!);
      const next = { ...pref, ...mine[caseId] };
      const saved = known.filter((a) => pref.saved?.includes(a) || mine[caseId]?.saved?.includes(a));
      if (saved.length) next.saved = saved;
      if (next.main && !known.includes(next.main)) delete next.main;
      if (!next.notes && pref.notes) next.notes = pref.notes;
      cases[caseId] = next;
    }
    const knownMs = profiles[id].knownMs ?? incoming.library.profiles[id].knownMs;
    profiles[id] = { ...profiles[id], cases, ...(knownMs !== undefined && { knownMs }) };
  }
  return { ...current, solves: [...current.solves, ...incoming.solves.filter((s) => !have.has(s.id))], library: { ...library, profiles } };
}

const cell = (x: string | number | boolean) => {
  const text = String(x);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const seconds = (ms?: number) => (ms === undefined ? '' : (ms / 1000).toFixed(3));

/** One row per solve, times in seconds. Parts that were not measured are empty. */
export function solvesToCsv(solves: readonly Solve[]): string {
  const head = 'date,session,case,mode,hand,recognition_s,execution_s,total_s,status,timing,edited,viewing_angle,scramble,algorithm';
  const rows = solves.map((s) =>
    [
      new Date(s.timestamp).toISOString(), s.sessionId, caseById(s.caseId)?.name ?? s.caseId, s.mode, s.hand, seconds(s.recognitionMs), seconds(s.executionMs),
      seconds(s.totalMs), s.status, s.timingMethod, s.corrected, s.angle + 1, s.scramble, s.algorithm,
    ].map(cell).join(','),
  );
  return [head, ...rows].join('\r\n');
}
