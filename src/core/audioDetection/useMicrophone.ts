import { useCallback, useEffect, useRef, useState } from 'react';
import type { DetectorConfig } from './detector';
import { listMicrophones, MicEngine, MicStartError, type DetectedTurn, type MicError } from './micEngine';

export type MicStatus = 'off' | 'starting' | 'calibrating' | 'ready';
const CALIBRATION_SECONDS = 2;

/** Runs one microphone for a page and stops it when the page goes away. */
export function useMicrophone(config: DetectorConfig, offsetMs: number, onTurn: (turn: DetectedTurn) => void) {
  const [status, setStatus] = useState<MicStatus>('off');
  const [error, setError] = useState<MicError | null>(null);
  const [engine, setEngine] = useState<MicEngine | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const current = useRef<MicEngine | null>(null);
  const attempt = useRef(0);
  const latest = useRef({ config, offsetMs, onTurn });
  latest.current = { config, offsetMs, onTurn };

  const stop = useCallback(() => {
    attempt.current++;
    current.current?.stop();
    current.current = null;
    setEngine(null);
    setStatus('off');
  }, []);

  const calibrate = useCallback(() => {
    if (!current.current) return;
    setStatus('calibrating');
    current.current.calibrate(CALIBRATION_SECONDS);
  }, []);

  const start = useCallback(
    async (deviceId?: string) => {
      stop();
      const id = attempt.current;
      setStatus('starting');
      setError(null);
      try {
        const e = await MicEngine.start(latest.current.config, deviceId);
        if (id !== attempt.current) return e.stop();
        e.offsetMs = latest.current.offsetMs;
        e.onTurn = (turn) => latest.current.onTurn(turn);
        e.onCalibrated = () => setStatus('ready');
        e.onEnded = () => {
          stop();
          setError('missing');
        };
        current.current = e;
        setEngine(e);
        calibrate();
        setDevices(await listMicrophones());
      } catch (e) {
        if (id !== attempt.current) return;
        setStatus('off');
        setError(e instanceof MicStartError ? e.reason : 'failed');
      }
    },
    [stop, calibrate],
  );

  useEffect(() => current.current?.setConfig(config), [config]);
  useEffect(() => {
    if (current.current) current.current.offsetMs = offsetMs;
  }, [offsetMs]);
  useEffect(() => stop, [stop]);

  return { status, error, engine, devices, start, stop, calibrate };
}

/** True when the microphone can start without asking the user again. */
export async function microphoneAllowed(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state === 'granted';
  } catch {
    return false;
  }
}
