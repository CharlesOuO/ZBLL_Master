import { expect, it } from 'vitest';
import { editTime, formatMs } from './solve';

it('adds both parts when one is corrected', () => {
  expect(editTime({ recognitionMs: 562, executionMs: 1622, totalMs: 2184 }, 'recognitionMs', 600)).toEqual({
    recognitionMs: 600, executionMs: 1622, totalMs: 2222,
  });
});

it('keeps the total when the split was missing', () => {
  expect(editTime({ totalMs: 2000 }, 'recognitionMs', 500)).toEqual({ recognitionMs: 500, executionMs: 1500, totalMs: 2000 });
  expect(editTime({ totalMs: 2000 }, 'executionMs', 2500)).toEqual({ recognitionMs: 0, executionMs: 2500, totalMs: 2500 });
});

it('shows unmeasured parts as a dash, not zero', () => {
  expect(formatMs(undefined, 3)).toBe('–');
  expect(formatMs(2184, 2)).toBe('2.18');
});
