'use client';

// "Not on Reconcile yet" (owner QA, Dec 1: are unlinked products on Reconcile? They weren't:
// Reconcile rows Coop's products, so a Watsons SKU with no product never shows, only a total).
// An amber strip under the headline says how much of the month's sales that is, and a section
// under the table lists those SKUs, largest first, with Coop's guess and a Link button. Linking
// uses SKU linking's own actions (same decision log, same Undo); the row works, leaves, and the
// page recounts. Company-wide decisions: only shown to a role that sees every store.

import {useEffect, useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {Tooltip} from '@base-ui/react/tooltip';
import {ChevronDown, CircleCheck, Link2, PenLine, TriangleAlert} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {InfoTip} from '@/components/analyst/info-tip';
import {PagerBar, usePageSize} from '@/components/analyst/pager-bar';
import {SearchableSelect, type SearchableOption} from '@/components/analyst/searchable-select';
import {ToastStack, useToasts} from '@/components/analyst/toast-stack';
import {RowProgress} from '@/components/analyst/row-progress';
import {LEAVE_MS, leaveRow, reducedMotion, rowWorking, useLeaving, workMinimum} from '@/components/analyst/leaving';
import {approveSuggestionAction, linkSkuAction, undoDecisionAction, type LinkActionResult} from '@/app/stock/skus/actions';
import {linkWrittenInAction, setWrittenInStatusAction} from '@/app/stock/skus/written-in-actions';
import {SegmentedControl} from '@/components/analyst/segmented-control';
import type {Counts} from '@/src/goldline-written-in';
import {linkPreviewAction} from '@/app/stock/(reconcile)/audit/link-preview-action';
import type {LinkPreview} from '@/src/goldline-audit-data';
import {AUDIT_META, type AuditState} from '@/src/goldline-audit';
import {unlinkedShare, type RecoUnlinked, type UnlinkedSku, type WrittenInGroup} from '@/src/goldline-reco-unlinked';
import {cn} from '@/lib/utils';

export const UNLINKED_ID = 'not-on-reconcile';
const n = (x: number) => x.toLocaleString('en-US');
const TIER: Record<'high' | 'medium' | 'low', string> = {high: 'sure', medium: 'fairly sure', low: 'not sure'};
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
const plural = (k: number, one: string, many: string) => `${n(k)} ${k === 1 ? one : many}`;

/** Whether the section is open, kept in the URL (?missing=1) without adding a Back step. */
export function useMissingOpen(): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the URL once on arrival
    if (new URLSearchParams(window.location.search).get('missing') === '1') setOpen(true);
  }, []);
  const set = (v: boolean) => {
    setOpen(v);
    const u = new URL(window.location.href);
    if (v) u.searchParams.set('missing', '1');
    else u.searchParams.delete('missing');
    window.history.replaceState(window.history.state, '', u);
  };
  return [open, set];
}

/** Under the headline: how much of the month Reconcile can't see (sales on unlinked Watsons SKUs,
 *  and products written by hand with no catalog product), or that it sees it all. */
