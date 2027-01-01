import { CASES, caseSolvedBy, type SetName, type ZbllCase } from '../cube/cases';
import { mirroredAlgorithms } from '../cube/mirror';
import { parseAlgorithm, withoutSetup } from '../cube/notation';
import { oppositeCase, reverseText } from '../cube/opposite';
import type { Hand, Solve, SolveMode } from '../solves/solve';

/** What one profile remembers about one case. Missing fields mean the default. */
export interface CasePreference {
  /** Text of the main algorithm. */
  main?: string;
  saved?: string[];
  notes?: string;
}
export interface Profile {
  /** Ids of the cases the user knows and practises. */
  selected: string[];
  cases: Record<string, CasePreference>;
  /** A known case whose average is below this is familiar. Without it no case is. */
  knownMs?: number;
}
export type ProfileId = `${SolveMode}-${Hand}`;

export interface Library {
  profiles: Record<ProfileId, Profile>;
  /** Algorithms the user typed in, by case. Every profile can use them. */
  custom: Record<string, string[]>;
}

export const PROFILE_IDS: ProfileId[] = ['OH-left', 'OH-right', '2H-left', '2H-right'];
export const profileId = (mode: SolveMode, hand: Hand): ProfileId => `${mode}-${hand}`;

/** Fills gaps in what was stored. New profiles start with the given sets selected, or nothing. */
export function createLibrary(stored: Partial<Library> | null, sets: readonly SetName[] = []): Library {
  const selected = CASES.filter((c) => sets.includes(c.set)).map((c) => c.id);
  return {
    custom: stored?.custom ?? {},
    profiles: Object.fromEntries(
      PROFILE_IDS.map((id) => [id, { selected, cases: {}, ...stored?.profiles?.[id] }]),
    ) as Library['profiles'],
  };
}

/** Published, generated, mirrored and own algorithms, in that order. */
export const algorithmsOf = (lib: Library, c: ZbllCase) => [...new Set([...c.algorithms, ...mirroredAlgorithms(c), ...(lib.custom[c.id] ?? [])])];

/**
 * The generated algorithms turn R and U. That suits a left hand holding the cube
 * and a right hand leading. The other two profiles do better with the mirror image.
 */
export const prefersMirrored = (mode: SolveMode, hand: Hand) => (mode === 'OH') === (hand === 'right');

/** The main algorithm chosen for the opposite case, done backwards. Undefined if none was chosen there. */
export function reversedMain(lib: Library, id: ProfileId, c: ZbllCase): string | undefined {
  const opposite = oppositeCase(c);
  const main = opposite === c ? undefined : lib.profiles[id].cases[opposite.id]?.main;
  if (!main) return undefined;
  const text = reverseText(main);
  return algorithmsOf(lib, c).find((a) => plain(a) === plain(text)) ?? text;
}

/** The chosen one, or else the one that reverses the choice for the opposite case, or else the first. */
export const mainAlgorithm = (lib: Library, id: ProfileId, c: ZbllCase) =>
  lib.profiles[id].cases[c.id]?.main ?? reversedMain(lib, id, c) ?? c.algorithms[0];

/**
 * Choosing an algorithm means the case is being learned, so it is ticked as well.
 * Keeps a reversed algorithm as an own one, so that it stays when the opposite case changes.
 */
export const setMain = (lib: Library, id: ProfileId, c: ZbllCase, main: string): Library =>
  setPreference(setSelected(algorithmsOf(lib, c).includes(main) ? lib : addCustom(lib, c.id, main), id, [c], true), id, c.id, { main });

/** Adds an algorithm the user typed in for `c` and ticks the case. */
export const addOwn = (lib: Library, id: ProfileId, c: ZbllCase, text: string): Library => setSelected(addCustom(lib, c.id, text), id, [c], true);

/** Familiarity looks at this many latest valid solves of a case, and needs at least a few. */
export const FAMILIAR_WINDOW = 5;
export const FAMILIAR_MIN = 3;

