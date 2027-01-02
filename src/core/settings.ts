import { useEffect, useState } from 'react';
import { load, save } from './audioDetection/trials';
import type { Angle, SetName } from './cube/cases';

/** Storage keys. The timer and the microphone test share the detection settings. */
export const KEYS = {
  theme: 'zbll.theme',
  timer: 'zbll.timer',
  config: 'zbll.mic.config',
  ignore: 'zbll.mic.ignoreMs',
  offset: 'zbll.mic.offsetMs',
  device: 'zbll.mic.device',
  trials: 'zbll.mic.trials',
  library: 'zbll.library',
  drill: 'zbll.drill',
};

export interface TimerSettings {
  size: 'small' | 'medium' | 'large';
  decimals: 1 | 2 | 3;
  mode: 'OH' | '2H';
  hand: 'left' | 'right';
  split: 'microphone' | 'manual';
  angles: Record<SetName, Angle>;
}

export const DEFAULT_SETTINGS: TimerSettings = {
  size: 'medium',
  decimals: 3,
  mode: 'OH',
  hand: 'left',
  split: 'microphone',
  angles: { U: 2, T: 0, L: 0, Pi: 0, H: 0, S: 0, AS: 0 },
};

export function loadTimerSettings(): TimerSettings {
  const saved = load<Partial<TimerSettings>>(KEYS.timer, {});
  return { ...DEFAULT_SETTINGS, ...saved, angles: { ...DEFAULT_SETTINGS.angles, ...saved.angles } };
}

/** State that is written to this browser whenever it changes. */
export function useStored<T>(key: string, initial: () => T) {
  const [value, setValue] = useState(initial);
  useEffect(() => save(key, value), [key, value]);
  return [value, setValue] as const;
}
