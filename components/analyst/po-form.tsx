'use client';

import {useCallback, useEffect, useId, useMemo, useRef, useState, useTransition} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {AlertTriangle, ArrowLeft, CheckCircle2, ChevronDown, ChevronRight, Eye, FileSpreadsheet, FileText, Loader2, MapPin, Search, UploadCloud, X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Card, CardContent} from '@/components/ui/card';
import {cn} from '@/lib/utils';
import type {PoFormProduct, PoFormRow, PoFormView} from '@/src/goldline-po-form-data';
import {activatePoFormAction, discardPoFormDraftAction, setPoFormItemAction} from '@/app/stock/actions';
import {ink, tint} from '@/components/analyst/audit-shared';
import {ModalShell, useModalExit} from '@/components/analyst/modal-shell';
import {PoPaperView, PoPdfView, titlePage, type MarkState} from '@/components/analyst/po-paper';
import {SegmentedControl} from '@/components/analyst/segmented-control';

// The PO form page (NICH-17, PO leg). Upload Nichido's PURCHASE ORDER FORM (xlsx or
// pdf); it's read into a draft; the admin reviews what was read (and what changes against
// the current form), fixes any product by hand, then makes it the PO form. The active
// form decides which products are active in the reconciliation and in restock.

const FIELD =
  'h-9 rounded-lg border border-border bg-card px-2.5 text-sm outline-none transition-colors duration-150 [@media(hover:hover)]:hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40';

type Filter = 'all' | 'on' | 'off' | 'changes';

const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'}) : null);

