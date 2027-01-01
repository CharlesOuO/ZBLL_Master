import { expect, it } from 'vitest';
import { judge, suggestedOffset } from './turnCheck';

it('tells a timing error from a missed sound', () => {
  expect([0, 12, -12, 45, -45].map(judge)).toEqual(['turn', 'turn', 'turn', 'missedStart', 'otherSound']);
});

it('suggests the opposite of the typical error', () => {
  expect(suggestedOffset([])).toBeNull();
  expect(suggestedOffset([8])).toBe(-8);
  expect(suggestedOffset([6, 9, 20])).toBe(-9);
  expect(suggestedOffset([4, 6])).toBe(-5);
  expect(suggestedOffset([0])).toBe(0);
});

it('does not hide a missed sound behind an offset', () => {
  expect(suggestedOffset([70])).toBeNull();
  expect(suggestedOffset([70, 5])).toBe(-5);
});
