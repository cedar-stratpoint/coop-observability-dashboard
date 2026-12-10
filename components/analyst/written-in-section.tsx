'use client';

// Written on forms, not in our catalog (owner QA, Nov 30). A BA sometimes writes in a product the
// catalog doesn't have ("Liquid Eyebrow Duo", 93 pieces, for pull out). The commit keeps it here
// instead of dropping it; linking it to a product moves its count into Inventory for that store and
// period. When that product already has a count there, the page asks: add the two, or keep it.

import {useMemo, useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {Check, Link2, PackageMinus, PenLine, Undo2} from 'lucide-react';
import {LEAVE_MS, leaveRow, reducedMotion, rowWorking, useLeaving, workMinimum} from '@/components/analyst/leaving';
import {RowProgress} from '@/components/analyst/row-progress';
import {Button} from '@/components/ui/button';
import {SegmentedControl} from '@/components/analyst/segmented-control';
import {SearchableSelect, type SearchableOption} from '@/components/analyst/searchable-select';
import {ToastStack, useToasts} from '@/components/analyst/toast-stack';
import {linkWrittenInAction, setWrittenInStatusAction} from '@/app/stock/skus/written-in-actions';
import type {WrittenInListItem} from '@/src/goldline-written-in-data';
import type {Counts} from '@/src/goldline-written-in';
import {cn} from '@/lib/utils';

type View = 'open' | 'linked' | 'dismissed';

const peso = (n: number) => `₱${n.toLocaleString('en-US', {maximumFractionDigits: 2})}`;
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
const period = (a: string, b: string) => `${day(a)} to ${day(b)}, ${b.slice(0, 4)}`;
const pageOf = (filename: string | null) => {
  const m = filename?.match(/page (\d+) of (\d+)/i);
  return m ? `page ${m[1]} of ${m[2]}` : (filename ?? 'a page');
};
const countsLine = (c: Counts) =>
  [c.stockroom != null && `Stockroom ${c.stockroom}`, c.drawer != null && `Drawer ${c.drawer}`, c.selling_area != null && `Selling ${c.selling_area}`, c.delivery != null && `Delivery ${c.delivery}`, `Ending ${c.ending_on_hand ?? 'blank'}`]
    .filter(Boolean)
    .join(' · ');

export function WrittenInSection({company, entries: initial, products, canEdit}: {company: string; entries: WrittenInListItem[]; products: SearchableOption[]; canEdit: boolean}) {
  const router = useRouter();
  const [entries, setEntries] = useState(initial);
  const [view, setView] = useState<View>('open');
  const [pick, setPick] = useState<Record<number, string>>({});
  const [conflict, setConflict] = useState<{id: number; item: string; existing: Counts} | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [, start] = useTransition();
  const {toasts, push, dismiss} = useToasts();
  // Dec 10 motion pass: a decided product shows it's working, lands ("✓ Linked"), then folds out of its tab while the
  // rows below glide up; only then does it move to Linked / Not a product. (It used to drop out of the tab at once.)
  const {leaving, working, landed, begin, end, land, remove, reset} = useLeaving();
  const counts = useMemo(() => ({open: entries.filter((e) => e.status === 'open').length, linked: entries.filter((e) => e.status === 'linked').length, dismissed: entries.filter((e) => e.status === 'dismissed').length}), [entries]);
  const shown = entries.filter((e) => e.status === view);
  const nameOf = (code: string) => products.find((p) => p.value === code)?.label ?? code;
  if (!entries.length) return null;

  const done = async (e: WrittenInListItem, chip: string, text: string, undo?: () => void) => {
    const k = String(e.id);
    setConflict(null);
    await land([k], chip);
    remove([k]);
    if (!reducedMotion()) await new Promise((r) => setTimeout(r, LEAVE_MS));
    setEntries((all) => all.map((x) => (x.id === e.id ? {...x, ...e} : x)));
    reset();
    push({kind: 'ok', text, ...(undo ? {action: {label: 'Undo', onClick: undo}} : {})});
    start(() => router.refresh());
  };
  const link = async (id: number, item: string, mode: 'add' | 'keep' | null) => {
    setBusy(id);
    const t0 = begin([String(id)]);
    const res = await linkWrittenInAction({company, id, item, mode});
    await workMinimum(t0);
    setBusy(null);
    if (res.ok) return done({...entries.find((x) => x.id === id)!, ...res.entry}, 'Linked', `Linked to ${item}. Its count is in Inventory.`);
    end([String(id)]);
    if (res.conflict) return setConflict({id, item, existing: res.conflict});
    push({kind: 'error', text: res.error});
  };
  const setStatus = async (id: number, status: 'open' | 'dismissed') => {
    setBusy(id);
    const t0 = begin([String(id)]);
    const res = await setWrittenInStatusAction({company, id, status});
    await workMinimum(t0);
    setBusy(null);
    if (res.ok)
      return done(
        {...entries.find((x) => x.id === id)!, ...res.entry},
        status === 'dismissed' ? 'Not a product' : 'Back to waiting',
        status === 'dismissed' ? 'Marked as not a product.' : 'Back to waiting.',
        () => void setStatus(id, status === 'dismissed' ? 'open' : 'dismissed'),
      );
    end([String(id)]);
    push({kind: 'error', text: res.error});
  };

  return (
    <section aria-labelledby="written-in-title" className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h2 id="written-in-title" className="flex items-center gap-2 font-heading text-base font-semibold">
            <PenLine aria-hidden className="size-4 text-primary" />
            Written on forms, not in our catalog
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Products a BA wrote in that the catalog doesn’t have. Link one to a product and its count joins Inventory for that store and period.</p>
        </div>
        <SegmentedControl<View>
          ariaLabel="Which written-in products"
          value={view}
          onChange={setView}
          options={[
            {value: 'open', label: 'Waiting', count: counts.open, dot: 'var(--status-warn)', hint: 'Not linked yet. Their counts aren’t in Inventory.'},
            {value: 'linked', label: 'Linked', count: counts.linked, dot: 'var(--status-good)', hint: 'Linked to a product. Their counts are in Inventory.'},
            {value: 'dismissed', label: 'Not a product', count: counts.dismissed, dot: 'var(--muted-foreground)', hint: 'Notes the reader took for a row. Nothing was counted.'},
          ]}
        />
      </header>

      {shown.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">{view === 'open' ? 'Nothing waiting. Every written-in product is decided.' : 'None here yet.'}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {shown.map((e) => {
            const value = e.unitPrice && e.ending_on_hand ? e.unitPrice * e.ending_on_hand : null;
            const c = conflict?.id === e.id ? conflict : null;
            return (
              <li key={e.id} className={leaveRow(leaving.has(String(e.id)))} aria-busy={working.has(String(e.id)) || undefined}>
               <div className={cn('flex min-h-0 flex-col gap-2 overflow-hidden py-3 lg:flex-row lg:items-center lg:gap-4', rowWorking(working.has(String(e.id))))}>
                <RowProgress on={working.has(String(e.id))} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {e.name}
                    {e.writtenCode && <span className="font-mono text-xs text-muted-foreground">{e.writtenCode}</span>}
                    {e.pulledOut && (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium" style={{color: 'var(--status-warn)', background: 'color-mix(in oklab, var(--status-warn) 12%, transparent)'}}>
                        <PackageMinus aria-hidden className="size-3" /> Pulled out
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Store {e.storeCode} · {period(e.periodStart, e.periodEnd)} · {pageOf(e.filename)}
                    {e.consultant ? ` · ${e.consultant}` : ''}
                  </p>
                  <p className="mt-0.5 text-xs tabular-nums">
                    {countsLine(e)}
                    {e.unitPrice ? ` · ${peso(e.unitPrice)} each` : ''}
                    {value ? <span className="text-muted-foreground"> · {peso(value)}</span> : null}
                  </p>
                  {e.status === 'linked' && e.itemCode && (
                    <p className="mt-1 flex items-center gap-1.5 text-xs" style={{color: 'var(--status-good)'}}>
                      <Link2 aria-hidden className="size-3.5" />
                      Linked to {nameOf(e.itemCode)}
                      {e.linkMode === 'add' ? ', added to its count' : e.linkMode === 'keep' ? ', its existing count kept' : ''}
                      {e.decidedBy ? <span className="text-muted-foreground"> · {e.decidedBy}</span> : null}
                    </p>
                  )}
                </div>

                {landed.has(String(e.id)) && (
                  <span role="status" className="inline-flex h-7 items-center gap-1 self-start rounded-full px-2.5 text-xs font-medium whitespace-nowrap text-[var(--status-good)] lg:self-center" style={{background: 'color-mix(in oklab, var(--status-good) 12%, transparent)'}}>
                    <Check className="size-3.5" aria-hidden /> {landed.get(String(e.id))}
                  </span>
                )}
                {canEdit && e.status === 'open' && !c && !landed.has(String(e.id)) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <SearchableSelect
                      value={pick[e.id] ?? ''}
                      onChange={(v) => setPick((p) => ({...p, [e.id]: v}))}
                      options={products}
                      placeholder="Which product is it?"
                      searchPlaceholder="Code or name"
                      ariaLabel={`Product for ${e.name}`}
                      className="w-64 max-sm:w-full"
                    />
                    <Button size="sm" disabled={!pick[e.id] || busy === e.id} onClick={() => void link(e.id, pick[e.id], null)} title="Its count joins Inventory under this product, for this store and period.">
                      {busy === e.id ? 'Linking…' : 'Link'}
                    </Button>
                    <Button size="sm" variant="ghost" disabled={busy === e.id} onClick={() => void setStatus(e.id, 'dismissed')} title="A note the reader took for a row. Nothing is counted.">
                      Not a product
                    </Button>
                  </div>
                )}
                {canEdit && c && (
                  <div className="flex flex-col gap-2 rounded-lg p-3 text-sm lg:max-w-md" style={{background: 'color-mix(in oklab, var(--status-warn) 9%, transparent)'}}>
                    <p>
                      {nameOf(c.item)} already has a count for this store and period (ending {c.existing.ending_on_hand ?? 'blank'}). Add {e.ending_on_hand ?? 0} to it, or keep {c.existing.ending_on_hand ?? 'it'}?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" disabled={busy === e.id} onClick={() => void link(e.id, c.item, 'add')}>
                        Add them
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy === e.id} onClick={() => void link(e.id, c.item, 'keep')}>
                        Keep {c.existing.ending_on_hand ?? 'the existing count'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConflict(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
                {canEdit && e.status === 'dismissed' && !landed.has(String(e.id)) && (
                  <Button size="sm" variant="ghost" disabled={busy === e.id} onClick={() => void setStatus(e.id, 'open')} className={cn('self-start lg:self-center')}>
                    <Undo2 aria-hidden className="size-3.5" /> Back to waiting
                  </Button>
                )}
               </div>
              </li>
            );
          })}
        </ul>
      )}
      <ToastStack toasts={toasts} dismiss={dismiss} />
    </section>
  );
}
