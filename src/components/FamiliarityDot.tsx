import type { Familiarity } from '../core/library/library';

export const FAMILIARITY_TEXT: Record<Familiarity, string> = { new: 'New', learning: 'Learning', known: 'Known', mastered: 'Mastered' };
const COLOR: Record<Familiarity, string> = { new: 'bg-[#9aa1ab]', learning: 'bg-[#eab308]', known: 'bg-rec', mastered: 'bg-exe' };

/** Decorative: always put the name next to it or in a label. */
export function FamiliarityDot({ level }: { level: Familiarity }) {
  return <i aria-hidden="true" className={`size-3 flex-none rounded-full ${COLOR[level]}`} />;
}
