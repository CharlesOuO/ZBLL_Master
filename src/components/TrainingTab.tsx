import { useState, type ReactNode } from 'react';
import { CASES, type ZbllCase } from '../core/cube/cases';
import type { Profile } from '../core/library/library';
import type { TimerSettings } from '../core/settings';
import type { Solve } from '../core/solves/solve';
import { MIN_SAMPLES, slowest, type CaseStats } from '../core/stats/stats';
import { confusionCases, pickWeighted, REVIEW_DAYS, reviewCases, smartWeights } from '../core/stats/training';
import type { Drill } from '../pages/Timer';
import { CaseImage } from './CaseImage';

interface Props {
  solves: Solve[];
  stats: CaseStats[];
  profile: Profile;
  settings: TimerSettings;
  onDrill: (drill: Drill) => void;
}

/** Ways to practise that leave the selection alone. */
export function TrainingTab({ solves, stats, profile, settings, onDrill }: Props) {
  const [now] = useState(Date.now);
  const selected = new Set(profile.selected);
  const pool = CASES.filter((c) => selected.has(c.id));
  const review = reviewCases(pool, solves, now);
  const confusion = confusionCases(stats);
  const noData = `solve the same case ${MIN_SAMPLES} times with recognition and execution both timed.`;
  const noCases = 'select the cases you want to practise on the Algorithms page.';

  const modes: { name: string; text: ReactNode; cases: ZbllCase[]; empty: string; done?: boolean; smart?: boolean; pictures?: boolean }[] = [
    {
      name: 'Smart training',
      text: 'All your selected cases, but the weak ones come up more often: not familiar yet, slow, often wrong or not seen for a while.',
      cases: pool,
      empty: noCases,
      smart: true,
    },
    {
      name: 'Review',
      text: `Selected cases you have never solved, or not in the last ${REVIEW_DAYS} days. Up to 10 at a time, longest wait first.`,
      cases: review,
      empty: pool.length ? `Nothing to review. You solved every selected case in the last ${REVIEW_DAYS} days.` : noCases,
      done: pool.length > 0,
      pictures: true,
    },
    { name: 'Slowest recognition', text: 'The cases you need the longest to recognise, before your first turn. Up to 5.', cases: slowest(stats, 'recognition').map((s) => s.case), empty: noData, pictures: true },
    { name: 'Slowest execution', text: 'The cases you need the longest to turn, from first to last move. Up to 5.', cases: slowest(stats, 'execution').map((s) => s.case), empty: noData, pictures: true },
    {
      name: 'Look-alikes',
      text: confusion.seeds.length
        ? `${confusion.seeds.map((c) => c.name).join(' and ')}, mixed with the cases that look most like ${confusion.seeds.length === 1 ? 'it' : 'them'}.`
        : 'Cases you mix up or recognise slowly, together with the ones that look most like them, so you learn to tell them apart.',
      cases: confusion.cases,
      empty: `after a solve, mark it as Misrecognised if you took it for another case. Or ${noData}`,
      pictures: true,
    },
    { name: 'All selected', text: 'All your selected cases, each equally likely. The same as using the timer without a drill.', cases: pool, empty: noCases },
  ];

  return (
    <div className="grid gap-5">
      <ul className="border-t border-line">
        {modes.map((m) => (
          <li key={m.name} className="grid gap-3 border-b border-line py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="grid gap-2">
              <h2 className="font-semibold">{m.name}</h2>
              <p className="max-w-[62ch] text-mut">{m.text}</p>
              {!m.cases.length && <p className="max-w-[62ch]">{m.done ? m.empty : `To start: ${m.empty}`}</p>}
              {m.pictures && m.cases.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {m.cases.map((c) => (
                    <span key={c.id} title={c.name} role="img" aria-label={c.name}>
                      <CaseImage case={c} angle={settings.angles[c.set]} size={40} />
                    </span>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              aria-label={`Start ${m.name.toLowerCase()}`}
              disabled={!m.cases.length}
              className={`${m.smart ? 'btn-main' : 'btn'} justify-self-start`}
              onClick={() => onDrill({ name: m.name.toLowerCase(), ids: m.cases.map((c) => c.id), smart: m.smart, first: m.smart ? pickWeighted(pool, smartWeights(pool, solves, profile, now))?.id : undefined })}
            >
              Start
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
