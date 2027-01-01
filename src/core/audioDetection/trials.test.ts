import { expect, it } from 'vitest';
import { DEFAULT_CONFIG } from './detector';
import { summarize, toCsv, type Trial } from './trials';

const trial = (t: Partial<Trial>): Trial => ({
  id: 'x', at: 0, verdict: 'correct', microphone: 'Mic', noiseDb: -70, config: DEFAULT_CONFIG, ...t,
});

it('summarizes verdicts and uses the size of timing errors', () => {
  const s = summarize([trial({ errorMs: -4 }), trial({ errorMs: 2 }), trial({ verdict: 'false' }), trial({ verdict: 'missed' })]);
  expect(s).toEqual({ total: 4, correct: 2, false: 1, missed: 1, medianError: 3, marked: 2 });
});

it('quotes CSV values that contain commas or quotes', () => {
  expect(toCsv([trial({ microphone: 'Mic "A", USB' })]).split('\n')[1]).toContain('"Mic ""A"", USB"');
});
