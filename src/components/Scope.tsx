import { useEffect, useRef } from 'react';
import { HOP } from '../core/audioDetection/detector';
import type { MicEngine } from '../core/audioDetection/micEngine';

type Draw = (g: CanvasRenderingContext2D, w: number, h: number, color: (name: string) => string) => void;

/** Sizes the canvas to its box and redraws every frame while `live`. */
export function Canvas({ draw, live, label, className }: { draw: Draw; live: boolean; label: string; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(draw);
  latest.current = draw;
  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    let id = 0;
    const paint = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const style = getComputedStyle(canvas);
      latest.current(g, w, h, (name) => style.getPropertyValue(`--${name}`));
      if (live) id = requestAnimationFrame(paint);
    };
    paint();
    const resize = new ResizeObserver(() => !live && paint());
    resize.observe(canvas);
    return () => {
      cancelAnimationFrame(id);
      resize.disconnect();
    };
  }, [live, draw]);
  return <canvas ref={ref} role="img" aria-label={label} className={`block w-full rounded-[10px] bg-soft ${className}`} />;
}

const DB_MIN = -100;
const DB_MAX = -10;

export function Scope({ engine }: { engine: MicEngine | null }) {
  const live = engine !== null;

  const markers = (g: CanvasRenderingContext2D, w: number, h: number, color: string) => {
    if (!engine) return;
    g.fillStyle = color;
    for (const t of engine.turns) g.fillRect(w - ((engine.endFrame - t.frame) / engine.samples.length) * w, 0, 2, h);
  };

  const wave: Draw = (g, w, h, color) => {
    if (!engine) return;
    const s = engine.samples;
    let peak = 0.02;
    for (let i = 0; i < s.length; i += 4) peak = Math.max(peak, Math.abs(s[i]));
    g.fillStyle = color('mut');
    for (let x = 0; x < w; x++) {
      let lo = 0;
      let hi = 0;
      const end = Math.floor(((x + 1) / w) * s.length);
      for (let i = Math.floor((x / w) * s.length); i < end; i++) {
        if (s[i] < lo) lo = s[i];
        else if (s[i] > hi) hi = s[i];
      }
      const k = (h / 2 - 4) / peak;
      g.fillRect(x, h / 2 - hi * k, 1, Math.max(1, (hi - lo) * k));
    }
    markers(g, w, h, color('rec'));
  };

  const level: Draw = (g, w, h, color) => {
    if (!engine) return;
    const y = (db: number) => h - ((Math.min(DB_MAX, Math.max(DB_MIN, db)) - DB_MIN) / (DB_MAX - DB_MIN)) * h;
    const l = engine.levels;
    g.fillStyle = color('exe');
    for (let x = 0; x < w; x++) {
      let top = DB_MIN;
      const end = Math.floor(((x + 1) / w) * l.length);
      for (let i = Math.floor((x / w) * l.length); i < end; i++) top = Math.max(top, l[i]);
      g.fillRect(x, y(top), 1, h - y(top));
    }
    markers(g, w, h, color('rec'));
    const t = y(engine.thresholdDb);
    g.strokeStyle = color('ink');
    g.lineWidth = 1.5;
    g.setLineDash([6, 4]);
    g.beginPath();
    g.moveTo(0, t);
    g.lineTo(w, t);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = color('ink');
    g.font = '500 13px "Rubik Variable", sans-serif';
    g.fillText(`Threshold ${engine.thresholdDb.toFixed(0)} dB`, 8, t > 24 ? t - 7 : t + 18);
  };

  const bins = useRef(new Uint8Array(1024));
  const spectrum: Draw = (g, w, h, color) => {
    if (!engine) return;
    engine.analyser.getByteFrequencyData(bins.current);
    const bars = Math.min(64, Math.floor(w / 6));
    const lo = Math.log(80);
    const hi = Math.log(16000);
    const perBin = engine.sampleRate / 2048;
    g.fillStyle = color('rec');
    for (let b = 0; b < bars; b++) {
      const from = Math.exp(lo + ((hi - lo) * b) / bars) / perBin;
      const to = Math.exp(lo + ((hi - lo) * (b + 1)) / bars) / perBin;
      let v = 0;
      for (let i = Math.floor(from); i <= Math.min(1023, Math.max(Math.floor(from), Math.ceil(to) - 1)); i++) v = Math.max(v, bins.current[i]);
      const bh = (v / 255) * (h - 24);
      g.fillRect((b / bars) * w, h - 20 - bh, w / bars - 2, bh);
    }
    g.fillStyle = color('mut');
    g.font = '13px "Rubik Variable", sans-serif';
    for (const hz of [100, 1000, 10000]) {
      const text = hz < 1000 ? `${hz} Hz` : `${hz / 1000} kHz`;
      g.fillText(text, Math.min(w - g.measureText(text).width - 6, ((Math.log(hz) - lo) / (hi - lo)) * w), h - 4);
    }
  };

  const seconds = engine ? (engine.levels.length * HOP) / engine.sampleRate : 4;
  return (
    <div className="grid gap-4">
      <figure className="grid gap-1.5">
        <figcaption className="flex justify-between text-sm text-mut">
          <span>Waveform</span>
          <span>last {seconds.toFixed(0)} seconds, blue line = detected turn</span>
        </figcaption>
        <Canvas draw={wave} live={live} label="Live waveform" className="h-28" />
      </figure>
      <div className="grid gap-4 md:grid-cols-2">
        <figure className="grid gap-1.5">
          <figcaption className="text-sm text-mut">Click loudness (above 1.5 kHz)</figcaption>
          <Canvas draw={level} live={live} label="Loudness compared with the threshold" className="h-36" />
        </figure>
        <figure className="grid gap-1.5">
          <figcaption className="text-sm text-mut">Spectrum</figcaption>
          <Canvas draw={spectrum} live={live} label="Live frequency spectrum" className="h-36" />
        </figure>
      </div>
    </div>
  );
}
