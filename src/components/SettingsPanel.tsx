import type { DetectorConfig } from '../core/audioDetection/detector';
import type { useMicrophone } from '../core/audioDetection/useMicrophone';
import type { TimerSettings } from '../core/settings';
import { useState } from 'react';
import { FAMILIAR_MIN, FAMILIAR_WINDOW } from '../core/library/library';
import { AppSection } from './AppSection';
import { Choice, IconButton, Slider } from './Controls';
import { DataSection, type ImportNotice } from './DataSection';
import { Dialog } from './Dialog';
import { MicControls } from './MicControls';
import { ResetSection } from './ResetSection';
import { CloseIcon, MoonIcon, SunIcon } from './icons';

interface Props {
  settings: TimerSettings;
  onChange: (patch: Partial<TimerSettings>) => void;
  dark: boolean;
  onDark: (dark: boolean) => void;
  /** Limit for a familiar case in the current profile. */
  knownMs: number | undefined;
  onKnownMs: (ms: number | undefined) => void;
  config: DetectorConfig;
  onConfig: (config: DetectorConfig) => void;
  offsetMs: number;
  onOffset: (ms: number) => void;
  mic: ReturnType<typeof useMicrophone>;
  onMicStart: () => void;
  onDevice: (id: string) => void;
  onImported: (notice: ImportNotice) => void;
  onClose: () => void;
}

const same = <T extends string | number>(values: readonly T[]) => values.map((value) => ({ value, text: String(value) }));

export function SettingsPanel({ settings: s, onChange, dark, onDark, knownMs, onKnownMs, config, onConfig, offsetMs, onOffset, mic, onMicStart, onDevice, onImported, onClose }: Props) {
  return (
    <Dialog label="Settings" side="left" onClose={onClose}>
      <div className="flex items-center justify-between">
        <h2 className="text-[28px] leading-tight font-bold">Settings</h2>
        <IconButton label="Close" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </div>

      <Choice
        label="Theme"
        options={[
          { value: false, text: <SunIcon />, name: 'Light' },
          { value: true, text: <MoonIcon />, name: 'Dark' },
        ]}
        isOn={(v) => v === dark}
        onPick={onDark}
      />
      <Choice
        label="Timer text size"
        options={[
          { value: 'small', text: 'Small' },
          { value: 'medium', text: 'Medium' },
          { value: 'large', text: 'Large' },
        ]}
        isOn={(v) => v === s.size}
        onPick={(v) => onChange({ size: v as TimerSettings['size'] })}
      />
      <Choice label="Decimal places" options={same([1, 2, 3])} isOn={(v) => v === s.decimals} onPick={(v) => onChange({ decimals: v as 1 | 2 | 3 })}>
        Solves are always stored in milliseconds.
      </Choice>

      <Choice label="Turning mode" options={same(['OH', '2H'] as const)} isOn={(v) => v === s.mode} onPick={(mode) => onChange({ mode })} />
      <Choice
        label="Main hand"
        options={[
          { value: 'left', text: 'Left' },
          { value: 'right', text: 'Right' },
        ]}
        isOn={(v) => v === s.hand}
        onPick={(v) => onChange({ hand: v as TimerSettings['hand'] })}
      >
        Each of the four profiles keeps its own cases, main algorithms, familiar time and solves.
      </Choice>
      <KnownLimit key={`${s.mode}-${s.hand}`} profile={`${s.mode} · ${s.hand === 'left' ? 'Left' : 'Right'}`} ms={knownMs} onChange={onKnownMs} />

      <Choice
        label="Split timing"
        options={[
          { value: 'microphone', text: 'Microphone' },
          { value: 'manual', text: 'Manual' },
        ]}
        isOn={(v) => v === s.split}
        onPick={(v) => onChange({ split: v as TimerSettings['split'] })}
      >
        Manual: press once when you start turning, and again to stop.
      </Choice>
      {s.split === 'microphone' && (
        <>
          <MicControls mic={mic} onStart={onMicStart} onDevice={onDevice} />
          <Slider id="sensitivity" label="Sensitivity" value={config.sensitivity} min={0} max={100} unit="" onChange={(sensitivity) => onConfig({ ...config, sensitivity })}>
            Raise it if quiet turns are missed.
          </Slider>
          <Slider id="offset" label="Timing offset" value={offsetMs} min={-100} max={100} unit=" ms" standard={0} onChange={onOffset}>
            Negative moves the first turn earlier. The total time does not change.
          </Slider>
          <a href="#microphone" className="font-medium text-rec underline underline-offset-4">
            Open microphone test
          </a>
        </>
      )}
      <AppSection />
      <DataSection onImported={onImported} />
      <ResetSection onReset={onImported} />
    </Dialog>
  );
}

function KnownLimit({ profile, ms, onChange }: { profile: string; ms: number | undefined; onChange: (ms: number | undefined) => void }) {
  const [text, setText] = useState(ms === undefined ? '' : String(ms / 1000));
  const value = Math.round(parseFloat(text) * 1000);
  const bad = text !== '' && !(value >= 1 && value <= 864e5);
  return (
    <div className="grid gap-1.5">
      <label htmlFor="known" className="font-medium">
        Familiar under (seconds), {profile}
      </label>
      <input
        id="known"
        type="number"
        inputMode="decimal"
        min="0"
        step="0.1"
        placeholder="Off"
        className="field w-32 tabular-nums"
        value={text}
        aria-describedby="known-help"
        aria-invalid={bad}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          // A number input also reports an empty text for something unreadable.
          if (next === '') return e.target.validity.badInput ? undefined : onChange(undefined);
          const n = Math.round(parseFloat(next) * 1000);
          if (n >= 1 && n <= 864e5) onChange(n);
        }}
      />
      <p id="known-help" className={`text-sm ${bad ? 'text-bad' : 'text-mut'}`}>
        {bad
          ? 'Enter a time above 0 seconds.'
          : `A case you know turns green when its latest ${FAMILIAR_WINDOW} solves average below this, after at least ${FAMILIAR_MIN}. Until then it is yellow.`}
      </p>
    </div>
  );
}
