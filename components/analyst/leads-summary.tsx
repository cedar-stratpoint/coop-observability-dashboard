'use client';

import {useEffect, useState} from 'react';
import {pct, type LeadsSummary as Summary} from '@/src/leads-summary';
import type {Band} from '@/src/lead-status-filter';

/** One bar row: label · fill on the shared 0..total scale · "n · p%". A `band` makes it a filter button; without, a focusable image. */
function Row({label, tip, n, total, band, active, tipOpen, onBar, onTap}: {
  label: string;
  tip: string;
  n: number | null;
  total: number;
  band?: Band;
  active?: boolean;
  tipOpen?: boolean;
  onBar?: (b: Band) => void;
  onTap?: () => void;
}) {
  const text = n === null ? '—' : `${n.toLocaleString()} · ${pct(n, total)}`;
  const width = n === null || total === 0 ? 0 : (n / total) * 100;
  const inner = (
    <>
      <span className="truncate text-[12.5px] text-foreground">{label}</span>
      <span className="leads-hrow-track"><span className="leads-hrow-fill" style={{width: `${width}%`}} /></span>
      <span className="whitespace-nowrap text-right text-[12.5px] tabular-nums text-foreground">{text}</span>
    </>
  );
  const cls = tipOpen ? 'leads-hrow is-tip' : 'leads-hrow';
  if (band) {
    return (
      <button type="button" className={cls} data-tip={tip} aria-label={`${tip}. Filter the table`} aria-pressed={!!active} onClick={() => onBar?.(band)}>
        {inner}
      </button>
    );
  }
  return (
    <div className={cls} role="img" tabIndex={0} data-tip={tip} aria-label={tip} onClick={onTap}>
      {inner}
    </div>
  );
}

/**
 * RET-30: the Event leads summary band, no card (approved mock v8). The Outreach rows filter the table (`active` = the lit bar,
 * null = none: nothing reads as selected when nothing is filtered); "Can reach by" rows are read-only.
 */
export function LeadsSummary({summary, active, onBar}: {summary: Summary; active: Band | null; onBar: (b: Band) => void}) {
  const {total} = summary;
  const [tipRow, setTipRow] = useState<string | null>(null);
  // A tap on a read-only row opens its tip; a tap elsewhere closes it.
  useEffect(() => {
    if (!tipRow) return;
    const away = (e: Event) => {
      if (!(e.target as Element).closest?.('.leads-hrow')) setTipRow(null);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [tipRow]);

  const tip = (name: string, n: number | null) => (n === null ? `${name}: not available` : `${name}: ${n} of ${total} leads (${pct(n, total)})`);
  const num = (n: number | null) => (n === null ? '—' : n.toLocaleString());
  const reach = (key: string, label: string, n: number) => (
    <Row key={key} label={label} tip={tip(label, n)} n={n} total={total} tipOpen={tipRow === key} onTap={() => setTipRow(tipRow === key ? null : key)} />
  );
  const outreach: {band: Band; label: string; name: string; n: number | null}[] = [
    {band: 'collected', label: 'Collected', name: 'Collected', n: total},
    {band: 'contacted', label: 'Contacted', name: 'Contacted', n: summary.contacted},
    {band: 'replied', label: 'Replied', name: 'Replied (ever)', n: summary.replied},
    {band: 'customer', label: 'Customer', name: 'Customer', n: summary.customer},
  ];

  return (
    <div role="group" aria-label="Summary" className="flex flex-col">
      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-3">
        <div>
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="font-serif text-[40px] font-normal leading-none tabular-nums text-foreground">{num(summary.toContact)}</span>
            <span className="text-sm text-muted-foreground">of {total.toLocaleString()} still to contact</span>
          </div>
          <p className="mt-2 text-[13px] text-muted-foreground">
            <b className="font-semibold tabular-nums text-foreground">{num(summary.contacted)}</b> contacted
            <span aria-hidden="true" className="text-muted-foreground/60"> · </span>
            <b className="font-semibold tabular-nums text-foreground">{num(summary.replied)}</b> replied
            <span aria-hidden="true" className="text-muted-foreground/60"> · </span>
            <b className="font-semibold tabular-nums text-foreground">{num(summary.customer)}</b> bought
          </p>
        </div>
        <div>
          <h3 className="mb-[3px] text-[13px] font-semibold text-foreground">Outreach</h3>
          {outreach.map((o) => (
            <Row key={o.band} band={o.band} label={o.label} tip={tip(o.name, o.n)} n={o.n} total={total} active={active === o.band} onBar={onBar} />
          ))}
        </div>
        <div>
          <h3 className="mb-[3px] text-[13px] font-semibold text-foreground">Can reach by</h3>
          {reach('instagram', 'Instagram', summary.instagram)}
          {reach('email', 'Email', summary.email)}
          {reach('mobile', 'Mobile', summary.mobile)}
        </div>
      </div>
      {summary.prizes.length > 0 && (
        <p className="mt-3 text-xs leading-normal text-muted-foreground">
          Prizes given: {summary.prizes.map((p) => `${p.prize} ${p.count}`).join(', ')}
        </p>
      )}
    </div>
  );
}
