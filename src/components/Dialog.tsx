import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

interface Props {
  label: string;
  /** Called for Escape, and for a click outside when `dismissable`. */
  onClose: () => void;
  dismissable?: boolean;
  side?: 'left' | 'right';
  onKeyDown?: (e: KeyboardEvent) => void;
  onKeyUp?: (e: KeyboardEvent) => void;
  children: ReactNode;
}

const PLACE = {
  center: 'm-auto max-h-[calc(100dvh-32px)] w-[min(500px,calc(100vw-32px))] rounded-2xl',
  left: 'my-0 mr-auto ml-0 h-dvh max-h-none w-[min(420px,100vw)]',
  right: 'my-0 mr-0 ml-auto h-dvh max-h-none w-[min(380px,100vw)]',
};

/** Native modal dialog, so focus stays inside. Afterwards no button has it, so Space starts the timer. */
export function Dialog({ label, onClose, dismissable = true, side, onKeyDown, onKeyUp, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    // Focus the panel, not a button: a held Space must not press anything.
    d.focus();
    // The click that opened the panel, or one beside it, can take the focus away. Shortcuts need it here.
    const onBlur = (e: FocusEvent) => {
      if (e.relatedTarget) return;
      requestAnimationFrame(() => {
        if (d.open && document.hasFocus() && document.activeElement === document.body) d.focus();
      });
    };
    d.addEventListener('focusout', onBlur);
    return () => {
      d.removeEventListener('focusout', onBlur);
      d.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-label={label}
      onCancel={(e) => {
        // Also fires for a dialog inside this one, and when a file picker is closed.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        if (!dismissable || e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose();
      }}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      className={`max-w-none overflow-auto bg-bg text-ink outline-none backdrop:bg-[rgb(10_12_15/0.55)] [scrollbar-width:none] ${PLACE[side ?? 'center']}`}
    >
      <div className="grid gap-5 p-6">{children}</div>
    </dialog>
  );
}
