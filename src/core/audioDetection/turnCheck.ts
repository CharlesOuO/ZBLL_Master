/**
 * The detector finds the start of a sound it noticed within a few milliseconds.
 * A larger error means that it noticed another sound than the first one.
 */
const OTHER_SOUND_MS = 30;

export type Judgement = 'turn' | 'missedStart' | 'otherSound';

/** @param errorMs detected minus real start, without the user's correction */
export const judge = (errorMs: number): Judgement =>
  errorMs > OTHER_SOUND_MS ? 'missedStart' : errorMs < -OTHER_SOUND_MS ? 'otherSound' : 'turn';

/** The correction that fits the checked turns best. An offset cannot repair a missed sound, so those do not count. */
export function suggestedOffset(errors: readonly number[]): number | null {
  const v = errors.filter((e) => judge(e) === 'turn').sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return Math.round(-(v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2)) + 0;
}
