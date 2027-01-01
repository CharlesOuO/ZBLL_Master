import { useState } from 'react';
import { algorithmFrom, type Angle, type ZbllCase } from '../core/cube/cases';
import { mirrorCase, mirroredAlgorithms, mirrorText } from '../core/cube/mirror';
import { layersOf, moveCount } from '../core/cube/notation';
import {
  addCustom,
  algorithmsOf,
  averages,
  checkAlgorithm,
  FAMILIARITY,
  familiarityOf,
  mainAlgorithm,
  removeCustom,
  setPreference,
  type Library,
  type ProfileId,
} from '../core/library/library';
import { formatMs } from '../core/solves/solve';
import { CaseImage } from './CaseImage';
import { Choice, IconButton } from './Controls';
import { Dialog } from './Dialog';
import { FAMILIARITY_TEXT, FamiliarityDot } from './FamiliarityDot';
import { CloseIcon } from './icons';

interface Props {
  case: ZbllCase;
  angle: Angle;
  library: Library;
  profile: ProfileId;
  /** Show mirrored algorithms first. */
  mirroredFirst: boolean;
  averages: ReturnType<typeof averages>;
  decimals: number;
  onChange: (update: (lib: Library) => Library) => void;
  onDrill: () => void;
  onClose: () => void;
}

