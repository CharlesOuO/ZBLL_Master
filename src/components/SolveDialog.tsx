import { useState } from 'react';
import { caseById } from '../core/cube/cases';
import { editTime, formatMs, STATUSES, type Solve, type SolveStatus, type Times } from '../core/solves/solve';
import { CaseImage } from './CaseImage';
import { Choice, IconButton, Shortcut } from './Controls';
import { Dialog } from './Dialog';
import { CloseIcon } from './icons';

export const STATUS_TEXT: Record<SolveStatus, string> = {
  valid: 'Valid',
  DNF: 'DNF',
  misrecognised: 'Misrecognised',
  misdetected: 'Misdetected',
};

const STATUS_EFFECT: Record<SolveStatus, string> = {
  valid: 'Counts in your averages.',
  DNF: 'Counts as a DNF in ao5 and ao12, and as a mistake. The time is left out of other averages.',
  misrecognised: 'You took it for another case. The time is left out of your averages, and the case comes up more often in training.',
  misdetected: 'The microphone split it wrongly. Not in your averages, and not your mistake. To use it, correct the times and choose Valid.',
};

interface Props {
  solve: Solve;
  /** False for a result that has not been kept yet. */
  saved: boolean;
  decimals: number;
  onSave: (solve: Solve) => void;
  /** Saves a new status at once. Only for saved solves. */
  onStatus?: (solve: Solve) => void;
  onDelete: () => void;
  onRetry: () => void;
  /** Leaves without saving. Only for saved solves. */
  onClose: () => void;
}

export function SolveDialog({ solve, saved, decimals, onSave, onStatus, onDelete, onRetry, onClose }: Props) {
  const [times, setTimes] = useState<Times>(solve);
  const [status, setStatus] = useState(solve.status);
  const unsplit = times.recognitionMs === undefined;
  const [editing, setEditing] = useState(saved);
  const [text, setText] = useState<{ recognitionMs?: string; executionMs?: string }>({});
  /** Parts typed so far. While only one is, a missing split is still filled from the total. */
  const [typed, setTyped] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const c = caseById(solve.caseId);

  const changed = times.recognitionMs !== solve.recognitionMs || times.executionMs !== solve.executionMs;
  const submit = () =>
    onSave({
      ...solve,
      recognitionMs: times.recognitionMs,
      executionMs: times.executionMs,
      totalMs: times.totalMs,
      status,
      corrected: solve.corrected || changed,
    });

  const field = (part: 'recognitionMs' | 'executionMs', label: string) => (
    <label className="grid gap-1 text-left">
      <span className="text-sm text-mut">{label} (s)</span>
      <input
        className="field tabular-nums"
        type="number"
        inputMode="decimal"
        min="0"
        step="0.001"
        value={text[part] ?? (times[part] === undefined ? '' : (times[part] / 1000).toFixed(3))}
        onChange={(e) => {
          const value = e.target.value;
          setText({ [part]: value });
          const ms = Math.round(parseFloat(value) * 1000);
          if (!(ms >= 0)) return;
          const fromTotal = solve.recognitionMs === undefined && typed.every((p) => p === part);
          setTimes(editTime(fromTotal ? solve : times, part, ms));
          if (!typed.includes(part)) setTyped([...typed, part]);
        }}
      />
    </label>
  );

  return (
    <Dialog
      label={saved ? 'Edit solve' : 'Solve result'}
      dismissable={saved}
      onClose={saved ? onClose : onDelete}
      onKeyDown={(e) => {
        const target = e.target as HTMLElement;
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || target.closest('button')) return;
        const typing = target.tagName === 'INPUT';
        const key = e.key.toLowerCase();
        const action = key === 'enter' ? submit : typing || saved ? null : { delete: onDelete, r: onRetry, e: () => setEditing(true) }[key];
        if (!action) return;
        e.preventDefault();
        action();
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{saved ? 'Edit solve' : 'Solve result'}</h2>
          <p className="text-sm text-mut">
            {solve.mode} · {solve.hand === 'left' ? 'Left' : 'Right'}
            {saved && `, ${new Date(solve.timestamp).toLocaleString('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}`}
          </p>
        </div>
        {saved && (
          <IconButton label="Close" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        )}
      </div>

      <div className="grid gap-2 text-center">
        <p className={`text-6xl leading-none font-semibold tabular-nums ${status === 'misrecognised' || status === 'misdetected' ? 'text-mut line-through decoration-4' : ''}`}>{status === 'DNF' ? 'DNF' : formatMs(times.totalMs, decimals)}</p>
        {editing ? (
          <div className="grid grid-cols-2 gap-3">
            {field('recognitionMs', 'Recognition')}
            {field('executionMs', 'Execution')}
          </div>
        ) : unsplit ? (
          <p className="text-mut">First turn not detected. Use Edit time to add it.</p>
        ) : (
          <p className="flex flex-wrap justify-center gap-x-6 gap-y-1 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <i className="size-2.5 rounded-full bg-rec" />
              Recognition {formatMs(times.recognitionMs, decimals)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="size-2.5 rounded-full bg-exe" />
              Execution {formatMs(times.executionMs, decimals)}
            </span>
          </p>
        )}
      </div>

      <div className="grid grid-cols-[88px_minmax(0,1fr)] items-center gap-4">
        {c ? <CaseImage case={c} angle={solve.angle} size={88} /> : <span />}
        <div>
          <p className="text-lg font-semibold">{c?.name ?? solve.caseId}</p>
          <p className="text-sm text-mut">Scramble</p>
          <p className="[word-spacing:0.2em]">{solve.scramble}</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-mut">Algorithm</p>
          <p className="font-medium [word-spacing:0.2em]">{solve.algorithm}</p>
        </div>
        <button
          type="button"
          className="btn flex-none"
          onClick={() => void navigator.clipboard?.writeText(solve.algorithm).then(() => setCopied(true), () => {})}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <Choice
        label="Status"
        hideLabel
        options={STATUSES.map((value) => ({ value, text: STATUS_TEXT[value] }))}
        isOn={(s) => s === status}
        onPick={(next) => {
          setStatus(next);
          // Times still wait for Save, so that half-typed numbers are never stored.
          onStatus?.({ ...solve, status: next });
        }}
      >
        <span role="status">{STATUS_EFFECT[status]}</span>
      </Choice>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="max-sm:px-2 btn" disabled={editing} onClick={() => setEditing(true)}>
          Edit time{!saved && <Shortcut>E</Shortcut>}
        </button>
        <button type="button" className="max-sm:px-2 btn" onClick={onRetry}>
          Retry{!saved && <Shortcut>R</Shortcut>}
        </button>
        <button type="button" className="max-sm:px-2 btn text-bad" onClick={onDelete}>
          Delete{!saved && <Shortcut>Del</Shortcut>}
        </button>
        <button type="button" className="max-sm:px-2 btn-main" onClick={submit}>
          {saved ? 'Save changes' : 'Keep'}
          {!saved && <Shortcut>Enter</Shortcut>}
        </button>
      </div>
    </Dialog>
  );
}
