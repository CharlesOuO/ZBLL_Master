import { useEffect } from 'react';
import { load } from '../audioDetection/trials';
import type { SetName } from '../cube/cases';
import { KEYS, useStored } from '../settings';
import { createLibrary, type Library } from './library';

/** V0.2 kept the practised sets in the timer settings. They become the first selection. */
export const readLibrary = () =>
  createLibrary(load<Partial<Library> | null>(KEYS.library, null), load<{ sets?: SetName[] }>(KEYS.timer, {}).sets);

export function useLibrary() {
  const [library, setLibrary] = useStored(KEYS.library, readLibrary);
  // Another tab may change it. Without this, the older copy here would overwrite that.
  useEffect(() => {
    const update = (e: StorageEvent) => {
      if (e.key === KEYS.library && e.newValue) setLibrary(readLibrary());
    };
    addEventListener('storage', update);
    return () => removeEventListener('storage', update);
  }, [setLibrary]);
  return [library, setLibrary] as const;
}
