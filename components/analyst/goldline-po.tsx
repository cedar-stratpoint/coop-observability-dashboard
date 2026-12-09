'use client';

// Goldline · one purchase order (F12), laid out like Nichido's paper PURCHASE ORDER FORM:
// No., TO, FROM (Beauty Consultant, Store, Code, Date, Module), then QTY | DESCRIPTION
// grouped by product line with the shades under each line. The admin section sits to the
// right on screen: item code, price, amount, the owner's decision from the Restock run
// (F11) and its remark, and the received qty and date. The PO doesn't decide anything: its
// lines shipped when it was made, and lines rejected on the run show struck through.
// Printing gives the paper layout in two columns, without prices or rejected lines.

import {Fragment, useMemo, useState, useTransition} from 'react';
import Link from 'next/link';
import {ReturnLink} from '@/components/analyst/back-nav';
import {useRouter} from 'next/navigation';
import {InfoTip} from '@/components/analyst/info-tip';
import {CalendarDays, CheckCheck, Loader2, Printer, Save} from 'lucide-react';
import type {PoLine, PurchaseOrder, RejectedLine} from '@/src/goldline-po-data';
import {groupByProductLine, receiveError} from '@/src/goldline-po';
import {receivePoLinesAction, setPoModuleAction} from '@/app/stock/actions';
import {Button} from '@/components/ui/button';
import {Card, CardContent} from '@/components/ui/card';
import {fmtDay, peso, ToneChip} from '@/components/analyst/goldline-ops-shared';
import {money, PoStatusChip} from '@/components/analyst/goldline-po-shared';
import {DateField} from '@/components/analyst/date-field';
import {CODE, RowMenu} from '@/components/analyst/table-parts';
import {cn} from '@/lib/utils';
import {GL_PAGE} from '@/src/goldline-ui';

export type PoViewData = PurchaseOrder & {company: string | null; canEdit: boolean};

type Draft = {qty: string; date: string};
type Row = ({kind: 'line'} & PoLine) | ({kind: 'rejected'} & RejectedLine);

const RECEIVE_ERROR: Record<NonNullable<ReturnType<typeof receiveError>>, string> = {
  bad_qty: 'Received is a whole number, 0 or more.',
  over_qty: 'Received can’t be more than was sent.',
  bad_date: 'The date is between the day it was sent and today.',
};
// The owner's decision on the Restock run, as the PO's Line column shows it.
const DECISION_CHIP = {
  approved: {label: 'Approved', tone: 'var(--status-good)'},
  edited: {label: 'Edited', tone: 'var(--status-warn)'},
  rejected: {label: 'Rejected', tone: 'var(--status-crit)'},
} as const;
const num = (n: number) => n.toLocaleString('en-US');
const mostCommon = (xs: string[]): string | null => {
  const c = new Map<string, number>();
  for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1);
  let best: string | null = null;
  for (const [k, v] of c) if (best == null || v > (c.get(best) ?? 0)) best = k;
  return best;
};
const draftOf = (l: PoLine): Draft => ({qty: l.receivedQty == null ? '' : String(l.receivedQty), date: l.receivedOn ?? ''});

