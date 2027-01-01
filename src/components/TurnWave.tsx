import type { MicEngine, Snippet } from '../core/audioDetection/micEngine';
import { Canvas } from './Scope';

/** Length of the running picture. */
const LIVE_MS = 2000;
/** Part of it that lies after the turn when it stops. */
export const AFTER_MS = 150;
/** Shown on each side of the turn after zooming in. Wide enough to see a start that was missed. */
const ZOOM_MS = 120;
/** The stopped picture stays like this for a moment, then zooms in. */
const HOLD_MS = 600;
const ZOOM_TIME_MS = 450;

export interface Heard {
  /** Detected start without the user's correction. */
  frame: number;
  snippet: Snippet;
  /** When the picture stopped, on the `performance.now()` clock. */
  at: number;
}

/** Copies what the running picture showed, for a turn heard at `frame`. */
export const freeze = (engine: MicEngine, frame: number): Heard => ({
  frame,
  snippet: engine.snippet(frame, LIVE_MS - AFTER_MS, AFTER_MS),
  at: performance.now(),
});

/** First and last sample position on screen. */
function view({ frame, snippet, at }: Heard): [number, number] {
  const t = Math.min(1, Math.max(0, (performance.now() - at - HOLD_MS) / ZOOM_TIME_MS));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const k = calm ? Math.ceil(t) : 1 - (1 - t) ** 3;
  const ms = snippet.sampleRate / 1000;
  const from = LIVE_MS - AFTER_MS + (ZOOM_MS - (LIVE_MS - AFTER_MS)) * k;
  const to = AFTER_MS + (ZOOM_MS - AFTER_MS) * k;
  return [frame - from * ms, frame + to * ms];
}

interface Props {
  engine: MicEngine | null;
  /** Stops the picture at this turn. */
  heard: Heard | null;
  detectedFrame: number;
  marked: number | null;
  onMark: (frame: number) => void;
}

/** Sound running past until a turn is heard. Then it stops, and a tap marks where the turn really began. */
export function TurnWave({ engine, heard, detectedFrame, marked, onMark }: Props) {
  return (
    <button
      type="button"
      data-shortcuts
      disabled={!heard}
      aria-label={heard ? 'Mark the real start of the turn' : 'Live sound'}
      className="relative block w-full disabled:cursor-default disabled:opacity-100!"
      onClick={(e) => {
        if (!heard || e.detail === 0) return; // keyboard activation has no position
        const box = e.currentTarget.getBoundingClientRect();
        const [from, to] = view(heard);
        onMark(Math.round(from + ((e.clientX - box.left) / box.width) * (to - from)));
      }}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        if (!d || !heard) return;
        e.preventDefault();
        const ms = heard.snippet.sampleRate / 1000;
        const limit = ZOOM_MS * ms;
        onMark(Math.round(Math.min(heard.frame + limit, Math.max(heard.frame - limit, (marked ?? detectedFrame) + d * ms))));
      }}
    >
      <Canvas
        live={engine !== null || heard !== null}
        label={heard ? 'Sound of the turn' : 'Live sound'}
        className="h-36"
        draw={(g, w, h, color) => {
          if (!heard && !engine) return;
          const samples = heard ? heard.snippet.samples : engine!.samples;
          const first = heard ? heard.snippet.startFrame : engine!.endFrame - samples.length;
          const [from, to] = heard ? view(heard) : [engine!.endFrame - (LIVE_MS / 1000) * engine!.sampleRate, engine!.endFrame];
          const at = (x: number) => Math.floor(from + (x / w) * (to - from)) - first;
          const tops = Array.from({ length: Math.ceil(w) }, (_, x) => {
            let top = 0;
            const end = Math.max(at(x) + 1, at(x + 1));
            for (let i = Math.max(0, at(x)); i < end && i < samples.length; i++) top = Math.max(top, Math.abs(samples[i]));
            return top;
          });
          const peak = Math.max(0.02, ...tops);
          g.fillStyle = color('mut');
          // The square root lifts quiet sounds, so that a soft start can be seen next to a loud turn.
          tops.forEach((v, x) => {
            const y = Math.max(0.5, Math.sqrt(v / peak) * (h / 2 - 22));
            g.fillRect(x, h / 2 - y, 1, y * 2);
          });
          if (!heard) return;
          const line = (frame: number, c: string, text: string, y: number) => {
            const x = ((frame - from) / (to - from)) * w;
            g.fillStyle = color(c);
            g.fillRect(x - 1, 0, 2, h);
            g.fillStyle = color('ink');
            g.font = '500 13px "Rubik Variable", sans-serif';
            const width = g.measureText(text).width;
            g.fillText(text, x + 6 + width > w ? x - 6 - width : x + 6, y);
          };
          line(detectedFrame, 'rec', 'Detected', 15);
          if (marked !== null) line(marked, 'bad', 'Your mark', h - 6);
        }}
      />
    </button>
  );
}
