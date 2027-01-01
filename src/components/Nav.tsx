const PAGES = [
  { href: '#', name: 'Timer' },
  { href: '#algorithms', name: 'Algorithms' },
  { href: '#analytics', name: 'Analytics' },
] as const;

/** Page links along the bottom edge. */
export function Nav({ current, hidden }: { current: (typeof PAGES)[number]['name']; hidden?: boolean }) {
  return (
    <nav
      aria-label="Main pages"
      className={`sticky bottom-0 z-10 grid flex-none grid-cols-3 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] ${hidden ? 'invisible' : ''}`}
    >
      {PAGES.map((p) => (
        <a
          key={p.name}
          href={p.href}
          aria-current={p.name === current ? 'page' : undefined}
          className="-mt-px grid min-h-15 place-items-center short:min-h-11 border-t-[3px] border-transparent text-mut outline-offset-[-4px] hover:text-ink aria-[current=page]:border-ink aria-[current=page]:font-semibold aria-[current=page]:text-ink"
        >
          {p.name}
        </a>
      ))}
    </nav>
  );
}
