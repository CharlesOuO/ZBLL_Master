import { useMemo, useState } from 'react';
import { CaseDialog } from '../components/CaseDialog';
import { CaseImage } from '../components/CaseImage';
import { Choice } from '../components/Controls';
import { FAMILIARITY_TEXT, FamiliarityDot } from '../components/FamiliarityDot';
import { Nav } from '../components/Nav';
import { CASES, groupsOf, SETS, type Angle, type SetName, type ZbllCase } from '../core/cube/cases';
import { averages, FAMILIARITY, familiarityOf, learnedCount, prefersMirrored, profileId, setSelected } from '../core/library/library';
import { useLibrary } from '../core/library/useLibrary';
import { KEYS, loadTimerSettings, useStored } from '../core/settings';
import { useSolves } from '../core/solves/useSolves';

export function Algorithms({ onDrill }: { onDrill: (c: ZbllCase) => void }) {
  const [settings, setSettings] = useStored(KEYS.timer, loadTimerSettings);
  const [library, setLibrary] = useLibrary();
  const { solves } = useSolves();
  const [set, setSet] = useState<SetName>('U');
  const [group, setGroup] = useState(() => groupsOf('U')[0]);
  const [open, setOpen] = useState<ZbllCase | null>(null);

  const { mode, hand } = settings;
  const id = profileId(mode, hand);
  const profile = library.profiles[id];
  const selected = useMemo(() => new Set(profile.selected), [profile.selected]);
  const angle = settings.angles[set];
  const inSet = CASES.filter((c) => c.set === set);
  const inGroup = inSet.filter((c) => c.group === group);
  const count = (cases: readonly ZbllCase[]) => cases.filter((c) => selected.has(c.id)).length;
  const learned = learnedCount(profile);
  const percent = `${((learned / CASES.length) * 100).toFixed(1)}%`;

  const selectAll = (cases: ZbllCase[], name: string) => {
    const all = count(cases) === cases.length;
    return (
      <button type="button" className="btn" onClick={() => setLibrary((lib) => setSelected(lib, id, cases, !all))}>
        {all ? 'Clear' : 'Select'} all {name}
      </button>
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
              Learned <b className="font-semibold">{learned}</b> / {CASES.length}
            </span>
            <span>{percent}</span>
          </p>
          <div className="h-2 rounded bg-soft" aria-hidden="true">
            <div className="h-2 rounded bg-ink" style={{ width: percent }} />
          </div>
          <p className="text-sm text-mut tabular-nums">{selected.size} selected for practice</p>
        </div>

        <div className="grid gap-3">
          <Choice
            label="Set"
            hideLabel
            options={SETS.map((value) => ({ value, text: value }))}
            isOn={(s) => s === set}
            onPick={(s) => {
              setSet(s);
              setGroup(groupsOf(s)[0]);
            }}
          />
          <Choice label="Group" hideLabel options={groupsOf(set).map((value) => ({ value, text: value }))} isOn={(g) => g === group} onPick={setGroup} />
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div>
            <p className="font-medium">{set} viewing angle</p>
            <p className="text-sm text-mut">Pictures, algorithms and scrambles follow it.</p>
          </div>
          <div role="group" aria-label={`${set} viewing angle`} className="flex gap-2">
            {(set === 'H' ? [0, 1] : [0, 1, 2, 3]).map((a) => (
              <button
                key={a}
                type="button"
                aria-label={`${set} angle ${a + 1}`}
                aria-pressed={angle === a}
                onClick={() => setSettings({ ...settings, angles: { ...settings.angles, [set]: a as Angle } })}
                className="rounded-xl border-[3px] border-line p-1 aria-pressed:border-ink"
              >
                <CaseImage case={inSet[0]} angle={a as Angle} size={48} pattern />
              </button>
            ))}
          </div>
        </div>

        <section className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold tabular-nums">
              {set} {group}: {count(inGroup)} of {inGroup.length} selected
            </h2>
            <div className="flex flex-wrap gap-2">
              {selectAll(inSet, set)}
              {selectAll(inGroup, group)}
            </div>
          </div>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(100px,1fr))] gap-3">
            {inGroup.map((c) => {
              const on = selected.has(c.id);
              const level = familiarityOf(profile, c);
              return (
                <li key={c.id} className={`rounded-[14px] border-2 px-2 pt-1 pb-2.5 ${on ? 'border-ink' : 'border-line'}`}>
                  <div className="flex items-center justify-between">
                    <label className="-ml-1.5 grid size-11 cursor-pointer place-items-center">
                      <input
                        type="checkbox"
                        aria-label={`Practise ${c.name}`}
                        checked={on}
                        onChange={() => setLibrary((lib) => setSelected(lib, id, [c], !on))}
                        className="size-5 cursor-pointer accent-ink"
                      />
                    </label>
                    <span title={FAMILIARITY_TEXT[level]} className="mr-1.5">
                      <FamiliarityDot level={level} />
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Open ${c.name}, ${FAMILIARITY_TEXT[level]}`}
                    onClick={() => setOpen(c)}
                    className="grid w-full justify-items-center gap-1.5 rounded-lg hover:bg-soft"
                  >
                    <CaseImage case={c} angle={angle} size={80} />
                    <span className="font-medium tabular-nums">#{String(c.number).padStart(2, '0')}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-mut">
            {FAMILIARITY.map((f) => (
              <span key={f} className="inline-flex items-center gap-1.5">
                <FamiliarityDot level={f} />
                {FAMILIARITY_TEXT[f]}
              </span>
            ))}
          </p>
        </section>
      </main>
      <Nav current="Algorithms" />

      {open && (
        <CaseDialog
          key={open.id}
          case={open}
          angle={angle}
          library={library}
          profile={id}
          mirroredFirst={prefersMirrored(mode, hand)}
          averages={averages(solves, open.id, mode, hand)}
          decimals={settings.decimals}
          onChange={setLibrary}
          onDrill={() => onDrill(open)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
