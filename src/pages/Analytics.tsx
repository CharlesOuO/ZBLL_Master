import { useMemo, useState } from 'react';
import { CaseImage } from '../components/CaseImage';
import { CaseStatsDialog } from '../components/CaseStatsDialog';
import { Choice } from '../components/Controls';
import { Legend } from '../components/Legend';
import { FamiliarityDot, familiarityText, KnownBar } from '../components/FamiliarityDot';
import { Nav } from '../components/Nav';
import { SolveDialog, STATUS_TEXT } from '../components/SolveDialog';
import { TrainingTab } from '../components/TrainingTab';
import { TrendChart } from '../components/TrendChart';
import { solvesToCsv } from '../core/backup/backup';
import { caseById, CASES, SETS, type SetName } from '../core/cube/cases';
import { isFamiliar, recentTimes, profileId, type Profile } from '../core/library/library';
import { useLibrary } from '../core/library/useLibrary';
import { loadTimerSettings, type TimerSettings } from '../core/settings';
import { download } from '../core/download';
import { formatMs, sessionFor, STATUSES, type Solve } from '../core/solves/solve';
import { useSolves } from '../core/solves/useSolves';
import {
  averageOf,
  filterSolves,
  hasEnough,
  MIN_SAMPLES,
  NO_FILTER,
  overview,
  PERIODS,
  RECENT,
  slowest,
  statsByCase,
  trend,
  type CaseStats,
  type HistoryFilter,
  type Period,
} from '../core/stats/stats';
import type { Drill } from './Timer';

const TABS = ['overview', 'cases', 'training', 'history'] as const;
type Tab = (typeof TABS)[number];
const TEXT = { overview: 'Overview', cases: 'Cases', training: 'Training', history: 'History', daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };
const PAGE = 50;

interface Props {
  onDrill: (drill: Drill) => void;
  onRetry: (solve: Solve) => void;
}

export function Analytics({ onDrill, onRetry }: Props) {
  const [settings] = useState(loadTimerSettings);
  const [library] = useLibrary();
  const { solves, loaded, failed, put, remove } = useSolves();
  const [tab, setTab] = useState<Tab>('overview');
  const [filter, setFilter] = useState<HistoryFilter>(NO_FILTER);
  const [openCase, setOpenCase] = useState<string | null>(null);
  const { mode, hand, decimals } = settings;
  const mine = useMemo(() => solves.filter((s) => s.mode === mode && s.hand === hand), [solves, mode, hand]);
  const stats = useMemo(() => statsByCase(mine), [mine]);
  const opened = stats.find((s) => s.case.id === openCase);

  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto grid w-full max-w-[1000px] flex-1 content-start gap-7 px-5 pt-6 pb-12">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="text-[28px] leading-tight font-bold">Analytics</h1>
          <p className="text-mut">
            {mode} · {hand === 'left' ? 'Left' : 'Right'}
          </p>
        </div>
        <Choice label="View" hideLabel options={TABS.map((value) => ({ value, text: TEXT[value] }))} isOn={(t) => t === tab} onPick={setTab} />
        {failed && (
          <p role="alert" className="text-bad">
            Saved solves could not be read or changed in this browser.
          </p>
        )}
        {!loaded ? null : (tab === 'overview' || tab === 'cases') && !mine.length ? (
          <div className="grid justify-items-start gap-3">
            <p>No solves in this profile yet. Keep a few results in the timer and they will show here.</p>
            <a href="#" className="btn-main grid place-items-center">
              Open timer
            </a>
          </div>
        ) : tab === 'overview' ? (
          <Overview solves={mine} stats={stats} settings={settings} profile={library.profiles[profileId(mode, hand)]} onOpen={setOpenCase} onDrill={onDrill} />
        ) : tab === 'cases' ? (
          <Cases stats={stats} settings={settings} onOpen={setOpenCase} />
        ) : tab === 'training' ? (
          <TrainingTab solves={mine} stats={stats} profile={library.profiles[profileId(mode, hand)]} settings={settings} onDrill={onDrill} />
        ) : (
          <History solves={mine} decimals={decimals} filter={filter} onFilter={setFilter} put={put} remove={remove} onRetry={onRetry} />
        )}
      </main>
      <Nav current="Analytics" />
      {opened && (
        <CaseStatsDialog
          stats={opened}
          angle={settings.angles[opened.case.set]}
          decimals={decimals}
          onDrill={() => onDrill({ name: opened.case.name, ids: [opened.case.id] })}
          onHistory={() => {
            setFilter({ ...NO_FILTER, caseId: opened.case.id });
            setTab('history');
            setOpenCase(null);
            scrollTo(0, 0);
          }}
          onClose={() => setOpenCase(null)}
        />
      )}
    </div>
  );
}

