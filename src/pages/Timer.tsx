import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IconButton } from '../components/Controls';
import type { ImportNotice } from '../components/DataSection';
import { MicDialog } from '../components/MicDialog';
import { HistoryIcon, MicIcon, MicOffIcon, SettingsIcon } from '../components/icons';
import { Nav } from '../components/Nav';
import { RecentPanel } from '../components/RecentPanel';
import { SettingsPanel } from '../components/SettingsPanel';
import { SolveDialog } from '../components/SolveDialog';
import { DEFAULT_CONFIG, type DetectorConfig } from '../core/audioDetection/detector';
import type { DetectedTurn } from '../core/audioDetection/micEngine';
import { load } from '../core/audioDetection/trials';
import { microphoneAllowed, useMicrophone } from '../core/audioDetection/useMicrophone';
import { algorithmFrom, caseById, CASES, pickCase, scrambleFor, type Angle, type ZbllCase } from '../core/cube/cases';
import { newId } from '../core/id';
import { mainAlgorithm, profileId, setKnownMs, type Library } from '../core/library/library';
import { useLibrary } from '../core/library/useLibrary';
import { pickWeighted, smartWeights } from '../core/stats/training';
import { KEYS, loadTimerSettings, useStored, type TimerSettings } from '../core/settings';
import { formatMs, sessionFor, timesOf, type Solve } from '../core/solves/solve';
import { useSolves } from '../core/solves/useSolves';
import { IDLE, press, turnHeard, type Measured, type TimerState } from '../core/timer/machine';

interface Task {
  case: ZbllCase;
  angle: Angle;
  scramble: string;
}
/** Cases to practise for now, without changing the selection. */
export interface Drill {
  name: string;
  ids: string[];
  /** Cases that need it come up more often. */
  smart?: boolean;
  /** Id of the first case. The timer opens before past solves are loaded, so it is chosen beforehand. */
  first?: string;
}

/** Null when there is nothing to practise. */
function nextTask(s: TimerSettings, library: Library, drill: Drill | null, solves: readonly Solve[], previous?: Task | null): Task | null {
  const profile = library.profiles[profileId(s.mode, s.hand)];
  const ids = new Set(drill?.ids ?? profile.selected);
  const pool = CASES.filter((x) => ids.has(x.id));
  const last = previous?.case.id;
  const mine = solves.filter((x) => x.mode === s.mode && x.hand === s.hand);
  const first = previous === undefined && drill?.first ? caseById(drill.first) : undefined;
  const c = first ?? (drill?.smart ? pickWeighted(pool, smartWeights(pool, mine, profile, Date.now()), last) : pickCase(pool, last));
  if (!c) return null;
  // Any side, as in a real solve. The chosen viewing angles are only for pictures and algorithms.
  const angle = Math.floor(Math.random() * 4) as Angle;
  return { case: c, angle, scramble: scrambleFor(c, angle) };
}

const taskOf = (s: Solve): Task | null => {
  const c = caseById(s.caseId);
  return c ? { case: c, angle: s.angle, scramble: s.scramble } : null;
};

const SIZES = {
  small: 'text-[clamp(64px,13vw,132px)] short:text-[64px]',
  medium: 'text-[clamp(84px,18vw,188px)] short:text-[84px]',
  large: 'text-[clamp(96px,23vw,240px)] short:text-[100px]',
};
const RECENT = 30;

type Panel = { name: 'settings' } | { name: 'microphone' } | { name: 'recent' } | { name: 'result'; solve: Solve } | { name: 'edit'; solve: Solve } | null;

interface Props {
  dark: boolean;
  onDark: (dark: boolean) => void;
  drill: Drill | null;
  onEndDrill: () => void;
  /** A past solve to do again first. */
  again: Solve | null;
  /** Shown once after a backup was imported. */
  notice: ImportNotice | null;
  onImported: (notice: ImportNotice | null) => void;
}

