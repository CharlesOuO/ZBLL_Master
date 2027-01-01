import { useCallback, useEffect, useRef, useState } from 'react';
import { Shortcut, Slider } from '../components/Controls';
import { download } from '../core/download';
import { newId } from '../core/id';
import { KEYS } from '../core/settings';
import { Scope } from '../components/Scope';
import { SnippetView } from '../components/SnippetView';
import { DEFAULT_CONFIG, type DetectorConfig } from '../core/audioDetection/detector';
import { listMicrophones, MIC_ERRORS, MicEngine, MicStartError, type DetectedTurn, type MicError, type Snippet } from '../core/audioDetection/micEngine';
import { FALSE_CAUSES, load, save, summarize, toCsv, type FalseCause, type Trial, type Verdict } from '../core/audioDetection/trials';

const CALIBRATION_SECONDS = 2;
const QUIET_SECONDS = 30;

type Phase =
  | { name: 'idle' }
  | { name: 'armed'; at: number }
  | { name: 'review'; turn: DetectedTurn; at: number; snippet: Snippet | null; marked: number | null }
  | { name: 'quiet'; endsAt: number; count: number }
  | { name: 'quietDone'; count: number };

export function MicrophoneTest({ dark, onDark }: { dark: boolean; onDark: (dark: boolean) => void }) {
  const [config, setConfig] = useState<DetectorConfig>(() => ({ ...DEFAULT_CONFIG, ...load<Partial<DetectorConfig>>(KEYS.config, {}) }));
  const [ignoreMs, setIgnoreMs] = useState(() => load(KEYS.ignore, 200));
  const [offsetMs, setOffsetMs] = useState(() => load(KEYS.offset, 0));
  const [trials, setTrials] = useState<Trial[]>(() => load<Trial[]>(KEYS.trials, []));
  const [engine, setEngine] = useState<MicEngine | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<MicError | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [calibrating, setCalibrating] = useState(false);
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const [heard, setHeard] = useState(0);
  const [now, setNow] = useState(0);
  const [removed, setRemoved] = useState<Trial[] | null>(null);
  const phaseRef = useRef(phase);
  const engineRef = useRef<MicEngine | null>(null);
  const ignoreRef = useRef(ignoreMs);
  const startButton = useRef<HTMLButtonElement>(null);

  const go = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  useEffect(() => {
    save(KEYS.config, config);
    engineRef.current?.setConfig(config);
  }, [config]);
  useEffect(() => {
    save(KEYS.ignore, ignoreMs);
    ignoreRef.current = ignoreMs;
  }, [ignoreMs]);
  useEffect(() => {
    save(KEYS.offset, offsetMs);
    if (engineRef.current) engineRef.current.offsetMs = offsetMs;
  }, [offsetMs]);
  useEffect(() => save(KEYS.trials, trials), [trials]);
  useEffect(() => () => engineRef.current?.stop(), []);

  const stop = useCallback(() => {
    engineRef.current?.stop();
    engineRef.current = null;
    setEngine(null);
    setCalibrating(false);
    go({ name: 'idle' });
  }, [go]);

  const calibrate = (e: MicEngine) => {
    setCalibrating(true);
    e.calibrate(CALIBRATION_SECONDS);
  };

  const start = async (deviceId?: string) => {
    stop();
    setStarting(true);
    setError(null);
    try {
      const e = await MicEngine.start(config, deviceId);
      e.offsetMs = offsetMs;
      e.onCalibrated = () => setCalibrating(false);
      e.onEnded = () => {
        stop();
        setError('missing');
      };
      e.onTurn = (turn) => {
        setHeard((n) => n + 1);
        const p = phaseRef.current;
        if (p.name === 'quiet') go({ ...p, count: p.count + 1 });
        if (p.name !== 'armed' || turn.time - e.offsetMs < p.at + ignoreRef.current) return;
        const review: Phase = { name: 'review', turn, at: p.at, snippet: null, marked: null };
        go(review);
        // Wait for the rest of the sound before copying it.
        setTimeout(() => {
          const current = phaseRef.current;
          if (current.name === 'review' && current.turn === turn) go({ ...current, snippet: e.snippet(turn.frame, 40, 80) });
        }, 130);
      };
      engineRef.current = e;
      setEngine(e);
      setHeard(0);
      calibrate(e);
      setDevices(await listMicrophones());
    } catch (e) {
      setError(e instanceof MicStartError ? e.reason : 'failed');
    } finally {
      setStarting(false);
    }
  };

  const ticking = phase.name === 'armed' || phase.name === 'quiet';
  useEffect(() => {
    if (!ticking) return;
    let id = 0;
    const tick = () => {
      const t = performance.now();
      setNow(t);
      const p = phaseRef.current;
      if (p.name === 'quiet' && t >= p.endsAt) go({ name: 'quietDone', count: p.count });
      else id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, [ticking, go]);

  const record = useCallback(
    (verdict: Verdict, cause?: FalseCause) => {
      const e = engineRef.current;
      const p = phaseRef.current;
      if (!e || (p.name !== 'armed' && p.name !== 'review')) return;
      const trial: Trial = {
        id: newId(),
        at: Date.now(),
        verdict,
        cause,
        microphone: e.label,
        noiseDb: e.noiseDb,
        config,
        offsetMs: e.offsetMs,
      };
      if (p.name === 'review') {
        trial.detectedMs = Math.max(0, p.turn.time - p.at);
        if (verdict === 'correct' && p.marked !== null) trial.errorMs = ((p.turn.frame - p.marked) / e.sampleRate) * 1000;
      }
      setTrials((t) => [...t, trial]);
      setRemoved(null);
      go({ name: 'idle' });
      setTimeout(() => startButton.current?.focus(), 0);
    },
    [config, go],
  );

  const arm = (time: number) => go({ name: 'armed', at: time });

  // Space starts a trial from anywhere on the page, except while using another control.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || !engineRef.current || calibrating) return;
      const target = e.target as HTMLElement;
      if (target.closest('input, select, summary, a') || target.closest('button:not([data-shortcuts])')) return;
      const p = phaseRef.current.name;
      if (e.code === 'Space') {
        e.preventDefault();
        if (p === 'idle' || p === 'quietDone') arm(e.timeStamp);
      } else if (e.code === 'Enter' && p === 'review') {
        e.preventDefault();
        record('correct');
      } else if (e.code === 'Escape' && p !== 'idle') go({ name: 'idle' });
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  const exportCsv = () => download('zbll-microphone-trials.csv', 'text/csv', toCsv(trials));

  const sum = summarize(trials);
  const ready = engine !== null && !calibrating;
  const seconds =
    phase.name === 'armed' ? (now - phase.at) / 1000 : phase.name === 'review' ? Math.max(0, phase.turn.time - phase.at) / 1000 : 0;
  const change = (patch: Partial<DetectorConfig>) => setConfig((c) => ({ ...c, ...patch }));
  const markError =
    phase.name === 'review' && phase.marked !== null && engine ? ((phase.turn.frame - phase.marked) / engine.sampleRate) * 1000 : null;

  return (
    <div className="mx-auto grid max-w-[1180px] gap-8 px-5 py-6">
      <header className="flex items-center justify-between gap-4">
        <div>
          <a href="#" className="text-sm font-medium text-rec underline underline-offset-4">
            Back to timer
          </a>
          <h1 className="text-[28px] leading-tight font-bold">Microphone test</h1>
          <p className="text-sm text-mut">Audio is analysed on this device. It is never saved or uploaded.</p>
        </div>
        <button
          type="button"
          aria-label={dark ? 'Use light theme' : 'Use dark theme'}
          onClick={() => onDark(!dark)}
          className="grid size-11 flex-none place-items-center rounded-[10px] hover:bg-soft"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {dark ? (
              <>
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2.5v2M12 19.5v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400" />
              </>
            ) : (
              <path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z" />
            )}
          </svg>
        </button>
      </header>

      {error && (
        <p role="alert" className="rounded-[10px] border border-bad px-4 py-3 text-bad">
          {MIC_ERRORS[error]}
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <main className="grid content-start gap-8">
          <section aria-label="Turn trial" className="grid min-h-64 content-center justify-items-center gap-4 text-center">
            {phase.name === 'quiet' || phase.name === 'quietDone' ? (
              <>
                <p className="text-[88px] leading-none font-semibold tabular-nums">{phase.count}</p>
                <p>
                  {phase.name === 'quiet'
                    ? `False triggers so far. Do not turn the cube for ${Math.max(0, Math.ceil((phase.endsAt - now) / 1000))} more seconds.`
                    : `False triggers in ${QUIET_SECONDS} seconds without turning.`}
                </p>
              </>
            ) : (
              <>
                <p className="text-[clamp(72px,14vw,128px)] leading-none font-semibold tracking-tight tabular-nums">{seconds.toFixed(3)}</p>
                <p role="status">
                  {!engine
                    ? 'Turn on the microphone to begin.'
                    : calibrating
                      ? 'Measuring room noise. Stay quiet for a moment.'
                      : phase.name === 'armed'
                        ? 'Listening. Make one turn.'
                        : phase.name === 'review'
                          ? 'Turn detected. Was that your first turn?'
                          : 'Hold the cube, start a trial, then make one turn.'}
                </p>
              </>
            )}

            <div className="flex flex-wrap justify-center gap-2">
              {!engine && (
                <button type="button" className="btn-main" disabled={starting} onClick={() => void start()}>
                  {starting ? 'Starting…' : 'Turn on microphone'}
                </button>
              )}
              {engine && (phase.name === 'idle' || phase.name === 'quietDone') && (
                <>
                  <button ref={startButton} type="button" data-shortcuts className="btn-main" disabled={!ready} onClick={(e) => arm(e.timeStamp)}>
                    Start trial
                    <Shortcut>Space</Shortcut>
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={!ready}
                    onClick={() => go({ name: 'quiet', endsAt: performance.now() + QUIET_SECONDS * 1000, count: 0 })}
                  >
                    {QUIET_SECONDS} s false trigger check
                  </button>
                </>
              )}
              {phase.name === 'armed' && (
                <button type="button" className="btn" onClick={() => record('missed')}>
                  I turned, nothing happened
                </button>
              )}
              {(phase.name === 'armed' || phase.name === 'quiet') && (
                <button type="button" className="btn" onClick={() => go({ name: 'idle' })}>
                  Cancel
                  <Shortcut>Esc</Shortcut>
                </button>
              )}
            </div>

            {phase.name === 'review' && (
              <div className="grid w-full gap-4 text-left">
                {phase.snippet && (
                  <SnippetView
                    snippet={phase.snippet}
                    detectedFrame={phase.turn.frame}
                    markedFrame={phase.marked}
                    onMark={(marked) => go({ ...phase, marked })}
                  />
                )}
                {markError !== null && (
                  <p className="tabular-nums">
                    Detected {Math.abs(markError).toFixed(1)} ms {markError < 0 ? 'early' : 'late'}.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="btn-main" onClick={() => record('correct')}>
                    Correct
                    <Shortcut>Enter</Shortcut>
                  </button>
                  <button type="button" className="btn" onClick={() => go({ name: 'idle' })}>
                    Discard
                  </button>
                </div>
                <div className="grid gap-2">
                  <p className="text-sm text-mut">False trigger? Choose what caused it.</p>
                  <div className="flex flex-wrap gap-2">
                    {FALSE_CAUSES.map((c) => (
                      <button key={c} type="button" className="btn" onClick={() => record('false', c)}>
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
          <Scope engine={engine} />
        </main>

        <aside aria-label="Detection settings" className="grid content-start gap-6">
          <div className="grid gap-2">
            <label htmlFor="device" className="font-medium">
              Microphone
            </label>
            <select
              id="device"
              className="field"
              value={engine?.deviceId ?? ''}
              disabled={!engine || starting}
              onChange={(e) => void start(e.target.value)}
            >
              {!engine && <option value="">Not connected</option>}
              {engine && !devices.some((d) => d.deviceId === engine.deviceId) && <option value={engine.deviceId}>{engine.label}</option>}
              {devices.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Microphone ${i + 1}`}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn" disabled={!ready} onClick={() => engine && calibrate(engine)}>
                Recalibrate
              </button>
              <button type="button" className="btn" disabled={!engine} onClick={stop}>
                Turn off
              </button>
            </div>
            <p className="text-sm text-mut tabular-nums">
              {ready
                ? `Room noise ${engine.noiseDb.toFixed(0)} dB. ${heard} sounds detected since start.`
                : 'Room noise is measured each time the microphone turns on.'}
            </p>
          </div>

          <Slider id="sensitivity" label="Sensitivity" value={config.sensitivity} min={0} max={100} unit="" onChange={(v) => change({ sensitivity: v })}>
            Raise it if quiet turns are missed.
          </Slider>
          <Slider
            id="share"
            label="Click sharpness"
            value={Math.round(config.minHighShare * 100)}
            min={0}
            max={90}
            unit="%"
            onChange={(v) => change({ minHighShare: v / 100 })}
          >
            Raise it if voices or table bumps trigger it.
          </Slider>
          <Slider id="offset" label="Timing offset" value={offsetMs} min={-100} max={100} unit=" ms" standard={0} onChange={setOffsetMs}>
            Negative moves the detected turn earlier, positive moves it later.
          </Slider>
          <Slider id="ignore" label="Ignore after start" value={ignoreMs} min={0} max={500} step={10} unit=" ms" onChange={setIgnoreMs}>
            Hides the sound of your press at the start.
          </Slider>
          <Slider id="debounce" label="Minimum gap" value={config.debounceMs} min={20} max={300} step={10} unit=" ms" onChange={(v) => change({ debounceMs: v })}>
            Sounds closer together count as one.
          </Slider>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setConfig(DEFAULT_CONFIG);
              setIgnoreMs(200);
              setOffsetMs(0);
            }}
          >
            Reset settings
          </button>
        </aside>
      </div>

      <section aria-labelledby="results" className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="results" className="text-lg font-semibold">
            Trial results
          </h2>
          <div className="flex flex-wrap gap-2">
            {removed && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setTrials(removed);
                  setRemoved(null);
                }}
              >
                Undo
              </button>
            )}
            <button type="button" className="btn" disabled={!trials.length} onClick={exportCsv}>
              Export CSV
            </button>
            <button
              type="button"
              className="btn"
              disabled={!trials.length}
              onClick={() => {
                setRemoved(trials);
                setTrials([]);
              }}
            >
              Clear all
            </button>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4">
          <Stat label="Trials" value={String(sum.total)} />
          <Stat label="False triggers" value={rate(sum.false, sum.total)} note={`${sum.false} of ${sum.total}`} />
          <Stat label="Missed turns" value={rate(sum.missed, sum.total)} note={`${sum.missed} of ${sum.total}`} />
          <Stat
            label="Median timing error"
            value={sum.medianError === null ? '–' : `${sum.medianError.toFixed(1)} ms`}
            note={`${sum.marked} marked by hand`}
          />
        </dl>
        {trials.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full tabular-nums">
              <thead>
                <tr className="text-left text-sm text-mut">
                  {['Result', 'Detected after', 'Timing error', ''].map((h, i) => (
                    <th key={i} scope="col" className={`border-b border-line py-2 font-normal ${i === 1 || i === 2 ? 'text-right' : ''}`}>
                      {h || <span className="sr-only">Delete</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {trials
                  .slice(-20)
                  .reverse()
                  .map((t) => (
                    <tr key={t.id}>
                      <td className="border-b border-line py-2">
                        {t.verdict === 'correct' ? 'Correct' : t.verdict === 'missed' ? 'Missed' : `False trigger: ${t.cause}`}
                      </td>
                      <td className="border-b border-line py-2 text-right">{t.detectedMs === undefined ? '–' : `${(t.detectedMs / 1000).toFixed(3)} s`}</td>
                      <td className="border-b border-line py-2 text-right">{t.errorMs === undefined ? '–' : `${t.errorMs.toFixed(1)} ms`}</td>
                      <td className="border-b border-line py-1 text-right">
                        <button
                          type="button"
                          aria-label="Delete this trial"
                          className="size-11 rounded-[10px] text-xl leading-none hover:bg-soft"
                          onClick={() => {
                            setRemoved(trials);
                            setTrials(trials.filter((x) => x.id !== t.id));
                          }}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {trials.length > 20 && <p className="pt-2 text-sm text-mut">Showing the latest 20. The CSV has all {trials.length}.</p>}
          </div>
        )}
      </section>
    </div>
  );
}

const rate = (n: number, total: number) => (total ? `${((n / total) * 100).toFixed(0)}%` : '–');

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-sm text-mut">{label}</dt>
      <dd className="text-[32px] leading-tight font-semibold">{value}</dd>
      {note && <dd className="text-sm text-mut tabular-nums">{note}</dd>}
    </div>
  );
}