export function UnlinkedStrip({data, onShow}: {data: RecoUnlinked; onShow: () => void}) {
  if (!data.totalUnits && !data.writtenIn.length) return null;
  const skus = data.skus.length;
  const wi = data.writtenIn.length;
  if (!skus && !wi)
    return (
      <p className="inline-flex items-center gap-1.5 text-xs" style={{color: 'var(--status-good)'}}>
        <CircleCheck aria-hidden className="size-3.5" /> Every Watsons sale and form count {data.storeCode ? 'at this store ' : ''}this month is on Reconcile.
      </p>
    );
  const pct = unlinkedShare(data.units, data.totalUnits);
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border px-3.5 py-2.5 text-sm"
      style={{borderColor: 'color-mix(in oklab, var(--status-warn) 35%, transparent)', background: 'color-mix(in oklab, var(--status-warn) 9%, var(--card))'}}
    >
      <p className="flex min-w-0 items-start gap-2">
        <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" style={{color: 'var(--status-warn)'}} />
        <span>
          {skus > 0 && (
            <>
              <span className="font-medium tabular-nums">{n(data.units)}</span> units sold <span className="tabular-nums">({pct}%)</span>
            </>
          )}
          {skus > 0 && wi > 0 && ' and '}
          {wi > 0 && <span className="font-medium tabular-nums">{plural(wi, 'written-in product', 'written-in products')}</span>} aren&apos;t on Reconcile yet.{' '}
          <span className="text-muted-foreground">
            {skus > 0 && `${plural(skus, 'Watsons SKU has', 'Watsons SKUs have')} no Coop product, so ${skus === 1 ? 'its' : 'their'} stores can't be checked. `}
            {wi > 0 && `Products a BA wrote by hand aren't counted until they're linked.`}
          </span>
        </span>
      </p>
      <Button size="sm" variant="outline" onClick={onShow} className="shrink-0">
        Show what&apos;s missing <ChevronDown aria-hidden className="size-3.5" />
      </Button>
    </div>
  );
}

type Act = (sku: string, fn: () => Promise<LinkActionResult>, done: string) => void;

