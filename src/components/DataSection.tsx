import { useRef, useState } from 'react';
import { mergeBackup, parseBackup, type Backup } from '../core/backup/backup';
import { applyBackup, collectBackup } from '../core/backup/store';
import { download } from '../core/download';
import { sessionFor } from '../core/solves/solve';

export interface ImportNotice {
  text: string;
  undo: () => Promise<void>;
}
const solvesText = (n: number) => (n === 1 ? '1 solve' : `${n} solves`);
const FAILED = 'This browser could not read or save the data. Nothing was changed.';

/** Backup and restore, inside the settings panel. */
export function DataSection({ onImported }: { onImported: (notice: ImportNotice) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, setPending] = useState<{ incoming: Backup; skipped: number; current: Backup } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await work();
    } catch {
      setMessage({ text: FAILED, bad: true });
    }
    setBusy(false);
  };

  const exportAll = () =>
    run(async () => {
      const b = await collectBackup();
      download(`zbll-master-backup-${sessionFor(b.exportedAt)}.json`, 'application/json', JSON.stringify(b));
      setMessage({ text: `Backup made with ${solvesText(b.solves.length)}.` });
    });

  const choose = (file: File) =>
    run(async () => {
      setPending(null);
      const parsed = parseBackup(await file.text());
      if (!parsed.ok) return setMessage({ text: parsed.reason, bad: true });
      setPending({ incoming: parsed.backup, skipped: parsed.skipped, current: await collectBackup() });
    });

  const apply = (replace: boolean) =>
    run(async () => {
      // Read again: solves may have been added in another tab since the file was chosen.
      const current = await collectBackup();
      const next = replace ? pending!.incoming : mergeBackup(current, pending!.incoming);
      await applyBackup(next);
      const added = next.solves.length - current.solves.length;
      onImported({
        text: replace ? `Backup restored with ${solvesText(next.solves.length)}.` : `Backup merged. ${solvesText(added)} added.`,
        undo: () => applyBackup(current),
      });
    });

  const own = pending ? Object.values(pending.incoming.library.custom).flat().length : 0;
  const fresh = pending ? pending.incoming.solves.filter((s) => !pending.current.solves.some((x) => x.id === s.id)).length : 0;

  return (
    <section className="grid gap-2">
      <h3 className="font-medium">Data</h3>
      <p className="text-sm text-mut">Everything is kept in this browser only. A backup holds your solves, cases, algorithms, notes and settings.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" disabled={busy} onClick={() => void exportAll()}>
          Export backup
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => input.current!.click()}>
          Import backup
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          aria-label="Backup file"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            // Lets the same file be chosen again.
            e.target.value = '';
            if (file) void choose(file);
          }}
        />
      </div>
      {pending && (
        <div className="grid gap-3 rounded-xl border-2 border-line p-3">
          <p>
            {pending.incoming.exportedAt > 0 && `Backup from ${new Date(pending.incoming.exportedAt).toLocaleDateString('en', { dateStyle: 'medium' })}: `}
            {solvesText(pending.incoming.solves.length)}, {own === 1 ? '1 algorithm' : `${own} algorithms`} of your own.
            {pending.skipped > 0 && ` ${pending.skipped} damaged ${pending.skipped === 1 ? 'entry' : 'entries'} will be skipped.`}
          </p>
          <div className="grid gap-1">
            <button type="button" className="btn-main" disabled={busy} onClick={() => void apply(false)}>
              Merge, add {solvesText(fresh)}
            </button>
            <p className="text-sm text-mut">Adds what is missing. Your current values, selected cases and settings stay.</p>
          </div>
          <div className="grid gap-1">
            <button type="button" className="btn text-bad" disabled={busy} onClick={() => void apply(true)}>
              Replace everything
            </button>
            <p className="text-sm text-mut">Removes the {solvesText(pending.current.solves.length)} here now and uses the backup instead.</p>
          </div>
          <button type="button" className="btn" disabled={busy} onClick={() => setPending(null)}>
            Cancel
          </button>
        </div>
      )}
      <p role="status" className={`text-sm empty:hidden ${message?.bad ? 'text-bad' : 'text-mut'}`}>
        {message?.text}
      </p>
    </section>
  );
}