export function GoldlinePurchaseOrder({data}: {data: PoViewData}) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // One arrival date for the order (stock tables audit, Dec 9): a delivery nearly always comes on one
  // day, so every line takes it; a line that came another day sets its own from ⋯. Starts from the
  // date most saved lines already have. The save still writes each line's own date, as before.
  const savedDates = data.lines.map((l) => l.receivedOn).filter((d): d is string => Boolean(d));
  const commonDate = mostCommon(savedDates);
  const [orderDate, setOrderDate] = useState(commonDate ?? '');
  const [ownDate, setOwnDate] = useState<Set<string>>(() => new Set(data.lines.filter((l) => l.receivedOn && l.receivedOn !== commonDate).map((l) => l.id)));
  const sentOn = data.lines.reduce<string | null>((a, l) => (l.shippedOn && (!a || l.shippedOn > a) ? l.shippedOn : a), null);
  const showLine = data.rejected.length > 0 || data.lines.some((l) => l.decision !== 'approved');
  const showRemarks = data.rejected.some((r) => r.remark) || data.lines.some((l) => l.remark);

  const groups = useMemo(
    () => groupByProductLine<Row>([...data.lines.map((l) => ({kind: 'line' as const, ...l})), ...data.rejected.map((r) => ({kind: 'rejected' as const, ...r}))]),
    [data.lines, data.rejected],
  );
  const date = data.date;

  // Received edits that differ from what's saved, with any input problem per line.
  const changes = useMemo(() => {
    const out: Array<{line: PoLine; qty: number | null; date: string | null; problem: string | null}> = [];
    for (const l of data.lines) {
      const d = drafts[l.id];
      if (!d) continue;
      const saved = draftOf(l);
      if (d.qty === saved.qty && d.date === saved.date) continue;
      if (d.qty.trim() === '') {
        if (l.receivedQty != null) out.push({line: l, qty: null, date: null, problem: null});
        continue;
      }
      const qty = Number(d.qty);
      const err = receiveError({qty: l.qty, shippedOn: l.shippedOn}, Number.isFinite(qty) ? qty : -1, d.date || null, data.today);
      out.push({line: l, qty, date: d.date, problem: err ? RECEIVE_ERROR[err] : null});
    }
    return out;
  }, [drafts, data.lines, data.today]);
  const problems = changes.filter((c) => c.problem);

  const run = (fn: () => Promise<{ok: true} | {ok: false; error: string}>, ok: string, done?: () => void) => {
    setError(null);
    setNotice(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) return setError(res.error);
      setNotice(ok);
      done?.();
      router.refresh();
    });
  };
  const saveReceived = () => {
    if (problems.length) return setError(problems[0].problem);
    run(
      () => receivePoLinesAction({company: data.company, lines: changes.map((c) => ({id: c.line.id, qty: c.qty, date: c.qty == null ? null : c.date}))}),
      `Saved what was received on ${changes.length} ${changes.length === 1 ? 'line' : 'lines'}. It counts as delivered in the form vs. sales check.`,
      () => setDrafts({}),
    );
  };
  const setDraft = (l: PoLine, patch: Partial<Draft>) =>
    setDrafts((d) => {
      const cur = d[l.id] ?? draftOf(l);
      const next = {...cur, ...patch};
      // Typing a qty takes the order's arrival date (today if none is set yet), unless the line has its own.
      if (patch.qty !== undefined && patch.qty !== '' && !ownDate.has(l.id)) next.date = orderDate || data.today;
      return {...d, [l.id]: next};
    });
  // A new order date moves every line that has a received qty and no date of its own.
  const changeOrderDate = (iso: string) => {
    setOrderDate(iso);
    setDrafts((d) => {
      const out = {...d};
      for (const l of data.lines) {
        if (ownDate.has(l.id)) continue;
        const cur = d[l.id] ?? draftOf(l);
        if (cur.qty.trim() !== '') out[l.id] = {...cur, date: iso};
      }
      return out;
    });
  };
  // "Everything came": each line's Received is its ordered qty, on the order's date. Nothing saves yet.
  const markAllArrived = () => {
    const day = orderDate || data.today;
    if (!orderDate) setOrderDate(day);
    setDrafts((d) => {
      const out = {...d};
      for (const l of data.lines) {
        const cur = d[l.id] ?? draftOf(l);
        out[l.id] = {qty: String(l.qty), date: ownDate.has(l.id) && cur.date ? cur.date : day};
      }
      return out;
    });
  };
  const giveOwnDate = (l: PoLine) => {
    setOwnDate((s) => new Set(s).add(l.id));
    setDrafts((d) => {
      const cur = d[l.id] ?? draftOf(l);
      return {...d, [l.id]: {...cur, date: cur.date || orderDate || data.today}};
    });
  };
  const dropOwnDate = (l: PoLine) => {
    setOwnDate((s) => {
      const n = new Set(s);
      n.delete(l.id);
      return n;
    });
    setDrafts((d) => {
      const cur = d[l.id] ?? draftOf(l);
      return {...d, [l.id]: {...cur, date: cur.qty.trim() !== '' ? orderDate || data.today : cur.date}};
    });
  };
  const filled = data.lines.filter((l) => (drafts[l.id] ?? draftOf(l)).qty.trim() !== '').length;
  const lineProps = (l: PoLine) => ({
    line: l,
    canEdit: data.canEdit,
    pending,
    draft: drafts[l.id] ?? draftOf(l),
    today: data.today,
    ownDate: ownDate.has(l.id),
    orderDate,
    showLine,
    showRemarks,
    onDraft: (patch: Partial<Draft>) => setDraft(l, patch),
    onOwnDate: () => giveOwnDate(l),
    onDropOwnDate: () => dropOwnDate(l),
  });

  return (
    <div className={cn(GL_PAGE, 'min-w-0 *:min-w-0')}>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <nav aria-label="Breadcrumb" className="flex items-baseline gap-2 text-sm text-muted-foreground">
          {/* One list of orders now (Dec 9 first-glance plan, P3): back goes to it, as you left it. */}
          <ReturnLink listKey="orders" fallback="/stock/orders" className="underline-offset-4 hover:text-foreground hover:underline">
            Orders
          </ReturnLink>
          <span aria-hidden>/</span>
          <span className="font-mono text-foreground">{data.number}</span>
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer className="size-4" /> Print
          </Button>
        </div>
      </div>

      {(error || notice) && (
        <p role={error ? 'alert' : 'status'} className={cn('text-sm print:hidden', error ? 'text-destructive' : 'text-muted-foreground')}>
          {error ?? notice}
        </p>
      )}

      <Card className="overflow-visible py-0 print:hidden">
        <CardContent className="flex flex-col gap-5 p-5 sm:p-6">
          <FormHeader data={data} date={date} pending={pending} onModule={(module) => run(() => setPoModuleAction({company: data.company, id: data.id, module}), 'Module saved.')} />

          {/* The printed header stays as it is; the order's arrival sits in its own strip under it (owner, Dec 9). */}
          {/* Receive strip (Dec 10, owner: "the buttons aren't really positioned clearly"). Date, Mark all and Save
              were split between the top and the foot of the form; now they sit in one strip, pinned under the app
              header while the lines scroll, with Save as the one main button. The explainer lives in the ⓘ. */}
          {data.canEdit && data.lines.length > 0 && (
            <div className="sticky top-14 z-10 -mx-5 flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-border/70 bg-[color-mix(in_oklab,var(--muted)_55%,var(--card))] px-5 py-2.5 sm:-mx-6 sm:px-6">
              <span id="po-received-on" className="inline-flex items-center gap-1.5 text-sm font-medium">
                <CalendarDays className="size-4 text-muted-foreground" aria-hidden /> Received on
                <InfoTip text="What you record here counts as delivered on that day: in that month's form vs. sales check and on the Inventory board, in place of the form's Delivery column." />
              </span>
              <DateField labelId="po-received-on" value={orderDate} onChange={changeOrderDate} allowFuture={false} min={sentOn ?? undefined} />
              {filled < data.lines.length && (
                <Button size="sm" variant="outline" onClick={markAllArrived} disabled={pending} title="Fills each line's Received with what was ordered, on this date. You can still change any line before saving.">
                  <CheckCheck className="size-4" /> Mark all {data.lines.length} arrived
                </Button>
              )}
              <span className="ml-auto flex items-center gap-3">
                <span className="text-xs text-muted-foreground tabular-nums">
                  {num(filled)} of {num(data.lines.length)} filled
                </span>
                <Button size="sm" onClick={saveReceived} disabled={pending || !changes.length} title={changes.length ? `Saves ${changes.length} changed line${changes.length === 1 ? '' : 's'}.` : 'Nothing changed yet.'}>
                  {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save received{changes.length ? ` (${changes.length})` : ''}
                </Button>
              </span>
            </div>
          )}

          <div className="-mx-5 overflow-x-auto max-md:hidden sm:-mx-6">
            <table className="w-full min-w-[48rem] border-collapse text-sm tabular-nums">
              <thead>
                <tr className="border-y border-foreground/70 text-left text-[11px] tracking-wide whitespace-nowrap uppercase">
                  <th className="w-14 py-2 pr-3 pl-5 text-center font-semibold sm:pl-6">Qty.</th>
                  <th className="py-2 pr-3 font-semibold">Description</th>
                  <th className={cn(ADMIN, 'pl-3 font-medium text-muted-foreground')}>Item code</th>
                  <th className={cn(ADMIN, 'text-right font-medium text-muted-foreground')}>Price</th>
                  <th className={cn(ADMIN, 'text-right font-medium text-muted-foreground')}>Amount</th>
                  {showLine && <th className={cn(ADMIN, 'font-medium text-muted-foreground')}>Line</th>}
                  {showRemarks && <th className={cn(ADMIN, 'font-medium text-muted-foreground')}>Remarks</th>}
                  <th className={cn(ADMIN, 'text-right font-medium text-muted-foreground')}>Received</th>
                  <th className={cn(ADMIN, 'w-10 pr-5 sm:pr-6')}>
                    <span className="sr-only">More</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g.line}>
                    <tr>
                      <td />
                      <td className="pt-3 pr-3 pb-1 font-semibold">{g.line}</td>
                      <td colSpan={5 + Number(showLine) + Number(showRemarks)} className={cn(ADMIN_BG, 'pt-3 pb-1')} />
                    </tr>
                    {g.items.map((r) =>
                      r.kind === 'rejected' ? (
                        <RejectedRow key={r.recommendationId} line={r} showLine={showLine} showRemarks={showRemarks} />
                      ) : (
                        <LineRow key={r.id} {...lineProps(r)} />
                      ),
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone (Dec 9): the table was 960px in a 358px box with Received off screen. A card per line. */}
          <ul aria-label="Lines" className="-mx-5 flex flex-col md:hidden">
            {groups.map((g) => (
              <Fragment key={g.line}>
                <li className="border-b border-border/60 px-5 pt-3 pb-1.5 text-sm font-semibold">{g.line}</li>
                {g.items.map((r) =>
                  r.kind === 'rejected' ? (
                    <li key={r.recommendationId} className="flex items-center justify-between gap-3 border-b border-border/50 px-5 py-2.5 text-sm text-muted-foreground">
                      <span className="line-through">{r.shade}</span>
                      <ToneChip tone={DECISION_CHIP.rejected.tone}>{DECISION_CHIP.rejected.label}</ToneChip>
                    </li>
                  ) : (
                    <LineCard key={r.id} {...lineProps(r)} />
                  ),
                )}
              </Fragment>
            ))}
          </ul>

          <div className="flex justify-end border-t border-foreground/70 pt-4">
            <p className="text-sm">
              Approved total <span className="ml-2 font-heading text-lg font-semibold tabular-nums">{peso(data.approvedTotal)}</span>
            </p>
          </div>
        </CardContent>
      </Card>

      <PrintForm data={data} date={date} />
    </div>
  );
}

