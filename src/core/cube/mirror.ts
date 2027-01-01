import { CASES, caseSolvedBy, type ZbllCase } from './cases';
import { parseAlgorithm } from './notation';

const SIDES: Record<string, string> = { R: 'L', L: 'R', r: 'l', l: 'r' };
/** Turns around the left-right axis look the same in the mirror. Sides swap places, so they do flip. */
const SAME = 'Mx';

/** The same hand movements seen in a mirror, left and right swapped. Grouping is kept. */
export function mirrorText(text: string): string {
  return parseAlgorithm(text)!.text.replace(/([URFDLBurfdlbMESxyz])(w?)(2|')?/g, (_, letter: string, wide: string, suffix = '') => {
    const turned = suffix === '2' || SAME.includes(letter) ? suffix : suffix ? '' : "'";
    return (SIDES[letter] ?? letter) + wide + turned;
  });
}

const partners = new Map<ZbllCase, ZbllCase>();
/** The case that looks like `c` in a mirror. Some cases are their own mirror image. */
export function mirrorCase(c: ZbllCase): ZbllCase {
  let partner = partners.get(c);
  if (!partner) {
    partner = caseSolvedBy(parseAlgorithm(mirrorText(c.algorithms[0]))!.turns)!;
    partners.set(c, partner);
  }
  return partner;
}

const mirrored = new Map<ZbllCase, string[]>();
/** Algorithms for `c` made by mirroring those of its mirror case. Only ones that were simulated and solve `c`. */
export function mirroredAlgorithms(c: ZbllCase): string[] {
  let list = mirrored.get(c);
  if (!list) {
    list = mirrorCase(c)
      .algorithms.map(mirrorText)
      .filter((a) => !c.algorithms.includes(a) && caseSolvedBy(parseAlgorithm(a)!.turns) === c);
    mirrored.set(c, list);
  }
  return list;
}

/** Cases in the same group that differ only in three edges: the easiest to confuse with `c`. */
export function lookAlikes(c: ZbllCase): ZbllCase[] {
  const differences = (o: ZbllCase) => o.state.ep.filter((e, i) => e !== c.state.ep[i]).length;
  return CASES.filter((o) => o !== c && o.set === c.set && o.group === c.group && differences(o) <= 3);
}
