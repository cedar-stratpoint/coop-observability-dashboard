'use client';

// Goldline product page chart (Dec 9 redesign, Miller + Jakob + Proximity): one panel, one
// "pieces" axis. Bars for pieces sold (dashed = forecast), a line for pieces on the shelf
// (dotted = if nothing is ordered), and where it runs out marked on the line. The POS product
// page keeps its two-panel StockSalesChart.
//
// Drawn at the card's real width (measured), so it fits a 358px phone card with no sideways
// scroll. Hover, focus or tap a month: the column lights, the other bars fade, one tooltip
// glides from month to month, and the page lights the same month in "How many sold".

import {useEffect, useRef, useState} from 'react';
import {Tooltip} from '@base-ui/react/tooltip';
import {cn} from '@/lib/utils';
import type {ChartMonth} from '@/src/pos-product-detail';
import {niceAxis} from '@/src/goldline-product-verdict';

export type RunsOutMark = {iso: string | null; label: string; past: boolean} | null;

const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';
const pcs = (n: number) => `${n} ${n === 1 ? 'piece' : 'pieces'}`;
const monthName = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-US', {month: 'short', year: 'numeric', timeZone: 'UTC'});
const daysIn = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

export function GoldlineComboChart({
  data,
  vsLastYear,
  runsOut,
  active,
  onActive,
}: {
  data: ChartMonth[];
  vsLastYear: boolean;
  runsOut: RunsOutMark;
  active: string | null; // the month lit from outside (the table)
  onActive: (key: string | null) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  const [tipShown, setTipShown] = useState(false);
  // Dec 10 (owner): hovering the bar or a point on the shelf line shows just that one's value; anywhere else in the
  // month's column still shows both.
  const [part, setPart] = useState<'bar' | 'line' | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const compact = W > 0 && W < 560;
  const H = compact ? 210 : 300;
  const L = compact ? 26 : 38;
  const R = 8;
  const T = 24;
  const B = compact ? 30 : 52;
  const n = data.length;
  const pw = Math.max(1, W - L - R);
  const ph = H - T - B;
  const cw = pw / Math.max(1, n);
  const firstForecast = data.findIndex((d) => d.isForecast);
  const realEnd = firstForecast < 0 ? n : firstForecast;

  const soldOf = (d: ChartMonth) => (d.isForecast ? d.soldForecast : d.sold);
  const stockOf = (d: ChartMonth) => (d.isForecast ? (d.stockForecast ?? null) : d.stockEnd);
  const max = Math.max(
    1,
    ...data.flatMap((d) => [soldOf(d) ?? 0, stockOf(d) ?? 0, vsLastYear ? (d.soldLastYear ?? 0) : 0]),
  );
  const {top, step} = niceAxis(max);
  const ticks: number[] = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  const x = (i: number) => L + cw * i + cw / 2;
  const y = (v: number) => T + ph - (v / top) * ph;
  const bw = Math.min(compact ? 22 : 52, cw * 0.42);

  // The shelf line: solid across counted months, dotted from the last count through the
  // forecast. Where it runs out sits on the dotted line, at its day in the month.
  const real = data.slice(0, realEnd).map((d, i) => [i, d.stockEnd] as const).filter(([, v]) => v != null) as [number, number][];
  const lastReal = real[real.length - 1] ?? null;
  let outX: number | null = null;
  if (runsOut) {
    if (runsOut.iso) {
      const i = data.findIndex((d) => d.key === runsOut.iso!.slice(0, 7));
      if (i >= 0) outX = L + cw * i + (cw * (Number(runsOut.iso.slice(8, 10)) - 0.5)) / daysIn(data[i].key);
    } else {
      const i = data.findIndex((d) => d.runsOut);
      if (i >= 0) outX = x(i);
    }
  }
  if (outX != null && lastReal && outX <= x(lastReal[0])) outX = null;
  const fc: [number, number][] = [];
  if (lastReal) fc.push([x(lastReal[0]), y(lastReal[1])]);
  if (outX != null) fc.push([outX, y(0)]);
  data.forEach((d, i) => {
    if (!d.isForecast || d.stockForecast == null) return;
    const px = x(i);
    if (outX != null && px <= outX) return;
    fc.push([px, y(outX != null ? 0 : d.stockForecast)]);
  });
  const line = (p: [number, number][]) => p.map(([a, b]) => `${a},${b}`).join(' ');

  const lit = active;
  const litIndex = lit ? data.findIndex((d) => d.key === lit) : -1;
  const show = (key: string) => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    onActive(key);
  };
  const hide = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    // A short grace, so crossing the gap between two bars doesn't flicker.
    hideTimer.current = setTimeout(() => onActive(null), 90);
  };
  useEffect(() => {
    if (litIndex >= 0) setTipShown(true);
    else setTipShown(false);
  }, [litIndex]);
  useEffect(() => () => void (hideTimer.current && clearTimeout(hideTimer.current)), []);

  const m = litIndex >= 0 ? data[litIndex] : null;
  const allRows: Array<[string, string, 'bar' | 'line']> = [];
  let tipSrc: string | null = null;
  if (m) {
    const sold = soldOf(m);
    allRows.push(
      m.isForecast
        ? ['Forecast', sold == null ? 'none' : `about ${sold}`, 'bar']
        : ['Sold', sold == null ? (m.pending ? 'not in yet' : 'no count') : pcs(sold), 'bar'],
    );
    const st = stockOf(m);
    allRows.push([m.isForecast ? 'On the shelf, no order' : 'On the shelf', st == null ? '—' : pcs(st), 'line']);
    if (vsLastYear && m.soldLastYear != null) allRows.push(['Same month last year', pcs(m.soldLastYear), 'bar']);
    if (m.delivery) allRows.push([`Delivered ${m.delivery.dateLabel}`, `+${m.delivery.qty}`, 'line']);
    tipSrc = m.isForecast
      ? m.lastYearKey
        ? `Restock's forecast: what ${monthName(m.lastYearKey)} sold, a year back`
        : 'Recent pace, shaped by last year once there is a year of history'
      : m.pending
        ? "Watsons sends each month's sales after the month ends"
        : m.soldSource === 'sales'
        ? 'Sold is from the Watsons sales file'
        : m.soldSource === 'counts'
          ? 'Sold is worked out from the inventory counts'
          : m.soldSource === 'mixed'
            ? 'Sold is Watsons where it has a row, else the counts'
            : null;
  }
  const tipRows: [string, string][] = allRows.filter((r) => part == null || r[2] === part).map(([a, b]) => [a, b]);
  if (part === 'line') tipSrc = null; // the source note is about Sold
  const tipW = 236;
  // Dec 10 (owner: "hovering blocks the actual line or bar"): the card sits beside the hovered month, not over it:
  // to its right when there's room, else to its left, top-aligned with the plot. Only when neither side fits (a
  // narrow phone) does it fall back to above the month's highest mark.
  const gap = 10;
  const colL = m ? L + cw * litIndex + 4 : 0;
  const colR = m ? L + cw * (litIndex + 1) - 4 : 0;
  const fitsRight = colR + gap + tipW <= W;
  const fitsLeft = colL - gap - tipW >= 0;
  const side: 'right' | 'left' | 'above' = fitsRight ? 'right' : fitsLeft ? 'left' : 'above';
  const anchorY = m ? y(Math.max(soldOf(m) ?? 0, stockOf(m) ?? 0, vsLastYear ? (m.soldLastYear ?? 0) : 0)) : 0;
  const tipX = !m ? 0 : side === 'right' ? colR + gap : side === 'left' ? colL - gap - tipW : Math.min(Math.max(x(litIndex) - tipW / 2, 0), Math.max(0, W - tipW));
  const tipY = side === 'above' ? Math.max(0, anchorY - 118) : Math.max(0, T - 4);

  return (
    <div ref={host} className="relative w-full" onPointerLeave={(e) => e.pointerType === 'mouse' && hide()}>
      {W > 0 && (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          className="block overflow-visible"
          role="group"
          aria-label="Pieces sold each month as bars and pieces on the shelf as a line, on one axis. Tab through the months for each one's figures."
        >
          {/* Gridlines and the pieces axis */}
          {ticks.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="currentColor" className={v ? 'text-border/70' : 'text-border'} strokeWidth={1} />
              <text x={L - 9} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground" fontSize={compact ? 10 : 11.5} style={{fontVariantNumeric: 'tabular-nums'}}>
                {v}
              </text>
            </g>
          ))}

          {/* Forecast divider */}
          {firstForecast > 0 && (
            <g className="text-border">
              <line x1={L + cw * firstForecast} x2={L + cw * firstForecast} y1={T - 10} y2={T + ph} stroke="currentColor" strokeDasharray="3 4" />
              <text x={L + cw * firstForecast + 7} y={T - 8} className="fill-muted-foreground" fontSize={compact ? 10 : 11.5}>
                {data[firstForecast]?.lastYearKey ? "Restock's months" : 'forecast'}
              </text>
            </g>
          )}

          {/* Months whose Watsons file isn't in yet (Dec 14): an empty slot, named once over the band */}
          {(() => {
            const first = data.findIndex((d) => d.pending);
            if (first < 0) return null;
            // The label must not run into the forecast label beside it: shorter on a phone, gone if still tight.
            const room = (firstForecast > first ? cw * (firstForecast - first) : W - L - cw * first) - 12;
            const text = room >= (compact ? 80 : 96) ? 'sales not in yet' : room >= (compact ? 44 : 52) ? 'not in yet' : null;
            return (
              <g className="pointer-events-none text-muted-foreground">
                {text && (
                  <text x={L + cw * first + 7} y={T - 8} className="fill-muted-foreground" fontSize={compact ? 10 : 11.5}>
                    {text}
                  </text>
                )}
                {data.map((d, i) =>
                  d.pending ? (
                    <rect
                      key={`pd-${d.key}`}
                      x={x(i) - bw / 2}
                      y={T + ph - Math.min(ph * 0.35, 56)}
                      width={bw}
                      height={Math.min(ph * 0.35, 56)}
                      rx={compact ? 4 : 6}
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity={0.45}
                      strokeWidth={1.25}
                      strokeDasharray="2 4"
                    />
                  ) : null,
                )}
              </g>
            );
          })()}

          {/* One column per month: highlight, last year, the bar, its value */}
          {data.map((d, i) => {
            const v = soldOf(d);
            const on = i === litIndex;
            const dim = litIndex >= 0 && !on;
            const label = `${monthName(d.key)}${d.isCurrent ? ', last count' : ''}: ${
              v == null ? (d.pending ? 'sales not in yet' : 'no sales figure') : d.isForecast ? `about ${v} forecast` : `${v} sold`
            }${stockOf(d) != null ? `, ${stockOf(d)} on the shelf` : ''}`;
            return (
              <g
                key={d.key}
                tabIndex={0}
                role="img"
                aria-label={label}
                className="cursor-pointer outline-none [&:focus-visible_.gl-hl]:stroke-foreground [&:focus-visible_.gl-hl]:opacity-100"
                onPointerEnter={(e) => e.pointerType === 'mouse' && show(d.key)}
                onPointerLeave={(e) => e.pointerType === 'mouse' && hide()}
                onClick={(e) => {
                  // A tap opens the month (tapping elsewhere closes it); a mouse already opened it on hover.
                  if ((e.nativeEvent as PointerEvent).pointerType !== 'mouse') show(d.key);
                }}
                onFocus={() => show(d.key)}
                onBlur={hide}
              >
                <rect
                  className="gl-hl fill-muted"
                  x={L + cw * i + 4}
                  y={T - 4}
                  width={Math.max(0, cw - 8)}
                  height={ph + 8}
                  rx={10}
                  strokeWidth={1.5}
                  style={{opacity: on ? 1 : 0, transition: `opacity 150ms ${EASE}`}}
                />
                {vsLastYear && d.soldLastYear != null && (
                  <rect
                    x={x(i) - bw / 2 - bw * 0.18}
                    y={y(d.soldLastYear)}
                    width={bw * 1.36}
                    height={Math.max(0, T + ph - y(d.soldLastYear))}
                    rx={5}
                    className="fill-muted-foreground"
                    fillOpacity={0.28}
                    style={{opacity: dim ? 0.35 : 1, transition: `opacity 150ms ${EASE}`}}
                  />
                )}
                {/* The whole column is the target (both values); the bar on top of it shows just Sold */}
                <rect x={L + cw * i} y={T} width={cw} height={ph} fill="transparent" />
                {v != null && (
                  <g
                    style={{opacity: dim ? 0.35 : 1, transition: `opacity 150ms ${EASE}`}}
                    className="text-emerald-600 dark:text-emerald-400"
                    onPointerEnter={(e) => e.pointerType === 'mouse' && setPart('bar')}
                    onPointerLeave={(e) => e.pointerType === 'mouse' && setPart(null)}
                  >
                    <rect
                      x={x(i) - bw / 2}
                      y={y(v)}
                      width={bw}
                      height={Math.max(0, T + ph - y(v))}
                      rx={compact ? 4 : 6}
                      fill="currentColor"
                      fillOpacity={d.isForecast ? 0.12 : 0.9}
                      stroke={d.isForecast ? 'currentColor' : 'none'}
                      strokeWidth={1.5}
                      strokeDasharray={d.isForecast ? '5 4' : undefined}
                    />
                    {on && part === 'bar' && (
                      <rect x={x(i) - bw / 2 - 3} y={y(v) - 3} width={bw + 6} height={Math.max(0, T + ph - y(v)) + 3} rx={(compact ? 4 : 6) + 2} fill="none" stroke="currentColor" strokeWidth={1.5} className="pointer-events-none" />
                    )}
                  </g>
                )}
              </g>
            );
          })}

          {/* On the shelf: solid where counted, dotted if nothing is ordered */}
          <g className="pointer-events-none text-blue-600 dark:text-blue-400">
            {real.length > 1 && <polyline points={line(real.map(([i, v]) => [x(i), y(v)]))} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />}
            {fc.length > 1 && <polyline points={line(fc)} fill="none" stroke="currentColor" strokeWidth={2.5} strokeDasharray="0.5 6" strokeLinecap="round" />}
            {real.map(([i, v]) => (
              <circle key={i} cx={x(i)} cy={y(v)} r={4} fill="currentColor" />
            ))}
            {data.map((d, i) =>
              d.delivery && d.stockEnd != null ? (
                <g key={`dl-${d.key}`}>
                  <path d={`M ${x(i)} ${y(d.stockEnd) - 17} l 5.5 9 l -11 0 Z`} fill="currentColor" />
                  {!compact && (
                    <text x={x(i) + 9} y={y(d.stockEnd) - 9} fontSize={10.5} fontWeight={600} fill="currentColor" style={{fontVariantNumeric: 'tabular-nums'}}>
                      +{d.delivery.qty}
                    </text>
                  )}
                </g>
              ) : null,
            )}
          </g>

          {/* Each month's point on the shelf line is its own hover target (Dec 10): just On the shelf */}
          {data.map((d, i) => {
            const st = stockOf(d);
            if (st == null) return null;
            const py = d.isForecast && outX != null && x(i) > outX ? y(0) : y(st);
            const on = i === litIndex && part === 'line';
            return (
              <g key={`pt-${d.key}`} className="text-blue-600 dark:text-blue-400">
                {on && <circle cx={x(i)} cy={py} r={8} fill="none" stroke="currentColor" strokeWidth={2} className="pointer-events-none" />}
                <circle
                  cx={x(i)}
                  cy={py}
                  r={compact ? 10 : 12}
                  fill="transparent"
                  className="cursor-pointer"
                  onPointerEnter={(e) => {
                    if (e.pointerType !== 'mouse') return;
                    show(d.key);
                    setPart('line');
                  }}
                  onPointerLeave={(e) => {
                    if (e.pointerType !== 'mouse') return;
                    setPart(null);
                    hide();
                  }}
                />
              </g>
            );
          })}

          {/* Bar values sit above the line, so a stock point never hides them */}
          {data.map((d, i) => {
            const v = soldOf(d);
            if (v == null) return null;
            const dim = litIndex >= 0 && i !== litIndex;
            return (
              <text
                key={`v-${d.key}`}
                x={x(i)}
                y={y(v) - 8}
                textAnchor="middle"
                fontSize={compact ? 10.5 : 12.5}
                fontWeight={d.isForecast ? 400 : 600}
                className={cn('pointer-events-none stroke-card', d.isForecast ? 'fill-muted-foreground' : 'fill-foreground')}
                strokeWidth={3}
                paintOrder="stroke"
                style={{fontVariantNumeric: 'tabular-nums', opacity: dim ? 0.35 : 1, transition: `opacity 150ms ${EASE}`}}
              >
                {d.isForecast ? `~${v}` : v}
              </text>
            );
          })}

          {/* Where it runs out, on the line */}
          {outX != null && runsOut && (
            <g className="pointer-events-none">
              <circle cx={outX} cy={y(0)} r={5} className="fill-[var(--status-crit)] stroke-card" strokeWidth={2} />
              {!compact && (
                <text x={outX + 10} y={y(0) - 10} fontSize={12} fontWeight={600} className="fill-[var(--status-crit)]">
                  {runsOut.past ? 'ran out' : 'runs out'} ~{runsOut.label}
                </text>
              )}
            </g>
          )}

          {/* Months; the last counted one is a dark pill */}
          {data.map((d, i) =>
            d.isCurrent ? (
              <g key={d.key} className="pointer-events-none">
                <rect x={x(i) - 24} y={H - B + 9} width={48} height={22} rx={7} className="fill-foreground" />
                <text x={x(i)} y={H - B + 24} textAnchor="middle" fontSize={compact ? 10 : 11.5} fontWeight={600} className="fill-background">
                  {d.label}
                </text>
                {!compact && (
                  <text x={x(i)} y={H - B + 45} textAnchor="middle" fontSize={10.5} className="fill-muted-foreground">
                    last count
                  </text>
                )}
              </g>
            ) : (
              <text
                key={d.key}
                x={x(i)}
                y={H - B + 24}
                textAnchor="middle"
                fontSize={compact ? 10 : 11.5}
                fontWeight={d.isForecast ? 400 : 500}
                className={cn('pointer-events-none', d.isForecast ? 'fill-muted-foreground' : 'fill-foreground')}
              >
                {d.label}
              </text>
            ),
          )}
        </svg>
      )}
      {W === 0 && <div style={{height: 300}} />}

      {/* One tooltip that glides from month to month (transform only), fading only on first show */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 z-20 rounded-xl bg-neutral-900 px-3.5 py-3 text-[12.5px] leading-normal text-neutral-100 shadow-[0_18px_40px_-16px_rgb(0_0_0/0.55)] transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] dark:bg-neutral-100 dark:text-neutral-900 motion-reduce:transition-opacity"
        style={{
          width: tipW,
          opacity: tipShown && m ? 1 : 0,
          transform: `translate(${tipX}px, ${tipY}px) scale(${tipShown && m ? 1 : 0.97})`,
          transformOrigin: side === 'right' ? 'left top' : side === 'left' ? 'right top' : 'bottom center',
        }}
      >
        {m && (
          <>
            <p className="mb-1 font-semibold">
              {monthName(m.key)}
              {m.isCurrent ? ' · last count' : m.isForecast ? ' · forecast' : ''}
            </p>
            {tipRows.map(([a, b]) => (
              <p key={a} className="flex justify-between gap-4 text-neutral-300 dark:text-neutral-600">
                <span className="min-w-0">{a}</span>
                <span className="shrink-0 whitespace-nowrap text-neutral-50 tabular-nums dark:text-neutral-900">{b}</span>
              </p>
            ))}
            {tipSrc && <p className="mt-1.5 border-t border-neutral-700 pt-1.5 text-neutral-400 dark:border-neutral-300 dark:text-neutral-600">{tipSrc}</p>}
          </>
        )}
      </div>
    </div>
  );
}