export function PoFormPage({data, company, canEdit}: {data: PoFormView; company: string | null; canEdit: boolean}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  // Side by side (owner QA, Nov 30): the product picked on either side. `toPaper` / `toList`
  // bump when one side asks the other to bring it into view.
  const [selected, setSelected] = useState<string | null>(null);
  const [toPaper, setToPaper] = useState(0);
  const [toList, setToList] = useState(0);
  const [viewing, setViewing] = useState(false);
  const paper = data.paper;

  const current = data.current;
  const isDraft = current?.status === 'draft';
  const products = useMemo(() => data.products.map((p) => (p.item_code in overrides ? {...p, onForm: overrides[p.item_code]} : p)), [data.products, overrides]);
  const onCount = products.filter((p) => p.onForm).length;
  const changed = (p: PoFormProduct) => isDraft && Boolean(data.active) && p.onForm !== p.onActive;
  const byItem = useMemo(() => new Map(products.map((p) => [p.item_code, p])), [products]);
  const stateOf = useCallback((item: string): MarkState | null => {
    const p = byItem.get(item);
    return p ? (p.onForm ? 'on' : 'off') : null;
  }, [byItem]);
  const nameOf = useCallback((item: string) => byItem.get(item)?.name ?? item, [byItem]);
  const pageOf = useMemo(
    () => new Map(paper?.kind === 'sheet' ? paper.marks.flatMap((m) => (m.item ? [[m.item, m.page] as const] : [])) : []),
    [paper],
  );
  const changes = products.filter(changed);

  // A product switched while a filter is on stays where it is until the filter or search changes (Dec 10 motion pass,
  // part 3): it used to vanish from "On the form" under the pointer the moment it was switched off, so a mis-tap
  // couldn't be put back. The counts still move at once.
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [keptFor, setKeptFor] = useState(`${filter}|${q}`);
  if (keptFor !== `${filter}|${q}`) {
    setKeptFor(`${filter}|${q}`);
    setKept(new Set());
  }
  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return products.filter(
      (p) =>
        (filter === 'all' || kept.has(p.item_code) || (filter === 'on' && p.onForm) || (filter === 'off' && !p.onForm) || (filter === 'changes' && changed(p))) &&
        (!needle || p.name.toLowerCase().includes(needle) || p.item_code.toLowerCase().includes(needle) || p.line.toLowerCase().includes(needle)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, filter, q, isDraft, kept]);
  const groups = useMemo(() => {
    const m = new Map<string, PoFormProduct[]>();
    for (const p of visible) m.set(p.line, [...(m.get(p.line) ?? []), p]);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [visible]);

  const run = (fn: () => Promise<{ok: boolean; error?: string}>, done?: string, after?: () => void) => {
    setError(null);
    setNote(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.error ?? 'Something went wrong.');
        return;
      }
      if (done) setNote(done);
      after?.();
      router.refresh();
    });
  };

  const toggle = (p: PoFormProduct, on: boolean) => {
    if (!current) return;
    setOverrides((o) => ({...o, [p.item_code]: on}));
    if (filter !== 'all') setKept((k) => new Set([...k, p.item_code]));
    setError(null);
    start(async () => {
      const res = await setPoFormItemAction({company, form: current.id, item: p.item_code, on});
      if (!res.ok) {
        setOverrides((o) => ({...o, [p.item_code]: !on}));
        setError(res.error);
      }
    });
  };

  return (
    // Bands 40px apart (Nov 25: the page read as cramped); related pieces stay close inside each band.
    // The title and view switcher come from the Reconcile frame (app/stock/(reconcile)/layout).
    <div className="flex min-w-0 flex-col gap-10 pb-16">

      {!data.configured && (
        <div className="rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">The database isn&apos;t connected on this environment.</div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <ActiveCard
          active={data.active}
          onCount={data.active && current?.id === data.active.id ? onCount : products.filter((p) => p.onActive).length}
          total={products.length}
          onView={paper && data.active && current?.id === data.active.id ? () => setViewing(true) : undefined}
        />
        {canEdit ? <Dropzone company={company} onDone={(id) => router.push(`/stock/po-form?form=${id}`)} /> : <ReadOnlyNote />}
      </div>

      {(error || note || (isDraft && current) || (current && current.unmatched.length > 0)) && (
      <div className="flex flex-col gap-4">
      {(error || note) && (
        <p role={error ? 'alert' : 'status'} className={cn('rounded-lg px-3 py-2 text-sm', error ? '' : 'text-muted-foreground')} style={error ? {color: ink('var(--status-crit)'), background: tint('var(--status-crit)', 10)} : undefined}>
          {error ?? note}
        </p>
      )}

      {isDraft && current && (
        <DraftBanner
          form={current}
          onCount={onCount}
          diff={data.active ? {added: changes.filter((p) => p.onForm).length, dropped: changes.filter((p) => !p.onForm).length} : null}
          pending={pending}
          canEdit={canEdit}
          onActivate={() => run(() => activatePoFormAction({company, form: current.id}), 'This is now the PO form. Reconciliation and restock use it from now on.', () => router.replace('/stock/po-form'))}
          onDiscard={() => run(() => discardPoFormDraftAction({company, form: current.id}), 'Draft discarded.', () => router.replace('/stock/po-form'))}
          onShowChanges={() => setFilter('changes')}
        />
      )}

      {current && current.unmatched.length > 0 && <Unmatched form={current} />}
      </div>
      )}

      {current ? (
        <section className="flex flex-col gap-5" aria-label="Products">
          <div className="flex flex-col gap-1">
            <h2 className="font-heading text-base font-semibold">Products on the form</h2>
            <p className="text-sm text-muted-foreground">
              {paper?.kind === 'sheet'
                ? 'Pick a highlighted line on the form to find its product, or a product to see where it’s printed. Switch it on or off from either side.'
                : 'Switch a product on or off to decide what counts as active.'}
            </p>
          </div>
          <div className={cn('grid grid-cols-[minmax(0,1fr)] items-start gap-6', paper && 'lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]')}>
            {paper && (
              // The form stays in view while the list scrolls beside it.
              <div className="min-w-0 lg:sticky lg:top-[4.25rem]">
                {paper.kind === 'sheet' ? (
                  <PoPaperView
                    paper={paper}
                    stateOf={stateOf}
                    nameOf={nameOf}
                    selected={selected}
                    seq={toPaper}
                    onPick={(item) => {
                      setSelected(item);
                      if (!visible.some((p) => p.item_code === item)) {
                        setFilter('all');
                        setQ('');
                      }
                      setToList((n) => n + 1);
                    }}
                    footer={
                      <PickedBar
                        product={selected ? (byItem.get(selected) ?? null) : null}
                        page={selected ? (pageOf.get(selected) ?? null) : null}
                        editable={canEdit && current.status !== 'superseded'}
                        onToggle={(p, on) => toggle(p, on)}
                        onClear={() => setSelected(null)}
                      />
                    }
                    className="h-[70vh] lg:h-[calc(100dvh-5.75rem)]"
                  />
                ) : (
                  <PoPdfView url={paper.fileUrl} className="h-[70vh] lg:h-[calc(100dvh-5.75rem)]" />
                )}
              </div>
            )}
            <div className="flex min-w-0 flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SegmentedControl<Filter> pill
                  ariaLabel="Show"
                  value={filter}
                  onChange={setFilter}
                  options={[
                    {value: 'all', label: 'All', count: products.length, hint: 'Every product in the catalog.'},
                    {value: 'on', label: 'On the form', count: onCount, dot: 'var(--status-good)', hint: 'Printed on this form, or switched on by hand. These count as active.'},
                    {value: 'off', label: 'Not on it', count: products.length - onCount, dot: 'var(--muted-foreground)', hint: 'Not printed, or switched off. These are being phased out and restock holds them.'},
                    ...(isDraft && data.active
                      ? [{value: 'changes' as const, label: 'Changes', count: changes.length, dot: 'var(--status-warn)', hint: 'Products this draft adds or drops against the form in use.'}]
                      : []),
                  ]}
                />
                <div className="relative max-sm:w-full">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <input
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Find a product, line or code"
                    aria-label="Find a product"
                    className={cn(FIELD, 'h-8 w-64 rounded-full pl-8 max-sm:w-full')}
                  />
                </div>
              </div>
              {groups.length === 0 ? (
                <Card>
                  <CardContent className="px-6 py-12 text-center text-sm text-muted-foreground">No products here.</CardContent>
                </Card>
              ) : (
                <LineList
                  key={`${filter}|${q.trim() ? 'q' : ''}`}
                  groups={groups}
                  openAll={filter !== 'all' || Boolean(q.trim())}
                  changed={changed}
                  editable={canEdit && current.status !== 'superseded'}
                  onToggle={toggle}
                  compact={Boolean(paper)}
                  pageOf={pageOf}
                  selected={selected}
                  focusSeq={toList}
                  onSelect={
                    paper?.kind === 'sheet'
                      ? (item) => {
                          setSelected(item);
                          setToPaper((n) => n + 1);
                        }
                      : undefined
                  }
                />
              )}
            </div>
          </div>
        </section>
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center gap-1 px-6 py-14 text-center">
            <p className="font-heading text-sm font-semibold">No PO form yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">Upload Nichido&apos;s PURCHASE ORDER FORM above. You&apos;ll review what was read before it counts.</p>
          </CardContent>
        </Card>
      )}

      {data.forms.length > 1 && <History forms={data.forms} currentId={current?.id ?? null} />}

      {viewing && paper && current && <PaperDialog paper={paper} fileName={current.file_name} stateOf={stateOf} nameOf={nameOf} onClose={() => setViewing(false)} />}
    </div>
  );
}

function ActiveCard({active, onCount, total, onView}: {active: PoFormRow | null; onCount: number | null; total: number; onView?: () => void}) {
  return (
    <Card className="gap-0 py-0">
      <CardContent className="flex h-full flex-col justify-between gap-7 p-6 sm:p-7">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl" style={{background: tint(active ? 'var(--status-good)' : 'var(--muted-foreground)'), color: ink(active ? 'var(--status-good)' : 'var(--muted-foreground)')}}>
            {active ? <CheckCircle2 className="size-5" /> : <FileSpreadsheet className="size-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-muted-foreground">Current PO form</p>
            <p className="mt-0.5 truncate font-heading text-base font-semibold">{active ? active.file_name : 'None yet'}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {active ? `In use since ${fmtDate(active.activated_at)}${active.activated_by ? ` · ${active.activated_by}` : ''}` : 'Until one is in use, every product that isn’t retired counts as active.'}
            </p>
          </div>
          {onView && (
            <Button type="button" variant="outline" size="sm" onClick={onView} className="ml-auto shrink-0 gap-1.5 rounded-full">
              <Eye aria-hidden className="size-3.5" />
              View PO form
            </Button>
          )}
        </div>
        {active && onCount != null && (
          <div className="flex flex-col gap-2">
            <div className="flex h-2 overflow-hidden rounded-full bg-muted">
              <span className="h-full rounded-full transition-[width] duration-300 ease-out" style={{width: `${(onCount / Math.max(1, total)) * 100}%`, background: 'var(--status-good)'}} />
            </div>
            <p className="flex justify-between text-xs text-muted-foreground tabular-nums">
              <span>
                <span className="font-heading text-sm font-semibold text-foreground">{onCount}</span> active
              </span>
              <span>
                <span className="font-heading text-sm font-semibold text-foreground">{total - onCount}</span> phasing out
              </span>
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Dropzone({company, onDone}: {company: string | null; onDone: (id: string) => void}) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const send = async (file: File | undefined) => {
    if (!file || busy) return;
    if (!/\.(xlsx|pdf)$/i.test(file.name)) {
      setErr('Upload the PO form as an Excel (.xlsx) or PDF file.');
      return;
    }
    setErr(null);
    setBusy(file.name);
    try {
      const body = new FormData();
      body.set('file', file);
      const res = await fetch(`/api/goldline/po-form?company=${encodeURIComponent(company ?? '')}`, {method: 'POST', body});
      const out = (await res.json().catch(() => ({}))) as {ok?: boolean; id?: string; error?: string};
      if (!res.ok || !out.id) throw new Error(out.error ?? 'The PO form could not be read.');
      onDone(out.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'The PO form could not be read.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        void send(e.dataTransfer.files?.[0]);
      }}
      className={cn(
        'relative flex min-h-[11rem] flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed px-6 py-7 text-center transition-[border-color,background-color] duration-150',
        drag ? 'border-primary bg-accent' : 'border-border bg-card/60',
      )}
    >
      {busy ? (
        <>
          <Loader2 className="size-6 animate-spin text-primary" aria-hidden />
          <p className="text-sm font-medium">Reading {busy}</p>
          <p className="text-xs text-muted-foreground">Matching each printed line to a product. A PDF takes up to a minute.</p>
        </>
      ) : (
        <>
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
            <UploadCloud className="size-5" aria-hidden />
          </span>
          <p className="text-sm">
            <span className="font-medium">Drop the new PO form here</span> <span className="text-muted-foreground">or</span>{' '}
            <button type="button" onClick={() => input.current?.click()} className="font-medium text-primary underline-offset-4 [@media(hover:hover)]:hover:underline">
              choose a file
            </button>
          </p>
          <p className="text-xs text-muted-foreground">Excel (.xlsx) or PDF. It opens as a draft for you to check first.</p>
          {err && (
            <p role="alert" className="mt-1 text-xs font-medium" style={{color: ink('var(--status-crit)')}}>
              {err}
            </p>
          )}
        </>
      )}
      <input ref={input} type="file" accept=".xlsx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => void send(e.target.files?.[0] ?? undefined)} />
    </div>
  );
}

function ReadOnlyNote() {
  return (
    <div className="flex items-center rounded-xl border border-border bg-muted/30 px-5 py-4 text-sm text-muted-foreground">
      Only a company-wide editor can upload a new PO form.
    </div>
  );
}

function DraftBanner({
  form,
  onCount,
  diff,
  pending,
  canEdit,
  onActivate,
  onDiscard,
  onShowChanges,
}: {
  form: PoFormRow;
  onCount: number;
  diff: {added: number; dropped: number} | null;
  pending: boolean;
  canEdit: boolean;
  onActivate: () => void;
  onDiscard: () => void;
  onShowChanges: () => void;
}) {
  const warn = 'var(--status-warn)';
  return (
    <section aria-label="Draft to review" className="flex flex-col gap-5 rounded-xl border p-6 md:flex-row md:items-center md:justify-between" style={{borderColor: tint(warn, 45), background: tint(warn, 7)}}>
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl" style={{background: tint(warn, 18), color: ink(warn)}}>
          {form.file_kind === 'pdf' ? <FileText className="size-5" /> : <FileSpreadsheet className="size-5" />}
        </span>
        <div>
          <p className="text-xs font-medium" style={{color: ink(warn)}}>
            Draft · not in use yet
          </p>
          <p className="font-heading text-base font-semibold">{form.file_name}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Read <span className="font-medium text-foreground tabular-nums">{form.lines_read}</span> printed lines into <span className="font-medium text-foreground tabular-nums">{onCount}</span> products
            {form.unmatched.length > 0 && (
              <>
                , <span className="font-medium text-foreground tabular-nums">{form.unmatched.length}</span> {form.unmatched.length === 1 ? 'line' : 'lines'} to check
              </>
            )}
            .
            {diff && (
              <>
                {' '}
                Against the current form:{' '}
                <button type="button" onClick={onShowChanges} className="font-medium text-foreground underline decoration-dotted underline-offset-4">
                  {diff.added} added · {diff.dropped} dropped
                </button>
                .
              </>
            )}
          </p>
        </div>
      </div>
      {canEdit && (
        <div className="flex shrink-0 gap-2">
          <Button variant="ghost" onClick={onDiscard} disabled={pending}>
            Discard
          </Button>
          <Button onClick={onActivate} disabled={pending} className="transition-transform duration-150 ease-out active:scale-[0.97]">
            {pending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
            Make this the PO form
          </Button>
        </div>
      )}
    </section>
  );
}

function Unmatched({form}: {form: PoFormRow}) {
  return (
    <Card className="gap-0 py-0">
      <CardContent className="flex flex-col gap-4 p-6">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" style={{color: 'var(--status-warn)'}} aria-hidden />
          <div>
            <p className="text-sm font-medium">
              {form.unmatched.length} printed {form.unmatched.length === 1 ? 'line' : 'lines'} didn&apos;t match a product
            </p>
            <p className="text-xs text-muted-foreground">A new product not in the catalog yet, or a different name. Switch the right product on below if it should count.</p>
          </div>
        </div>
        <ul className="flex flex-wrap gap-2">
          {form.unmatched.map((u, i) => (
            <li key={i} className="rounded-md border border-border bg-muted/40 px-2 py-1 text-xs">
              <span className="text-muted-foreground">{/^page/i.test(u.page) ? titleCase(u.page) : `Page ${u.page}`} · </span>
              {u.text}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

const PREVIEW = 8;

/**
 * The overview (Nov 25): each product line is a compact tile in a grid, so the page reads
 * at a glance instead of as one long, mostly empty list. Lines with something to decide
 * come first; lines fully on the form fold behind one row. A tile opens its products in a
 * side panel, so the overview never moves.
 */
type PickProps = {
  /** One column of products (beside the form) instead of a grid. */
  compact?: boolean;
  /** Where each product is printed, for its "Page 1" pin. */
  pageOf?: Map<string, string>;
  selected?: string | null;
  /** Bumped when the form asks the list to bring `selected` into view. */
  focusSeq?: number;
  onSelect?: (item: string) => void;
};

function LineList({
  groups,
  openAll,
  changed,
  editable,
  onToggle,
  compact,
  pageOf,
  selected = null,
  focusSeq = 0,
  onSelect,
}: {
  groups: Array<[string, PoFormProduct[]]>;
  openAll: boolean;
  changed: (p: PoFormProduct) => boolean;
  editable: boolean;
  onToggle: (p: PoFormProduct, on: boolean) => void;
} & PickProps) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(openAll ? groups.map(([l]) => l) : []));
  // Lines with something to decide (a product not on the form, or changed in a draft) come
  // first; lines fully on the form fold into one row. A filter or search shows everything.
  const look = (items: PoFormProduct[]) => items.some((p) => !p.onForm || changed(p));
  const attention = openAll ? groups : groups.filter(([, items]) => look(items));
  const settled = openAll ? [] : groups.filter(([, items]) => !look(items));
  const [showSettled, setShowSettled] = useState(false);
  const listed = [...attention, ...(showSettled ? settled : [])];

  // A line picked on the form: open its product line (and the folded ones if it's there),
  // then bring the product to the middle of the screen beside the form.
  useEffect(() => {
    if (!focusSeq || !selected) return;
    const line = groups.find(([, items]) => items.some((p) => p.item_code === selected))?.[0];
    if (!line) return;
    setOpen((o) => (o.has(line) ? o : new Set(o).add(line)));
    if (settled.some(([l]) => l === line)) setShowSettled(true);
    if (!window.matchMedia('(min-width: 1024px)').matches) return; // stacked: stay on the form
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The line opens (and may show all its products) over the next render: look for the row
    // each frame until it's there, then bring it to the middle.
    let raf = 0;
    let tries = 0;
    const find = () => {
      const el = document.querySelector(`[data-po-item="${CSS.escape(selected)}"]`);
      if (el) el.scrollIntoView({block: 'center', behavior: reduced ? 'auto' : 'smooth'});
      else if (tries++ < 30) raf = requestAnimationFrame(find);
    };
    raf = requestAnimationFrame(find);
    return () => cancelAnimationFrame(raf);
    // Only when the form asks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSeq]);
  const allOpen = listed.length > 0 && listed.every(([l]) => open.has(l));
  const flip = (line: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(line)) n.delete(line);
      else n.add(line);
      return n;
    });
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3 text-xs text-muted-foreground">
        <span>
          {openAll ? (
            <>
              <span className="font-medium text-foreground tabular-nums">{groups.length}</span> product {groups.length === 1 ? 'line' : 'lines'}
            </>
          ) : (
            <>
              <span className="font-medium text-foreground tabular-nums">{attention.length}</span> {attention.length === 1 ? 'line has' : 'lines have'} products not on the form
            </>
          )}
        </span>
        <button
          type="button"
          onClick={() => setOpen(allOpen ? new Set() : new Set(listed.map(([l]) => l)))}
          className="rounded-md px-2 py-1 font-medium transition-colors duration-150 [@media(hover:hover)]:hover:bg-muted [@media(hover:hover)]:hover:text-foreground"
        >
          {allOpen ? 'Collapse all' : 'Expand all'}
        </button>
      </div>
      <ul>
        {[...attention, ...(showSettled ? settled : [])].map(([line, items]) => (
          <LineRow
            key={line}
            line={line}
            items={items}
            open={open.has(line)}
            onOpen={() => flip(line)}
            changed={changed}
            editable={editable}
            onToggle={onToggle}
            compact={compact}
            pageOf={pageOf}
            selected={selected}
            focusSeq={focusSeq}
            onSelect={onSelect}
          />
        ))}
      </ul>
      {settled.length > 0 && (
        <button
          type="button"
          onClick={() => setShowSettled(!showSettled)}
          aria-expanded={showSettled}
          className="flex w-full items-center gap-4 border-t border-border bg-muted/20 px-5 py-3.5 text-left text-sm transition-colors duration-150 focus-visible:bg-muted/50 focus-visible:outline-none [@media(hover:hover)]:hover:bg-muted/40"
        >
          <CheckCircle2 aria-hidden className="size-4 shrink-0" style={{color: 'var(--status-good)'}} />
          <span className="flex-1">
            <span className="font-medium">{settled.length} lines</span> <span className="text-muted-foreground">are fully on the form ({settled.reduce((a, [, i]) => a + i.length, 0)} products)</span>
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
            {showSettled ? 'Hide them' : 'Show them'}
            <ChevronDown aria-hidden className={cn('size-3.5 transition-transform duration-200 ease-out', showSettled && 'rotate-180')} />
          </span>
        </button>
      )}
    </Card>
  );
}

function LineRow({
  line,
  items,
  open,
  onOpen,
  changed,
  editable,
  onToggle,
  compact,
  pageOf,
  selected = null,
  focusSeq = 0,
  onSelect,
}: {
  line: string;
  items: PoFormProduct[];
  open: boolean;
  onOpen: () => void;
  changed: (p: PoFormProduct) => boolean;
  editable: boolean;
  onToggle: (p: PoFormProduct, on: boolean) => void;
} & PickProps) {
  const [all, setAll] = useState(false);
  // A product picked on the form past the first few: show them all so it's there.
  useEffect(() => {
    if (focusSeq && selected && items.findIndex((p) => p.item_code === selected) >= PREVIEW) setAll(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSeq]);
  const on = items.filter((p) => p.onForm).length;
  const off = items.length - on;
  const changes = items.filter(changed).length;
  const shown = all ? items : items.slice(0, PREVIEW);
  const good = 'var(--status-good)';
  const warn = 'var(--status-warn)';
  const panel = `po-line-${line.replace(/[^a-z0-9]+/gi, '-')}`;
  return (
    <li className="border-b border-border/70 last:border-0">
      <button
        type="button"
        onClick={onOpen}
        aria-expanded={open}
        aria-controls={panel}
        className={cn(
          'group flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors duration-150 focus-visible:bg-muted/50 focus-visible:outline-none',
          open ? 'bg-muted/30' : '[@media(hover:hover)]:hover:bg-muted/30',
        )}
      >
        <ChevronRight aria-hidden className={cn('size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]', open && 'rotate-90')} />
        <span className="min-w-0 flex-1 truncate font-heading text-sm font-semibold" title={line}>
          {line}
        </span>
        <span className="hidden items-center gap-1.5 sm:flex">
          {changes > 0 && (
            <span className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={{color: ink(warn), background: tint(warn, 12)}}>
              {changes} changed
            </span>
          )}
          {off > 0 && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{off} not on it</span>}
        </span>
        <span className="flex w-28 shrink-0 flex-col items-end gap-1 sm:w-36">
          <span className="text-xs text-muted-foreground tabular-nums">
            <span className="font-medium text-foreground">{on}</span> of {items.length} on the form
          </span>
          <span aria-hidden className="h-1 w-full overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full transition-[width] duration-300 ease-out" style={{width: `${(on / Math.max(1, items.length)) * 100}%`, background: good}} />
          </span>
        </span>
      </button>
      {open && (
        <div id={panel} className="border-t border-border/60 bg-card px-5 pt-1 pb-4 pl-13 transition-[opacity,transform] duration-200 ease-out starting:-translate-y-1 starting:opacity-0 motion-reduce:transition-none">
          <ul className={cn('grid gap-x-10', !compact && 'sm:grid-cols-2 2xl:grid-cols-3')}>
            {shown.map((p) => (
              <ProductLine
                key={p.item_code}
                p={p}
                change={changed(p) ? (p.onForm ? 'added' : 'dropped') : null}
                editable={editable}
                onToggle={(v) => onToggle(p, v)}
                page={pageOf?.get(p.item_code) ?? null}
                picked={selected === p.item_code}
                onSelect={onSelect ? () => onSelect(p.item_code) : undefined}
              />
            ))}
          </ul>
          {items.length > PREVIEW && (
            <button
              type="button"
              onClick={() => setAll(!all)}
              aria-expanded={all}
              className="mt-2 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary transition-colors duration-150 [@media(hover:hover)]:hover:bg-muted"
            >
              {all ? 'Show fewer' : `Show all ${items.length}`}
              <ChevronDown aria-hidden className={cn('size-3.5 transition-transform duration-200 ease-out', all && 'rotate-180')} />
            </button>
          )}
        </div>
      )}
    </li>
  );
}

function ProductLine({
  p,
  change,
  editable,
  onToggle,
  page = null,
  picked = false,
  onSelect,
}: {
  p: PoFormProduct;
  change: 'added' | 'dropped' | null;
  editable: boolean;
  onToggle: (on: boolean) => void;
  /** The form page it's printed on, or null (not printed, or added by hand). */
  page?: string | null;
  picked?: boolean;
  /** Show it on the form. */
  onSelect?: () => void;
}) {
  const good = 'var(--status-good)';
  const crit = 'var(--status-crit)';
  const body = (
    <>
      <p className={cn('flex items-center gap-2 truncate text-sm', p.onForm ? 'font-medium' : 'text-muted-foreground')}>
        <span className="truncate" title={p.name}>
          {p.shade}
        </span>
        {change && (
          <span className="shrink-0 rounded-full px-1.5 py-px text-[10px] font-semibold tracking-wide uppercase" style={{color: ink(change === 'added' ? good : crit), background: tint(change === 'added' ? good : crit)}}>
            {change === 'added' ? 'Added' : 'Dropped'}
          </span>
        )}
        {p.retired && <span className="shrink-0 rounded-full bg-muted px-1.5 py-px text-[10px] font-medium text-muted-foreground">Retired</span>}
      </p>
      <p className="flex items-center gap-1.5 truncate text-[11px] text-muted-foreground">
        <span className="font-mono" title={p.onForm && !p.byHand && p.source ? `Read from “${p.source}”` : undefined}>
          {p.item_code}
        </span>
        {page ? (
          <>
            <span aria-hidden>·</span>
            <span className={cn('inline-flex items-center gap-0.5', onSelect && 'text-primary underline-offset-2 group-hover/pick:underline')}>
              <MapPin aria-hidden className="size-3" />
              {titlePage(page)}
            </span>
          </>
        ) : p.onForm && p.byHand ? (
          ' · Added by hand'
        ) : onSelect && !p.onForm ? (
          ' · Not printed'
        ) : null}
      </p>
    </>
  );
  return (
    <li
      data-po-item={p.item_code}
      // Owner QA (Nov 30): a row that can be shown on the form says so on hover: the row lifts
      // to a soft fill, the page pin underlines, and "Show on form" slides in from the right,
      // pointing left at the form. Hovering the switch doesn't light the row (it's a different action).
      className={cn(
        '-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-[background-color,box-shadow] duration-150 ease-out',
        onSelect && page && !picked && 'pointer-fine:has-[[data-pick]:hover]:bg-muted/60',
        picked && 'bg-primary/8 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_35%,transparent)]',
      )}
    >
      {onSelect && page ? (
        <button
          type="button"
          data-pick
          onClick={onSelect}
          aria-pressed={picked}
          aria-label={`${p.name}: show it on the form`}
          className="group/pick flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md text-left outline-none transition-transform duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.99] motion-reduce:active:scale-100"
        >
          <span className="min-w-0 flex-1">{body}</span>
          <span
            aria-hidden
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-full bg-background/70 px-2 py-0.5 text-[11px] font-medium text-primary shadow-xs ring-1 ring-border/60',
              'translate-x-1.5 opacity-0 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]',
              'pointer-fine:group-hover/pick:translate-x-0 pointer-fine:group-hover/pick:opacity-100 group-focus-visible/pick:translate-x-0 group-focus-visible/pick:opacity-100',
              picked && 'hidden',
              'motion-reduce:translate-x-0',
            )}
          >
            <ArrowLeft className="size-3" />
            Show on form
          </span>
        </button>
      ) : (
        <div className="min-w-0 flex-1">{body}</div>
      )}
      <Switch checked={p.onForm} disabled={!editable} onChange={onToggle} label={`${p.name} on the PO form`} />
    </li>
  );
}

/** Under the form: the product on the picked line, with its switch, so it can be decided right there. */
function PickedBar({
  product,
  page,
  editable,
  onToggle,
  onClear,
}: {
  product: PoFormProduct | null;
  page: string | null;
  editable: boolean;
  onToggle: (p: PoFormProduct, on: boolean) => void;
  onClear: () => void;
}) {
  return (
    <div className="flex min-h-14 items-center gap-3 border-t border-border px-4 py-2.5" aria-live="polite">
      {product ? (
        <>
          <span aria-hidden className="size-2 shrink-0 rounded-full" style={{background: product.onForm ? 'var(--status-good)' : 'var(--status-crit)'}} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" title={product.name}>
              {product.name}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              <span className="font-mono">{product.item_code}</span>
              {page ? ` · ${titlePage(page)}` : ''} · {product.onForm ? 'On the form' : 'Switched off'}
            </p>
          </div>
          <Switch checked={product.onForm} disabled={!editable} onChange={(on) => onToggle(product, on)} label={`${product.name} on the PO form`} />
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear the pick"
            className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors duration-150 pointer-fine:hover:bg-muted pointer-fine:hover:text-foreground"
          >
            <X aria-hidden className="size-3.5" />
          </button>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">Pick a highlighted line to see its product and switch it on or off.</p>
      )}
    </div>
  );
}

/** "View PO form": the form large, on its own. */
function PaperDialog({
  paper,
  fileName,
  stateOf,
  nameOf,
  onClose: onCloseProp,
}: {
  paper: NonNullable<PoFormView['paper']>;
  fileName: string;
  stateOf: (item: string) => MarkState | null;
  nameOf: (item: string) => string;
  onClose: () => void;
}) {
  const {closing, close} = useModalExit(onCloseProp);
  const titleId = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);
  return (
    <ModalShell closing={closing} onBackdropClick={close} labelledBy={titleId} panelClassName="flex h-[min(92dvh,64rem)] w-[min(96vw,76rem)] flex-col gap-3 rounded-2xl border border-border bg-popover p-4 shadow-lg">
      <div className="flex items-center gap-3 px-1">
        <FileSpreadsheet aria-hidden className="size-4 text-muted-foreground" />
        <h2 id={titleId} className="min-w-0 flex-1 truncate font-heading text-base font-semibold">
          {fileName}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors duration-150 pointer-fine:hover:bg-muted pointer-fine:hover:text-foreground"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      {paper.kind === 'sheet' ? (
        <PoPaperView paper={paper} stateOf={stateOf} nameOf={nameOf} selected={null} seq={0} className="min-h-0 flex-1" />
      ) : (
        <PoPdfView url={paper.fileUrl} className="min-h-0 flex-1" />
      )}
    </ModalShell>
  );
}

function Switch({checked, disabled, onChange, label}: {checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; label: string}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors duration-200 ease-out focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:cursor-default disabled:opacity-60',
        checked ? 'bg-primary' : 'bg-muted-foreground/25',
      )}
    >
      <span
        aria-hidden
        className="inline-block size-5 rounded-full bg-card shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
        style={{transform: `translateX(${checked ? 18 : 2}px)`}}
      />
    </button>
  );
}

function History({forms, currentId}: {forms: PoFormRow[]; currentId: string | null}) {
  const label: Record<PoFormRow['status'], string> = {draft: 'Draft', active: 'In use', superseded: 'Replaced'};
  return (
    <section aria-label="Earlier PO forms" className="flex flex-col gap-4">
      <h2 className="font-heading text-base font-semibold">All uploads</h2>
      <Card className="gap-0 py-0">
        <ul>
          {forms.map((f) => (
            <li key={f.id} className="border-b border-border/60 last:border-0">
              <Link
                href={`/stock/po-form?form=${f.id}`}
                className={cn('flex items-center gap-3 px-4 py-2.5 text-sm transition-colors duration-150 [@media(hover:hover)]:hover:bg-muted/40', f.id === currentId && 'bg-muted/40')}
              >
                {f.file_kind === 'pdf' ? <FileText className="size-4 text-muted-foreground" /> : <FileSpreadsheet className="size-4 text-muted-foreground" />}
                <span className="min-w-0 flex-1 truncate font-medium">{f.file_name}</span>
                <span className="text-xs text-muted-foreground">{fmtDate(f.uploaded_at)}</span>
                <span
                  className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                  style={f.status === 'active' ? {color: ink('var(--status-good)'), background: tint('var(--status-good)')} : f.status === 'draft' ? {color: ink('var(--status-warn)'), background: tint('var(--status-warn)')} : undefined}
                >
                  <span className={f.status === 'superseded' ? 'text-muted-foreground' : undefined}>{label[f.status]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