/** Under the table: the month's unlinked Watsons SKUs, largest first, each one link away. */
export function NotOnReconcile({
  company,
  data,
  canLink,
  products,
  open,
  onOpen,
}: {
  company: string;
  data: RecoUnlinked;
  canLink: boolean;
  products: SearchableOption[];
  open: boolean;
  onOpen: (open: boolean) => void;
}) {
  const router = useRouter();
  const [, start] = useTransition();
  const [page, setPage] = useState(1);
  const [size, setSize] = usePageSize('reco-unlinked', 20);
  const [error, setError] = useState<string | null>(null);
  const {leaving, gone, working, begin, end, remove, restore, reset} = useLeaving();
  useEffect(() => reset(), [data, reset]);
  const {toasts, push, dismiss} = useToasts();

  const act: Act = (sku, fn, done) => {
    setError(null);
    const t0 = begin([sku]);
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        end([sku]);
        setError(res.error);
        return;
      }
      await workMinimum(t0);
      end([sku]);
      remove([sku]);
      const undoId = res.undoId;
      push({
        kind: 'ok',
        text: done,
        action: undoId
          ? {
              label: 'Undo',
              onClick: () => {
                restore([sku]);
                start(async () => {
                  const u = await undoDecisionAction({company, id: undoId});
                  if (!u.ok) setError(u.error);
                  router.refresh();
                });
              },
            }
          : undefined,
      });
      window.setTimeout(() => router.refresh(), reducedMotion() ? 0 : LEAVE_MS);
    });
  };

  const left = data.skus.filter((s) => !gone.has(s.sku));
  const pages = Math.max(1, Math.ceil(left.length / size));
  const at = Math.min(page, pages);
  const shown = left.slice((at - 1) * size, at * size);
  const written = data.writtenIn.filter((g) => !gone.has(`w:${g.key}`));
  const [tab, setTab] = useState<'skus' | 'written'>(data.skus.length ? 'skus' : 'written');
  // A group whose link hit "this product already has a count here": ask, then carry on.
  const [conflict, setConflict] = useState<{key: string; group: WrittenInGroup; item: string; id: number; existing: Counts; rest: number[]; done: number} | null>(null);

  const linkGroup = (g: WrittenInGroup, item: string, ids: number[], firstMode: 'add' | 'keep' | null = null, doneSoFar = 0) => {
    const k = `w:${g.key}`;
    setError(null);
    setConflict(null);
    const t0 = begin([k]);
    start(async () => {
      let done = doneSoFar;
      for (let i = 0; i < ids.length; i++) {
        const res = await linkWrittenInAction({company, id: ids[i], item, mode: i === 0 ? firstMode : null});
        if (res.ok) {
          done++;
          continue;
        }
        end([k]);
        if (res.conflict) setConflict({key: k, group: g, item, id: ids[i], existing: res.conflict, rest: ids.slice(i + 1), done});
        else setError(res.error);
        return;
      }
      await workMinimum(t0);
      end([k]);
      remove([k]);
      push({kind: 'ok', text: `Linked ${plural(done, 'form row', 'form rows')} to ${item}. ${done === 1 ? 'Its count is' : 'Their counts are'} in Inventory.`});
      window.setTimeout(() => router.refresh(), reducedMotion() ? 0 : LEAVE_MS);
    });
  };
  const dismissGroup = (g: WrittenInGroup) => {
    const k = `w:${g.key}`;
    const ids = g.entries.map((e) => e.id);
    setError(null);
    const t0 = begin([k]);
    start(async () => {
      for (const id of ids) {
        const res = await setWrittenInStatusAction({company, id, status: 'dismissed'});
        if (!res.ok) {
          end([k]);
          setError(res.error);
          return;
        }
      }
      await workMinimum(t0);
      end([k]);
      remove([k]);
      push({
        kind: 'ok',
        text: `Marked “${g.name}” as not a product. Nothing is counted.`,
        action: {
          label: 'Undo',
          onClick: () => {
            restore([k]);
            start(async () => {
              for (const id of ids) await setWrittenInStatusAction({company, id, status: 'open'});
              router.refresh();
            });
          },
        },
      });
      window.setTimeout(() => router.refresh(), reducedMotion() ? 0 : LEAVE_MS);
    });
  };

  if (!data.skus.length && !data.writtenIn.length) return null;
  const units = left.reduce((u, s) => u + s.units, 0);
  const summary = [left.length ? `${plural(left.length, 'Watsons SKU', 'Watsons SKUs')} · ${n(units)} units sold` : '', written.length ? plural(written.length, 'written-in product', 'written-in products') : '']
    .filter(Boolean)
    .join(' · ');

  return (
    <section id={UNLINKED_ID} aria-label="Not on Reconcile yet" className="scroll-mt-32 rounded-xl border border-border bg-card shadow-[var(--elev-1)]">
      <button
        type="button"
        onClick={() => onOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left transition-colors pointer-fine:hover:bg-muted/40"
      >
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-heading text-base font-semibold">Not on Reconcile yet</span>
          <span className="text-sm text-muted-foreground tabular-nums">{summary}</span>
        </span>
        <ChevronDown aria-hidden className={cn('size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="tab-panel-in border-t border-border">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3">
            <SegmentedControl<'skus' | 'written'> pill
              ariaLabel="What isn't on Reconcile"
              value={tab}
              onChange={setTab}
              options={[
                {value: 'skus', label: 'Watsons SKUs', count: left.length, dot: 'var(--sheet-2)', hint: 'Sold at Watsons this month, but no Coop product has the SKU, so the sale counts nowhere.'},
                {value: 'written', label: 'Written in', count: written.length, dot: 'var(--sheet-3)', hint: 'Written by hand on this month’s forms with no product code. Their counts aren’t in Inventory until linked.'},
              ]}
            />
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {tab === 'skus' ? 'Largest first. Link one and its sales count on Reconcile, Restock and Overview.' : 'Most on hand first. Spellings of one product are grouped; one link covers them all.'}
              <InfoTip
                text={
                  tab === 'skus'
                    ? "Linking here is the same as on SKU linking: it's recorded with your name, and Undo puts it back. Coop's guess comes from the Watsons name and price; check it before linking when it says not sure."
                    : "Linking here is the same as on SKU linking: each form row's count joins Inventory under the product, for that row's store and period. Coop's guess comes from the words written; check it when it says not sure."
                }
              />
            </span>
          </div>
          {error && (
            <p role="alert" className="px-4 pt-2 text-xs" style={{color: 'var(--status-crit)'}}>
              {error}
            </p>
          )}
          <Tooltip.Provider delay={350} closeDelay={60}>
            {tab === 'skus' ? (
              left.length ? (
                <>
                  <ul className="mt-2 flex flex-col">
                    {shown.map((s) => (
                      <li key={s.sku} className={leaveRow(leaving.has(s.sku))}>
                        <div className="min-h-0 overflow-hidden">
                          <UnlinkedRow s={s} company={company} month={data.month} store={data.storeCode} canLink={canLink} products={products} busy={working.has(s.sku)} act={act} />
                        </div>
                      </li>
                    ))}
                  </ul>
                  <PagerBar inset page={at} pageCount={pages} total={left.length} size={size} onPage={setPage} onSize={(v) => (setSize(v), setPage(1))} noun={left.length === 1 ? 'SKU' : 'SKUs'} label="Unlinked SKU pages" />
                </>
              ) : (
                <p className="inline-flex w-full items-center justify-center gap-1.5 px-4 py-8 text-sm" style={{color: 'var(--status-good)'}}>
                  <CircleCheck aria-hidden className="size-4" /> Every Watsons SKU sold this month is linked.
                </p>
              )
            ) : written.length ? (
              <ul className="mt-2 flex flex-col">
                {written.map((g) => {
                  const k = `w:${g.key}`;
                  return (
                    <li key={k} className={leaveRow(leaving.has(k))}>
                      <div className="min-h-0 overflow-hidden">
                        <WrittenRow
                          g={g}
                          canLink={canLink}
                          products={products}
                          busy={working.has(k)}
                          conflict={conflict?.key === k ? conflict : null}
                          onLink={(item) => linkGroup(g, item, g.entries.map((e) => e.id))}
                          onResolve={(mode) => conflict && linkGroup(g, conflict.item, [conflict.id, ...conflict.rest], mode, conflict.done)}
                          onCancel={() => {
                            setConflict(null);
                            if (conflict?.done) router.refresh();
                          }}
                          onDismiss={() => dismissGroup(g)}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="inline-flex w-full items-center justify-center gap-1.5 px-4 py-8 text-sm" style={{color: 'var(--status-good)'}}>
                <CircleCheck aria-hidden className="size-4" /> Every product written on this month&apos;s forms is linked or set aside.
              </p>
            )}
          </Tooltip.Provider>
        </div>
      )}
      <ToastStack toasts={toasts} dismiss={dismiss} />
    </section>
  );
}

function WrittenRow({
  g,
  canLink,
  products,
  busy,
  conflict,
  onLink,
  onResolve,
  onCancel,
  onDismiss,
}: {
  g: WrittenInGroup;
  canLink: boolean;
  products: SearchableOption[];
  busy: boolean;
  conflict: {item: string; existing: Counts; done: number; group: WrittenInGroup; id: number} | null;
  onLink: (item: string) => void;
  onResolve: (mode: 'add' | 'keep') => void;
  onCancel: () => void;
  onDismiss: () => void;
}) {
  const [picking, setPicking] = useState(!g.guess);
  const [pick, setPick] = useState('');
  const rows = g.entries.length;
  const one = g.stores === 1 ? g.entries[0] : null;
  const where = one ? `store ${one.storeCode}, ${day(one.periodStart)} to ${day(one.periodEnd)}` : `${n(g.stores)} stores`;
  const what = `the ${rows === 1 ? 'count' : `counts from ${n(rows)} form rows`} (${n(g.onHand)} on hand)`;
  const conflictEntry = conflict ? g.entries.find((e) => e.id === conflict.id) : null;
  const nameOf = (code: string) => products.find((p) => p.value === code)?.label ?? code;
  return (
    <div className={cn('relative grid gap-x-4 gap-y-2 border-b border-border/70 px-4 py-3 md:grid-cols-[minmax(0,1.3fr)_6rem_minmax(0,1.4fr)] md:items-center', rowWorking(busy))}>
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <PenLine aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate">{g.name}</span>
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {g.also.length ? `Also written as ${g.also.map((a) => `“${a}”`).join(', ')} · ` : ''}
          {one ? `Store ${one.storeCode} · ${day(one.periodStart)} to ${day(one.periodEnd)}` : `${n(g.stores)} stores`}
        </p>
      </div>
      <div className="flex gap-3 text-sm tabular-nums md:flex-col md:gap-0 md:text-right">
        <span>{n(g.onHand)} on hand</span>
        <span className="text-xs text-muted-foreground">{plural(rows, 'form row', 'form rows')}</span>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2 md:justify-end">
        {conflict && conflictEntry ? (
          <div className="flex w-full flex-col gap-2 rounded-lg p-3 text-sm" style={{background: 'color-mix(in oklab, var(--status-warn) 9%, transparent)'}}>
            <p>
              {nameOf(conflict.item)} already has a count at store {conflictEntry.storeCode} for {day(conflictEntry.periodStart)} to {day(conflictEntry.periodEnd)} (ending {conflict.existing.ending_on_hand ?? 'blank'}). Add {n(conflictEntry.onHand ?? 0)} to it, or keep {conflict.existing.ending_on_hand ?? 'it'}?
              {conflict.done > 0 && ` ${plural(conflict.done, 'row is', 'rows are')} already linked.`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy} onClick={() => onResolve('add')}>
                Add them
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => onResolve('keep')}>
                Keep {conflict.existing.ending_on_hand ?? 'the existing count'}
              </Button>
              <Button size="sm" variant="ghost" onClick={onCancel}>
                Stop here
              </Button>
            </div>
          </div>
        ) : g.guess && !picking ? (
          <>
            <span className="min-w-0 truncate text-xs text-muted-foreground" title={g.guess.label}>
              Coop&apos;s guess: <span className="font-mono text-foreground">{g.guess.itemCode}</span>{' '}
              <span style={{color: g.guess.sure ? undefined : 'var(--status-warn)'}}>({g.guess.sure ? 'sure' : 'not sure'})</span>
            </span>
            {canLink && (
              <>
                <Tooltip.Root>
                  <Tooltip.Trigger render={<span className="inline-flex" />}>
                    <Button size="sm" disabled={busy} onClick={() => onLink(g.guess!.itemCode)}>
                      <Link2 aria-hidden className="size-3.5" /> {busy ? 'Linking…' : `Link to ${g.guess.itemCode}`}
                    </Button>
                  </Tooltip.Trigger>
                  <TipPopup>
                    Puts {what} into Inventory as {g.guess.itemCode} ({g.guess.label}), at {where}. There&apos;s no Undo for this one.
                  </TipPopup>
                </Tooltip.Root>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setPicking(true)}>
                  Pick…
                </Button>
              </>
            )}
          </>
        ) : canLink ? (
          <>
            {!g.guess && <span className="text-xs text-muted-foreground">No guess from Coop.</span>}
            <SearchableSelect value={pick} onChange={setPick} options={products} placeholder="Which product is it?" searchPlaceholder="Code or name" ariaLabel={`Product for ${g.name}`} className="w-60 max-sm:w-full" disabled={busy} />
            <Tooltip.Root>
              <Tooltip.Trigger render={<span className="inline-flex" />}>
                <Button size="sm" disabled={!pick || busy} onClick={() => onLink(pick)}>
                  {busy ? 'Linking…' : 'Link'}
                </Button>
              </Tooltip.Trigger>
              <TipPopup>{pick ? `Puts ${what} into Inventory as ${pick}, at ${where}. There's no Undo for this one.` : 'Pick our product first.'}</TipPopup>
            </Tooltip.Root>
            {g.guess && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setPicking(false)}>
                Back to guess
              </Button>
            )}
          </>
        ) : (
          <span className="text-xs text-muted-foreground">{g.guess ? `Coop's guess: ${g.guess.itemCode} (${g.guess.sure ? 'sure' : 'not sure'})` : 'No guess from Coop.'}</span>
        )}
        {canLink && !conflict && (
          <Tooltip.Root>
            <Tooltip.Trigger render={<span className="inline-flex" />}>
              <Button size="sm" variant="ghost" className="text-muted-foreground" disabled={busy} onClick={onDismiss}>
                Not a product
              </Button>
            </Tooltip.Trigger>
            <TipPopup>A note the reader took for a row. Nothing is counted, and it leaves this list. Undo is offered right after.</TipPopup>
          </Tooltip.Root>
        )}
      </div>
      <RowProgress on={busy} />
    </div>
  );
}

