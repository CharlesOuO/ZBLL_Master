import type { ReactNode } from 'react';

interface ChoiceProps<T> {
  label: string;
  options: readonly { value: T; text: ReactNode; name?: string }[];
  isOn: (value: T) => boolean;
  onPick: (value: T) => void;
  hideLabel?: boolean;
  children?: ReactNode;
}

/** A labelled row of toggle buttons. */
export function Choice<T extends string | number | boolean>({ label, options, isOn, onPick, hideLabel, children }: ChoiceProps<T>) {
  return (
    <div role="group" aria-label={label} className="grid gap-1.5">
      {!hideLabel && <span className="font-medium">{label}</span>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={String(o.value)} type="button" aria-label={o.name} aria-pressed={isOn(o.value)} className="btn" onClick={() => onPick(o.value)}>
            {o.text}
          </button>
        ))}
      </div>
      {children && <p className="text-sm text-mut">{children}</p>}
    </div>
  );
}

interface SliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  /** Offers a reset while the value differs from this. */
  standard?: number;
  onChange: (value: number) => void;
  children: ReactNode;
}

export function Slider({ id, label, value, min, max, step = 1, unit, standard, onChange, children }: SliderProps) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="flex justify-between font-medium">
        {label}
        <span className="tabular-nums">
          {value}
          {unit}
        </span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-describedby={`${id}-help`}
        onChange={(e) => onChange(+e.target.value)}
        className="h-8 w-full accent-rec"
      />
      <p id={`${id}-help`} className="text-sm text-mut">
        {children}
      </p>
      {standard !== undefined && value !== standard && (
        <button
          type="button"
          className="btn mt-1 justify-self-start"
          onClick={() => {
            onChange(standard);
            // The button disappears, so keep the keyboard at the slider.
            document.getElementById(id)?.focus();
          }}
        >
          Reset to default
        </button>
      )}
    </div>
  );
}

/** The keyboard shortcut of a button. Not shown on phones and tablets. */
export const Shortcut = ({ children }: { children: string }) => <span className="touch:hidden"> ({children})</span>;

export function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="grid size-11 flex-none place-items-center rounded-[10px] hover:bg-soft">
      {children}
    </button>
  );
}
