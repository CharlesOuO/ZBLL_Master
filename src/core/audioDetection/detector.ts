/**
 * Finds the start of short, broadband sounds such as a cube turn.
 * Pure DSP with no browser APIs, so it runs in an AudioWorklet and in tests.
 */
export interface DetectorConfig {
  /** 0–100. Higher reacts to quieter sounds. */
  sensitivity: number;
  /** Time after a detection during which nothing else is reported. */
  debounceMs: number;
  /** Minimum share (0–1) of energy above the high-pass cutoff. Rejects thumps and most speech. */
  minHighShare: number;
}

export interface Onset {
  /** Sample position of the estimated start of the sound. */
  frame: number;
  /** Loudness that triggered the detection, in dBFS after the high-pass. */
  db: number;
  highShare: number;
}

export const DEFAULT_CONFIG: DetectorConfig = { sensitivity: 60, debounceMs: 80, minHighShare: 0.3 };

/** Samples per analysis step (1.3 ms at 48 kHz). */
export const HOP = 64;
const CUTOFF_HZ = 1500;
const MIN_RISE_DB = 6;
const SILENCE_DB = -120;
const HISTORY = HOP * 5;

const toDb = (power: number) => Math.max(SILENCE_DB, 10 * Math.log10(power + 1e-12));

/** How far above the background noise a sound must be: 30 dB at 0, 4 dB at 100. */
export const marginDb = (sensitivity: number) => 30 - 0.26 * sensitivity;

export class OnsetDetector {
  config: DetectorConfig;
  /** Background level. Replaced by calibration. */
  noiseDb = -70;

  private readonly b: [number, number, number];
  private readonly a: [number, number];
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;

  private hopFill = 0;
  private highPower = 0;
  private totalPower = 0;
  private prevHigh = 0;
  private prevTotal = 0;
  private recentDb = SILENCE_DB;
  private blockedUntil = 0;

  private readonly history = new Float32Array(HISTORY);
  private historyPos = 0;
  private seen = 0;
  private calibration: { left: number; levels: number[] } | null = null;

  constructor(
    private readonly sampleRate: number,
    config: Partial<DetectorConfig> = {},
  ) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    // Second-order Butterworth high-pass.
    const w = (2 * Math.PI * CUTOFF_HZ) / sampleRate;
    const alpha = Math.sin(w) / Math.SQRT2;
    const cos = Math.cos(w);
    const a0 = 1 + alpha;
    this.b = [(1 + cos) / 2 / a0, -(1 + cos) / a0, (1 + cos) / 2 / a0];
    this.a = [(-2 * cos) / a0, (1 - alpha) / a0];
  }

  get thresholdDb() {
    return this.noiseDb + marginDb(this.config.sensitivity);
  }

  get calibrating() {
    return this.calibration !== null;
  }

  /** Measures background noise. No detections are reported until it finishes. */
  startCalibration(seconds: number) {
    this.calibration = { left: Math.ceil((seconds * this.sampleRate) / HOP), levels: [] };
  }

  /**
   * @param startFrame sample position of `samples[0]`
   * @param levels receives one high-pass level (dB) per completed step
   */
  process(samples: Float32Array, startFrame: number, levels?: number[]): Onset[] {
    const onsets: Onset[] = [];
    for (let i = 0; i < samples.length; i++) {
      const x = samples[i];
      const y = this.b[0] * x + this.b[1] * this.x1 + this.b[2] * this.x2 - this.a[0] * this.y1 - this.a[1] * this.y2;
      this.x2 = this.x1;
      this.x1 = x;
      this.y2 = this.y1;
      this.y1 = y;
      this.history[this.historyPos] = y;
      this.historyPos = (this.historyPos + 1) % HISTORY;
      this.seen++;
      this.highPower += y * y;
      this.totalPower += x * x;
      if (++this.hopFill === HOP) {
        const onset = this.finishHop(startFrame + i, levels);
        if (onset) onsets.push(onset);
      }
    }
    return onsets;
  }

  private finishHop(frame: number, levels?: number[]): Onset | null {
    const high = this.highPower / HOP;
    const total = this.totalPower / HOP;
    this.hopFill = this.highPower = this.totalPower = 0;
    // Two steps together: short enough for a click, long enough to be stable.
    const db = toDb((high + this.prevHigh) / 2);
    const highShare = Math.min(1, (high + this.prevHigh) / (total + this.prevTotal + 1e-12));
    this.prevHigh = high;
    this.prevTotal = total;
    levels?.push(db);

    const rise = db - this.recentDb;
    const hopMs = (HOP / this.sampleRate) * 1000;
    this.recentDb += (db - this.recentDb) * (1 - Math.exp(-hopMs / 15));

    if (this.calibration) {
      this.calibration.levels.push(db);
      if (--this.calibration.left <= 0) {
        const sorted = this.calibration.levels.sort((p, q) => p - q);
        this.noiseDb = sorted[Math.floor(sorted.length * 0.95)];
        this.calibration = null;
      }
      return null;
    }
    // The filter and level tracker need a moment to settle.
    if (this.seen < this.sampleRate * 0.1) return null;
    if (frame < this.blockedUntil) return null;
    if (db < this.thresholdDb || rise < MIN_RISE_DB || highShare < this.config.minHighShare) return null;

    this.blockedUntil = frame + (this.config.debounceMs / 1000) * this.sampleRate;
    return { frame: this.findStart(frame), db, highShare };
  }

  /** Walks the last few milliseconds to find where the sound left the noise. */
  private findStart(endFrame: number): number {
    const at = (age: number) => Math.abs(this.history[(this.historyPos - 1 - age + HISTORY * 2) % HISTORY]);
    let peak = 0;
    for (let age = 0; age < HOP * 2; age++) peak = Math.max(peak, at(age));
    const noisePeak = 3.5 * 10 ** (this.noiseDb / 20);
    const level = Math.max(peak * 0.2, Math.min(noisePeak, peak * 0.7));
    const reach = HOP * 4;
    for (let age = reach - 1; age >= 0; age--) if (at(age) >= level) return endFrame - age;
    return endFrame;
  }
}
