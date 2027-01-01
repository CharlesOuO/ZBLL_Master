export interface Algorithm {
  /** Tidied for display: one space between moves, finger grouping kept. */
  text: string;
  /** The same thing as plain face turns of a cube that is never picked up. */
  turns: string[];
}

const MOVE = /^([URFDLB]w|[URFDLBurfdlbMESxyz])(2'?|')?/;

/** Wide and middle turns are outer turns plus turning the whole cube. */
const PARTS: Record<string, [outer: string[], rotation: string]> = {
  r: [['L'], 'x'],
  l: [['R'], "x'"],
  u: [['D'], 'y'],
  d: [['U'], "y'"],
  f: [['B'], 'z'],
  b: [['F'], "z'"],
  M: [["L'", 'R'], "x'"],
  E: [["D'", 'U'], "y'"],
  S: [["F'", 'B'], 'z'],
  x: [[], 'x'],
  y: [[], 'y'],
  z: [[], 'z'],
};
/** After the rotation, each place holds the face that was at the other place. */
const ROTATIONS: Record<string, Record<string, string>> = {
  x: { U: 'F', B: 'U', D: 'B', F: 'D' },
  y: { L: 'F', B: 'L', R: 'B', F: 'R' },
  z: { R: 'U', D: 'R', L: 'D', U: 'L' },
};

const times = (suffix = '') => (suffix.startsWith('2') ? 2 : suffix === "'" ? 3 : 1);
const SUFFIX = ['', '', '2', "'"];

/** Reads notation including wide, middle and whole-cube moves. Null if any of it is not understood. */
export function parseAlgorithm(input: string): Algorithm | null {
  let rest = input
    .replace(/[’‘`´′]/g, "'")
    .replace(/\[/g, '(')
    .replace(/\]/g, ')')
    // (R U R')2 means the group twice.
    .replace(/\(([^()]*)\)\s*([2-9])/g, (_, group: string, n: string) => `(${group})`.repeat(+n))
    .trim();
  let frame: Record<string, string> = { U: 'U', R: 'R', F: 'F', D: 'D', L: 'L', B: 'B' };
  let text = '';
  let open = false;
  const turns: string[] = [];

  while (rest) {
    if (rest[0] === '(' || rest[0] === ')') {
      if (open === (rest[0] === '(')) return null;
      open = !open;
      text += open ? (text ? ' (' : '(') : ')';
      rest = rest.slice(1).trimStart();
      continue;
    }
    const match = rest.match(MOVE);
    if (!match) return null;
    const [whole, letter, suffix] = match;
    rest = rest.slice(whole.length).trimStart();
    text += (text && !text.endsWith('(') ? ' ' : '') + letter + SUFFIX[times(suffix)];

    const [outer, rotation] = PARTS[letter.length === 2 ? letter[0].toLowerCase() : letter] ?? [[letter], ''];
    for (const o of outer) turns.push(frame[o[0]] + SUFFIX[(times(o.slice(1)) * times(suffix)) % 4]);
    if (!rotation) continue;
    for (let i = (times(rotation.slice(1)) * times(suffix)) % 4; i > 0; i--) {
      const before = frame;
      frame = { ...before };
      for (const [to, from] of Object.entries(ROTATIONS[rotation[0]])) frame[to] = before[from];
    }
  }
  if (open || !turns.length) return null;
  return { text: text.replaceAll('()', '').trim(), turns };
}

/** Drops top turns before the first real move of a tidied algorithm. The app works those out for each viewing angle. */
export function withoutSetup(text: string): string {
  return text.replace(/^(\(?U(?!w)[2']?\)? ?)+/, (setup) => (setup.split('(').length > setup.split(')').length ? '(' : ''));
}

const words = (text: string) => text.replace(/[()]/g, '').split(' ').filter(Boolean);
/** Moves the hands make. Turning the whole cube does not count. */
export const moveCount = (text: string) => words(text).filter((m) => !/^[xyz]/.test(m)).length;

const ORDER = 'R U D L F B r u d l f b M E S'.split(' ');
/** Which layers an algorithm uses, such as "RUD". */
export const layersOf = (text: string) => {
  const used = new Set(words(text).map((m) => (m[1] === 'w' ? m[0].toLowerCase() : m[0])));
  // Left-handed algorithms read LU, like their right-handed twins read RU.
  const order = used.has('R') ? ORDER : ['L', ...ORDER.filter((l) => l !== 'L')];
  return order.filter((l) => used.has(l)).join('');
};
