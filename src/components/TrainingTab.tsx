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
  const [randomAngle, setRandomAngle] = useState(false);
  const [now] = useState(Date.now);
  const selected = new Set(profile.selected);
  const pool = CASES.filter((c) => selected.has(c.id));
  const review = reviewCases(pool, solves, now);
  const confusion = confusionCases(stats);
  const noData = `Needs a case with ${MIN_SAMPLES} valid solves with a split.`;
  const noCases = 'Select some cases in Algorithms first.';

  const modes: { name: string; text: ReactNode; cases: ZbllCase[]; empty: string; smart?: boolean; pictures?: boolean }[] = [
    {
      name: 'Smart training',
      text: 'Your selected cases. The ones you are still learning, solve slowly, get wrong or have not seen for a while come up more often.',
      cases: pool,
      empty: noCases,
      smart: true,
    },
    {
      name: 'Review',
      text: `Selected cases you have not solved for ${REVIEW_DAYS} days or never, longest wait first. Up to 10 at a time.`,
      cases: review,
      empty: pool.length ? 'Nothing is due. You solved every selected case this week.' : noCases,
      pictures: true,
    },
    { name: 'Slowest recognition', text: 'Up to 5 cases that take you longest to recognise.', cases: slowest(stats, 'recognition').map((s) => s.case), empty: noData, pictures: true },
    { name: 'Slowest execution', text: 'Up to 5 cases that take you longest to turn.', cases: slowest(stats, 'execution').map((s) => s.case), empty: noData, pictures: true },
    {
      name: 'Look-alikes',
      text: confusion.seeds.length
        ? `${confusion.seeds.map((c) => c.name).join(' and ')}, mixed with the cases that look most like ${confusion.seeds.length === 1 ? 'it' : 'them'}.`
        : 'Cases you mix up, together with the ones that look most like them.',
      cases: confusion.cases,
      empty: `Mark a solve as Misrecognised, or collect ${MIN_SAMPLES} solves of a case.`,
      pictures: true,
    },
    { name: 'All selected', text: 'Every selected case with the same chance. This is what the timer does normally.', cases: pool, empty: noCases },
  ];

  return (
    <div className="grid gap-5">
      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3">
        <input type="checkbox" checked={randomAngle} onChange={(e) => setRandomAngle(e.target.checked)} className="size-5 flex-none accent-ink" />
        <span>
          <span className="block font-medium">Random viewing angle</span>
          <span className="text-sm text-mut">Show cases from any side, not only the angle you chose.</span>
        </span>
      </label>
      <ul className="border-t border-line">
        {modes.map((m) => (
          <li key={m.name} className="grid gap-3 border-b border-line py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="grid gap-2">
              <h2 className="font-semibold">{m.name}</h2>
              <p className="max-w-[62ch] text-mut">{m.cases.length ? m.text : m.empty}</p>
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
              onClick={() => onDrill({ name: m.name.toLowerCase(), ids: m.cases.map((c) => c.id), smart: m.smart, randomAngle, first: m.smart ? pickWeighted(pool, smartWeights(pool, solves, profile, now))?.id : undefined })}
            >
              Start
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
