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
import {ChevronDown, CircleCheck, Link2, TriangleAlert} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {InfoTip} from '@/components/analyst/info-tip';
import {PagerBar, usePageSize} from '@/components/analyst/pager-bar';
import {SearchableSelect, type SearchableOption} from '@/components/analyst/searchable-select';
import {ToastStack, useToasts} from '@/components/analyst/toast-stack';
import {RowProgress} from '@/components/analyst/row-progress';
import {LEAVE_MS, leaveRow, reducedMotion, rowWorking, useLeaving, workMinimum} from '@/components/analyst/leaving';
import {approveSuggestionAction, linkSkuAction, undoDecisionAction, type LinkActionResult} from '@/app/stock/skus/actions';
import {unlinkedShare, type RecoUnlinked, type UnlinkedSku} from '@/src/goldline-reco-unlinked';
import {cn} from '@/lib/utils';

export const UNLINKED_ID = 'not-on-reconcile';
const n = (x: number) => x.toLocaleString('en-US');
const TIER: Record<'high' | 'medium' | 'low', string> = {high: 'sure', medium: 'fairly sure', low: 'not sure'};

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

/** Under the headline: how much of the month's sales Reconcile can't see, or that it sees it all. */
export function UnlinkedStrip({data, onShow}: {data: RecoUnlinked; onShow: () => void}) {
  if (!data.totalUnits) return null;
  if (!data.skus.length)
    return (
      <p className="inline-flex items-center gap-1.5 text-xs" style={{color: 'var(--status-good)'}}>
        <CircleCheck aria-hidden className="size-3.5" /> Every Watsons sale {data.storeCode ? 'at this store ' : ''}this month is on Reconcile.
      </p>
    );
  const pct = unlinkedShare(data.units, data.totalUnits);
  const skus = data.skus.length;
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border px-3.5 py-2.5 text-sm"
      style={{borderColor: 'color-mix(in oklab, var(--status-warn) 35%, transparent)', background: 'color-mix(in oklab, var(--status-warn) 9%, var(--card))'}}
    >
      <p className="flex min-w-0 items-start gap-2">
        <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" style={{color: 'var(--status-warn)'}} />
        <span>
          <span className="font-medium tabular-nums">{n(data.units)}</span> units sold <span className="tabular-nums">({pct}%)</span> aren&apos;t on Reconcile yet.{' '}
          <span className="text-muted-foreground">
            {n(skus)} Watsons {skus === 1 ? 'SKU has' : 'SKUs have'} no Coop product, so {skus === 1 ? 'its' : 'their'} stores can&apos;t be checked.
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
  if (!data.skus.length) return null;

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
          <span className="text-sm text-muted-foreground tabular-nums">
            {n(left.length)} Watsons {left.length === 1 ? 'SKU' : 'SKUs'} · {n(left.reduce((u, s) => u + s.units, 0))} units sold
          </span>
        </span>
        <ChevronDown aria-hidden className={cn('size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="tab-panel-in border-t border-border">
          <div className="flex flex-wrap items-center gap-2 px-4 pt-3 text-xs text-muted-foreground">
            <span>Sold this month with no Coop product, largest first. Link one and its sales count on Reconcile, Restock and Overview.</span>
            <InfoTip text="Linking here is the same as on SKU linking: it's recorded with your name, and Undo puts it back. Coop's guess comes from the Watsons name and price; check it before linking when it says not sure." />
          </div>
          {error && (
            <p role="alert" className="px-4 pt-2 text-xs" style={{color: 'var(--status-crit)'}}>
              {error}
            </p>
          )}
          <Tooltip.Provider delay={350} closeDelay={60}>
            <ul className="mt-2 flex flex-col">
              {shown.map((s) => (
                <li key={s.sku} className={leaveRow(leaving.has(s.sku))}>
                  <div className="min-h-0 overflow-hidden">
                    <UnlinkedRow s={s} company={company} canLink={canLink} products={products} busy={working.has(s.sku)} act={act} />
                  </div>
                </li>
              ))}
            </ul>
          </Tooltip.Provider>
          <PagerBar inset page={at} pageCount={pages} total={left.length} size={size} onPage={setPage} onSize={(v) => (setSize(v), setPage(1))} noun={left.length === 1 ? 'SKU' : 'SKUs'} label="Unlinked SKU pages" />
        </div>
      )}
      <ToastStack toasts={toasts} dismiss={dismiss} />
    </section>
  );
}

function UnlinkedRow({s, company, canLink, products, busy, act}: {s: UnlinkedSku; company: string; canLink: boolean; products: SearchableOption[]; busy: boolean; act: Act}) {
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
                    Puts {where} on {s.guess.itemCode} ({s.guess.label}). Undo is offered right after.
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
              <TipPopup>{pick ? `Puts ${where} on ${pick}. Undo is offered right after.` : 'Pick our product first.'}</TipPopup>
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