export function CaseDialog({ case: c, angle, library, profile, mirroredFirst, averages: avg, decimals, onChange, onDrill, onClose }: Props) {
  const [filter, setFilter] = useState('All');
  const [input, setInput] = useState('');
  const [message, setMessage] = useState<{ text: string; bad?: boolean; undo?: () => void } | null>(null);

  const pref = library.profiles[profile].cases[c.id] ?? {};
  const level = familiarityOf(library.profiles[profile], c);
  const main = mainAlgorithm(library, profile, c);
  const saved = pref.saved ?? [];
  const custom = library.custom[c.id] ?? [];
  const mirrored = mirroredAlgorithms(c);
  const partner = mirrorCase(c);
  const listed = algorithmsOf(library, c);
  const all = mirroredFirst ? [...mirrored, ...listed.filter((a) => !mirrored.includes(a))] : listed;
  const filters = ['All', ...new Set(all.map(layersOf)), ...(saved.length ? ['Saved'] : [])];
  const active = filters.includes(filter) ? filter : 'All';
  const shown = all.filter((a) => active === 'All' || (active === 'Saved' ? saved.includes(a) : layersOf(a) === active));
  const prefer = (change: typeof pref) => {
    // Undo restores the library as it was, so it must not outlive a later change.
    setMessage(null);
    onChange((lib) => setPreference(lib, profile, c.id, change));
  };

  const add = () => {
    const result = checkAlgorithm(library, c, input);
    if (!result.ok) return setMessage({ text: result.reason, bad: true });
    onChange((lib) => addCustom(lib, c.id, result.text));
    setFilter('All');
    setInput('');
    setMessage({ text: `Checked and added: ${result.text}` });
  };
  /** Adds the mirror image to the case it solves, which is usually another one. */
  const mirror = (text: string) => {
    const result = checkAlgorithm(library, partner, mirrorText(text));
    if (!result.ok) return setMessage({ text: result.duplicate ? `${partner.name} already has the mirror image.` : result.reason, bad: !result.duplicate });
    onChange((lib) => addCustom(lib, partner.id, result.text));
    setMessage({ text: `Added to ${partner.name}: ${result.text}`, undo: () => onChange(() => library) });
  };
  const remove = (text: string) => {
    onChange((lib) => removeCustom(lib, c.id, text));
    setMessage({ text: 'Algorithm removed.', undo: () => onChange(() => library) });
  };

  return (
    <Dialog label={c.name} onClose={onClose}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{c.name}</h2>
        <IconButton label="Close" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </div>

      <div className="flex flex-wrap items-center gap-5">
        <CaseImage case={c} angle={angle} size={128} />
        <div className="grid flex-[1_1_240px] gap-2">
          <span className="text-sm text-mut">Familiarity</span>
          <div role="group" aria-label="Familiarity" className="grid grid-cols-2 gap-2">
            {FAMILIARITY.map((f) => (
              <button key={f} type="button" aria-pressed={f === level} className="btn flex items-center gap-2" onClick={() => prefer({ familiarity: f })}>
                <FamiliarityDot level={f} />
                {FAMILIARITY_TEXT[f]}
              </button>
            ))}
          </div>
          <dl className="grid grid-cols-2 gap-2 text-sm text-mut">
            {(['recognitionMs', 'executionMs'] as const).map((part) => (
              <div key={part} className="pl-4">
                <dt>{part === 'recognitionMs' ? 'Avg recognition' : 'Avg execution'}</dt>
                <dd className="text-base font-medium text-ink tabular-nums">{formatMs(avg[part], decimals)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <section className="grid gap-2">
        <h3 className="text-lg font-semibold">Algorithms</h3>
        {mirroredFirst && <p className="text-sm text-mut">Mirrored algorithms come first because they suit your main hand. Your main algorithm stays as you set it.</p>}
        {filters.length > 2 && (
          <Choice label="Filter algorithms" hideLabel options={filters.map((value) => ({ value, text: value }))} isOn={(f) => f === active} onPick={setFilter} />
        )}
        <ul className="grid gap-2">
          {shown.map((a) => (
            <li key={a} className={`grid gap-2 rounded-xl border-2 px-3 py-2.5 ${a === main ? 'border-ink' : 'border-line'}`}>
              <div>
                <p className="font-medium [word-spacing:0.2em]">{algorithmFrom(c, a, angle)}</p>
                <p className="text-sm text-mut">
                  {moveCount(a)} moves, {layersOf(a)}
                  {custom.includes(a) ? ', yours' : mirrored.includes(a) && `, mirrored from ${partner === c ? 'this case' : partner.name}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={a === main} className="btn" onClick={() => prefer({ main: a })}>
                  {a === main ? 'Main' : 'Set as main'}
                </button>
                <button
                  type="button"
                  aria-pressed={saved.includes(a)}
                  className="btn"
                  onClick={() => prefer({ saved: saved.includes(a) ? saved.filter((x) => x !== a) : [...saved, a] })}
                >
                  {saved.includes(a) ? 'Saved' : 'Save'}
                </button>
                {custom.includes(a) && (
                  <>
                    <button type="button" className="btn" onClick={() => mirror(a)}>
                      Mirror
                    </button>
                    <button type="button" className="btn text-bad" onClick={() => remove(a)}>
                      Remove
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <form
        className="grid gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label htmlFor="own" className="font-medium">
          Add your own algorithm
        </label>
        <div className="flex gap-2">
          <input
            id="own"
            className="field min-w-0"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setMessage(null);
            }}
            placeholder="R U R' U R U2 R'"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-describedby="own-help"
          />
          <button type="submit" className="btn flex-none" disabled={!input.trim()}>
            Check and add
          </button>
        </div>
        <p id="own-help" role="status" className={`text-sm ${message?.bad ? 'text-bad' : 'text-mut'}`}>
          {message?.text ?? 'Checks that it solves this case. The first top turn is added for you.'}
          {message?.undo && (
            <button
              type="button"
              className="ml-2 min-h-8 font-medium text-rec underline underline-offset-4"
              onClick={() => {
                message.undo!();
                setMessage(null);
              }}
            >
              Undo
            </button>
          )}
        </p>
      </form>

      <label className="grid gap-1.5">
        <span className="font-medium">Recognition notes</span>
        <textarea
          className="field min-h-20 py-2"
          value={pref.notes ?? ''}
          onChange={(e) => prefer({ notes: e.target.value })}
          placeholder="Which stickers do you look at?"
        />
      </label>

      <button type="button" className="btn-main" onClick={onDrill}>
        Drill this case
      </button>
    </Dialog>
  );
}
