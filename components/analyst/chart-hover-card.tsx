'use client';

// The one hover card for hand-drawn charts (design system, Dec 10). House rule from owner QA: a hover card never
// covers the bar, line or point it describes. It sits BESIDE the hovered column: to its right when there's room,
// else to its left, level with what's hovered (clamped inside the chart). The hovered column gets a soft band
// (ChartColumnBand) so the eye knows which month the card is about. Used by every SVG chart with hover; enforced by
// test/design-system-guard.test.ts. Recharts charts use components/ui/chart.tsx instead.

import type {ReactNode} from 'react';

/** Which side of a column the card goes on, given the column's edges and the chart width (any one unit). */
export function besideSide(colL: number, colR: number, width: number, cardW: number, gap = 8): 'right' | 'left' {
  if (colR + gap + cardW <= width) return 'right';
  if (colL - gap - cardW >= 0) return 'left';
  return (colL + colR) / 2 < width / 2 ? 'right' : 'left';
}

/** A card beside the hovered column of an SVG drawn in a viewBox of `w` × `h` (the card is placed in % of the box).
 *  Put it in a `relative` wrapper around the <svg>. `y` is what's hovered (the bar top, the point), in viewBox units. */
export function ChartHoverCard({
  colL,
  colR,
  y,
  w,
  h,
  title,
  lines,
  children,
  cardW = 180,
}: {
  colL: number;
  colR: number;
  y: number;
  w: number;
  h: number;
  title?: ReactNode;
  lines?: ReactNode[];
  children?: ReactNode;
  /** Rough card width in viewBox units, to pick the side. */
  cardW?: number;
}) {
  const side = besideSide(colL, colR, w, cardW);
  const top = `${Math.min(Math.max((y / h) * 100, 12), 82)}%`;
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-20 -translate-y-1/2 rounded-lg bg-neutral-900 px-3 py-2 text-left shadow-lg duration-150 animate-in fade-in-0 motion-reduce:animate-none dark:bg-neutral-800"
      style={side === 'right' ? {left: `calc(${(colR / w) * 100}% + 6px)`, top} : {right: `calc(${100 - (colL / w) * 100}% + 6px)`, top}}
    >
      {title != null && <div className="text-[11px] font-semibold whitespace-nowrap text-neutral-50">{title}</div>}
      {lines?.map((l, k) => (
        <div key={k} className="text-[11px] whitespace-nowrap text-neutral-300">
          {l}
        </div>
      ))}
      {children}
    </div>
  );
}

/** The soft band behind the hovered column, drawn inside the <svg> before the bars. */
export function ChartColumnBand({x, width, top, bottom}: {x: number; width: number; top: number; bottom: number}) {
  return <rect x={x} y={top} width={width} height={bottom - top} rx={6} className="fill-foreground" fillOpacity={0.05} />;
}