/** "This year | vs last year": a two-option toggle whose pill slides (320ms, interruptible). */
export function YearToggle({value, onChange, enabled}: {value: boolean; onChange: (v: boolean) => void; enabled: boolean}) {
  const refs = [useRef<HTMLButtonElement>(null), useRef<HTMLButtonElement>(null)];
  const [box, setBox] = useState<{x: number; w: number} | null>(null);
  const on = value && enabled ? 1 : 0;
  useEffect(() => {
    const place = () => {
      const b = refs[on].current;
      if (b) setBox({x: b.offsetLeft, w: b.offsetWidth});
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  const opt = (i: 0 | 1, label: string, hint: string) => {
    const off = i === 1 && !enabled;
    return (
      <Hint key={i} hint={hint}>
        <button
          ref={refs[i]}
          type="button"
          aria-pressed={on === i}
          aria-disabled={off || undefined}
          onClick={() => !off && onChange(i === 1)}
          className={cn(
            'relative z-10 rounded-full px-3.5 py-1 text-xs whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
            off ? 'cursor-not-allowed text-muted-foreground/60' : on === i ? 'text-foreground' : 'text-muted-foreground pointer-fine:hover:text-foreground',
          )}
        >
          {label}
        </button>
      </Hint>
    );
  };
  return (
    <Tooltip.Provider delay={350} closeDelay={60}>
    <div role="group" aria-label="Compare with last year" className="relative inline-flex shrink-0 rounded-full border border-border bg-muted/60 p-[3px]">
      {box && (
        <span
          aria-hidden
          className="absolute top-[3px] bottom-[3px] left-0 rounded-full bg-card shadow-[0_1px_3px_rgb(0_0_0/0.1)] transition-transform duration-[320ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
          style={{width: box.w, transform: `translateX(${box.x}px)`}}
        />
      )}
      {opt(0, 'This year', 'Sold this year, with the forecast')}
      {opt(1, 'vs last year', enabled ? 'Adds the same month last year behind each bar' : 'Needs a year of counts')}
    </div>
    </Tooltip.Provider>
  );
}

/** A styled hint on hover or focus (house rule: never a bare title). Put it inside a Tooltip.Provider. */
export function Hint({hint, children, side = 'top'}: {hint: React.ReactNode; children: React.ReactElement; side?: 'top' | 'bottom'}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side={side} sideOffset={8} className="z-50">
          <Tooltip.Popup className="max-w-[17rem] origin-[var(--transform-origin)] rounded-lg border border-border bg-popover px-3 py-2 text-xs leading-relaxed text-pretty text-popover-foreground shadow-[0_12px_32px_-12px_rgb(0_0_0/0.4)] transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[instant]:transition-none data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 motion-reduce:transition-none">
            {hint}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
