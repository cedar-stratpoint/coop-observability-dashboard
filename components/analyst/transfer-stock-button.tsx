'use client';

// Move stock: transfer a product's units between any two places (D8): Office and
// every event's own pool (per-event stock, Dec 6), via transferStockAction
// (→ transfer_stock RPC). One product per move (KISS); the qty is capped at the
// source's on-hand so you can never move stock you lack. The RPC enforces this
// too; this is the friendly guardrail. Mirrors the Add-stock modal's shell,
// steppers, and footer.

import {useEffect, useId, useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowLeftRight, ArrowRight, Repeat2, X} from 'lucide-react';
import {cn} from '@/lib/utils';
import {transferStockAction, type LocationCode} from '@/src/pos-transfer-actions';
import type {StockPlace} from '@/src/pos-event-stock';
import {SearchableSelect} from './searchable-select';
import {PlaceSelect, defaultEventPlace} from './place-select';
import {ModalShell, useModalExit} from './modal-shell';

export interface TransferProduct {
  product_id: string;
  name: string;
  office: number;
  event: number; // all event pools together
  pools: Record<string, number>; // place code -> units
}

const DELTAS = [1, 5, 10, 20];

export function TransferStockButton({products, places, className, initialSku}: {products: TransferProduct[]; places: StockPlace[]; className?: string; initialSku?: string}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground',
          className,
        )}
      >
        <ArrowLeftRight className="size-3.5" /> Move stock
      </button>
      {open && <TransferModal products={products} places={places} initialSku={initialSku} onClose={() => setOpen(false)} />}
    </>
  );
}

