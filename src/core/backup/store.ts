import type { DetectorConfig } from '../audioDetection/detector';
import { load } from '../audioDetection/trials';
import { readLibrary } from '../library/useLibrary';
import { KEYS, loadTimerSettings } from '../settings';
import { readSolves, replaceSolves } from '../solves/database';
import type { Backup } from './backup';

/** Everything this browser holds, except microphone test trials and the chosen device. */
export async function collectBackup(): Promise<Backup> {
  return {
    app: 'zbll-lab',
    version: 1,
    exportedAt: Date.now(),
    solves: await readSolves(),
    library: readLibrary(),
    settings: {
      theme: load<'light' | 'dark'>(KEYS.theme, 'light'),
      timer: loadTimerSettings(),
      config: load<DetectorConfig | undefined>(KEYS.config, undefined),
      ignoreMs: load<number | undefined>(KEYS.ignore, undefined),
      offsetMs: load<number | undefined>(KEYS.offset, undefined),
    },
  };
}

/** Makes this browser hold exactly this backup. Settings the backup lacks stay as they are. */
export async function applyBackup(b: Backup): Promise<void> {
  const { theme, timer, config, ignoreMs, offsetMs } = b.settings;
  const entries: [string, unknown][] = [
    [KEYS.library, b.library],
    [KEYS.theme, theme],
    [KEYS.timer, timer],
    [KEYS.config, config],
    [KEYS.ignore, ignoreMs],
    [KEYS.offset, offsetMs],
  ];
  const before = entries.map(([key]) => [key, localStorage.getItem(key)] as const);
  try {
    for (const [key, value] of entries) if (value !== undefined) localStorage.setItem(key, JSON.stringify(value));
    await replaceSolves(b.solves);
  } catch (e) {
    // Put back what was there, so a full disk does not leave half an import.
    for (const [key, value] of before) value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value);
    throw e;
  }
}

/** Empties the app, as on a first visit. Returns what brings everything back. */
export async function resetAll(): Promise<() => Promise<void>> {
  const solves = await readSolves();
  const stored = Object.values(KEYS).map((key) => [key, localStorage.getItem(key)] as const);
  // The solves first: if that fails, nothing else was touched.
  await replaceSolves([]);
  for (const [key] of stored) localStorage.removeItem(key);
  return async () => {
    // Solves made since then stay.
    const since = await readSolves();
    await replaceSolves([...solves, ...since.filter((s) => !solves.some((x) => x.id === s.id))]);
    for (const [key, value] of stored) value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value);
  };
}
