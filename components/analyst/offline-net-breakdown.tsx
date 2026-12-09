'use client';

// BHR-15: Sales → Compare channels → Net → Offline is POS net − event costs for the dates shown (src/offline-event-costs.ts). The ⓘ beside the
// Offline value lists what was taken out (the approved mockup's breakdown); the note under the chart names the months whose event costs are not in yet.
import {InfoPop} from './info-tip';
import type {OfflineEventCosts} from '../../src/offline-event-costs';

const peso = (n: number) => `${n < 0 ? '−' : ''}₱${Math.abs(n).toLocaleString('en-PH', {maximumFractionDigits: 0})}`;

/** The breakdown popover: POS net, each event cost taken out (or "not in yet"), Offline net. */
export function OfflineNetTip({posNet, costs}: {posNet: number; costs: OfflineEventCosts}) {
  return (
    <InfoPop label="Offline net after event costs: breakdown" className="ml-1">
      <p className="font-semibold text-foreground">Offline net after event costs</p>
      <table className="w-full tabular-nums" data-testid="offline-net-breakdown">
        <tbody>
          <tr><td className="py-0.5 pr-2">POS net (after discounts)</td><td className="whitespace-nowrap py-0.5 text-right">{peso(posNet)}</td></tr>
          {costs.lines.map((l) => (
            <tr key={`${l.month}|${l.label}`} className="text-muted-foreground">
              <td className="py-0.5 pr-2">− {l.label}</td>
              <td className="whitespace-nowrap py-0.5 text-right">{l.amount === null ? <i>not in yet</i> : peso(-l.amount)}</td>
            </tr>
          ))}
          <tr className="border-t border-border font-semibold text-foreground"><td className="pt-1 pr-2">Offline net</td><td className="whitespace-nowrap pt-1 text-right">{peso(posNet - costs.total)}</td></tr>
        </tbody>
      </table>
      <p className="text-muted-foreground">Event costs come from the Health Report (booth / venue rent, Ditas &amp; manpower, transport, samples). Part of a month takes its share by days. Gross is unchanged.</p>
      <p className="text-muted-foreground" data-testid="offline-net-totals">The totals at the top (revenue, AOV) use POS net.</p>
    </InfoPop>
  );
}

/** The note under the chart when some days have no event costs yet (or fall before the plan). Nothing when there is nothing to say. */
export function OfflineNetNote({costs}: {costs: OfflineEventCosts | null | undefined}) {
  if (!costs?.note) return null;
  return (
    <p data-testid="offline-net-note" className="mt-3 rounded-lg px-3 py-2 text-[11.5px] leading-snug" style={{background: 'var(--amber-bg)', color: 'var(--amber-fg)'}}>
      Offline net: {costs.note}
    </p>
  );
}