export function TransferModal({products, places, initialSku, initialFrom, initialTo, onClose: onClosed}: {
  products: TransferProduct[]; places: StockPlace[]; initialSku?: string; initialFrom?: string; initialTo?: string; onClose: () => void;
}) {
  const {closing, close: onClose} = useModalExit(onClosed);
  const titleId = useId();
  const router = useRouter();
  const [from, setFrom] = useState<LocationCode>(initialFrom ?? 'office');
  const [to, setTo] = useState<LocationCode>(() => {
    const t = initialTo ?? defaultEventPlace(places);
    return t === (initialFrom ?? 'office') ? (places.find((p) => p.code !== t)?.code ?? 'office') : t;
  });
  const labelOf = (code: string) => places.find((p) => p.code === code)?.label ?? (code === 'office' ? 'Office' : 'that event');
  const [sku, setSku] = useState(initialSku ?? '');
  const [qty, setQty] = useState(0);
  const [draft, setDraft] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ok: boolean; text: string} | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const picked = products.find((p) => p.product_id === sku);
  const fromStock = picked ? (picked.pools[from] ?? 0) : 0;
  const toStock = picked ? (picked.pools[to] ?? 0) : 0;
  const overMax = qty > fromStock;
  const canSubmit = Boolean(sku) && qty > 0 && !overMax && from !== to;

  function swap() {
    setMsg(null);
    setFrom(to);
    setTo(from);
    setQty(0);
    setDraft(null);
  }

  function submit() {
    if (!canSubmit) return;
    setMsg(null);
    startTransition(async () => {
      const res = await transferStockAction({sku, qty, from, to});
      if (res.ok) {
        setMsg({ok: true, text: `Moved ${res.moved} ${picked?.name ?? ''} · ${labelOf(from)} → ${labelOf(to)}.`});
        setQty(0);
        setDraft(null);
        router.refresh(); // re-read server on-hand so the pickers show new counts
      } else {
        setMsg({ok: false, text: res.error});
      }
    });
  }

  if (typeof document === 'undefined') return null;
  const qtyValue = draft ?? (qty === 0 ? '' : String(qty));
  // What the reserved line under the quantity says, most important first.
  const status: {tone: 'muted' | 'crit' | 'good'; text: React.ReactNode} =
    msg && !msg.ok ? {tone: 'crit', text: msg.text}
    : !picked ? {tone: 'muted', text: 'Pick a product to see how many each place has.'}
    : fromStock <= 0 ? {tone: 'muted', text: `No stock at ${labelOf(from)} to move. Swap the direction or add stock first.`}
    : overMax ? {tone: 'crit', text: `Only ${Math.max(0, fromStock)} available at ${labelOf(from)}.`}
    : qty > 0 ? {tone: 'muted', text: <>{labelOf(from)} {fromStock} → {fromStock - qty} &nbsp;·&nbsp; {labelOf(to)} {toStock} → {toStock + qty}</>}
    : msg?.ok ? {tone: 'good', text: msg.text}
    : {tone: 'muted', text: 'Pick an amount. Where the stock ends up shows here before you move it.'};

  return (
    <ModalShell closing={closing} onBackdropClick={onClose} labelledBy={titleId} panelClassName="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-popover shadow-lg">
      <div className="flex items-center justify-between border-b px-5 py-4">
        <h2 id={titleId} className="flex items-center gap-2 text-base font-semibold">
          <ArrowLeftRight className="size-4" /> Move stock
        </h2>
        <button type="button" onClick={onClose} aria-label="Close" className="text-muted-foreground hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        <p className="mb-4 text-xs text-muted-foreground">
          Each event has its own stock. Move units from Office to an event, back, or straight to another event.
        </p>

        {/* Direction */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
          <PlaceCell role="From" places={places} value={from} exclude={to} picked={picked} onChange={(v) => {setFrom(v); setQty(0); setDraft(null); setMsg(null);}} />
          <button
            type="button"
            onClick={swap}
            aria-label="Swap direction"
            title="Swap From and To"
            className="mb-1 shrink-0 rounded-full border p-1.5 text-muted-foreground transition-[color,border-color,transform] duration-150 ease-out hover:border-primary hover:text-primary active:scale-[0.97]"
          >
            <Repeat2 className="size-4" />
          </button>
          <PlaceCell role="To" places={places} value={to} exclude={from} picked={picked} onChange={(v) => {setTo(v); setMsg(null);}} />
        </div>

        {/* Product */}
        <div className="mt-4">
          <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Product</span>
          <SearchableSelect
            value={sku}
            onChange={(v) => {
              setSku(v);
              setQty(0);
              setDraft(null);
              setMsg(null);
            }}
            options={products.map((p) => ({value: p.product_id, label: p.name}))}
            placeholder="Select product…"
            ariaLabel="Select product"
          />
        </div>

        {/* Quantity */}
        <div className={cn('mt-4', !sku && 'pointer-events-none opacity-40')}>
          <div className="mb-1.5 flex items-baseline justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Quantity</span>
            {picked && (
              <span className="font-mono text-[10px] text-muted-foreground">
                {fromStock} at {labelOf(from)}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              inputMode="numeric"
              value={qtyValue}
              aria-label="Quantity to move"
              placeholder="0"
              onChange={(e) => {
                const v = e.target.value.replace(/[^0-9]/g, '');
                setDraft(v);
                setMsg(null);
                setQty(v === '' ? 0 : parseInt(v, 10));
              }}
              onBlur={() => setDraft(null)}
              className={cn(
                'w-20 rounded-lg border-2 bg-background px-2 py-1.5 text-center font-mono text-[15px] font-bold tabular-nums outline-none',
                overMax ? 'border-destructive text-destructive' : 'border-primary text-primary',
              )}
            />
            {DELTAS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {setMsg(null); setQty((q) => Math.min(fromStock, q + d));}}
                className="min-w-[38px] rounded-md border px-2 py-1.5 font-mono text-[11.5px] font-semibold text-muted-foreground transition-[color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-primary hover:text-primary active:scale-[0.96]"
              >
                +{d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {setMsg(null); setQty(fromStock);}}
              disabled={fromStock <= 0}
              className="rounded-md border px-2 py-1.5 font-mono text-[11.5px] font-semibold text-muted-foreground transition-colors hover:border-primary hover:text-primary disabled:opacity-40"
            >
              All
            </button>
          </div>
          {/* One status line with its space always reserved (two lines' worth), so the dialog never changes height
              and the +N buttons stay under the cursor when clicked again and again (owner, Dec 16: Syl's clicks
              missed after the preview line pushed the centred dialog up). Same pattern as Edit stock. */}
          <p aria-live="polite" className={cn('mt-2 min-h-8 font-mono text-[11px] leading-4',
            status.tone === 'crit' ? 'text-destructive' : status.tone === 'good' ? 'text-[var(--status-good)]' : 'text-muted-foreground')}>
            {status.text}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t bg-muted/40 px-5 py-3">
        <span className="font-mono text-[11px] text-muted-foreground">🔒 recorded with your account · now</span>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="rounded-md border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={pending || !canSubmit}
            className="min-w-[6.5rem] rounded-md bg-primary px-3 py-1.5 text-center text-xs font-semibold tabular-nums text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {pending ? 'Moving…' : qty > 0 && !overMax ? `Move · ${qty}` : 'Move'}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

function PlaceCell({role, places, value, exclude, picked, onChange}: {
  role: string; places: StockPlace[]; value: string; exclude: string; picked: TransferProduct | undefined; onChange: (code: string) => void;
}) {
  return (
    <div className="min-w-0">
      <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{role}</span>
      <PlaceSelect places={places} value={value} exclude={exclude} onChange={onChange} ariaLabel={`Move ${role.toLowerCase()}`}
        unitsAt={picked ? (code) => picked.pools[code] ?? 0 : undefined} />
    </div>
  );
}
