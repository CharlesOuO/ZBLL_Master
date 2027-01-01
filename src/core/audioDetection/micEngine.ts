import { HOP, marginDb, type DetectorConfig, type Onset } from './detector';
import type { FromWorklet, ToWorklet } from './messages';
import workletUrl from './worklet?worker&url';

export interface DetectedTurn extends Onset {
  /** Start of the sound on the `performance.now()` clock. */
  time: number;
}

export interface Snippet {
  samples: Float32Array;
  /** Sample position of `samples[0]`. */
  startFrame: number;
  sampleRate: number;
}

export type MicError = 'unsupported' | 'denied' | 'missing' | 'busy' | 'failed';

export const MIC_ERRORS: Record<MicError, string> = {
  unsupported: 'This browser cannot analyse the microphone here. Open the page on localhost or over HTTPS in a current browser.',
  denied: 'Microphone access is blocked. Allow it in the browser’s site settings, then try again.',
  missing: 'No microphone was found. Connect one, or pick another device.',
  busy: 'Another app is using the microphone. Close it, then try again.',
  failed: 'The microphone could not be started. Try again, or pick another device.',
};

export class MicStartError extends Error {
  constructor(readonly reason: MicError) {
    super(reason);
  }
}

const SECONDS = 4;

/** Owns the microphone stream. Audio stays in a four second memory buffer and is never stored or sent. */
export class MicEngine {
  onTurn: (turn: DetectedTurn) => void = () => {};
  onCalibrated: (noiseDb: number) => void = () => {};
  onEnded: () => void = () => {};

  /** User correction added to every detected time. Negative moves it earlier. */
  offsetMs = 0;
  analyser!: AnalyserNode;
  sampleRate = 48000;
  noiseDb = -70;
  endFrame = 0;
  samples = new Float32Array(0);
  levels = new Float32Array(0);
  turns: DetectedTurn[] = [];
  label = '';
  deviceId = '';
  /** Input delay reported by the browser, if any. */
  latencyMs: number | null = null;

  private ctx!: AudioContext;
  private stream!: MediaStream;
  private node!: AudioWorkletNode;
  private readonly ended = new AbortController();
  private offsets: { at: number; value: number }[] = [];

  private constructor(private config: DetectorConfig) {}

  static async start(config: DetectorConfig, deviceId?: string): Promise<MicEngine> {
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === 'undefined')
      throw new MicStartError('unsupported');
    const engine = new MicEngine(config);
    try {
      engine.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          // Voice processing smears and mutes short clicks.
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
      });
    } catch (e) {
      const name = (e as DOMException).name;
      throw new MicStartError(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'denied'
          : name === 'NotFoundError' || name === 'OverconstrainedError'
            ? 'missing'
            : name === 'NotReadableError'
              ? 'busy'
              : 'failed',
      );
    }
    try {
      await engine.connect();
    } catch (e) {
      console.error(e);
      engine.stop();
      throw new MicStartError('failed');
    }
    return engine;
  }

  private async connect() {
    const track = this.stream.getAudioTracks()[0];
    const settings = track.getSettings() as MediaTrackSettings & { latency?: number };
    this.label = track.label || 'Microphone';
    this.deviceId = settings.deviceId ?? '';
    this.latencyMs = settings.latency ? settings.latency * 1000 : null;
    track.onended = () => this.onEnded();

    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.sampleRate = this.ctx.sampleRate;
    this.samples = new Float32Array(Math.ceil((this.sampleRate * SECONDS) / 1024) * 1024);
    this.levels = new Float32Array(this.samples.length / HOP).fill(-120);
    await this.ctx.audioWorklet.addModule(workletUrl);

    const source = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.6;
    this.node = new AudioWorkletNode(this.ctx, 'turn-detector', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
    this.node.port.onmessage = ({ data }: MessageEvent<FromWorklet>) => this.receive(data);
    source.connect(this.analyser);
    source.connect(this.node);
    this.setConfig(this.config);
    // Without a user gesture the browser holds audio back until the first press.
    const wake = () => {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    };
    for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, wake, { signal: this.ended.signal });
    void this.ctx.resume();
  }

  private send(message: ToWorklet) {
    this.node.port.postMessage(message);
  }

  private receive(data: FromWorklet) {
    if (data.type === 'chunk') {
      this.samples.copyWithin(0, data.samples.length);
      this.samples.set(data.samples, this.samples.length - data.samples.length);
      this.levels.copyWithin(0, data.levels.length);
      this.levels.set(data.levels, this.levels.length - data.levels.length);
      this.endFrame = data.endFrame;
      this.trackClock(data.endFrame);
      const oldest = this.endFrame - this.samples.length;
      this.turns = this.turns.filter((t) => t.frame >= oldest);
    } else if (data.type === 'calibrated') {
      this.noiseDb = data.noiseDb;
      this.onCalibrated(data.noiseDb);
    } else {
      const turn = {
        ...data.onset,
        frame: data.onset.frame + Math.round((this.offsetMs / 1000) * this.sampleRate),
        time: this.toPerformanceTime(data.onset.frame) + this.offsetMs,
      };
      this.turns.push(turn);
      this.onTurn(turn);
    }
  }

  /**
   * Messages arrive late by a varying amount, never early. The smallest recent
   * gap is therefore the best estimate of the offset between the two clocks.
   */
  private trackClock(endFrame: number) {
    const now = performance.now();
    this.offsets.push({ at: now, value: now - (endFrame / this.sampleRate) * 1000 });
    while (this.offsets[0].at < now - 5000) this.offsets.shift();
  }

  private toPerformanceTime(frame: number) {
    const offset = this.offsets.length
      ? Math.min(...this.offsets.map((o) => o.value))
      : performance.now() - this.ctx.currentTime * 1000;
    return (frame / this.sampleRate) * 1000 + offset - (this.latencyMs ?? 0);
  }

  get thresholdDb() {
    return this.noiseDb + marginDb(this.config.sensitivity);
  }

  setConfig(config: DetectorConfig) {
    this.config = config;
    this.send({ type: 'config', config });
  }

  calibrate(seconds: number) {
    this.send({ type: 'calibrate', seconds });
  }

  /** Copies the audio around a sample position. Parts outside the buffer are silent. */
  snippet(frame: number, beforeMs: number, afterMs: number): Snippet {
    const startFrame = Math.round(frame - (beforeMs / 1000) * this.sampleRate);
    const length = Math.round(((beforeMs + afterMs) / 1000) * this.sampleRate);
    const first = this.endFrame - this.samples.length;
    const samples = Float32Array.from({ length }, (_, i) => this.samples[startFrame + i - first] ?? 0);
    return { samples, startFrame, sampleRate: this.sampleRate };
  }

  stop() {
    this.ended.abort();
    this.stream.getTracks().forEach((t) => t.stop());
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close();
  }
}

export async function listMicrophones(): Promise<MediaDeviceInfo[]> {
  const devices = (await navigator.mediaDevices?.enumerateDevices?.()) ?? [];
  return devices.filter((d) => d.kind === 'audioinput' && d.deviceId);
}
