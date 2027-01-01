import { describe, expect, it } from 'vitest';
import { IDLE, press, turnHeard, type TimerState } from './machine';

const start = (method: 'microphone' | 'manual') => press(IDLE, 1000, method).state;

describe('timer', () => {
  it('splits on the first turn and stops on the next press', () => {
    const s = turnHeard(start('microphone'), 1562.4, 0, 200);
    expect(s.phase).toBe('execution');
    expect(press(s, 3184.2, 'microphone')).toEqual({
      state: IDLE,
      result: { recognitionMs: 562, executionMs: 1622, totalMs: 2184, method: 'microphone' },
    });
  });

  it('keeps the first turn when more turns follow', () => {
    const s = turnHeard(start('microphone'), 1500, 0, 200);
    expect(turnHeard(s, 1700, 0, 200)).toBe(s);
  });

  it('ignores the sound of the start press, measured before the offset', () => {
    const s = start('microphone');
    expect(turnHeard(s, 1150, 0, 200)).toBe(s);
    expect(turnHeard(s, 1250, 100, 200)).toBe(s);
    expect(turnHeard(s, 1150, -100, 200).phase).toBe('execution');
  });

  it('moves only the split when an offset is used', () => {
    const s = turnHeard(start('microphone'), 1552, -10, 200);
    expect(press(s, 3000, 'microphone').result).toMatchObject({ recognitionMs: 552, executionMs: 1448, totalMs: 2000 });
  });

  it('returns only the total when no turn was heard, or only the stop itself', () => {
    const plain = { totalMs: 2000, method: 'microphone' };
    expect(press(start('microphone'), 3000, 'microphone').result).toEqual(plain);
    expect(press(turnHeard(start('microphone'), 2970, 0, 200), 3000, 'microphone').result).toEqual(plain);
  });

  it('needs two presses after the start in manual mode, and ignores bounces', () => {
    let s: TimerState = start('manual');
    expect(press(s, 1050, 'manual').state).toBe(s);
    expect(turnHeard(s, 1500, 0, 200)).toBe(s);
    s = press(s, 1600, 'manual').state;
    expect(press(s, 1650, 'manual').result).toBeUndefined();
    expect(press(s, 2600, 'manual').result).toMatchObject({ recognitionMs: 600, executionMs: 1000, totalMs: 1600 });
  });
});
