import { useState } from 'react';
import { resetAll } from '../core/backup/store';
import type { ImportNotice } from './DataSection';
import { Dialog } from './Dialog';
import { WarningIcon } from './icons';

/** Clears the whole app after a question, at the end of the settings panel. */
export function ResetSection({ onReset }: { onReset: (notice: ImportNotice) => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const reset = async () => {
    setBusy(true);
    setFailed(false);
    try {
      onReset({ text: 'Everything was reset.', undo: await resetAll() });
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <section className="grid gap-2 border-t border-line pt-5">
      <button type="button" className="btn justify-self-start text-bad" onClick={() => setAsking(true)}>
        Reset to default
      </button>
      <p className="text-sm text-mut">Clears everything: solves, ticked cases, algorithms, notes and settings.</p>
      {asking && (
        <Dialog label="Reset everything?" onClose={() => !busy && setAsking(false)}>
          <div className="grid justify-items-center gap-3 text-center">
            <span className="grid size-16 place-items-center rounded-full bg-[#c02626] text-white [&_svg]:size-9">
              <WarningIcon />
            </span>
            <h2 className="text-2xl leading-tight font-bold">Reset everything?</h2>
            <p className="text-balance">This deletes all your solves, ticked cases, chosen and own algorithms, notes and settings, in all four profiles.</p>
            <p className="text-balance text-mut">To be able to get them back later, cancel and export a backup first.</p>
            {failed && (
              <p role="alert" className="text-bad">
                This browser could not clear the data. Nothing was changed.
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className="btn min-h-12" disabled={busy} onClick={() => setAsking(false)}>
              Cancel
            </button>
            <button type="button" className="min-h-12 rounded-[10px] bg-[#c02626] px-3 font-semibold text-white hover:bg-[#a31f1f]" disabled={busy} onClick={() => void reset()}>
              Reset all
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
