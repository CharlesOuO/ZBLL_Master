import { useMemo, useState } from 'react';
import { CaseDialog } from '../components/CaseDialog';
import { CaseImage } from '../components/CaseImage';
import { Choice } from '../components/Controls';
import { FamiliarityDot, familiarityText, KnownBar } from '../components/FamiliarityDot';
import { Nav } from '../components/Nav';
import { CASES, groupsOf, SETS, type Angle, type SetName, type ZbllCase } from '../core/cube/cases';
import { averages, isFamiliar, prefersMirrored, profileId, recentTimes, setSelected } from '../core/library/library';
import { useLibrary } from '../core/library/useLibrary';
import { KEYS, loadTimerSettings, useStored } from '../core/settings';
import { useSolves } from '../core/solves/useSolves';
import type { Drill } from './Timer';

export function Algorithms({ onDrill }: { onDrill: (drill: Drill) => void }) {
  const [settings, setSettings] = useStored(KEYS.timer, loadTimerSettings);
  const [library, setLibrary] = useLibrary();
  const { solves } = useSolves();
  const [set, setSet] = useState<SetName | 'All'>('U');
  const [group, setGroup] = useState(() => groupsOf('U')[0]);
  const [open, setOpen] = useState<ZbllCase | null>(null);

  /** Ids of cases chosen to drill. Null while not choosing. */
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const pick = (cases: readonly ZbllCase[], on: boolean) => {
    const next = new Set(picked);
    for (const c of cases) on ? next.add(c.id) : next.delete(c.id);
    setPicked(next);
  };
  const drill = (cases: readonly ZbllCase[], name: string) => onDrill({ name, ids: cases.map((c) => c.id) });
  const drillPicked = () => {
    const cases = CASES.filter((c) => picked!.has(c.id));
    drill(cases, cases.length === 1 ? cases[0].name : `${cases.length} picked cases`);
  };

  const { mode, hand } = settings;
  const id = profileId(mode, hand);
  const profile = library.profiles[id];
  const selected = useMemo(() => new Set(profile.selected), [profile.selected]);
  const inSet = set === 'All' ? CASES : CASES.filter((c) => c.set === set);
  const count = (cases: readonly ZbllCase[]) => cases.filter((c) => selected.has(c.id)).length;
  const times = useMemo(() => recentTimes(solves.filter((s) => s.mode === mode && s.hand === hand)), [solves, mode, hand]);
  const familiar = (c: ZbllCase) => isFamiliar(times.get(c.id), profile.knownMs);
  const known = inSet.filter((c) => selected.has(c.id));
  const familiarCount = known.filter(familiar).length;

  /** For a whole set or group: drill and tick it, or pick it while picking. */
  const actions = (cases: readonly ZbllCase[], name: string, drillName: string) => {
    if (picked) {
      const all = cases.every((c) => picked.has(c.id));
      return (
        <button type="button" className="btn" onClick={() => pick(cases, !all)}>
          {all ? 'Unpick' : 'Pick'} all {name}
        </button>
      );
    }
    const all = count(cases) === cases.length;
    return (
      <div className="flex gap-2">
        <button type="button" className="btn" onClick={() => drill(cases, drillName)}>
          Drill {name}
        </button>
        <button type="button" className="btn" onClick={() => setLibrary((lib) => setSelected(lib, id, cases, !all))}>
          {all ? 'Clear' : 'Select'} all {name}
        </button>
      </div>
    );
  };

  const groupSection = (of: SetName, g: string) => {
    const all = set === 'All';
    const Heading = all ? 'h3' : 'h2';
    const inGroup = CASES.filter((c) => c.set === of && c.group === g);
    return (
      <section key={g} className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Heading className="text-lg font-semibold tabular-nums">
            {all ? g : `${of} ${g}`}: {count(inGroup)} of {inGroup.length} known
          </Heading>
          <div className="flex flex-wrap gap-2">
            {!all && actions(inSet, of, of)}
            {actions(inGroup, all ? `${of} ${g}` : g, `${of} ${g}`)}
          </div>
        </div>
        <ul className="grid grid-cols-3 gap-x-5 gap-y-5 pt-2.5 sm:grid-cols-4 md:grid-cols-6 lg:gap-x-7 lg:gap-y-7">
          {inGroup.map((c) => {
            const on = selected.has(c.id);
            const state = on ? familiarityText(familiar(c)) : 'Not known';
            if (picked) {
              const chosen = picked.has(c.id);
              return (
                <li key={c.id} className="relative">
                  <button type="button" aria-label={`Pick ${c.name}`} aria-pressed={chosen} onClick={() => pick([c], !chosen)} className="grid w-full gap-1.5 rounded-xl pb-1">
                    <span className={`block rounded-[10px] [&>svg]:h-auto [&>svg]:w-full ${chosen ? 'outline-4 outline-offset-2 outline-rec' : 'opacity-60 hover:opacity-100'}`}>
                      <CaseImage case={c} angle={settings.angles[c.set]} size={120} />
                    </span>
                    <span className={`pt-0.5 text-center tabular-nums ${chosen ? 'font-medium' : 'text-mut'}`}>#{String(c.number).padStart(2, '0')}</span>
                  </button>
                </li>
              );
            }
            return (
              <li key={c.id} className="relative">
                <button type="button" aria-label={`Open ${c.name}${on ? `, ${state}` : ''}`} onClick={() => setOpen(c)} className="group grid w-full gap-1.5 rounded-xl pb-1">
                  <span className={`block transition-opacity [&>svg]:h-auto [&>svg]:w-full ${on ? 'group-hover:opacity-85' : 'opacity-35 group-hover:opacity-70'}`}>
                    <CaseImage case={c} angle={settings.angles[c.set]} size={120} />
                  </span>
                  <span className={`text-center tabular-nums ${on ? 'font-medium' : 'text-mut'}`}>#{String(c.number).padStart(2, '0')}</span>
                </button>
                {/* The circle sits on the corner of the picture, with room around it for a finger. */}
                <label title={state} className="absolute -top-[19px] -right-[19px] grid size-11 cursor-pointer place-items-center">
                  <input
                    type="checkbox"
                    aria-label={`I know ${c.name}`}
                    checked={on}
                    onChange={() => setLibrary((lib) => setSelected(lib, id, [c], !on))}
                    className={`col-start-1 row-start-1 size-[26px] cursor-pointer appearance-none rounded-full ring-3 ring-bg ${on ? (familiar(c) ? 'bg-exe' : 'bg-[#eab308]') : 'border-2 border-mut bg-bg'}`}
                  />
                  {on && (
                    <svg aria-hidden="true" viewBox="0 0 14 14" className="pointer-events-none col-start-1 row-start-1 size-3.5">
                      <path d="M2.5 7.5l3 3 6-7" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </label>
              </li>
            );
          })}
        </ul>
      </section>
    );
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto grid w-full max-w-[1000px] flex-1 content-start gap-6 px-5 pt-6 pb-12">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="text-[28px] leading-tight font-bold">Algorithms</h1>
          <p className="text-mut">
            {mode} · {hand === 'left' ? 'Left' : 'Right'}
          </p>
        </div>

        <div className="grid gap-2">
          <p className="flex flex-wrap justify-between gap-x-4 tabular-nums">
            <span>
              {set === 'All' ? '' : `${set} `}Known <b className="font-semibold">{known.length}</b> / {inSet.length}
            </span>
            <span>{((known.length / inSet.length) * 100).toFixed(1)}%</span>
          </p>
          <KnownBar familiar={familiarCount} known={known.length} all={inSet.length} />
          <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-mut tabular-nums">
            {[false, true].map((f) => (
              <span key={String(f)} className="inline-flex items-center gap-1.5">
                <FamiliarityDot familiar={f} />
                {familiarityText(f)} {f ? familiarCount : known.length - familiarCount}
              </span>
            ))}
          </p>
          <p className="text-sm text-mut">Tick the cases you know. The timer practises those.</p>
          {profile.knownMs === undefined && <p className="text-sm text-mut">To see which are familiar, enter a time under Familiar in the timer’s settings.</p>}
        </div>

        <div className="grid gap-3">
          <Choice
            label="Set"
            hideLabel
            options={(['All', ...SETS] as const).map((value) => ({ value, text: value }))}
            isOn={(s) => s === set}
            onPick={(s) => {
              setSet(s);
              if (s !== 'All') setGroup(groupsOf(s)[0]);
            }}
          />
          {set !== 'All' && <Choice label="Group" hideLabel options={groupsOf(set).map((value) => ({ value, text: value }))} isOn={(g) => g === group} onPick={setGroup} />}
        </div>

        {!picked && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <button type="button" className="btn" onClick={() => setPicked(new Set())}>
              Pick cases to drill
            </button>
            <p className="text-sm text-mut">Practise only some cases for now. Your ticks stay as they are.</p>
          </div>
        )}

        {set !== 'All' && !picked && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <div>
              <p className="font-medium">{set} viewing angle</p>
              <p className="text-sm text-mut">For pictures, algorithms and scrambles. Every scramble ends with the case facing this way.</p>
            </div>
            <div role="group" aria-label={`${set} viewing angle`} className="flex gap-2">
              {(set === 'H' ? [0, 1] : [0, 1, 2, 3]).map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-label={`${set} angle ${a + 1}`}
                  aria-pressed={settings.angles[set] === a}
                  onClick={() => setSettings({ ...settings, angles: { ...settings.angles, [set]: a as Angle } })}
                  className="rounded-xl border-[3px] border-line p-1 aria-pressed:border-ink"
                >
                  <CaseImage case={inSet[0]} angle={a as Angle} size={48} pattern />
                </button>
              ))}
            </div>
          </div>
        )}

        {set === 'All'
          ? SETS.map((x) => {
              const cases = CASES.filter((c) => c.set === x);
              return (
                <section key={x} aria-label={`Set ${x}`} className="grid gap-7 border-t-2 border-ink pt-5 not-first-of-type:mt-8">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="flex items-baseline gap-3 text-[32px] leading-tight font-bold">
                      {x}
                      <span className="text-base font-normal text-mut tabular-nums">
                        {count(cases)} of {cases.length} known
                      </span>
                    </h2>
                    {actions(cases, x, x)}
                  </div>
                  {groupsOf(x).map((g) => groupSection(x, g))}
                </section>
              );
            })
          : groupSection(set, group)}
      </main>
      {picked ? (
        <div role="group" aria-label="Picked cases" className="sticky bottom-0 z-10 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto flex max-w-[1000px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3">
            <p role="status" className="font-medium">
              {picked.size ? `${picked.size} picked` : 'Tap the cases you want to practise'}
            </p>
            <div className="flex gap-2">
              <button type="button" className="btn" onClick={() => setPicked(null)}>
                Cancel
              </button>
              <button type="button" className="btn-main" disabled={!picked.size} onClick={drillPicked}>
                {picked.size === 1 ? 'Drill 1 case' : `Drill ${picked.size} cases`}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <Nav current="Algorithms" />
      )}

      {open && (
        <CaseDialog
          key={open.id}
          case={open}
          angle={settings.angles[open.set]}
          library={library}
          profile={id}
          mirroredFirst={prefersMirrored(mode, hand)}
          recent={times.get(open.id) ?? []}
          averages={averages(solves, open.id, mode, hand)}
          decimals={settings.decimals}
          onChange={setLibrary}
          onOpen={setOpen}
          onDrill={() => drill([open], open.name)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
