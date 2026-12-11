'use client';

// Dialogs behind the Goldline Inventory board's controls: record a shipment to a store and change a price.
// Each calls a server action that re-checks company, role and store scope. (Dec 10: warehouse stock and the
// supply settings, production and delivery days, were removed; they were placeholders nobody filled in.)

import {useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {Dialog} from '@base-ui/react/dialog';
import {useBackToClose} from '@/components/analyst/back-nav';
import {Loader2, X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {SearchableSelect} from '@/components/analyst/searchable-select';
import {recordShipmentAction, setPriceAction} from '@/app/stock/actions';
import {cn} from '@/lib/utils';

const FIELD =
  'h-9 w-full rounded-md border border-border bg-background px-2.5 text-sm tabular-nums outline-none transition-colors hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60';

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  wide?: boolean;
}) {
  // Back closes the dialog, not the page (these dialogs only refresh as they close).
  useBackToClose(open, onClose);
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/45 transition-opacity duration-150 ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup
          className={cn(
            'fixed top-1/2 left-1/2 z-50 flex max-h-[min(44rem,calc(100dvh-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-hidden rounded-xl border border-border bg-popover p-5 text-popover-foreground shadow-xl outline-none transition-[opacity,transform] duration-150 ease-out data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0',
            wide ? 'w-[min(40rem,calc(100vw-2rem))]' : 'w-[min(26rem,calc(100vw-2rem))]',
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <Dialog.Title className="font-heading text-base font-semibold">{title}</Dialog.Title>
              {description && <Dialog.Description className="text-sm text-muted-foreground">{description}</Dialog.Description>}
            </div>
            <Dialog.Close aria-label="Close" className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
              <X className="size-4" />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Footer({error, pending, onCancel, submitLabel, disabled}: {error: string | null; pending: boolean; onCancel: () => void; submitLabel: string; disabled?: boolean}) {
  return (
    <div className="flex flex-col gap-2">
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || disabled}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

export type ShipTarget = {store: string | null; item: string | null; need?: number};

export function ShipmentDialog({
  company,
  open,
  onClose,
  initial,
  stores,
  items,
  onDone,
}: {
  company: string | null;
  open: boolean;
  onClose: () => void;
  initial: ShipTarget;
  stores: Array<{code: string; name: string | null}>;
  items: Array<{code: string; label: string}>;
  /** Recorded (Dec 10): the board says so in a toast, with Undo. */
  onDone?: (v: {id: string; store: string; item: string; qty: number}) => void;
}) {
  const router = useRouter();
  // From "All stores" the store must be picked — never silently the first one.
  const [store, setStore] = useState(initial.store ?? (stores.length === 1 ? stores[0].code : ''));
  const [item, setItem] = useState(initial.item ?? '');
  const [qty, setQty] = useState(initial.need ? String(initial.need) : '');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const n = Number(qty);
  const valid = store && item && Number.isInteger(n) && n > 0;

  return (
    <Modal open={open} onClose={onClose} title="Record a shipment" description="Send units to a store. They show as on the way until the store's next count records the delivery.">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          setError(null);
          start(async () => {
            const res = await recordShipmentAction({company, store, item, qty: n});
            if (!res.ok) return setError(res.error);
            onDone?.({id: res.id, store, item, qty: n});
            router.refresh();
            onClose();
          });
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium">To store</span>
          <SearchableSelect
            ariaLabel="Store"
            placeholder="Choose a store…"
            value={store}
            onChange={setStore}
            options={stores.map((s) => ({value: s.code, label: s.name ? `${s.code} · ${s.name}` : `Store ${s.code}`}))}
            className="h-9"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium">Product</span>
          <SearchableSelect ariaLabel="Product" value={item} onChange={setItem} placeholder="Search a product…" options={items.map((i) => ({value: i.code, label: i.label}))} className="h-9" />
        </label>
        <label className="flex max-w-[50%] flex-col gap-1.5">
          <span className="text-xs font-medium">Units</span>
          <input type="number" min={1} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} className={FIELD} autoFocus={Boolean(initial.item)} />
        </label>
        <Footer error={error} pending={pending} onCancel={onClose} submitLabel="Record shipment" disabled={!valid} />
      </form>
    </Modal>
  );
}

export function NumberDialog({
  open,
  onClose,
  title,
  description,
  label,
  initial,
  min = 0,
  step = 1,
  prefix,
  submitLabel,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  label: string;
  initial: number | null;
  min?: number;
  step?: number;
  prefix?: string;
  submitLabel: string;
  onSubmit: (value: number) => Promise<{ok: true} | {ok: false; error: string}>;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initial == null ? '' : String(initial));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const n = Number(value);
  const valid = value.trim() !== '' && Number.isFinite(n) && n >= min && (step !== 1 || Number.isInteger(n));
  return (
    <Modal open={open} onClose={onClose} title={title} description={description}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          setError(null);
          start(async () => {
            const res = await onSubmit(n);
            if (!res.ok) return setError(res.error);
            router.refresh();
            onClose();
          });
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium">{label}</span>
          <span className="relative">
            {prefix && <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">{prefix}</span>}
            <input type="number" min={min} step={step} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className={cn(FIELD, prefix && 'pl-6')} autoFocus />
          </span>
          {initial != null && valid && n !== initial && (
            <span className="font-mono text-xs text-muted-foreground">
              {prefix}
              {initial} → {prefix}
              {n}
            </span>
          )}
        </label>
        <Footer error={error} pending={pending} onCancel={onClose} submitLabel={submitLabel} disabled={!valid} />
      </form>
    </Modal>
  );
}

export const priceSubmit = (company: string | null, item: string) => (v: number) => setPriceAction({company, item, price: v});
