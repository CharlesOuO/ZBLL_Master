import { useCallback, useEffect, useState } from 'react';
import { putSolve, readSolves, removeSolve } from './database';
import type { Solve } from './solve';

/** All solves in memory, mirrored to IndexedDB. */
export function useSolves() {
  const [solves, setSolves] = useState<Solve[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    readSolves()
      // Anything kept while loading stays.
      .then((stored) => active && setSolves((now) => [...stored.filter((s) => !now.some((n) => n.id === s.id)), ...now]))
      .catch(() => active && setFailed(true))
      .finally(() => active && setLoaded(true));
    return () => {
      active = false;
    };
  }, []);

  const track = useCallback((work: Promise<void>) => void work.then(() => setFailed(false), () => setFailed(true)), []);

  const put = useCallback(
    (solve: Solve) => {
      setSolves((all) => [...all.filter((s) => s.id !== solve.id), solve].sort((a, b) => a.timestamp - b.timestamp));
      track(putSolve(solve));
    },
    [track],
  );
  const remove = useCallback(
    (id: string) => {
      setSolves((all) => all.filter((s) => s.id !== id));
      track(removeSolve(id));
    },
    [track],
  );
  return { solves, loaded, failed, put, remove };
}
