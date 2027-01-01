import type { DetectorConfig } from '../core/audioDetection/detector';
import type { useMicrophone } from '../core/audioDetection/useMicrophone';
import type { TimerSettings } from '../core/settings';
import { AppSection } from './AppSection';
import { Choice, IconButton, Slider } from './Controls';
import { DataSection, type ImportNotice } from './DataSection';
import { Dialog } from './Dialog';
import { MicControls } from './MicControls';
import { CloseIcon, MoonIcon, SunIcon } from './icons';

interface Props {
  settings: TimerSettings;
  onChange: (patch: Partial<TimerSettings>) => void;
  dark: boolean;
  onDark: (dark: boolean) => void;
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

export function SettingsPanel({ settings: s, onChange, dark, onDark, config, onConfig, offsetMs, onOffset, mic, onMicStart, onDevice, onImported, onClose }: Props) {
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
        Each of the four profiles keeps its own cases, main algorithms, familiarity and solves.
      </Choice>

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
    </Dialog>
  );
}
