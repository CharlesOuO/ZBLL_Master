import { useEffect, useRef, useState } from 'react';
import { formatMs } from '../core/solves/solve';
import { ticks, type Period, type TrendPoint } from '../core/stats/stats';

const HEIGHT = 210;
const PAD = { top: 12, right: 52, bottom: 28, left: 34 };
const SERIES = [
  { part: 'recognition', name: 'Recognition', stroke: 'var(--rec)' },
  { part: 'execution', name: 'Execution', stroke: 'var(--exe)' },
] as const;

const label = (start: number, period: Period, long?: boolean) => {
  const d = new Date(start);
  if (period === 'monthly') return d.toLocaleDateString('en', long ? { month: 'long', year: 'numeric' } : { month: 'short' });
  const day = d.toLocaleDateString('en', { month: 'short', day: 'numeric' });
  return long && period === 'weekly' ? `Week of ${day}` : day;
};

interface Props {
  points: TrendPoint[];
  period: Period;
  decimals: number;
}

/** Medians over time. Days without solves have no dot, and the line goes past them. */
export function TrendChart({ points, period, decimals }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width)));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const filled = points.flatMap((p, i) => (p.count ? [i] : []));
  const axis = ticks(Math.max(...points.flatMap((p) => [p.recognition ?? 0, p.execution ?? 0])));
  const top = axis.at(-1)! * 1000;
  const inner = width - PAD.left - PAD.right;
  const x = (i: number) => PAD.left + (inner * (i + 0.5)) / points.length;
  const y = (ms: number) => PAD.top + (HEIGHT - PAD.top - PAD.bottom) * (1 - ms / top);
  // Count back from the newest so that the latest period always has its label.
  const every = Math.ceil(52 / (inner / points.length));

  const last = filled.at(-1);
  const ends = last === undefined ? [] : SERIES.map((s) => points[last][s.part]!);
  const showEnds = ends.length === 2 && Math.abs(y(ends[0]) - y(ends[1])) >= 16;

  const nearest = (clientX: number) => {
    const at = clientX - box.current!.getBoundingClientRect().left;
    setActive(filled.length ? filled.reduce((a, b) => (Math.abs(x(b) - at) < Math.abs(x(a) - at) ? b : a)) : null);
  };
  const shown = active !== null && points[active]?.count ? points[active] : null;

  return (
    <div className="grid gap-2">
      <div ref={box} className="relative" onPointerMove={(e) => nearest(e.clientX)} onPointerDown={(e) => nearest(e.clientX)} onPointerLeave={() => setActive(null)}>
        <svg width={width} height={HEIGHT} role="img" aria-label="Median recognition and execution over time, in seconds. The table below has the values." className="block max-w-full">
          {axis.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t * 1000)} y2={y(t * 1000)} stroke="var(--line)" />
              <text x={PAD.left - 8} y={y(t * 1000) + 4} textAnchor="end" fontSize="13" fill="var(--mut)">
                {t}
              </text>
            </g>
          ))}
          {points.map((p, i) =>
            (points.length - 1 - i) % every ? null : (
              <text key={p.start} x={x(i)} y={HEIGHT - 8} textAnchor="middle" fontSize="13" fill="var(--mut)">
                {label(p.start, period)}
              </text>
            ),
          )}
          {shown && <line x1={x(active!)} x2={x(active!)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="var(--mut)" />}
          {SERIES.map((s) => (
            <g key={s.part}>
              <polyline points={filled.map((i) => `${x(i)},${y(points[i][s.part]!)}`).join(' ')} fill="none" stroke={s.stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {filled.map((i) => (
                <circle key={i} cx={x(i)} cy={y(points[i][s.part]!)} r={i === active ? 6 : 4} fill={s.stroke} stroke="var(--bg)" strokeWidth="2" />
              ))}
              {showEnds && (
                <text x={x(last!) + 10} y={y(points[last!][s.part]!) + 5} fontSize="14" fontWeight="500" fill="var(--ink)">
                  {formatMs(points[last!][s.part], decimals)}
                </text>
              )}
            </g>
          ))}
        </svg>
        {shown && (
          <div
            className="pointer-events-none absolute top-0 z-10 rounded-lg border border-line bg-bg px-3 py-2 text-sm whitespace-nowrap shadow-md"
            style={x(active!) < width / 2 ? { left: x(active!) + 12 } : { right: width - x(active!) + 12 }}
          >
            <p className="font-medium">{label(shown.start, period, true)}</p>
            {SERIES.map((s) => (
              <p key={s.part} className="flex items-center gap-1.5 tabular-nums">
                <i className="size-2.5 rounded-full" style={{ background: s.stroke }} />
                {s.name} {formatMs(shown[s.part], decimals)}
              </p>
            ))}
            <p className="text-mut">{shown.count === 1 ? '1 solve' : `${shown.count} solves`}</p>
          </div>
        )}
      </div>
      <details className="text-sm">
        <summary className="min-h-8 w-fit font-medium text-mut">Show as table</summary>
        <table className="mt-1 w-full max-w-[520px] tabular-nums">
          <thead>
            <tr className="text-left text-mut">
              <th className="py-1 font-normal">Period</th>
              <th className="text-right font-normal">Recognition</th>
              <th className="text-right font-normal">Execution</th>
              <th className="text-right font-normal">Solves</th>
            </tr>
          </thead>
          <tbody>
            {[...filled].reverse().map((i) => (
              <tr key={i} className="border-t border-line">
                <th className="py-1 text-left font-normal">{label(points[i].start, period, true)}</th>
                <td className="text-right">{formatMs(points[i].recognition, decimals)}</td>
                <td className="text-right">{formatMs(points[i].execution, decimals)}</td>
                <td className="text-right">{points[i].count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
