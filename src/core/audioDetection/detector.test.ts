import { describe, expect, it } from 'vitest';
import { OnsetDetector, type DetectorConfig, type Onset } from './detector';

const SR = 48000;
const rng = (seed: number) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 31) - 1;

const noise = (seconds: number, amp: number, seed = 1) => {
  const r = rng(seed);
  return Float32Array.from({ length: seconds * SR }, () => r() * amp);
};
/** Plastic-like click: broadband burst with a fast decay. */
const click = (buf: Float32Array, at: number, amp: number, seed = 7) => {
  const r = rng(seed);
  for (let i = 0; i < 0.012 * SR; i++) buf[at + i] += r() * amp * Math.exp(-i / (0.0025 * SR));
};
const tone = (buf: Float32Array, at: number, hz: number, amp: number, seconds: number, decay = Infinity) => {
  for (let i = 0; i < seconds * SR; i++)
    buf[at + i] += amp * Math.sin((2 * Math.PI * hz * i) / SR) * Math.exp(-i / (decay * SR)) * Math.min(1, i / (0.01 * SR));
};
/** Feeds 128-sample blocks, as an AudioWorklet does, after a one second calibration. */
const detect = (buf: Float32Array, config?: Partial<DetectorConfig>, sr = SR): Onset[] => {
  const d = new OnsetDetector(sr, config);
  d.startCalibration(1);
  const out: Onset[] = [];
  for (let i = 0; i < buf.length; i += 128) out.push(...d.process(buf.subarray(i, i + 128), i));
  return out;
};
const ms = (frames: number) => (frames / SR) * 1000;

describe('OnsetDetector', () => {
  it('stays quiet on steady background noise', () => {
    expect(detect(noise(20, 0.01))).toEqual([]);
  });

  it('finds clicks within 1 ms of their true start', () => {
    for (const amp of [0.02, 0.05, 0.3]) {
      const buf = noise(6, 0.002);
      const starts = [1.5, 2.2, 3.01, 4.123].map((s) => Math.round(s * SR));
      starts.forEach((s, i) => click(buf, s, amp, 10 + i));
      const found = detect(buf);
      expect(found).toHaveLength(starts.length);
      found.forEach((o, i) => expect(Math.abs(ms(o.frame - starts[i]))).toBeLessThan(1));
    }
  });

  it('needs more sensitivity for a quieter click', () => {
    const buf = noise(3, 0.002);
    click(buf, 2 * SR, 0.012);
    expect(detect(buf, { sensitivity: 5 })).toHaveLength(0);
    expect(detect(buf, { sensitivity: 90 })).toHaveLength(1);
  });

  it('ignores low thumps and voiced speech tones', () => {
    const buf = noise(5, 0.002);
    tone(buf, 2 * SR, 120, 0.5, 0.2, 0.03);
    for (const [hz, amp] of [[180, 0.3], [360, 0.2], [720, 0.1], [1400, 0.03]]) tone(buf, 3 * SR, hz, amp, 0.6);
    expect(detect(buf)).toEqual([]);
  });

  it('merges sounds that fall inside the debounce time', () => {
    const buf = noise(4, 0.002);
    click(buf, 2 * SR, 0.2);
    click(buf, 2 * SR + 0.05 * SR, 0.2, 8);
    expect(detect(buf, { debounceMs: 80 })).toHaveLength(1);
    expect(detect(buf, { debounceMs: 30 })).toHaveLength(2);
  });

  it('raises the threshold after calibrating in a louder room', () => {
    const quiet = new OnsetDetector(SR);
    const loud = new OnsetDetector(SR);
    for (const [d, amp] of [[quiet, 0.001], [loud, 0.03]] as const) {
      d.startCalibration(1);
      d.process(noise(1.1, amp), 0);
      expect(d.calibrating).toBe(false);
    }
    expect(loud.thresholdDb - quiet.thresholdDb).toBeGreaterThan(25);
  });

  it('does not report clicks made during calibration', () => {
    const buf = noise(3, 0.002);
    click(buf, 0.5 * SR, 0.3);
    expect(detect(buf)).toEqual([]);
  });
});
