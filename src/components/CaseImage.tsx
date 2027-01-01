import { memo } from 'react';
import type { Angle, ZbllCase } from '../core/cube/cases';

const COLORS: Record<string, string> = { U: '#ffd21f', R: '#ff7a1a', F: '#12a150', L: '#d92632', B: '#1f5fd6' };
const CORNER_FACES = ['URF', 'UFL', 'ULB', 'UBR'];
const EDGE_FACES = 'RFLB';
/** Sticker centres on a 7×7 grid: 1, 3, 5 are the top face, -1 and 7 the sides. */
type Point = [number, number];
const CORNERS: Point[][] = [
  [[5, 5], [7, 5], [5, 7]],
  [[1, 5], [1, 7], [-1, 5]],
  [[1, 1], [-1, 1], [1, -1]],
  [[5, 1], [5, -1], [7, 1]],
];
const EDGES: Point[][] = [
  [[5, 3], [7, 3]],
  [[3, 5], [3, 7]],
  [[1, 3], [-1, 3]],
  [[3, 1], [3, -1]],
];

const place = (v: number) => (v < 0 ? { at: 1, size: 7 } : v > 6 ? { at: 92, size: 7 } : { at: 12 + (v - 1) * 13, size: 24 });

interface Props {
  case: ZbllCase;
  angle: Angle;
  size: number;
  /** Shows only which stickers are yellow. */
  pattern?: boolean;
}

/** Top view of the last layer with its side stickers. */
export const CaseImage = memo(function CaseImage({ case: c, angle, size, pattern }: Props) {
  const stickers: [Point, string][] = [[[3, 3], 'U']];
  c.state.cp.slice(0, 4).forEach((cubie, at) => {
    for (let n = 0; n < 3; n++) stickers.push([CORNERS[at][(n + c.state.co[at]) % 3], CORNER_FACES[cubie][n]]);
  });
  c.state.ep.slice(0, 4).forEach((cubie, at) => stickers.push([EDGES[at][0], 'U'], [EDGES[at][1], EDGE_FACES[cubie]]));
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="flex-none">
      <rect width="100" height="100" rx="9" fill="#14161a" />
      <g transform={`rotate(${angle * 90} 50 50)`}>
        {stickers.map(([[x, y], face], i) => {
          const h = place(x);
          const v = place(y);
          return (
            <rect key={i} x={h.at} y={v.at} width={h.size} height={v.size} rx="1.500" fill={pattern && face !== 'U' ? '#7b818b' : COLORS[face]} />
          );
        })}
      </g>
    </svg>
  );
});
