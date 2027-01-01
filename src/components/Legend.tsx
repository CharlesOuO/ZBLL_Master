export function Legend({ median }: { median?: boolean }) {
  return (
    <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-mut">
      <span className="inline-flex items-center gap-1.5">
        <i className="size-2.5 rounded-full bg-rec" />
        {median ? 'Median recognition' : 'Recognition'}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i className="size-2.5 rounded-full bg-exe" />
        {median ? 'Median execution' : 'Execution'}
      </span>
    </p>
  );
}
