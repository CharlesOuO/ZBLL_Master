export type TimingMethod = 'microphone' | 'manual';

export type TimerState =
  | { phase: 'idle' }
  | { phase: 'recognition'; start: number; method: TimingMethod }
  | { phase: 'execution'; start: number; split: number; method: TimingMethod };

export interface Measured {
  /** Missing when the first turn was not detected. */
  recognitionMs?: number;
  executionMs?: number;
  totalMs: number;
  method: TimingMethod;
}

export const IDLE: TimerState = { phase: 'idle' };
/** A second press this soon is a bounce, not a decision. */
const BOUNCE_MS = 120;
/** A "first turn" this close to the stop is the sound of the stop itself. */
const STOP_SOUND_MS = 60;

/** Space or tap. All times are on the `performance.now()` clock. */
export function press(state: TimerState, time: number, method: TimingMethod): { state: TimerState; result?: Measured } {
  if (state.phase === 'idle') return { state: { phase: 'recognition', start: time, method } };
  if (time - state.start < BOUNCE_MS) return { state };
  if (state.phase === 'recognition' && state.method === 'manual')
    return { state: { ...state, phase: 'execution', split: time } };
  if (state.phase === 'execution' && state.method === 'manual' && time - state.split < BOUNCE_MS) return { state };

  const totalMs = Math.round(time - state.start);
  const result: Measured = { totalMs, method: state.method };
  if (state.phase === 'execution' && (state.method === 'manual' || time - state.split >= STOP_SOUND_MS)) {
    result.recognitionMs = Math.round(state.split - state.start);
    result.executionMs = totalMs - result.recognitionMs;
  }
  return { state: IDLE, result };
}

/**
 * The microphone heard a turn.
 * @param time corrected start of the turn
 * @param offsetMs correction already included in `time`
 * @param ignoreMs time after the start in which sounds are the start press itself
 */
export function turnHeard(state: TimerState, time: number, offsetMs: number, ignoreMs: number): TimerState {
  if (state.phase !== 'recognition' || state.method !== 'microphone') return state;
  if (time - offsetMs < state.start + ignoreMs) return state;
  return { ...state, phase: 'execution', split: Math.max(state.start, time) };
}
