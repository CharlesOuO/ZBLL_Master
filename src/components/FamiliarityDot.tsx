export const familiarityText = (familiar: boolean) => (familiar ? 'Familiar' : 'Not familiar');

/** Decorative: always put the name next to it or in a label. */
export function FamiliarityDot({ familiar }: { familiar: boolean }) {
  return <i aria-hidden="true" className={`block size-3 flex-none rounded-full ${familiar ? 'bg-exe' : 'bg-[#eab308]'}`} />;
}

/** Known cases out of all, split into familiar and not familiar. */
export function KnownBar({ familiar, known, all }: { familiar: number; known: number; all: number }) {
  return (
    <span aria-hidden="true" className="flex h-2 overflow-hidden rounded bg-soft">
      <span className="bg-exe" style={{ width: `${(familiar / all) * 100}%` }} />
      <span className="bg-[#eab308]" style={{ width: `${((known - familiar) / all) * 100}%` }} />
    </span>
  );
}
