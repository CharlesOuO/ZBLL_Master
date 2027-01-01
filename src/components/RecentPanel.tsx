import { caseById } from '../core/cube/cases';
import { formatMs, type Solve } from '../core/solves/solve';
import { CaseImage } from './CaseImage';
import { IconButton } from './Controls';
import { Dialog } from './Dialog';
import { STATUS_TEXT } from './SolveDialog';
import { ChevronIcon, CloseIcon } from './icons';

interface Props {
  /** Newest first. */
  solves: Solve[];
  total: number;
  profile: string;
  decimals: number;
  onOpen: (solve: Solve) => void;
  onClose: () => void;
}

export function RecentPanel({ solves, total, profile, decimals, onOpen, onClose }: Props) {
  return (
    <Dialog label="Recent solves" side="right" onClose={onClose}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[28px] leading-tight font-bold">Recent solves</h2>
          <p className="text-sm text-mut">
            {profile}, {total} in total
          </p>
        </div>
        <IconButton label="Close" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </div>
      {solves.length === 0 ? (
        <p className="text-mut">No solves yet. Results you keep will show here.</p>
      ) : (
        <ul>
          {solves.map((s) => {
            const c = caseById(s.caseId);
            const time = s.status === 'DNF' ? 'DNF' : formatMs(s.totalMs, decimals);
            const counted = s.status === 'valid' || s.status === 'DNF';
            return (
              <li key={s.id} className="border-b border-line">
                <button
                  type="button"
                  aria-label={`Edit ${c?.name ?? s.caseId}, ${time}${counted ? '' : `, ${STATUS_TEXT[s.status].toLowerCase()}`}`}
                  onClick={() => onOpen(s)}
                  className="grid w-full grid-cols-[44px_minmax(0,1fr)_auto_22px] items-center gap-3 py-2 text-left hover:bg-soft"
                >
                  {c ? <CaseImage case={c} angle={s.angle} size={44} /> : <span />}
                  <span>
                    {c?.name ?? s.caseId}
                    <span className="block text-sm text-mut tabular-nums">
                      {s.recognitionMs === undefined ? 'no split' : `${formatMs(s.recognitionMs, decimals)} + ${formatMs(s.executionMs, decimals)}`}
                      {s.corrected && ', edited'}
                    </span>
                    {counted ? null : <span className="block text-sm text-bad">{STATUS_TEXT[s.status]}, not counted</span>}
                  </span>
                  <b className={`font-semibold tabular-nums ${counted ? '' : 'text-mut line-through'}`}>{time}</b>
                  <ChevronIcon />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
