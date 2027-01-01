import { useState } from 'react';
import { algorithmFrom, type Angle, type ZbllCase } from '../core/cube/cases';
import { mirrorCase, mirroredAlgorithms, mirrorText } from '../core/cube/mirror';
import { layersOf, moveCount } from '../core/cube/notation';
import { oppositeCase, scrambleWith } from '../core/cube/opposite';
import {
  addCustom,
  addOwn,
  algorithmsOf,
  averages,
  checkAlgorithm,
  isFamiliar,
  FAMILIAR_MIN,
  meanOf,
  mainAlgorithm,
  removeCustom,
  reversedMain,
  setMain,
  setPreference,
  type Library,
  type ProfileId,
} from '../core/library/library';
import { formatMs } from '../core/solves/solve';
import { CaseImage } from './CaseImage';
import { IconButton } from './Controls';
import { Dialog } from './Dialog';
import { FamiliarityDot, familiarityText } from './FamiliarityDot';
import { CloseIcon } from './icons';

interface Props {
  case: ZbllCase;
  angle: Angle;
  library: Library;
  profile: ProfileId;
  /** Show mirrored algorithms first. */
  mirroredFirst: boolean;
  /** Latest times that familiarity is judged by. */
  recent: number[];
  averages: ReturnType<typeof averages>;
  decimals: number;
  onChange: (update: (lib: Library) => Library) => void;
  onOpen: (c: ZbllCase) => void;
  onDrill: () => void;
  onClose: () => void;
}

export function CaseDialog({ case: c, angle, library, profile, mirroredFirst, recent, averages: avg, decimals, onChange, onOpen, onDrill, onClose }: Props) {
  /** Shows every algorithm although a main one was chosen. */
  const [changing, setChanging] = useState(false);
  const [input, setInput] = useState('');
  const [message, setMessage] = useState<{ text: string; bad?: boolean; undo?: () => void } | null>(null);

  const pref = library.profiles[profile].cases[c.id] ?? {};
  const { knownMs } = library.profiles[profile];
  const known = library.profiles[profile].selected.includes(c.id);
  const familiar = isFamiliar(recent, knownMs);
  const main = mainAlgorithm(library, profile, c);
  const custom = library.custom[c.id] ?? [];
  const mirrored = mirroredAlgorithms(c);
  const partner = mirrorCase(c);
  const opposite = oppositeCase(c);
  const listed = algorithmsOf(library, c);
  const reversed = reversedMain(library, profile, c);
  const sources = [reversed ? [reversed] : [], custom, c.trainer, ...(mirroredFirst ? [mirrored, c.generated] : [c.generated, mirrored])];
  const all = [...new Set([...sources.flat(), ...listed])];
  const chosen = all.includes(pref.main ?? reversed ?? '');
  const open = !chosen || changing;
  const shown = open ? all : [main];
  const prefer = (change: typeof pref) => {
    // Undo restores the library as it was, so it must not outlive a later change.
    setMessage(null);
    onChange((lib) => setPreference(lib, profile, c.id, change));
  };

  const add = () => {
    const result = checkAlgorithm(library, c, input);
    if (!result.ok) return setMessage({ text: result.reason, bad: true });
    onChange((lib) => addOwn(lib, profile, c, result.text));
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
          <div className="pl-4">
            <p className="text-sm text-mut">Familiarity</p>
            <p className="flex items-center gap-2 text-lg font-semibold">
              {known && <FamiliarityDot familiar={familiar} />}
              {known ? familiarityText(familiar) : 'Not ticked as known'}
            </p>
            <p className="text-sm text-mut">
              {recent.length === 0
                ? 'No valid solves yet.'
                : recent.length < FAMILIAR_MIN
                  ? `${recent.length} of ${FAMILIAR_MIN} solves needed.`
                  : `Latest ${recent.length} average ${formatMs(meanOf(recent), decimals)} s.`}{' '}
              {knownMs === undefined ? 'Enter a time under Familiar in the timer’s settings to judge it.' : `Familiar is under ${knownMs / 1000} s.`}
            </p>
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

      <section className="grid gap-1">
        <h3 className="text-lg font-semibold">Scramble</h3>
        <p className="font-medium [word-spacing:0.2em]">{scrambleWith(c, mainAlgorithm(library, profile, opposite), angle)}</p>
        <p className="text-sm text-mut">
          {opposite === c ? (
            'From a solved cube. This case is its own opposite, so its main algorithm also makes it.'
          ) : (
            <>
              From a solved cube. This is the algorithm for{' '}
              <button type="button" className="font-medium text-ink underline underline-offset-4" onClick={() => onOpen(opposite)}>
                {opposite.name}
              </button>
              , the opposite case.
            </>
          )}
        </p>
      </section>

      <section className="grid gap-2">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">{open ? 'Algorithms' : 'Main algorithm'}</h3>
          {chosen && (
            <button type="button" className="btn relative min-h-8 px-3 py-1 text-sm after:absolute after:-inset-1.5" aria-expanded={open} onClick={() => setChanging(!changing)}>
              {open ? 'Show only main' : 'Change main'}
            </button>
          )}
        </div>
        {open && mirroredFirst && <p className="text-sm text-mut">Mirrored algorithms come before the generated ones because they suit your main hand.</p>}
        <ul className="grid gap-2">
          {shown.map((a) => (
            <li key={a} className={`grid gap-2 rounded-xl border-2 px-3 py-2.5 ${a === main ? 'border-ink' : 'border-line'}`}>
              <div>
                <p className="font-medium [word-spacing:0.2em]">{algorithmFrom(c, a, angle)}</p>
                <p className="text-sm text-mut">
                  {moveCount(a)} moves, {layersOf(a)}
                  {custom.includes(a) ? ', yours' : c.trainer.includes(a) ? ', ZBLL Trainer' : mirrored.includes(a) && `, mirrored from ${partner === c ? 'this case' : partner.name}`}
                  {a === reversed && `, reversed from ${opposite.name}`}
                </p>
              </div>
              {open && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={a === main}
                    className="btn"
                    onClick={() => {
                      setMessage(null);
                      onChange((lib) => setMain(lib, profile, c, a));
                      setChanging(false);
                    }}
                  >
                    {a === main ? 'Main' : 'Set as main'}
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
              )}
            </li>
          ))}
        </ul>
        {open && (
          <p className="text-sm text-mut">
            ZBLL Trainer algorithms come from the project by Roman Strakhov.{' '}
            <a href="licenses/zbll-trainer.txt" target="_blank" rel="noreferrer" className="underline">
              Licence
            </a>
          </p>
        )}
      </section>

      {open && (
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
      )}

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