// The admin section: tinted so the paper form's own columns read on their own.
const ADMIN_BG = 'bg-muted/45';
const ADMIN = cn(ADMIN_BG, 'py-2 pr-3');
const CELL = cn(ADMIN_BG, 'py-2 pr-3 align-middle');
const INPUT =
  'h-7 rounded-md border border-border bg-background px-2 text-sm text-foreground tabular-nums outline-none transition-colors hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-50';

function FormHeader({data, date, pending, onModule}: {data: PoViewData; date: string; pending: boolean; onModule: (m: string | null) => void}) {
  const [module, setModule] = useState(data.module ?? '');
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b-2 border-foreground pb-2">
        <span className="font-mono text-xs font-semibold tracking-[0.14em]">NICHIDO COSMETICS</span>
        <h1 className="font-heading text-lg font-bold tracking-[0.06em]">PURCHASE ORDER FORM</h1>
        <span className="flex items-baseline gap-2 font-mono text-sm">
          No. <span className="text-lg font-semibold text-primary">{data.number}</span>
        </span>
      </div>
      <dl className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-end gap-x-3 gap-y-3 text-sm">
        <dt className="pb-1 font-mono text-xs font-semibold tracking-wide">TO</dt>
        <dd className="border-b border-foreground/60 pb-1">Nichido warehouse</dd>
        <dt className="pb-5 font-mono text-xs font-semibold tracking-wide">FROM</dt>
        <dd className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-[1.6fr_1.4fr_0.7fr_0.8fr_1fr]">
          <Field label="Beauty Consultant" value={data.consultant ?? <span className="text-muted-foreground">Not on file</span>} />
          <Field label="Store" value={data.storeName ?? `Store ${data.storeCode}`} />
          <Field label="Code" value={<span className="font-mono">{data.storeCode}</span>} />
          <Field label="Date" value={fmtDay(date)} />
          <Field
            label="Module"
            value={
              data.canEdit ? (
                <input
                  id="po-module"
                  aria-label="Module"
                  value={module}
                  maxLength={80}
                  disabled={pending}
                  onChange={(e) => setModule(e.target.value)}
                  onBlur={() => module.trim() !== (data.module ?? '') && onModule(module.trim() || null)}
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  placeholder="Add"
                  className="w-full bg-transparent outline-none placeholder:text-muted-foreground/70 focus-visible:text-foreground"
                />
              ) : (
                data.module ?? ''
              )
            }
          />
        </dd>
      </dl>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {/* Record received (Dec 9 Motion page): the bar fills to its new value as the save lands, then the
            chip turns into its new state (Received in green once every line is in). */}
        <span key={data.status} className="duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] animate-in fade-in-0 zoom-in-95 motion-reduce:animate-none">
          <PoStatusChip status={data.status} />
        </span>
        <ReceivedBar received={data.lines.filter((l) => l.receivedQty != null).length} lines={data.lines.length} />
        <Link
          href={`/stock/restock?store=${encodeURIComponent(data.storeCode)}`}
          title={data.createdBy ? `Made by ${data.createdBy}` : undefined}
          className="underline-offset-4 hover:text-foreground hover:underline"
        >
          From the {data.cycle.endsWith('a') ? 'first' : 'second'} {new Date(`${data.cycle.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en-US', {month: 'long', timeZone: 'UTC'})} half on Restock
        </Link>
      </div>
    </div>
  );
}

/** How many lines are recorded, as a bar that glides to its new width after a save. */
function ReceivedBar({received, lines}: {received: number; lines: number}) {
  if (!lines) return null;
  const done = received === lines;
  return (
    <span className="inline-flex items-center gap-2" aria-label={`${received} of ${lines} lines received`}>
      <span aria-hidden className="relative h-1 w-20 overflow-hidden rounded-full bg-foreground/10">
        <span
          className="absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-[600ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
          style={{width: `${(received / lines) * 100}%`, background: done ? 'var(--status-good)' : 'var(--primary)'}}
        />
      </span>
      {!done && <span className="tabular-nums">{`${received} of ${lines} received`}</span>}
    </span>
  );
}

function Field({label, value}: {label: string; value: React.ReactNode}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="truncate border-b border-foreground/60 pb-1 font-medium">{value}</div>
      <div className="text-center text-[11px] text-muted-foreground">{label}</div>
    </div>
  );
}

type LineProps = {
  line: PoLine;
  canEdit: boolean;
  pending: boolean;
  draft: Draft;
  today: string;
  ownDate: boolean;
  orderDate: string;
  showLine: boolean;
  showRemarks: boolean;
  onDraft: (patch: Partial<Draft>) => void;
  onOwnDate: () => void;
  onDropOwnDate: () => void;
};

/** The line's received qty: a box while it can be edited, else what was saved. */
function ReceivedQty({line: l, canEdit, pending, draft, onDraft, wide}: Pick<LineProps, 'line' | 'canEdit' | 'pending' | 'draft' | 'onDraft'> & {wide?: boolean}) {
  if (canEdit) {
    return (
      <span className="inline-flex items-center gap-1.5">
        {l.short > 0 && draft.qty === String(l.receivedQty) && <span className="text-xs font-medium text-[var(--status-warn)]">{l.short} short</span>}
        <input
          id={`po-rcv-qty-${l.id}`}
          aria-label={`Received qty, ${l.name}`}
          inputMode="numeric"
          value={draft.qty}
          disabled={pending}
          onChange={(e) => onDraft({qty: e.target.value.replace(/[^\d]/g, '')})}
          placeholder="qty"
          className={cn(INPUT, 'text-right', wide ? 'h-9 w-20 text-base' : 'w-14')}
        />
      </span>
    );
  }
  if (l.receivedQty != null) {
    return (
      <span>
        {l.receivedQty}
        {l.short > 0 && <span className="ml-1.5 text-xs font-medium text-[var(--status-warn)]">{l.short} short</span>}
      </span>
    );
  }
  return <span className="text-xs text-muted-foreground">On the way</span>;
}

/** Under the name: the line's own arrival date, when it differs from the order's (or can be set). */
function OwnDate({line: l, canEdit, draft, ownDate, orderDate, today, onDraft, onDropOwnDate}: LineProps) {
  if (canEdit && ownDate) {
    return (
      <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span id={`po-own-date-${l.id}`}>Arrived on</span>
        <DateField labelId={`po-own-date-${l.id}`} value={draft.date || orderDate || today} onChange={(d) => onDraft({date: d})} allowFuture={false} min={l.shippedOn ?? undefined} className="h-7 text-xs" />
        <button type="button" onClick={onDropOwnDate} className="underline-offset-4 hover:text-foreground hover:underline">
          Use the order&apos;s date
        </button>
      </span>
    );
  }
  if (!canEdit && l.receivedOn && l.receivedOn !== orderDate) return <span className="block text-xs text-[var(--status-warn)]">Arrived {fmtDay(l.receivedOn)}</span>;
  return null;
}

function LineMenu({line: l, canEdit, ownDate, onOwnDate, onDropOwnDate}: LineProps) {
  if (!canEdit) return null;
  return (
    <RowMenu
      name={l.shade}
      items={[ownDate ? {label: "Use the order's date", icon: CalendarDays, onClick: onDropOwnDate} : {label: 'Arrived on another day…', icon: CalendarDays, onClick: onOwnDate}]}
    />
  );
}

function LineRow(props: LineProps) {
  const {line: l, showLine, showRemarks} = props;
  const d = DECISION_CHIP[l.decision];
  return (
    <tr className="border-b border-border/60">
      <td className="py-2 pr-3 pl-5 text-center align-middle font-mono text-base font-semibold text-primary sm:pl-6">{l.qty}</td>
      <td className="py-2 pr-3 pl-4 align-middle">
        <span className="text-muted-foreground" aria-hidden>
          -{' '}
        </span>
        {l.shade}
        <OwnDate {...props} />
      </td>
      <td className={cn(CELL, 'pl-3', CODE)}>{l.itemCode}</td>
      <td className={cn(CELL, 'text-right')}>{money(l.unitPrice)}</td>
      <td className={cn(CELL, 'text-right')}>{money(l.amount)}</td>
      {showLine && (
        <td className={cn(CELL, 'whitespace-nowrap')}>
          {/* Only a line that differs from Coop's number is marked (Dec 9: "Approved" sat on all 12). */}
          {l.decision !== 'approved' && (
            <span className="inline-flex items-center gap-1.5" title={l.shippedOn ? `Sent ${fmtDay(l.shippedOn)}, due ${fmtDay(l.arrivesOn)}` : undefined}>
              <ToneChip tone={d.tone}>{d.label}</ToneChip>
              {l.decision === 'edited' && l.suggested != null && <span className="text-xs text-muted-foreground line-through">{l.suggested}</span>}
            </span>
          )}
        </td>
      )}
      {showRemarks && <td className={cn(CELL, 'max-w-[24ch] text-xs text-muted-foreground')}>{l.remark ? <span className="italic">{l.remark}</span> : null}</td>}
      <td className={cn(CELL, 'text-right whitespace-nowrap')}>
        <ReceivedQty {...props} />
      </td>
      <td className={cn(CELL, 'pr-5 sm:pr-6')}>
        <LineMenu {...props} />
      </td>
    </tr>
  );
}

function LineCard(props: LineProps) {
  const {line: l} = props;
  return (
    <li className="flex flex-col gap-2 border-b border-border/50 px-5 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-sm">
          <span className="font-medium">{l.shade}</span>
          <span className={cn(CODE, 'block')}>
            {l.itemCode} · {money(l.unitPrice)}
            {l.decision === 'edited' && ' · Edited'}
          </span>
          <OwnDate {...props} />
        </div>
        <LineMenu {...props} />
      </div>
      <div className="flex items-center justify-between gap-3 text-sm tabular-nums">
        <span>
          <span className="text-xs text-muted-foreground">Ordered</span> <span className="font-mono text-base font-semibold text-primary">{l.qty}</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Received</span>
          <ReceivedQty {...props} wide />
        </span>
      </div>
    </li>
  );
}

/** A line the owner rejected on the run: not ordered, shown struck through with the remark. */
function RejectedRow({line: r, showLine, showRemarks}: {line: RejectedLine; showLine: boolean; showRemarks: boolean}) {
  return (
    <tr className="border-b border-border/60 text-muted-foreground">
      <td className="py-2 pr-3 pl-5 text-center align-middle font-mono text-base line-through sm:pl-6">{r.suggested ?? ''}</td>
      <td className="py-2 pr-3 pl-4 align-middle line-through">
        <span aria-hidden>- </span>
        {r.shade}
      </td>
      <td className={cn(CELL, 'pl-3', CODE)}>{r.itemCode}</td>
      <td className={cn(CELL, 'text-right')}>—</td>
      <td className={cn(CELL, 'text-right')}>—</td>
      {showLine && (
        <td className={CELL}>
          <ToneChip tone={DECISION_CHIP.rejected.tone}>{DECISION_CHIP.rejected.label}</ToneChip>
        </td>
      )}
      {showRemarks && <td className={cn(CELL, 'max-w-[24ch] text-xs')}>{r.remark ? <span className="italic">{r.remark}</span> : null}</td>}
      <td className={cn(CELL, 'text-right')}>—</td>
      <td className={cn(CELL, 'pr-5 sm:pr-6')} />
    </tr>
  );
}

/** The paper layout for printing: two QTY | DESCRIPTION columns, received beside each line. */
function PrintForm({data, date}: {data: PoViewData; date: string}) {
  const kept = data.lines;
  const groups = groupByProductLine(kept);
  // Split by line count so the two columns come out about even, never breaking a group.
  const total = kept.length + groups.length;
  const left: typeof groups = [];
  const right: typeof groups = [];
  let used = 0;
  for (const g of groups) {
    (used < total / 2 ? left : right).push(g);
    used += g.items.length + 1;
  }
  const col = (gs: typeof groups) => (
    <table className="w-full border-collapse text-[11pt]">
      <thead>
        <tr className="border-y border-black text-left text-[9pt] tracking-wide">
          <th className="w-12 py-1 text-center">QTY.</th>
          <th className="py-1">DESCRIPTION</th>
          <th className="w-12 py-1 text-center">RCVD</th>
        </tr>
      </thead>
      <tbody>
        {gs.map((g) => (
          <Fragment key={g.line}>
            <tr>
              <td />
              <td className="pt-2 font-bold">• {g.line}</td>
              <td />
            </tr>
            {g.items.map((l) => (
              <tr key={l.id} className="border-b border-black/20">
                <td className="py-0.5 text-center font-semibold">{l.qty}</td>
                <td className="py-0.5 pl-4">- {l.shade}</td>
                <td className="py-0.5 text-center">{l.receivedQty ?? ''}</td>
              </tr>
            ))}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
  return (
    <section aria-hidden className="po-print hidden bg-white p-6 text-black print:block">
      <div className="flex items-baseline justify-between border-b-2 border-black pb-1">
        <span className="text-[9pt] font-bold tracking-[0.14em]">NICHIDO COSMETICS</span>
        <span className="text-[14pt] font-bold tracking-[0.06em]">PURCHASE ORDER FORM</span>
        <span className="text-[11pt]">
          No. <b>{data.number}</b>
        </span>
      </div>
      <div className="mt-3 grid grid-cols-[3rem_1fr] gap-x-2 gap-y-2 text-[10pt]">
        <span className="font-bold">TO</span>
        <span className="border-b border-black">: Nichido warehouse</span>
        <span className="font-bold">FROM</span>
        <div className="grid grid-cols-[1.6fr_1.4fr_0.7fr_0.8fr_1fr] gap-x-3">
          {[
            [data.consultant ?? '', 'Beauty Consultant'],
            [data.storeName ?? `Store ${data.storeCode}`, 'Store'],
            [data.storeCode, 'Code'],
            [fmtDay(date), 'Date'],
            [data.module ?? '', 'Module'],
          ].map(([v, k]) => (
            <div key={k}>
              <div className="min-h-[1.2em] border-b border-black">{v}</div>
              <div className="text-center text-[8pt]">{k}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-6">
        {col(left)}
        {col(right)}
      </div>
      <div className="mt-10 grid grid-cols-3 gap-6 text-center text-[8pt]">
        <div className="border-t border-black pt-1">Prepared by</div>
        <div className="border-t border-black pt-1">Approved by</div>
        <div className="border-t border-black pt-1">Received by / date</div>
      </div>
    </section>
  );
}