function UnlinkedRow({s, company, month, store, canLink, products, busy, act}: {s: UnlinkedSku; company: string; month: string; store: string | null; canLink: boolean; products: SearchableOption[]; busy: boolean; act: Act}) {
  const [picking, setPicking] = useState(!s.guess);
  const [pick, setPick] = useState('');
  const where = `${n(s.units)} ${s.units === 1 ? 'unit' : 'units'} sold at ${n(s.stores)} ${s.stores === 1 ? 'store' : 'stores'}`;
  const linkGuess = () => s.guess && act(s.sku, () => approveSuggestionAction({company, sku: s.sku, item: s.guess!.itemCode}), `Linked ${s.sku} to ${s.guess.itemCode}.`);
  const linkPick = () => pick && act(s.sku, () => linkSkuAction({company, sku: s.sku, item: pick}), `Linked ${s.sku} to ${pick}.`);
  return (
    <div className={cn('relative grid gap-x-4 gap-y-2 border-b border-border/70 px-4 py-3 md:grid-cols-[minmax(0,1.3fr)_6rem_minmax(0,1.4fr)] md:items-center', rowWorking(busy))}>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium" title={s.name}>
          {s.name}
        </p>
        <p className="font-mono text-xs text-muted-foreground">{s.sku}</p>
      </div>
      <div className="flex gap-3 text-sm tabular-nums md:flex-col md:gap-0 md:text-right">
        <span>{n(s.units)} units</span>
        <span className="text-xs text-muted-foreground">
          {n(s.stores)} {s.stores === 1 ? 'store' : 'stores'}
        </span>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2 md:justify-end">
        {s.guess && !picking ? (
          <>
            <span className="min-w-0 truncate text-xs text-muted-foreground" title={s.guess.label}>
              Coop&apos;s guess: <span className="font-mono text-foreground">{s.guess.itemCode}</span>{' '}
              <span style={{color: s.guess.tier === 'low' ? 'var(--status-warn)' : undefined}}>({TIER[s.guess.tier]})</span>
            </span>
            {canLink && (
              <>
                <Tooltip.Root>
                  <Tooltip.Trigger render={<span className="inline-flex" />}>
                    <Button size="sm" disabled={busy} onClick={linkGuess}>
                      <Link2 aria-hidden className="size-3.5" /> {busy ? 'Linking…' : `Link to ${s.guess.itemCode}`}
                    </Button>
                  </Tooltip.Trigger>
                  <TipPopup>
                    Puts {where} on {s.guess.itemCode} ({s.guess.label}).
                    <LinkEffect company={company} month={month} store={store} sku={s.sku} item={s.guess.itemCode} />
                    Undo is offered right after.
                  </TipPopup>
                </Tooltip.Root>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setPicking(true)}>
                  Pick…
                </Button>
              </>
            )}
          </>
        ) : canLink ? (
          <>
            <span className="text-xs text-muted-foreground">{s.rejected ? 'Coop’s guess was turned down.' : s.guess ? null : 'No guess from Coop.'}</span>
            <SearchableSelect value={pick} onChange={setPick} options={products} placeholder="Which product is it?" searchPlaceholder="Code or name" ariaLabel={`Product for Watsons SKU ${s.sku}`} className="w-60 max-sm:w-full" disabled={busy} />
            <Tooltip.Root>
              <Tooltip.Trigger render={<span className="inline-flex" />}>
                <Button size="sm" disabled={!pick || busy} onClick={linkPick}>
                  {busy ? 'Linking…' : 'Link'}
                </Button>
              </Tooltip.Trigger>
              <TipPopup>
                {pick ? (
                  <>
                    Puts {where} on {pick}.
                    <LinkEffect company={company} month={month} store={store} sku={s.sku} item={pick} />
                    Undo is offered right after.
                  </>
                ) : (
                  'Pick our product first.'
                )}
              </TipPopup>
            </Tooltip.Root>
            {s.guess && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setPicking(false)}>
                Back to guess
              </Button>
            )}
          </>
        ) : (
          <span className="text-xs text-muted-foreground">{s.guess ? `Coop's guess: ${s.guess.itemCode} (${TIER[s.guess.tier]})` : 'No guess from Coop.'}</span>
        )}
      </div>
      <RowProgress on={busy} />
    </div>
  );
}

