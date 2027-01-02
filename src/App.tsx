import { useEffect, useState } from 'react';
import type { ImportNotice } from './components/DataSection';
import { load } from './core/audioDetection/trials';
import { caseById } from './core/cube/cases';
import { KEYS, useStored } from './core/settings';
import { MicrophoneTest } from './pages/MicrophoneTest';
import { Analytics } from './pages/Analytics';
import { Algorithms } from './pages/Algorithms';
import { Timer, type Drill } from './pages/Timer';
import type { Solve } from './core/solves/solve';

/** A drill goes on after the page was closed, until it is ended. */
const loadDrill = (): Drill | null => {
  const d = load<Partial<Drill> | null>(KEYS.drill, null);
  const ids = Array.isArray(d?.ids) ? d.ids.filter((id) => caseById(id)) : [];
  return ids.length ? { name: String(d!.name), ids, smart: d!.smart } : null;
};

export function App() {
  const [hash, setHash] = useState(location.hash);
  const [theme, setTheme] = useStored(KEYS.theme, () => load<string>(KEYS.theme, 'light'));
  const [drill, setDrill] = useStored<Drill | null>(KEYS.drill, loadDrill);
  /** Goes up after an import, so that the timer starts over with the new data. */
  const [restored, setRestored] = useState<{ count: number; notice: ImportNotice | null }>({ count: 0, notice: null });
  const [again, setAgain] = useState<Solve | null>(null);
  useEffect(() => {
    const update = () => {
      setHash(location.hash);
      // A repeated solve is offered once, when the timer opens.
      if (location.hash) {
        setAgain(null);
        setRestored((r) => ({ ...r, notice: null }));
      }
      scrollTo(0, 0);
    };
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    // Colours the title bar of the installed app.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#15171a' : '#ffffff');
  }, [theme]);
  const shared = { dark: theme === 'dark', onDark: (dark: boolean) => setTheme(dark ? 'dark' : 'light') };
  if (hash === '#microphone') return <MicrophoneTest {...shared} />;
  const startDrill = (next: Drill) => {
    setDrill(next);
    location.hash = '';
  };
  if (hash === '#algorithms') return <Algorithms onDrill={startDrill} />;
  if (hash === '#analytics')
    return (
      <Analytics
        onDrill={startDrill}
        onRetry={(solve) => {
          setAgain(solve);
          location.hash = '';
        }}
      />
    );
  const onImported = (notice: ImportNotice | null) => {
    setTheme(load<string>(KEYS.theme, 'light'));
    // Without a notice something was undone, which can bring a drill back.
    setDrill(notice ? null : loadDrill());
    setAgain(null);
    setRestored((r) => ({ count: r.count + 1, notice }));
  };
  return <Timer key={restored.count} notice={restored.notice} onImported={onImported} {...shared} again={again} drill={drill} onEndDrill={() => setDrill(null)} />;
}
