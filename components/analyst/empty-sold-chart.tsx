'use client';

// "Sold and on the shelf" before there's enough history (owner, Dec 10: QA went looking for the forecast graph and
// found only a dashed note). The card keeps the chart's own frame so it still reads as the graph, just empty:
// gridlines, the months, faint dashed bars where sales will land, the forecast divider, and one short note in the
// middle saying why it's empty and when it fills in. Static: an empty state isn't a moment that happens while you watch.

import {Info} from 'lucide-react';

const H = 260; // the real chart's height
const T = 28;
const B = 44;
const GHOST = [0.38, 0.62, 0.3, 0.5, 0.42, 0.56]; // placeholder bar heights, a fraction of the plot

const monthLabel = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-US', {month: 'short', timeZone: 'UTC'}).toUpperCase();

/** Six months around today when the product has no months at all. */
function fallbackMonths(): Array<{key: string; isForecast: boolean; isCurrent: boolean}> {
  const now = new Date();
  return Array.from({length: 6}, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2 + i, 1));
    return {key: d.toISOString().slice(0, 7), isForecast: i > 2, isCurrent: i === 2};
  });
}

export function EmptySoldChart({months, title, body}: {months: Array<{key: string; isForecast?: boolean; isCurrent?: boolean}>; title: string; body: React.ReactNode}) {
  const cols = months.length ? months.map((m) => ({key: m.key, isForecast: Boolean(m.isForecast), isCurrent: Boolean(m.isCurrent)})) : fallbackMonths();
  const n = cols.length;
  const firstForecast = cols.findIndex((c) => c.isForecast);
  const ph = H - T - B;
  // Percent-based x so the SVG stretches with the card without a resize observer.
  const xPct = (i: number) => ((i + 0.5) / n) * 100;
  const barW = Math.min(9, 60 / n); // percent of the width

  return (
    <div className="relative">
      <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" width="100%" height={H} aria-hidden className="block text-border">
        {[0, 1, 2, 3].map((i) => (
          <line key={i} x1={0} x2={100} y1={T + (ph / 3) * i} y2={T + (ph / 3) * i} stroke="currentColor" strokeWidth={1} vectorEffect="non-scaling-stroke" strokeDasharray={i === 3 ? undefined : '2 5'} opacity={i === 3 ? 1 : 0.7} />
        ))}
        {firstForecast > 0 && (
          <line x1={(firstForecast / n) * 100} x2={(firstForecast / n) * 100} y1={T - 12} y2={T + ph} stroke="currentColor" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        )}
        {cols.map((c, i) => {
          const h = ph * GHOST[i % GHOST.length] * (c.isForecast ? 0.75 : 1);
          return (
            <rect
              key={c.key}
              x={xPct(i) - barW / 2}
              y={T + ph - h}
              width={barW}
              height={h}
              rx={1.2}
              className="fill-muted-foreground/[0.06] stroke-muted-foreground/35"
              strokeWidth={1.25}
              strokeDasharray="4 4"
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </svg>
      {/* Month labels and the forecast tag in HTML so the text isn't stretched with the SVG. */}
      {firstForecast > 0 && (
        <span className="absolute text-[11.5px] text-muted-foreground" style={{left: `calc(${(firstForecast / n) * 100}% + 7px)`, top: T - 20}}>
          forecast
        </span>
      )}
      <div className="absolute inset-x-0 flex" style={{top: T + ph + 12}}>
        {cols.map((c) => (
          <div key={c.key} className="flex flex-1 flex-col items-center gap-0.5">
            <span className={c.isCurrent ? 'rounded-md bg-muted px-1.5 text-xs font-semibold text-foreground' : 'text-xs text-muted-foreground'}>{monthLabel(c.key)}</span>
            {c.isCurrent && <span className="text-[11px] text-muted-foreground">last count</span>}
          </div>
        ))}
      </div>
      {/* The note, over the middle of the plot. */}
      <div className="pointer-events-none absolute inset-x-0 flex justify-center px-4" style={{top: T + 8, height: ph - 16}}>
        <div className="pointer-events-auto flex max-w-md items-start gap-3 self-center rounded-xl border bg-card/95 px-4 py-3 shadow-[var(--elev-1)] backdrop-blur-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium">{title}</p>
            <p className="text-sm text-pretty text-muted-foreground">{body}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
