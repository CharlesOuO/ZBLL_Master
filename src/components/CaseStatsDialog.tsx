import type { ReactNode } from 'react';
import type { Angle } from '../core/cube/cases';
import { formatMs } from '../core/solves/solve';
import { byAlgorithm, byAngle, deviation, mean, values, type CaseStats, type Comparison } from '../core/stats/stats';
import { CaseImage } from './CaseImage';
import { IconButton } from './Controls';
import { Dialog } from './Dialog';
import { CloseIcon } from './icons';

interface Props {
  stats: CaseStats;
  angle: Angle;
  decimals: number;
  onDrill: () => void;
  onHistory: () => void;
  onClose: () => void;
}

/** Everything measured about one case in one profile. */
export function CaseStatsDialog({ stats: s, angle, decimals: d, onDrill, onHistory, onClose }: Props) {
  const rows = (['recognitionMs', 'executionMs', 'totalMs'] as const).map((part) => {
    const v = values(s.valid, part);
    return { part, mean: mean(v), spread: deviation(v), best: v.length ? Math.min(...v) : undefined };
  });
  const mistakes = (['DNF', 'misrecognised', 'misdetected'] as const)
    .map((status) => ({ status, n: s.solves.filter((x) => x.status === status).length }))
    .filter((m) => m.n);
  const angles = byAngle(s.valid);

  return (
    <Dialog label={`${s.case.name} statistics`} onClose={onClose}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{s.case.name}</h2>
        <IconButton label="Close" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </div>
      <div className="flex items-center gap-5">
        <CaseImage case={s.case} angle={angle} size={96} />
        <div>
          <p className="text-[32px] leading-tight font-semibold tabular-nums">{formatMs(s.total, d)}</p>
          <p className="text-sm text-mut">Median of the latest solves</p>
          <p className="text-sm text-mut">
            {s.valid.length} valid of {s.solves.length}
            {mistakes.map((m) => `, ${m.n} ${m.status}`)}
          </p>
        </div>
      </div>

      <table className="w-full tabular-nums">
        <thead>
          <tr className="text-sm text-mut">
            <th className="py-1.5 text-left font-normal">All valid solves</th>
            <th className="text-right font-normal">Average</th>
            <th className="text-right font-normal">Spread</th>
            <th className="text-right font-normal">Best</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.part} className="border-t border-line">
              <th className="py-2 text-left font-medium">{{ recognitionMs: 'Recognition', executionMs: 'Execution', totalMs: 'Total' }[r.part]}</th>
              <td className="text-right">{formatMs(r.mean, d)}</td>
              <td className="text-right">{r.spread === undefined ? '–' : `±${formatMs(r.spread, d)}`}</td>
              <td className="text-right">{formatMs(r.best, d)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="-mt-3 text-sm text-mut">Spread is the standard deviation. Smaller is more consistent.</p>

      <CompareTable title="By algorithm" rows={byAlgorithm(s.valid)} decimals={d} name={(a) => <span className="[word-spacing:0.15em]">{a}</span>} />
      {angles.length > 1 && (
        <CompareTable title="By viewing angle" rows={angles} decimals={d} name={(a) => <CaseImage case={s.case} angle={a} size={44} />} />
      )}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn" onClick={onHistory}>
          Show solves
        </button>
        <button type="button" className="btn-main" onClick={onDrill}>
          Drill this case
        </button>
      </div>
    </Dialog>
  );
}

function CompareTable<K extends string | number>({ title, rows, decimals, name }: { title: string; rows: Comparison<K>[]; decimals: number; name: (key: K) => ReactNode }) {
  if (!rows.length) return null;
  return (
    <table className="w-full tabular-nums">
      <thead>
        <tr className="align-bottom text-sm text-mut">
          <th className="py-1.5 text-left text-base font-semibold text-ink">{title}</th>
          <th className="pl-3 text-right font-normal">Solves</th>
          <th className="pl-3 text-right font-normal">Median recog.</th>
          <th className="pl-3 text-right font-normal">Median exec.</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className="border-t border-line">
            <th className="py-2 text-left font-normal">{name(r.key)}</th>
            <td className="text-right">{r.count}</td>
            <td className="text-right">{formatMs(r.recognition, decimals)}</td>
            <td className="text-right">{formatMs(r.execution, decimals)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
