import { MIC_ERRORS } from '../core/audioDetection/micEngine';
import type { useMicrophone } from '../core/audioDetection/useMicrophone';

interface Props {
  mic: ReturnType<typeof useMicrophone>;
  onStart: () => void;
  onDevice: (id: string) => void;
}

/** Turning the microphone on and picking a device. */
export function MicControls({ mic, onStart, onDevice }: Props) {
  return (
    <div className="grid gap-2">
      <label htmlFor={mic.engine ? 'device' : undefined} className="font-medium">
        Microphone
      </label>
      {mic.engine ? (
        <select id="device" className="field" value={mic.engine.deviceId} onChange={(e) => onDevice(e.target.value)}>
          {!mic.devices.some((d) => d.deviceId === mic.engine!.deviceId) && <option value={mic.engine.deviceId}>{mic.engine.label}</option>}
          {mic.devices.map((d, i) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || `Microphone ${i + 1}`}
            </option>
          ))}
        </select>
      ) : (
        <button type="button" className="btn" disabled={mic.status === 'starting'} onClick={onStart}>
          {mic.error ? 'Try again' : 'Turn on microphone'}
        </button>
      )}
      {mic.error && (
        <p role="alert" className="text-sm text-bad">
          {MIC_ERRORS[mic.error]}
        </p>
      )}
      {mic.engine && (
        <button type="button" className="btn" disabled={mic.status !== 'ready'} onClick={mic.calibrate}>
          {mic.status === 'calibrating' ? 'Measuring room noise' : 'Recalibrate'}
        </button>
      )}
    </div>
  );
}
