import type { DetectorConfig, Onset } from './detector';

export type ToWorklet = { type: 'config'; config: DetectorConfig } | { type: 'calibrate'; seconds: number };

export type FromWorklet =
  | { type: 'onset'; onset: Onset }
  | { type: 'calibrated'; noiseDb: number }
  | { type: 'chunk'; endFrame: number; samples: Float32Array; levels: Float32Array };