/** Latest valid total times by case. @param solves of one profile, oldest first */
export function recentTimes(solves: readonly Solve[]): Map<string, number[]> {
  const times = new Map<string, number[]>();
  for (const s of solves) if (s.status === 'valid') times.set(s.caseId, [...(times.get(s.caseId) ?? []), s.totalMs].slice(-FAMILIAR_WINDOW));
  return times;
}
export const meanOf = (times: readonly number[]) => times.reduce((a, b) => a + b, 0) / times.length;

export const isFamiliar = (times: readonly number[] | undefined, limitMs: number | undefined) =>
  limitMs !== undefined && !!times && times.length >= FAMILIAR_MIN && meanOf(times) < limitMs;

const withProfile = (lib: Library, id: ProfileId, change: Partial<Profile>): Library => ({
  ...lib,
  profiles: { ...lib.profiles, [id]: { ...lib.profiles[id], ...change } },
});

export const setKnownMs = (lib: Library, id: ProfileId, knownMs: number | undefined) => withProfile(lib, id, { knownMs });

export const setPreference = (lib: Library, id: ProfileId, caseId: string, change: CasePreference): Library => {
  const { cases } = lib.profiles[id];
  return withProfile(lib, id, { cases: { ...cases, [caseId]: { ...cases[caseId], ...change } } });
};

export function setSelected(lib: Library, id: ProfileId, cases: readonly ZbllCase[], on: boolean): Library {
  const ids = new Set(lib.profiles[id].selected);
  for (const c of cases) on ? ids.add(c.id) : ids.delete(c.id);
  return withProfile(lib, id, { selected: [...ids] });
}

export type Check = { ok: true; text: string } | { ok: false; reason: string; duplicate?: boolean };

/** Checks that typed notation is readable, solves this case and is not in the list yet. */
export function checkAlgorithm(lib: Library, c: ZbllCase, input: string): Check {
  const parsed = parseAlgorithm(input);
  if (!parsed) return { ok: false, reason: 'This notation was not understood. Use moves such as R U2 F’, r, M or x.' };
  const found = caseSolvedBy(parsed.turns);
  if (!found) return { ok: false, reason: 'This does not solve any ZBLL case.' };
  if (found !== c) return { ok: false, reason: `This solves ${found.name}, not ${c.name}.` };
  const text = parseAlgorithm(withoutSetup(parsed.text))!.text;
  if (algorithmsOf(lib, c).some((a) => plain(a) === plain(text))) return { ok: false, reason: 'This algorithm is already in the list.', duplicate: true };
  return { ok: true, text };
}
const plain = (text: string) => text.replace(/[()]/g, '');

export const addCustom = (lib: Library, caseId: string, text: string): Library => ({
  ...lib,
  custom: { ...lib.custom, [caseId]: [...(lib.custom[caseId] ?? []), text] },
});

/** Removes it everywhere. Profiles that used it go back to the first algorithm. */
export function removeCustom(lib: Library, caseId: string, text: string): Library {
  const profiles = { ...lib.profiles };
  for (const id of PROFILE_IDS) {
    const pref = profiles[id].cases[caseId];
    if (!pref) continue;
    const next = { ...pref, saved: pref.saved?.filter((a) => a !== text) };
    if (next.main === text) delete next.main;
    profiles[id] = { ...profiles[id], cases: { ...profiles[id].cases, [caseId]: next } };
  }
  return { profiles, custom: { ...lib.custom, [caseId]: (lib.custom[caseId] ?? []).filter((a) => a !== text) } };
}

/** Averages over valid solves only. Parts that were not measured are left out. */
export function averages(solves: readonly Solve[], caseId: string, mode: SolveMode, hand: Hand) {
  const mine = solves.filter((s) => s.caseId === caseId && s.mode === mode && s.hand === hand && s.status === 'valid');
  const mean = (part: 'recognitionMs' | 'executionMs') => {
    const times = mine.map((s) => s[part]).filter((t) => t !== undefined);
    return times.length ? times.reduce((a, b) => a + b, 0) / times.length : undefined;
  };
  return { count: mine.length, recognitionMs: mean('recognitionMs'), executionMs: mean('executionMs') };
}