export function Timer({ dark, onDark, drill, onEndDrill, again, notice, onImported }: Props) {
  const [settings, setSettings] = useStored(KEYS.timer, loadTimerSettings);
  const [config, setConfig] = useStored<DetectorConfig>(KEYS.config, () => ({ ...DEFAULT_CONFIG, ...load<Partial<DetectorConfig>>(KEYS.config, {}) }));
  const [offsetMs, setOffsetMs] = useStored(KEYS.offset, () => load(KEYS.offset, 0));
  const [device, setDevice] = useStored(KEYS.device, () => load(KEYS.device, ''));
  const ignoreMs = useMemo(() => load(KEYS.ignore, 200), []);
  const { solves, loaded, failed, put, remove } = useSolves();
  const [library, setLibrary] = useLibrary();
  const [task, setTask] = useState(() => (again && taskOf(again)) ?? nextTask(settings, library, drill, []));
  const [panel, setPanel] = useState<Panel>(null);
  const [undo, setUndo] = useState<{ text: string; run: () => void } | null>(
    notice && {
      text: notice.text,
      run: () => void notice.undo().then(() => onImported(null), () => setUndo({ text: 'Undo failed. Nothing was changed.', run: () => {} })),
    },
  );
  const [now, setNow] = useState(0);

  // Events can arrive between renders, so the live timer state is kept in a ref.
  const live = useRef<TimerState>(IDLE);
  const [timer, setTimer] = useState<TimerState>(IDLE);
  const move = useCallback((next: TimerState) => {
    live.current = next;
    setTimer(next);
  }, []);

  /** The microphone dialog listens here. */
  const listener = useRef<((turn: DetectedTurn) => void) | null>(null);
  const heard = useCallback(
    (turn: DetectedTurn) => {
      listener.current?.(turn);
      move(turnHeard(live.current, turn.time, offsetMs, ignoreMs));
    },
    [move, offsetMs, ignoreMs],
  );
  const mic = useMicrophone(config, offsetMs, heard);
  const { start: startMic, stop: stopMic } = mic;

  useEffect(() => {
    if (settings.split === 'manual') return stopMic();
    let active = true;
    void microphoneAllowed().then((ok) => {
      if (active && ok) void startMic(load(KEYS.device, '') || undefined);
    });
    return () => {
      active = false;
    };
  }, [settings.split, startMic, stopMic]);

  const method = settings.split === 'microphone' && mic.status === 'ready' ? 'microphone' : 'manual';

  const finish = (m: Measured) => {
    if (!task) return;
    const timestamp = Date.now();
    const solve: Solve = {
      id: newId(),
      sessionId: sessionFor(timestamp),
      caseId: task.case.id,
      scramble: task.scramble,
      angle: task.angle,
      algorithm: algorithmFrom(task.case, mainAlgorithm(library, profileId(settings.mode, settings.hand), task.case), task.angle),
      mode: settings.mode,
      hand: settings.hand,
      ...timesOf(m),
      timestamp,
      timingMethod: m.method,
      corrected: false,
      status: 'valid',
    };
    setPanel({ name: 'result', solve });
  };

  const tap = (time: number) => {
    if (!task) return;
    setUndo(null);
    const next = press(live.current, time, method);
    if (next.state.phase === 'recognition' && live.current.phase === 'idle') setNow(time);
    move(next.state);
    if (next.result) finish(next.result);
  };

  // Space works anywhere on the timer, unless a panel is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (panel) return;
      if (e.code === 'Escape' && live.current.phase !== 'idle') return move(IDLE);
      if (e.code !== 'Space') return;
      e.preventDefault();
      if (e.type === 'keydown' && !e.repeat) tap(e.timeStamp);
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    return () => {
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
    };
  });

  const running = timer.phase !== 'idle';
  useEffect(() => {
    if (!running) return;
    let id = requestAnimationFrame(function tick() {
      setNow(performance.now());
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [running]);

  const change = (patch: Partial<TimerSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    // Another profile practises other cases.
    if ((patch.mode || patch.hand) && !drill) setTask(nextTask(next, library, null, solves));
  };

  const retry = (s: Solve) => {
    setTask(taskOf(s) ?? task);
    setPanel(null);
  };

  const profile = `${settings.mode} · ${settings.hand === 'left' ? 'Left' : 'Right'}`;
  const mine = solves.filter((s) => s.mode === settings.mode && s.hand === settings.hand);
  const last = panel?.name === 'result' ? panel.solve : mine.at(-1);

  const d = settings.decimals;
  let total = formatMs(last?.totalMs ?? 0, d);
  let recognition = formatMs(last ? last.recognitionMs : 0, d);
  let execution = formatMs(last ? last.executionMs : 0, d);
  if (timer.phase !== 'idle') {
    const elapsed = Math.max(0, now - timer.start);
    const split = timer.phase === 'execution' ? timer.split - timer.start : elapsed;
    total = formatMs(elapsed, d);
    recognition = formatMs(split, d);
    execution = formatMs(Math.max(0, elapsed - split), d);
  }

  const prompt = !task
    ? 'No cases selected'
    : timer.phase === 'idle'
      ? ''
      : timer.phase === 'execution'
        ? 'Press or tap to stop'
        : timer.method === 'microphone'
          ? 'Your first turn starts execution'
          : 'Press or tap when you start turning';

  const micOn = method === 'microphone';
  const micError = settings.split === 'microphone' && mic.error;
  const micStarting = mic.status === 'starting' || mic.status === 'calibrating';
  const micLabel = micOn ? 'Microphone is on' : micStarting ? 'Microphone is starting' : micError ? 'Microphone has a problem' : 'Microphone is off';

  return (
    <div className="flex min-h-dvh flex-col">
      <header className={`grid grid-cols-[44px_1fr_44px] items-center px-4 pt-[max(12px,env(safe-area-inset-top))] ${running ? 'invisible' : ''}`}>
        <IconButton label="Settings" onClick={() => setPanel({ name: 'settings' })}>
          <SettingsIcon />
        </IconButton>
        <p className="text-center font-medium">{profile}</p>
        <IconButton label="Recent solves" onClick={() => setPanel({ name: 'recent' })}>
          <HistoryIcon />
        </IconButton>
      </header>
      <div className={`flex min-h-11 flex-wrap items-center justify-center gap-x-3 px-5 text-center text-sm ${drill ? '' : 'low:hidden'} ${running ? 'invisible' : ''}`}>
        {drill && (
          <>
            <p className="font-medium">
              Drilling {drill.name}
            </p>
            <button
              type="button"
              className="btn"
              onClick={() => {
                onEndDrill();
                setTask(nextTask(settings, library, null, solves));
              }}
            >
              End drill
            </button>
          </>
        )}
      </div>

      <button
        type="button"
        aria-label={prompt || 'Scramble, then press Space or tap'}
        onPointerDown={(e) => {
          if (e.isPrimary && e.button === 0) tap(e.timeStamp);
        }}
        onClick={(e) => {
          // Enter and assistive technology click without a pointer.
          if (e.detail === 0) tap(e.timeStamp);
        }}
        className="flex w-full flex-1 touch-manipulation flex-col items-center justify-evenly gap-4 px-5 low:gap-2 short:gap-1 outline-offset-[-6px] select-none"
      >
        <span
          data-testid="scramble"
          className={`max-w-[760px] text-center text-[clamp(18px,2.4vw,28px)] leading-normal font-medium text-balance [word-spacing:0.25em] ${running ? 'invisible' : ''}`}
        >
          {task?.scramble}
        </span>
        <span className="grid justify-items-center gap-7 low:gap-4 short:flex short:items-center short:gap-10">
          <span data-testid="total" className={`leading-none font-semibold tracking-[-0.03em] tabular-nums ${SIZES[settings.size]}`}>
            {total}
          </span>
          <span className="grid grid-cols-2 gap-[clamp(32px,7vw,88px)]">
            <Part label="Recognition" value={recognition} bar="bg-rec" dim={timer.phase === 'execution'} />
            <Part label="Execution" value={execution} bar="bg-exe" dim={timer.phase === 'recognition'} />
          </span>
        </span>
        <span data-testid="prompt" className="min-h-6 text-center font-medium">{prompt}</span>
      </button>

      <footer className={`relative grid min-h-20 content-center justify-items-center gap-2 px-18 py-3 text-center short:min-h-12 short:py-1 ${running ? 'invisible' : ''}`}>
        {failed && (
          <p role="alert" className="text-sm text-bad">
            Solves cannot be saved in this browser. They will be lost when the page closes.
          </p>
        )}
        {!task ? (
          <a href="#algorithms" className="btn-main grid place-items-center">
            Choose cases
          </a>
        ) : (
          undo && (
            <p role="status" className="flex items-center gap-3">
              {undo.text}
              <button
                type="button"
                className="btn"
                onClick={() => {
                  undo.run();
                  setUndo(null);
                }}
              >
                Undo
              </button>
            </p>
          )
        )}
        <button
          type="button"
          aria-label={`${micLabel}. Open microphone test`}
          title={micLabel}
          onClick={() => setPanel({ name: 'microphone' })}
          className={`absolute right-4 bottom-3 grid size-11 place-items-center rounded-[10px] hover:bg-soft short:bottom-1 ${
            micOn ? 'text-exe' : micError ? 'text-bad' : 'text-mut'
          } ${micStarting ? 'animate-pulse' : ''}`}
        >
          {micOn || micStarting ? <MicIcon /> : <MicOffIcon />}
        </button>
      </footer>
      <Nav current="Timer" hidden={running} />

      {panel?.name === 'settings' && (
        <SettingsPanel
          settings={settings}
          onChange={change}
          dark={dark}
          onDark={onDark}
          knownMs={library.profiles[profileId(settings.mode, settings.hand)].knownMs}
          onKnownMs={(ms) => setLibrary((lib) => setKnownMs(lib, profileId(settings.mode, settings.hand), ms))}
          config={config}
          onConfig={setConfig}
          offsetMs={offsetMs}
          onOffset={setOffsetMs}
          mic={mic}
          onMicStart={() => void startMic(device || undefined)}
          onDevice={(id) => {
            setDevice(id);
            void startMic(id);
          }}
          onImported={onImported}
          onClose={() => setPanel(null)}
        />
      )}
      {panel?.name === 'microphone' && (
        <MicDialog
          mic={mic}
          onStart={() => {
            if (settings.split === 'manual') change({ split: 'microphone' });
            void startMic(device || undefined);
          }}
          onStop={() => change({ split: 'manual' })}
          onDevice={(id) => {
            setDevice(id);
            void startMic(id);
          }}
          config={config}
          onConfig={setConfig}
          offsetMs={offsetMs}
          onOffset={setOffsetMs}
          listener={listener}
          onClose={() => setPanel(null)}
        />
      )}
      {panel?.name === 'recent' && loaded && (
        <RecentPanel
          solves={mine.slice(-RECENT).reverse()}
          total={mine.length}
          profile={profile}
          decimals={d}
          onOpen={(solve) => setPanel({ name: 'edit', solve })}
          onClose={() => setPanel(null)}
        />
      )}
      {(panel?.name === 'result' || panel?.name === 'edit') && (
        <SolveDialog
          key={panel.solve.id + panel.name}
          solve={panel.solve}
          saved={panel.name === 'edit'}
          decimals={d}
          onSave={(solve) => {
            put(solve);
            if (panel.name === 'edit') return setPanel({ name: 'recent' });
            setTask(nextTask(settings, library, drill, [...solves, solve], task));
            setPanel(null);
          }}
          onStatus={
            panel.name === 'edit'
              ? (solve) => {
                  put(solve);
                  setPanel({ name: 'edit', solve });
                }
              : undefined
          }
          onDelete={() => {
            const { solve, name } = panel;
            if (name === 'edit') {
              remove(solve.id);
              setUndo({ text: 'Solve deleted.', run: () => put(solve) });
            } else {
              const old = task;
              setTask(nextTask(settings, library, drill, solves, task));
              setUndo({
                text: 'Result not saved.',
                run: () => {
                  setTask(old);
                  setPanel({ name: 'result', solve });
                },
              });
            }
            setPanel(null);
          }}
          onRetry={() => retry(panel.solve)}
          onClose={() => setPanel({ name: 'recent' })}
        />
      )}
    </div>
  );
}

function Part({ label, value, bar, dim }: { label: string; value: string; bar: string; dim: boolean }) {
  return (
    <span data-testid={label.toLowerCase()} className={`block text-center ${dim ? 'opacity-50' : ''}`}>
      <span className="block text-[34px] leading-tight font-medium tabular-nums">{value}</span>
      <span className={`my-2 block h-1 rounded-sm ${bar}`} />
      <span className="text-sm text-mut">{label}</span>
    </span>
  );
}