// What a link would change on Reconcile, worked out on the server when the tooltip opens (P3, Dec 1):
// each change of recommendation and how many rows make it. Kept per SKU, product, month and store.
const effects = new Map<string, Promise<{ok: true; preview: LinkPreview} | {ok: false; error: string}>>();
const stateName = (st: AuditState | null) => (st ? AUDIT_META[st].label : 'not on Reconcile');

function LinkEffect({company, month, store, sku, item}: {company: string; month: string; store: string | null; sku: string; item: string}) {
  const key = `${company}|${month}|${store ?? '*'}|${sku}|${item}`;
  const [res, setRes] = useState<Awaited<ReturnType<typeof linkPreviewAction>> | null>(null);
  useEffect(() => {
    let live = true;
    let p = effects.get(key);
    if (!p) {
      p = linkPreviewAction({company, month, store, sku, item});
      effects.set(key, p);
      p.then((r) => !r.ok && effects.delete(key));
    }
    void p.then((r) => live && setRes(r));
    return () => {
      live = false;
    };
  }, [key, company, month, store, sku, item]);
  const box = 'my-1.5 block border-y border-background/15 py-1.5';
  if (!res) return <span className={cn(box, 'opacity-70')}>Working out what changes on Reconcile…</span>;
  if (!res.ok) return <span className={box}>{res.error}</span>;
  const pv = res.preview;
  if (pv.blocked) return <span className={cn(box, 'font-medium')}>{pv.blocked}</span>;
  if (!pv.moves.length) return <span className={box}>No recommendation on Reconcile changes{store ? ' at this store' : ''} this month.</span>;
  const top = pv.moves.slice(0, 4);
  const rest = pv.moves.slice(4).reduce((n, m) => n + m.n, 0);
  return (
    <span className={box}>
      <span className="block opacity-80">On Reconcile this month{store ? ' at this store' : ''}:</span>
      {top.map((m) => (
        <span key={`${m.from}>${m.to}`} className="block tabular-nums">
          {plural(m.n, 'row', 'rows')}: {stateName(m.from)} → <span className="font-medium">{stateName(m.to)}</span>
        </span>
      ))}
      {rest > 0 && <span className="block opacity-80">and {plural(rest, 'more row', 'more rows')} change</span>}
    </span>
  );
}

function TipPopup({children}: {children: React.ReactNode}) {
  return (
    <Tooltip.Portal>
      <Tooltip.Positioner side="top" sideOffset={8} collisionPadding={12} className="z-50">
        <Tooltip.Popup className="max-w-[19rem] origin-[var(--transform-origin)] rounded-lg bg-foreground px-3 py-2 text-xs leading-snug text-pretty text-background shadow-[0_8px_24px_-8px_rgb(0_0_0/0.45)] transition-[opacity,transform] duration-150 ease-out data-[ending-style]:opacity-0 data-[instant]:transition-none data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 motion-reduce:transition-none">
          {children}
        </Tooltip.Popup>
      </Tooltip.Positioner>
    </Tooltip.Portal>
  );
}
