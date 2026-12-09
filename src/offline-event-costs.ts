// BHR-15 (Syl, Dec 4 ask 5: "Makita natin yung net"): the Sales page's Offline NET after event costs. Pure, no I/O.
// Event costs are a monthly P&L line (plan_actuals: event_costs, the sum of booth / venue rent, Ditas & manpower, transport and samples), and the Sales
// page shows any dates. So for the dates shown: a whole month takes its Event costs, part of a month takes its share by days (Manila days, the days of
// the range inside that month ÷ the days in the month), a month with no Event costs yet is named (its days are not taken out, the note says so), and
// the days before the plan's first month have none to take out. Only Offline's Net changes; Gross, orders and AOV never do (src/period-rollup.ts revenueFor).
import {EVENT_COST_PARTS, PLAN_MONTHS, monthTag} from './plan-compute';

/** One plan_actuals row the Sales page reads: Event costs or one of its 4 lines, in pesos. `month` = 'YYYY-MM-01'. */
export interface EventCostRow {month: string; metric: string; amount: number}
/** One line of the Offline net breakdown; amount null = that month's Event costs is not in yet. */
export interface OfflineCostLine {label: string; amount: number | null; month: string}
/** What the dates shown take out of Offline net: the total, the lines the tooltip lists, and the note under the chart (null = nothing to say). */
export interface OfflineEventCosts {total: number; lines: OfflineCostLine[]; note: string | null}

const DAY = 86_400_000;
const dayMs = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const round2 = (v: number) => Math.round(v * 100) / 100;
const MON = 'JanFebMarAprMayJunJulAugSepOctNovDec';

/** Event costs taken out of Offline net for fromDay..toDay (Manila days, inclusive). Null = nothing to take out and nothing to say (no plan data read, or every day is before the plan). */
export function offlineEventCosts(rows: readonly EventCostRow[] | null, fromDay: string, toDay: string, planStart: string = PLAN_MONTHS[0]): OfflineEventCosts | null {
  if (!rows) return null;
  const start = fromDay < planStart ? planStart : fromDay;
  if (start > toDay) return null;
  const amount = (month: string, metric: string): number | null => rows.find((r) => r.month === month && r.metric === metric)?.amount ?? null;
  const months: string[] = [];
  for (let m = `${start.slice(0, 7)}-01`; m <= toDay; m = iso(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1))) months.push(m);
  const years = new Set(months.map((m) => m.slice(0, 4)));
  const name = (m: string) => (years.size > 1 ? monthTag(m) : MON.slice((+m.slice(5, 7) - 1) * 3, +m.slice(5, 7) * 3));
  const lines: OfflineCostLine[] = [];
  const missing: {month: string; a: string; b: string; span: string}[] = [];
  for (const m of months) {
    const last = iso(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0));
    const a = start > m ? start : m, b = toDay < last ? toDay : last;
    const covered = (dayMs(b) - dayMs(a)) / DAY + 1, dim = +last.slice(8, 10);
    const cost = amount(m, 'event_costs');
    if (cost === null) {
      lines.push({label: `Event costs, ${name(m)}`, amount: null, month: m});
      missing.push({month: m, a, b, span: `${name(m)} ${+a.slice(8, 10)}${a === b ? '' : `–${+b.slice(8, 10)}`}`});
      continue;
    }
    if (covered < dim) { lines.push({label: `Event costs, ${name(m)} (${covered} of ${dim} days)`, amount: round2((cost * covered) / dim), month: m}); continue; }
    const parts = EVENT_COST_PARTS.map((p) => ({label: p.label, amount: amount(m, p.id), month: m}));
    // One whole month that was split lists its 4 lines (the approved mockup); otherwise one line per month keeps the tooltip short.
    if (months.length === 1 && parts.every((p) => p.amount !== null)) lines.push(...parts);
    else lines.push({label: `Event costs, ${name(m)}`, amount: cost, month: m});
  }
  const total = round2(lines.reduce((t, l) => t + (l.amount ?? 0), 0));
  const join = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  // 3 or more months not in yet (a long span, All time): consecutive months read as one span, "Aug 1 – Nov 30 … (4 months)", "Fill Aug–Nov …".
  const runs: (typeof missing)[] = [];
  for (const x of missing) {
    const run = runs[runs.length - 1], prev = run?.[run.length - 1];
    if (prev && missing.length >= 3 && iso(Date.UTC(+prev.month.slice(0, 4), +prev.month.slice(5, 7), 1)) === x.month) run.push(x);
    else runs.push([x]);
  }
  const spanOf = (r: typeof missing) => (r.length === 1 ? r[0].span : `${name(r[0].month)} ${+r[0].a.slice(8, 10)} – ${name(r[r.length - 1].month)} ${+r[r.length - 1].b.slice(8, 10)}`);
  const fillOf = (r: typeof missing) => (r.length === 1 ? name(r[0].month) : `${name(r[0].month)}–${name(r[r.length - 1].month)}`);
  const count = missing.length >= 3 ? ` (${missing.length} months)` : '';
  const notes = [
    ...(missing.length ? [`${join(runs.map(spanOf))} event costs are not in yet${count}, so this net is high for those days. Fill ${join(runs.map(fillOf))} Event costs on the Health Report.`] : []),
    ...(fromDay < planStart ? [`Event costs start with the plan in ${monthTag(planStart)}: days before it are not taken out.`] : []),
  ];
  return {total, lines, note: notes.length ? notes.join(' ') : null};
}

/** A channel the Sales page shows; only Offline (with a POS net) carries event costs. */
type Costed = {channel: string; revenue: number | null; eventCosts?: OfflineEventCosts | null};
/**
 * The channels of one span (the page's dates, or one Over time bucket) with Offline's event costs for fromDay..toDay attached, so its Net
 * (revenueFor 'net') is POS net − event costs. Unchanged when Offline has no POS net or nothing was read (rows null).
 */
export function withOfflineEventCosts<C extends Costed>(channels: readonly C[], rows: readonly EventCostRow[] | null, fromDay: string, toDay: string): C[] {
  const off = channels.find((c) => c.channel === 'offline' && c.revenue !== null);
  const costs = off ? offlineEventCosts(rows, fromDay, toDay) : null;
  return costs ? channels.map((c) => (c === off ? {...c, eventCosts: costs} : c)) : [...channels];
}
