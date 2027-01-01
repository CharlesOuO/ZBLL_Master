import type { Snippet } from '../core/audioDetection/micEngine';
import { Canvas } from './Scope';

interface Props {
  snippet: Snippet;
  detectedFrame: number;
  markedFrame: number | null;
  onMark: (frame: number) => void;
}

/** Zoomed audio around a detection. Clicking marks where the turn really began. */
export function SnippetView({ snippet, detectedFrame, markedFrame, onMark }: Props) {
  const { samples, startFrame, sampleRate } = snippet;
  const step = Math.round(sampleRate / 1000);
  return (
    <div className="grid gap-1.5">
      <p className="text-sm text-mut">
        Tap where the turn really starts to measure the timing error. Arrow keys move the mark by 1 ms.
      </p>
      <button
        type="button"
        data-shortcuts
        aria-label="Mark the real start of the turn"
        className="relative block w-full"
        onClick={(e) => {
          if (e.detail === 0) return; // keyboard activation has no position
          const box = e.currentTarget.getBoundingClientRect();
          onMark(startFrame + Math.round(((e.clientX - box.left) / box.width) * samples.length));
        }}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
          if (!d) return;
          e.preventDefault();
          onMark(Math.min(startFrame + samples.length, Math.max(startFrame, (markedFrame ?? detectedFrame) + d * step)));
        }}
      >
        <Canvas
          live={false}
          label="Audio around the detected turn"
          className="h-32"
          draw={(g, w, h, color) => {
            let peak = 0.002;
            for (const v of samples) peak = Math.max(peak, Math.abs(v));
            g.strokeStyle = color('mut');
            g.beginPath();
            // The square root lifts quiet sounds, so that a soft start can be seen next to a loud turn.
            samples.forEach((v, i) => g.lineTo((i / samples.length) * w, h / 2 - Math.sign(v) * Math.sqrt(Math.abs(v) / peak) * (h / 2 - 20)));
            g.stroke();
            const line = (frame: number, c: string, text: string, y: number) => {
              const x = ((frame - startFrame) / samples.length) * w;
              g.fillStyle = color(c);
              g.fillRect(x - 1, 0, 2, h);
              g.fillStyle = color('ink');
              g.font = '500 13px "Rubik Variable", sans-serif';
              g.fillText(text, x + 6, y);
            };
            line(detectedFrame, 'rec', 'Detected', 15);
            if (markedFrame !== null) line(markedFrame, 'bad', 'Your mark', h - 6);
          }}
        />
      </button>
    </div>
  );
}
