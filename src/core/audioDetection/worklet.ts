import { OnsetDetector } from './detector';
import type { FromWorklet, ToWorklet } from './messages';

declare const sampleRate: number;
declare const currentFrame: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

const CHUNK = 1024;

class TurnDetectorProcessor extends AudioWorkletProcessor {
  private detector = new OnsetDetector(sampleRate);
  private samples = new Float32Array(CHUNK);
  private filled = 0;
  private levels: number[] = [];

  constructor() {
    super();
    this.port.onmessage = ({ data }: MessageEvent<ToWorklet>) => {
      if (data.type === 'config') this.detector.config = data.config;
      else this.detector.startCalibration(data.seconds);
    };
  }

  private send(message: FromWorklet) {
    this.port.postMessage(message);
  }

  process(inputs: Float32Array[][]) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    const wasCalibrating = this.detector.calibrating;
    for (const onset of this.detector.process(input, currentFrame, this.levels)) this.send({ type: 'onset', onset });
    if (wasCalibrating && !this.detector.calibrating) this.send({ type: 'calibrated', noiseDb: this.detector.noiseDb });

    this.samples.set(input, this.filled);
    this.filled += input.length;
    if (this.filled >= CHUNK) {
      this.send({
        type: 'chunk',
        endFrame: currentFrame + input.length,
        samples: this.samples.slice(),
        levels: Float32Array.from(this.levels),
      });
      this.filled = 0;
      this.levels = [];
    }
    return true;
  }
}

registerProcessor('turn-detector', TurnDetectorProcessor);