interface OverviewProps {
  solves: Solve[];
  stats: CaseStats[];
  settings: TimerSettings;
  profile: Profile;
  onOpen: (caseId: string) => void;
  onDrill: (drill: Drill) => void;
}

function Overview({ solves, stats, settings, profile, onOpen, onDrill }: OverviewProps) {
  const [period, setPeriod] = useState<Period>('daily');
  const d = settings.decimals;
  const o = overview(solves);
  const times = useMemo(() => recentTimes(solves), [solves]);
  const ao = (n: number) => {
    const a = averageOf(solves, n);
    return a === 'DNF' ? a : formatMs(a, d);
  };
  const points = useMemo(() => trend(solves, period, Date.now()), [solves, period]);
  const tile = (label: string, value: string, dot?: string) => (
    <div key={label}>
      <dt className="flex items-center gap-1.5 text-sm text-mut">
        {dot && <i className={`size-2.5 rounded-full ${dot}`} />}
        {label}
      </dt>
      <dd className="text-[32px] leading-tight font-semibold tabular-nums">{value}</dd>
    </div>
  );

  return (
    <>
      <div className="grid gap-5">
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-x-3 gap-y-5">
          {tile('Solves', String(o.count))}
          {tile('PB', formatMs(o.best, d))}
          {tile('ao5', ao(5))}
          {tile('ao12', ao(12))}
          {tile('ao100', ao(100))}
        </dl>
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-x-3 gap-y-5">
          {tile('Avg total', formatMs(o.total, d))}
          {tile('Avg recognition', formatMs(o.recognition, d), 'bg-rec')}
          {tile('Avg execution', formatMs(o.execution, d), 'bg-exe')}
          {tile('Success rate', o.success === undefined ? '–' : `${Math.round(o.success * 100)}%`)}
        </dl>
        <p className="text-sm text-mut">
          Times in seconds, valid solves only. A DNF counts in ao5, ao12 and ao100. DNF and Misrecognised lower the success rate.
        </p>
      </div>

      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{TEXT[period]} median</h2>
          <Choice label="Period" hideLabel options={PERIODS.map((value) => ({ value, text: TEXT[value] }))} isOn={(p) => p === period} onPick={setPeriod} />
        </div>
        {points.some((p) => p.count) ? (
          <>
            <Legend />
            <TrendChart points={points} period={period} decimals={d} />
          </>
        ) : (
          <p className="text-mut">No solves with a split in this period.</p>
        )}
      </section>

      <div className="grid gap-x-10 gap-y-8 md:grid-cols-2">
        {(['recognition', 'execution'] as const).map((part) => {
          const rows = slowest(stats, part);
          const title = `Slowest ${part}`;
          return (
            <section key={part} className="grid content-start gap-3">
              <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{title}</h2>
                {rows.length > 0 && (
                  <button type="button" aria-label={`Drill ${title.toLowerCase()}`} className="btn-main" onClick={() => onDrill({ name: title.toLowerCase(), ids: rows.map((r) => r.case.id) })}>
                    {rows.length === 1 ? 'Drill this case' : `Drill these ${rows.length}`}
                  </button>
                )}
              </div>
              {rows.length ? (
                <ol>
                  {rows.map((r) => (
                    <li key={r.case.id}>
                      <button
                        type="button"
                        onClick={() => onOpen(r.case.id)}
                        className="grid min-h-13 w-full grid-cols-[40px_108px_minmax(0,1fr)_auto] items-center gap-3 rounded-lg text-left hover:bg-soft"
                      >
                        <CaseImage case={r.case} angle={settings.angles[r.case.set]} size={40} />
                        <span className="text-sm">{r.case.name}</span>
                        <span className={`h-3 rounded-r ${part === 'recognition' ? 'bg-rec' : 'bg-exe'}`} style={{ width: `${(r[part]! / rows[0][part]!) * 100}%` }} />
                        <span className="pr-1 tabular-nums">{formatMs(r[part], d)}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-mut">Not enough data. A case is ranked after {MIN_SAMPLES} valid solves with a split.</p>
              )}
            </section>
          );
        })}
      </div>
      <p className="-mt-3 text-sm text-mut">Ranked by the median of the latest {RECENT} solves of each case, so one bad solve does not decide.</p>

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">Known by set</h2>
        <p className="-mt-1 flex flex-wrap gap-x-5 text-sm text-mut">
          {[false, true].map((f) => (
            <span key={String(f)} className="inline-flex items-center gap-1.5">
              <FamiliarityDot familiar={f} />
              {familiarityText(f)}
            </span>
          ))}
        </p>
        <ul className="grid gap-2">
          {SETS.map((set) => {
            const all = CASES.filter((c) => c.set === set);
            const known = all.filter((c) => profile.selected.includes(c.id));
            const familiar = known.filter((c) => isFamiliar(times.get(c.id), profile.knownMs)).length;
            return (
              <li key={set} className="grid grid-cols-[32px_minmax(0,1fr)_64px] items-center gap-3">
                <span>{set}</span>
                <KnownBar familiar={familiar} known={known.length} all={all.length} />
                <span className="text-right text-mut tabular-nums">
                  {known.length} / {all.length}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

const SORTS = {
  total: { text: 'Slowest total', by: (s: CaseStats) => s.total },
  recognition: { text: 'Slowest recognition', by: (s: CaseStats) => s.recognition },
  execution: { text: 'Slowest execution', by: (s: CaseStats) => s.execution },
  count: { text: 'Most solves', by: (s: CaseStats) => s.solves.length },
};
type Sort = keyof typeof SORTS;

function Cases({ stats, settings, onOpen }: { stats: CaseStats[]; settings: TimerSettings; onOpen: (caseId: string) => void }) {
  const [sort, setSort] = useState<Sort>('total');
  const [set, setSet] = useState<SetName | ''>('');
  const d = settings.decimals;
  const sets = SETS.filter((x) => stats.some((s) => s.case.set === x));
  const by = SORTS[sort].by;
  const rows = stats
    .filter((s) => !set || s.case.set === set)
    // Cases with too few solves go last: their medians can be chance.
    .sort((a, b) => (sort === 'count' ? 0 : +hasEnough(b) - +hasEnough(a)) || (by(b) ?? -1) - (by(a) ?? -1));
  const longest = Math.max(1, ...rows.map((s) => (s.recognition ?? 0) + (s.execution ?? 0)));

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="Sort by" value={sort} onChange={(v) => setSort(v as Sort)} options={Object.entries(SORTS).map(([k, v]) => [k, v.text])} />
        <Select label="Set" value={set} onChange={(v) => setSet(v as SetName | '')} options={[['', 'All sets'], ...sets.map((x): [string, string] => [x, x])]} />
      </div>
      <Legend median />
      <ul>
        {rows.map((s) => (
          <li key={s.case.id} className="border-b border-line">
            <button type="button" onClick={() => onOpen(s.case.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-left hover:bg-soft">
              <CaseImage case={s.case} angle={settings.angles[s.case.set]} size={48} />
              <span className="w-34">
                <span className="block font-medium">{s.case.name}</span>
                <span className="text-sm text-mut">
                  {s.solves.length === 1 ? '1 solve' : `${s.solves.length} solves`}
                  {!hasEnough(s) && ', low data'}
                </span>
              </span>
              <span className="flex min-w-40 flex-1 gap-0.5" aria-hidden="true">
                {s.recognition !== undefined && (
                  <>
                    <span className="h-3.5 bg-rec" style={{ width: `${(s.recognition / longest) * 100}%` }} />
                    <span className="h-3.5 rounded-r bg-exe" style={{ width: `${(s.execution! / longest) * 100}%` }} />
                  </>
                )}
              </span>
              <span className="grid w-full max-w-84 grid-cols-4 text-right text-sm tabular-nums sm:w-84">
                {(
                  [
                    ['Recog.', s.recognition],
                    ['Exec.', s.execution],
                    ['Best', s.best],
                    ['Last', s.last],
                  ] as const
                ).map(([label, ms]) => (
                  <span key={label}>
                    <span className="block text-base">{formatMs(ms, d)}</span>
                    <span className="text-mut">{label}</span>
                  </span>
                ))}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="text-sm text-mut">Recognition and execution are medians of the latest {RECENT} solves. Low data means fewer than {MIN_SAMPLES} solves with a split.</p>
    </div>
  );
}

interface HistoryProps {
  solves: Solve[];
  decimals: number;
  filter: HistoryFilter;
  onFilter: (filter: HistoryFilter) => void;
  put: (solve: Solve) => void;
  remove: (id: string) => void;
  onRetry: (solve: Solve) => void;
}

function History({ solves, decimals: d, filter, onFilter, put, remove, onRetry }: HistoryProps) {
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<Solve | null>(null);
  const [deleted, setDeleted] = useState<Solve | null>(null);
  const rows = filterSolves(solves, filter, Date.now());
  const caseIds = new Set([...solves.map((s) => s.caseId), filter.caseId]);
  const sessions = [...new Set([...solves.map((s) => s.sessionId), filter.session])].filter(Boolean).sort().reverse();
  const change = (patch: Partial<HistoryFilter>) => {
    onFilter({ ...filter, ...patch });
    setLimit(PAGE);
  };
  const filtered = Object.values(filter).some(Boolean);

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Select
          label="Case"
          value={filter.caseId}
          onChange={(caseId) => change({ caseId })}
          options={[['', 'All cases'], ...CASES.filter((c) => caseIds.has(c.id)).map((c): [string, string] => [c.id, c.name])]}
        />
        <Select
          label="Period"
          value={String(filter.days)}
          onChange={(days) => change({ days: +days })}
          options={[['0', 'All time'], ['1', 'Last 24 hours'], ['7', 'Last 7 days'], ['30', 'Last 30 days']]}
        />
        <Select label="Session" value={filter.session} onChange={(session) => change({ session })} options={[['', 'All sessions'], ...sessions.map((s): [string, string] => [s, s])]} />
        <Select label="Status" value={filter.status} onChange={(status) => change({ status })} options={[['', 'All'], ...STATUSES.map((s): [string, string] => [s, STATUS_TEXT[s]])]} />
      </div>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3" role="status">
        {deleted ? (
          <span className="flex items-center gap-3">
            Solve deleted.
            <button
              type="button"
              className="btn"
              onClick={() => {
                put(deleted);
                setDeleted(null);
              }}
            >
              Undo
            </button>
          </span>
        ) : (
          <span className="text-mut">{rows.length === 1 ? '1 solve' : `${rows.length} solves`}</span>
        )}
        <div className="flex flex-wrap gap-2">
          {filtered && (
            <button type="button" className="btn" onClick={() => change(NO_FILTER)}>
              Clear filters
            </button>
          )}
          {rows.length > 0 && (
            <button
              type="button"
              className="btn"
              // The mark at the start makes Excel read the file as UTF-8.
              onClick={() => download(`zbll-master-solves-${sessionFor(Date.now())}.csv`, 'text/csv', `\ufeff${solvesToCsv(rows)}`)}
            >
              Export CSV
            </button>
          )}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="text-mut">{filtered ? 'No solves match these filters.' : 'No solves in this profile yet.'}</p>
      ) : (
        <table className="w-full table-fixed tabular-nums">
          <thead>
            <tr className="text-sm text-mut">
              <th className="w-[43%] py-1.5 text-left font-normal">Case</th>
              <th className="text-right font-normal">Recog.</th>
              <th className="text-right font-normal">Exec.</th>
              <th className="text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((s) => {
              const name = caseById(s.caseId)?.name ?? s.caseId;
              const when = new Date(s.timestamp).toLocaleString('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
              const notes = [s.status !== 'valid' && s.status !== 'DNF' && STATUS_TEXT[s.status].toLowerCase(), s.corrected && 'edited'].filter(Boolean);
              return (
                <tr key={s.id} className="cursor-pointer border-t border-line hover:bg-soft" onClick={() => setOpen(s)}>
                  <th className="text-left font-normal">
                    <button type="button" aria-label={`Edit ${name}, ${when}`} className="min-h-13 w-full py-1 text-left">
                      <span className="block font-medium">{name}</span>
                      <span className="text-sm text-mut">{[when, ...notes].join(', ')}</span>
                    </button>
                  </th>
                  <td className="text-right">{formatMs(s.recognitionMs, d)}</td>
                  <td className="text-right">{formatMs(s.executionMs, d)}</td>
                  <td className="text-right font-semibold">{s.status === 'DNF' ? 'DNF' : formatMs(s.totalMs, d)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {rows.length > limit && (
        <button type="button" className="btn justify-self-center" onClick={() => setLimit(limit + PAGE)}>
          Show more
        </button>
      )}
      {open && (
        <SolveDialog
          solve={open}
          saved
          decimals={d}
          onSave={(s) => {
            put(s);
            setOpen(null);
          }}
          onStatus={(s) => {
            put(s);
            setOpen(s);
          }}
          onDelete={() => {
            remove(open.id);
            setDeleted(open);
            setOpen(null);
          }}
          onRetry={() => onRetry(open)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

function Select({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  return (
    <label className="grid gap-1">
      <span className="text-sm text-mut">{label}</span>
      <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
