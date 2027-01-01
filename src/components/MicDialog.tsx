import { useEffect, useState, type KeyboardEvent, type RefObject } from 'react';
import type { DetectorConfig } from '../core/audioDetection/detector';
import type { DetectedTurn } from '../core/audioDetection/micEngine';
import { judge, suggestedOffset } from '../core/audioDetection/turnCheck';
import type { useMicrophone } from '../core/audioDetection/useMicrophone';
import { IconButton, Slider } from './Controls';
import { Dialog } from './Dialog';
import { CloseIcon } from './icons';
import { MicControls } from './MicControls';
import { AFTER_MS, freeze, TurnWave, type Heard } from './TurnWave';

const RANGE_MS = 100;
/** Keys and mouse buttons make sounds too. */
const PRESS_SOUND_MS = 300;
/** Smaller corrections are within the accuracy of a tap. */
const WORTH_MS = 3;

interface Props {
  mic: ReturnType<typeof useMicrophone>;
  onStart: () => void;
  onStop: () => void;
  onDevice: (id: string) => void;
  config: DetectorConfig;
  onConfig: (config: DetectorConfig) => void;
  offsetMs: number;
  onOffset: (ms: number) => void;
  /** Receives every detected sound while the dialog is open. */
  listener: RefObject<((turn: DetectedTurn) => void) | null>;
  onClose: () => void;
}

const late = (ms: number) => (Math.round(ms) === 0 ? 'exactly on time' : `${Math.abs(Math.round(ms))} ms too ${ms > 0 ? 'late' : 'early'}`);

/** Opened from the microphone icon: state, and a short test of when a turn is detected. */
export function MicDialog({ mic, onStart, onStop, onDevice, config, onConfig, offsetMs, onOffset, listener, onClose }: Props) {
  const [heard, setHeard] = useState<Heard | null>(null);
  const [marked, setMarked] = useState<number | null>(null);
  /** Errors of the turns checked before this one. */
  const [checked, setChecked] = useState<number[]>([]);
  const { engine } = mic;
  const ready = mic.status === 'ready';

  // Another microphone, or none: start afresh.
  useEffect(() => {
    setHeard(null);
    setMarked(null);
  }, [engine]);

  // Waits for one turn, then keeps it until the user asks for the next.
  const waiting = ready && !heard;
  useEffect(() => {
    if (!waiting || !engine) return;
    let pressedAt = performance.now();
    let copy = 0;
    const onPress = (e: Event) => {
      pressedAt = e.timeStamp;
    };
    const types = ['pointerdown', 'pointerup', 'keydown', 'keyup'];
    for (const t of types) addEventListener(t, onPress, true);
    listener.current = (turn) => {
      if (copy || turn.time - engine.offsetMs < pressedAt + PRESS_SOUND_MS) return;
      const frame = turn.frame - Math.round((engine.offsetMs / 1000) * engine.sampleRate);
      // Wait for the rest of the sound before copying it.
      copy = window.setTimeout(() => setHeard(freeze(engine, frame)), AFTER_MS + 30);
    };
    return () => {
      clearTimeout(copy);
      listener.current = null;
      for (const t of types) removeEventListener(t, onPress, true);
    };
  }, [waiting, engine, listener]);

  const error = heard && marked !== null ? ((heard.frame - marked) / heard.snippet.sampleRate) * 1000 : null;
  const errors = error === null ? checked : [...checked, error];
  const best = suggestedOffset(errors);
  const used = errors.filter((e) => judge(e) === 'turn').length;
  const verdict = error === null ? null : judge(error);

  const next = () => {
    setChecked(errors);
    setHeard(null);
    setMarked(null);
  };
  // Space asks for the next turn, unless it belongs to another control.
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== 'Space' || (e.target as HTMLElement).closest('button:not([data-shortcuts]), select, a')) return;
    e.preventDefault();
    if (e.type === 'keydown' && !e.repeat && heard) next();
  };

  const message = !ready
    ? mic.status === 'off'
      ? 'Turn on the microphone to run the test.'
      : 'Measuring room noise. Stay quiet for a moment.'
    : !heard
      ? 'Listening. Turn one side of your cube.'
      : verdict === null
        ? 'Turn heard. Tap where it really starts.'
        : verdict === 'missedStart'
          ? 'The start was too quiet, so a later sound was used. Raise the sensitivity, then try again.'
          : verdict === 'otherSound'
            ? 'Another sound came before the turn. Lower the sensitivity, then try again.'
            : `This turn was detected ${late(error! + offsetMs)}.`;

  return (
    <Dialog label="Microphone" onClose={onClose} onKeyDown={onKey} onKeyUp={onKey}>
      <div className="flex items-center justify-between">
        <h2 className="text-[22px] leading-tight font-bold">Microphone {ready ? 'on' : mic.status === 'off' ? 'off' : 'starting'}</h2>
        <IconButton label="Close" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </div>

      <section aria-label="Turn test" className="grid gap-3">
        <div className="flex items-baseline justify-between">
          <h3 className="font-medium">Turn test</h3>
          <span className="text-sm text-mut">{heard ? 'Paused' : engine ? 'Live, last 2 seconds' : ''}</span>
        </div>
        <TurnWave
          engine={engine}
          heard={heard}
          detectedFrame={heard ? heard.frame + Math.round((offsetMs / 1000) * heard.snippet.sampleRate) : 0}
          marked={marked}
          onMark={setMarked}
        />
        <p role="status" className="min-h-6 font-medium">
          {message}
        </p>
        <p className="text-sm text-mut">
          {heard
            ? 'The blue line is the moment the timer would use. Arrow keys move your mark by 1 ms.'
            : 'The sound runs until a turn is heard, then it stops. If it does not stop, raise the sensitivity.'}
        </p>
        {heard && (
          <div className="flex flex-wrap gap-2">
            {verdict === 'turn' && best !== null && Math.abs(best - offsetMs) >= WORTH_MS && (
              <button type="button" className="btn-main" onClick={() => onOffset(best)}>
                Set offset to {best} ms
              </button>
            )}
            <button type="button" className="btn" onClick={next}>
              Try another turn
            </button>
          </div>
        )}
        {verdict === 'turn' && used > 1 && <p className="text-sm text-mut">Based on {used} turns.</p>}
      </section>

      <Slider id="offset" label="Timing offset" value={offsetMs} min={-RANGE_MS} max={RANGE_MS} unit=" ms" standard={0} onChange={onOffset}>
        Negative moves the first turn earlier. The Detected line moves along.
      </Slider>
      <Slider id="sensitivity" label="Sensitivity" value={config.sensitivity} min={0} max={100} unit="" onChange={(sensitivity) => onConfig({ ...config, sensitivity })}>
        Raise it if quiet turns are missed.
      </Slider>
      <MicControls mic={mic} onStart={onStart} onDevice={onDevice} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a href="#microphone" className="font-medium text-rec underline underline-offset-4">
          Open detailed test
        </a>
        {engine && (
          <button type="button" className="btn" onClick={onStop}>
            Turn off microphone
          </button>
        )}
      </div>
    </Dialog>
  );
}
