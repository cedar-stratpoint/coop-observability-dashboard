'use client';

// RET-17 Task 4 / RET-25: the Event leads list, status first. The status chip (= last contacted) is the way into the Log dialog for
// every lead with an email, Instagram or mobile; there is no separate Log button. Nothing is sent from Coop: Instagram opens
// instagram.com, email is a mailto link, mobile is copied. A lead with none of the three has a plain chip and reads "Unknown", never "Not contacted".
import {useEffect, useMemo, useRef, useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {Menu} from '@base-ui/react/menu';
import {ArrowUpRight, ChevronDown, CircleDashed, CircleHelp, Check, Copy, Download, FileText, Lock, OctagonX, Pencil, Plus, ShoppingBag, TriangleAlert} from 'lucide-react';
import {cn} from '@/lib/utils';
import {ATTEMPT_LIMIT, type ContactState, type ContactStatus} from '@/src/person-identity';
import {
  countCell,
  contactStatusLabel,
  countStates,
  igMarkTarget,
  inDayRange,
  leadHandle,
  leadPerson,
  leadsCsv,
  matchesLeadSearch,
  phDayShort,
  prizeTally,
  type SpinLead,
} from '@/src/spin-leads-types';
import {LeadsSummary} from '@/components/analyst/leads-summary';
import {copiedText, markOptions, primaryReach, type MarkKind, type MarkOption} from '@/src/lead-marks';
import {leadsSummary} from '@/src/leads-summary';
import {STATUS_CHOICES, STATUS_HIDDEN_KEY, bandView, litBand, byStatuses, hiddenText, isOnly, readHidden, shortcutView, customerView, shownFrom, stopView, writeHidden, type Band, type StatusView} from '@/src/lead-status-filter';
import {leadKey, type LeadMatch} from '@/src/lead-order-match';
import {fmtPhDate} from '@/src/crm-compute';
import {downloadCsv} from '@/src/csv';
import {BULK_MAX, hasLoggableKey, loggableKeys, restoreDay, type ContactOutcome} from '@/src/customer-contacts';
import {InfoTip} from '@/components/analyst/info-tip';
import {logContacts, removeCustomerTag, setAttempts, undoAttempts} from '@/src/customer-contacts-actions';
import {ATTEMPTS_SET_MAX, canSetAttempts, readAttemptsText} from '@/src/attempts-set';
import {instagramUrl} from '@/src/instagram';
import {isVoucherPrize} from '@/src/spin-leads-sync';
import {spinVoucherCsv, type SpinVoucherInfo} from '@/src/spin-voucher';
import {manilaDayKey} from '@/src/pos-sales-compute';
import {CopyButton} from './customer-profile';
import {FilterSelect} from './filter-select';
import {StatusChecklist} from './status-checklist';
import {CRIT_TINT, OUTCOME_UI, STOP_CHIP} from './contact-outcome-ui';
import {BulkLogBar, BULK_BAR_BTN} from './bulk-log-bar';
import {clickIntent, rowSelectHandlers} from '../../src/range-select';
import {bulkLoggedToast, useBulkSelection} from './use-bulk-selection';
import {ContactLogDialog} from './contact-log-dialog';
import {HandleEditPopover, handleSavedToast} from './handle-edit';
import {MENU_POPUP, RowMenu, RowMenuItems, type RowMenuItem} from './table-parts';
import {AddLeadDialog} from './add-lead-dialog';
import {ADDED_BY_HAND, addedByHand} from '@/src/spin-leads-add';
import {useToasts, ToastStack} from './toast-stack';
import {PagerBar, usePageSize} from './pager-bar';
import {PawsportCardButton} from './pawsport-dialog';
import {countPawsportStates, matchesPawsportFilter, pawsportLine, pawsportMatchable, pawsportState, type PawsportBadge, type PawsportFilter, type PawsportRead} from '@/src/pawsport';


/** What the leads page computes on the server per lead (leadKey): the website order since the spin and the contact status. */
export type LeadsContactsData = {
  vouchers: Record<string, SpinVoucherInfo>;
  statuses: Record<string, ContactStatus>;
  /** RET-18 P1: the lead's PawSport when they are the same person as a holder. */
  passports: Record<string, PawsportBadge>;
  /** RET-18 P1b: whether Shopify was read (and in full); not 'ok' = every lead's PawSport is Can't tell. */
  pawsportRead: Pick<PawsportRead, 'status' | 'incomplete'>;
};

/** RET-19: marks a lead the team added by hand (not collected at a booth). */
function HandChip({lead}: {lead: SpinLead}) {
  if (!addedByHand(lead)) return null;
  return (
    <span className="inline-flex shrink-0 items-center rounded-md border border-border bg-muted px-1.5 align-middle text-[10.5px] font-medium leading-5 text-muted-foreground" title={`Added by hand by ${lead.addedBy}`}>
      Added by hand
    </span>
  );
}

/** RET-18 P1: a small chip on a lead who holds a PawSport (same email or mobile as the Shopify holder). RET-20: it opens the pet card. */
function PawsportChip({badge}: {badge: PawsportBadge | undefined}) {
  if (!badge) return null;
  return (
    <PawsportCardButton
      badge={badge}
      title={pawsportLine(badge)}
      label={`View PawSport ${badge.number ?? '(no number)'}`}
      className="inline-flex shrink-0 items-center rounded-md border border-primary/25 bg-accent px-1.5 align-middle text-[10.5px] font-medium leading-5 text-accent-foreground transition-colors duration-150 hover:bg-[var(--sage)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      PawSport
    </PawsportCardButton>
  );
}

const UNKNOWN: ContactStatus = {state: 'unknown', lastAt: null, lastChannel: null, contacts: null, attempts: null, stop: false, lastReplyAt: null, customer: false, customerAt: null, streakAt: [], streakSetAt: null};
/** RET-18 P1b: a lead's PawSport state; no usable email or mobile (Instagram-only) can't be matched, so it reads unknown ("Can't tell"). */
const leadPawsport = (l: SpinLead, passports: LeadsContactsData['passports'], read: LeadsContactsData['pawsportRead']) =>
  pawsportState(passports[leadKey(l)], read, pawsportMatchable(leadPerson(l)));
/** A lead the team can log a contact for: at least one key the log accepts (a junk mobile or handle does not count). */
export const hasContactKey = (l: SpinLead): boolean => hasLoggableKey(l);

const STATE_TONE: Record<ContactState, string> = {
  not_contacted: 'border-[var(--amber-fg)]/30 bg-[var(--amber-bg)] text-[var(--bhr-warn)] dark:text-[var(--amber-fg)]',
  contacted: 'border-primary/25 bg-accent text-accent-foreground',
  replied: OUTCOME_UI.replied.chip,
  liked: OUTCOME_UI.liked.chip,
  private_account: OUTCOME_UI.private_account.chip,
  invalid_handle: OUTCOME_UI.invalid_handle.chip,
  unknown: 'border-dashed border-border bg-transparent text-muted-foreground',
};
const STATE_ICON: Record<ContactState, typeof Check> = {not_contacted: CircleDashed, contacted: Check, replied: OUTCOME_UI.replied.icon, liked: OUTCOME_UI.liked.icon, private_account: OUTCOME_UI.private_account.icon, invalid_handle: OUTCOME_UI.invalid_handle.icon, unknown: CircleHelp};

/**
 * The status chip: "Not contacted", "Contacted · Nov 20", "Liked · Nov 20", "Replied · Nov 21", "Wrong IG · Nov 20" or "Unknown". With `onLog` it is the Last
 * contacted control: a click opens the Log dialog for this person (a chosen day sets the last contacted date).
 */
export function StatusChip({status, onLog, name}: {status: ContactStatus; onLog?: () => void; name?: string}) {
  const Icon = STATE_ICON[status.state];
  const text = contactStatusLabel(status);
  const cls = cn(
    'inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full border px-2 text-[11px] font-medium tabular-nums',
    STATE_TONE[status.state],
  );
  if (!onLog) {
    return (
      <span className={cls} title={status.state === 'unknown' ? 'Unknown: no email, Instagram or mobile, or the contact log could not be read' : undefined}>
        <Icon className="size-3" aria-hidden />
        {text}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onLog}
      title="Log a contact, on the day it happened"
      aria-label={`${text}. Log a contact${name ? ` with ${name}` : ''}`}
      className={cn(cls, 'transition-[transform,box-shadow] duration-150 cursor-pointer hover:brightness-95 hover:ring-2 hover:ring-ring/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.97] motion-reduce:transition-none')}
    >
      <Icon className="size-3" aria-hidden />
      {text}
      <ChevronDown className="size-3 opacity-60" data-chip-chevron aria-hidden />
    </button>
  );
}

/**
 * RET-28: the Times contacted total, a plain number (red and bold at Stop); the phone card reads "3× contacted". A muted dash (table)
 * or nothing (`compact`, phone card) for Not contacted with nothing logged and Unknown. The Stop pill is `StopPill`, beside it.
 */
function AttemptsText({status, compact = false}: {status: ContactStatus; compact?: boolean}) {
  const c = countCell(status);
  if (c.kind === 'empty') return compact ? null : <span className="text-muted-foreground">—</span>;
  return (
    <span className={cn('whitespace-nowrap tabular-nums', c.stop && 'font-semibold text-[var(--status-crit)]')}>
      {c.n.toLocaleString()}
      {compact && '× contacted'}
    </span>
  );
}

/** RET-28: the small red "Stop" pill; why it is Stop shows on hover, keyboard focus and tap (aria-label "Stop: <reason>"). Null unless Stop. */
function StopPill({status}: {status: ContactStatus}) {
  const c = countCell(status);
  if (c.kind === 'empty' || !c.stop || !c.reason) return null;
  return (
    <InfoTip text={c.reason} label={`Stop: ${c.reason}`} triggerClassName={cn(STOP_CHIP, 'cursor-help hover:brightness-95')}>
      Stop
    </InfoTip>
  );
}

/**
 * RET-29: "Customer · Dec 14" (filled sage, no border); null unless tagged. RET-31: `compact` (the table's name line) is just "Customer",
 * the date in its tooltip, so the name keeps its room (owner: the name has priority).
 */
function CustomerTag({status, compact = false}: {status: ContactStatus; compact?: boolean}) {
  if (!status.customer) return null;
  const when = status.customerAt && Number.isFinite(Date.parse(status.customerAt)) ? phDayShort(status.customerAt) : null;
  const cls = 'inline-flex h-5 flex-none items-center gap-1 whitespace-nowrap rounded-full bg-[var(--sage)] px-2 text-[11px] font-medium text-accent-foreground';
  const tag = (
    <>
      <ShoppingBag className="size-3" aria-hidden />
      Customer{when && !compact ? ` · ${when}` : ''}
    </>
  );
  if (compact && when) {
    return (
      <InfoTip text={`Customer since ${when}`} label={`Customer since ${when}`} className="flex-none" triggerClassName={cn(cls, 'cursor-help')}>
        {tag}
      </InfoTip>
    );
  }
  return <span className={cls}>{tag}</span>;
}

/**
 * RET-23: the Times contacted cell as an editor. The count reads the same; a click (or Enter on it) opens a number field with Save and
 * Cancel. Enter saves, Esc or leaving the field cancels. On an error the editor stays open (the toast says why). No motion on
 * open: it is keyboard reachable and used often.
 */
function AttemptsEditor({status, name, compact = false, onSave}: {status: ContactStatus; name: string; compact?: boolean; onSave: (n: number) => Promise<boolean>}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [saving, startSaving] = useTransition();
  // Back to the cell after Save / Cancel / Esc, so a keyboard user is not dropped at the top of the page (not after a click
  // elsewhere: that click keeps its focus).
  const cell = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  useEffect(() => {
    if (!editing && refocus.current) cell.current?.focus();
    refocus.current = false;
  }, [editing]);
  function close() {
    refocus.current = true;
    setEditing(false);
  }
  // Prefill with the shown total (not the Stop streak): saving sets the total, so an untouched Save changes nothing.
  const current = status.contacts ?? 0;
  const read = readAttemptsText(value);
  const valid = typeof read === 'number';
  function open() {
    setValue(String(current));
    setEditing(true);
  }
  function save() {
    if (typeof read !== 'number' || saving) return;
    startSaving(async () => {
      if (await onSave(read)) close();
    });
  }
  if (!editing) {
    return (
      <button
        type="button"
        ref={cell}
        onClick={open}
        aria-label={`Edit times contacted for ${name}`}
        className="group inline-flex min-h-6 items-center gap-1 rounded-md text-left transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.97] motion-reduce:transition-none"
      >
        <AttemptsText status={status} compact={compact} />
        <Pencil className="size-3 shrink-0 text-muted-foreground opacity-60 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none" aria-hidden />
      </button>
    );
  }
  return (
    <span
      // Table: an overlay above the row (the column is narrower than the field + Save + Cancel), so nothing is pushed or overlapped
      // as text. Phone card: inline.
      className={cn('inline-flex items-center gap-1', compact ? 'justify-end' : 'absolute left-0 top-1/2 z-20 -translate-y-1/2 rounded-lg border bg-popover p-1 shadow-md')}
      data-attempts-editor
      onBlur={(e) => {
        if (!saving && !e.currentTarget.contains(e.relatedTarget as Node | null)) setEditing(false);
      }}
    >
      <input
        type="number"
        min={0}
        max={ATTEMPTS_SET_MAX}
        step={1}
        inputMode="numeric"
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            save();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            close();
          }
        }}
        aria-label={`Times contacted for ${name}, 0 to ${ATTEMPTS_SET_MAX}`}
        aria-invalid={!valid}
        className="h-7 w-14 rounded-md border border-input bg-background px-2 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 aria-[invalid=true]:border-destructive"
      />
      <button
        type="button"
        // Keeps focus in the field (Safari does not focus a clicked button, so the blur would cancel first).
        onMouseDown={(e) => e.preventDefault()}
        onClick={save}
        disabled={!valid || saving}
        className="inline-flex h-7 items-center rounded-md border border-primary/40 bg-primary/5 px-2 text-[11px] font-semibold text-primary transition-[background-color,transform] duration-150 hover:bg-primary/10 active:scale-[0.97] disabled:opacity-50 motion-reduce:transition-none"
      >
        Save
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={close}
        disabled={saving}
        className="inline-flex h-7 items-center rounded-md px-1.5 text-[11px] text-muted-foreground transition-[color,transform] duration-150 hover:text-foreground active:scale-[0.97] motion-reduce:transition-none"
      >
        Cancel
      </button>
    </span>
  );
}

/** The handle the lead originally gave when the team corrected it ("was @old"); null when not fixed. RET-31: no longer in the row; kept for the details view (Task 9). */
const wasOf = (l: SpinLead): string | null => (l.instagramFixed && l.instagram && l.instagramFixed !== l.instagram ? l.instagram : null);

/** An event as the page names it: its key as stored, except leads added with no event, which read "Added by hand" (as in Add lead). */
const eventLabel = (campaign: string | null): string => (campaign === ADDED_BY_HAND ? 'Added by hand' : (campaign ?? ''));

/** A muted "—" for a missing value: text, not a button, so there is nothing to click. */
const NoValue = () => <span className="text-muted-foreground">—</span>;

// RET-31: Lead and Contact are ALWAYS two lines of 22px, so every row is one height and each element sits at the same place on every row.
const TWO_LINES = 'grid min-w-0 grid-rows-[22px_22px] items-center';
const LINE = 'flex h-[22px] min-w-0 items-center';
// The phone card (`card`): the same lines, but every link and button is a 44px tap target.
const CARD_LINES = 'grid min-w-0 items-center';
const CARD_LINE = 'flex min-h-11 min-w-0 items-center';
/** A truncating link or copy button 44px tall on the phone card (the line box, so the ellipsis still works). */
const CARD_HIT = 'block leading-[44px]';

/**
 * RET-31 Lead cell. Line 1: the name (opens Instagram when there is a handle; "—" when none) and its chips, which never shrink.
 * Line 2 (12px, muted): the @handle link, struck through when logged as wrong, or "No handle"; the pencil fixes or adds it.
 */
function LeadLines({lead, status, badge, onEditHandle, card = false}: {lead: SpinLead; status: ContactStatus; badge: PawsportBadge | undefined; onEditHandle: (anchor: HTMLElement) => void; card?: boolean}) {
  const handle = leadHandle(lead);
  const ig = instagramUrl(handle);
  const wrong = status.state === 'invalid_handle';
  return (
    <div className={card ? CARD_LINES : TWO_LINES}>
      <span className={cn(card ? CARD_LINE : LINE, 'gap-2')}>
        {lead.name ? (
          ig ? (
            <a href={ig} target="_blank" rel="noopener noreferrer" className={cn('min-w-0 truncate text-sm font-medium text-primary underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none', card && CARD_HIT)}>
              {lead.name}
            </a>
          ) : (
            <span className="min-w-0 truncate text-sm font-medium">{lead.name}</span>
          )
        ) : (
          <NoValue />
        )}
        <HandChip lead={lead} />
        <PawsportChip badge={badge} />
        {/* The table's name line shows just "Customer" (the name has priority); the phone card has room for the date. */}
        <CustomerTag status={status} compact={!card} />
      </span>
      <span className={cn(card ? CARD_LINE : LINE, 'gap-0.5 text-xs text-muted-foreground')}>
        {handle && ig ? (
          <a
            href={ig}
            target="_blank"
            rel="noopener noreferrer"
            title={wrong ? 'Logged as wrong handle' : undefined}
            className={cn('min-w-0 truncate underline-offset-2 transition-colors duration-150 hover:text-primary hover:underline', wrong && 'line-through', card && CARD_HIT)}
          >
            @{handle}
          </a>
        ) : (
          <span>No handle</span>
        )}
        <FixPencil lead={lead} onEdit={onEditHandle} card={card} />
      </span>
    </div>
  );
}

type Push = (t: {kind: 'ok' | 'error'; text: string}) => void;

/** RET-31: a contact value that copies itself on click (Copied … toast); the full value is in the tooltip when it is cut short. Missing = "—". */
/** Copies a contact value and toasts "Copied …" (or why it could not). Shared by the Contact cell and the row's ⋯ menu. */
function copyValue(kind: 'email' | 'mobile', value: string, push: Push): Promise<void> | void {
  const blocked = () => push({kind: 'error', text: 'Copy blocked; select the text instead'});
  try {
    return navigator.clipboard.writeText(value).then(() => push({kind: 'ok', text: copiedText(kind, value)}), blocked);
  } catch {
    blocked();
  }
}

export function CopyValue({kind, value, push, card = false}: {kind: 'email' | 'mobile'; value: string | null; push: Push; card?: boolean}) {
  if (!value) return <NoValue />;
  const copy = () => copyValue(kind, value, push);
  return (
    <button
      type="button"
      onClick={copy}
      title={value}
      aria-label={`Copy ${kind} ${value}`}
      className={cn(
        '-mx-1 block min-w-0 max-w-[calc(100%+0.5rem)] cursor-copy truncate rounded-[5px] px-1 text-left transition-[background-color,transform] duration-150 hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.97] motion-reduce:transition-none',
        kind === 'mobile' && 'tabular-nums',
        card && CARD_HIT,
      )}
    >
      {value}
    </button>
  );
}

/** RET-31 Contact cell: line 1 the email, line 2 the mobile (12px, muted), each copied on click. */
function ContactLines({lead, push, card = false}: {lead: SpinLead; push: Push; card?: boolean}) {
  return (
    <div className={card ? CARD_LINES : TWO_LINES}>
      <span className={card ? CARD_LINE : LINE}>
        <CopyValue kind="email" value={lead.email} push={push} card={card} />
      </span>
      <span className={cn(card ? CARD_LINE : LINE, 'text-xs text-muted-foreground')}>
        <CopyValue kind="mobile" value={lead.mobile} push={push} card={card} />
      </span>
    </div>
  );
}

/** The pencil beside a handle (or "No handle"): opens the handle popover on it. Needs the lead's id (absent on a row read before the id was loaded). */
function FixPencil({lead, onEdit, card = false}: {lead: SpinLead; onEdit: (anchor: HTMLElement) => void; card?: boolean}) {
  if (!lead.leadId) return null;
  return (
    <button
      type="button"
      onClick={(e) => onEdit(e.currentTarget)}
      aria-haspopup="dialog"
      aria-label={`${leadHandle(lead) ? 'Edit' : 'Add'} Instagram handle for ${leadName(lead)}`}
      title={leadHandle(lead) ? 'Edit handle' : 'Add handle'}
      className={cn('inline-flex shrink-0 items-center justify-center rounded-md text-muted-foreground transition-[color,transform] duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.97]', card ? 'size-11' : 'size-6')}
    >
      <Pencil className="size-3" aria-hidden />
    </button>
  );
}

// RET-32: the row's mark options in the Mark menu, each with its outcome's icon and ink (Remove customer tag keeps the Customer look).
const MARK_UI: Record<MarkKind, {icon: typeof Check; ink: string}> = {
  invalid_handle: {icon: TriangleAlert, ink: OUTCOME_UI.invalid_handle.text},
  private_account: {icon: Lock, ink: OUTCOME_UI.private_account.text},
  customer: {icon: ShoppingBag, ink: OUTCOME_UI.customer.text},
  remove_customer: {icon: ShoppingBag, ink: OUTCOME_UI.customer.text},
};

/** The Mark menu's items from markOptions: an off mark is disabled with its reason; Remove customer tag calls onRemoveCustomer. */
export function markMenuItems(
  options: MarkOption[],
  {onMark, onRemoveCustomer}: {onMark: (kind: Exclude<MarkKind, 'remove_customer'>) => void; onRemoveCustomer: () => void},
): RowMenuItem[] {
  return options.map((o) => ({
    label: o.label,
    icon: MARK_UI[o.kind].icon,
    iconClassName: MARK_UI[o.kind].ink,
    disabled: o.reason !== null,
    hint: o.reason ?? undefined,
    onClick: () => (o.kind === 'remove_customer' ? onRemoveCustomer() : onMark(o.kind)),
  }));
}

/** The ⋯ menu's items: Copy email / mobile (off when missing), Edit or Add handle (when it can be edited), Details (when there is a view). */
export function moreMenuItems(lead: SpinLead, {push, onEditHandle, onDetails}: {push: Push; onEditHandle?: () => void; onDetails?: () => void}): RowMenuItem[] {
  const {email, mobile} = lead;
  const items: RowMenuItem[] = [
    {label: 'Copy email', icon: Copy, disabled: !email, onClick: () => (email ? copyValue('email', email, push) : undefined)},
    {label: 'Copy mobile', icon: Copy, disabled: !mobile, onClick: () => (mobile ? copyValue('mobile', mobile, push) : undefined)},
  ];
  if (onEditHandle) items.push({label: leadHandle(lead) ? 'Edit handle' : 'Add Instagram handle', icon: Pencil, onClick: onEditHandle});
  if (onDetails) items.push({label: 'Details', icon: FileText, onClick: onDetails});
  return items;
}

// The table's Actions column is 200px: Open IG 80 + Mark 70 + ⋯ 28 with 4px gaps fit on one line, the same x on every row.
// Phone card: each is a 44px tap target.
const REACH =
  'inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card text-xs font-semibold transition-[background-color,border-color,transform] duration-150 hover:border-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.97] motion-reduce:transition-none';
const MARK_TRIGGER =
  'inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card text-xs font-medium transition-[background-color,transform] duration-150 hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 data-[popup-open]:bg-muted motion-reduce:transition-none';

/** Open IG / Email (or an empty slot) · Mark ▾ · ⋯. Opening and copying only: nothing is sent from Coop. */
export function LeadRowActions({
  lead,
  status,
  marks,
  push,
  onMark,
  onRemoveCustomer,
  onEditHandle,
  onDetails,
  busy = false,
  card = false,
}: {
  lead: SpinLead;
  status: ContactStatus;
  /** markOptions for this row. */
  marks: MarkOption[];
  push: Push;
  onMark: (kind: Exclude<MarkKind, 'remove_customer'>) => void;
  onRemoveCustomer: () => void;
  /** Opens the handle popover on the given anchor; absent = the handle cannot be edited here (no lead id). */
  onEditHandle?: (anchor: HTMLElement) => void;
  /** Opens the lead's details; absent = no Details item. */
  onDetails?: () => void;
  busy?: boolean;
  card?: boolean;
}) {
  const who = leadName(lead);
  const reach = primaryReach(lead);
  const wrong = status.state === 'invalid_handle';
  const more = useRef<HTMLButtonElement>(null);
  // Edit handle hands focus to the popover, so the ⋯ menu must not pull it back to its trigger as it closes.
  const handOff = useRef(false);
  const size = card ? 'h-11 px-3.5' : 'h-7 w-full px-2';
  const items = moreMenuItems(lead, {
    push,
    onEditHandle: onEditHandle
      ? () => {
          handOff.current = true;
          if (more.current) onEditHandle(more.current);
        }
      : undefined,
    onDetails,
  });
  return (
    <span className={card ? 'flex flex-wrap items-center gap-2' : 'grid grid-cols-[80px_70px_28px] items-center gap-1'}>
      {reach?.kind === 'ig' ? (
        <a
          href={reach.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open @${leadHandle(lead)} on Instagram`}
          title={wrong ? 'Logged as wrong handle' : 'Open on Instagram'}
          className={cn(REACH, size, !card && 'w-[80px]', wrong && 'text-muted-foreground')}
        >
          Open IG
          <ArrowUpRight className="size-3 text-muted-foreground" aria-hidden />
        </a>
      ) : reach?.kind === 'email' ? (
        <a href={reach.href} aria-label={`Email ${lead.email}`} title="Write an email (opens your mail app)" className={cn(REACH, size, !card && 'w-[80px]')}>
          Email
          <ArrowUpRight className="size-3 text-muted-foreground" aria-hidden />
        </a>
      ) : card ? null : (
        <span data-reach-slot aria-disabled="true" title="No Instagram or email to open" className="h-7 w-[80px] rounded-md border border-dashed border-border">
          <span className="sr-only">No Instagram or email to open</span>
        </span>
      )}
      <Menu.Root>
        <Menu.Trigger disabled={busy} aria-label={`Mark ${who}`} className={cn(MARK_TRIGGER, size)}>
          Mark
          <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="start" sideOffset={4} className="z-50">
            <Menu.Popup className={cn(MENU_POPUP, 'min-w-56')}>
              <RowMenuItems items={markMenuItems(marks, {onMark, onRemoveCustomer})} />
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <RowMenu
        name={who}
        items={items}
        triggerRef={more}
        className={card ? 'size-11' : undefined}
        finalFocus={() => {
          const keep = !handOff.current;
          handOff.current = false;
          return keep;
        }}
      />
    </span>
  );
}

const leadName = (l: SpinLead): string => l.name ?? (leadHandle(l) ? `@${leadHandle(l)}` : (l.email ?? l.mobile ?? 'this lead'));

/** "2026-09-18" → "Sep 18" for the date filter. */
const dayShort = (key: string): string => new Date(`${key}T00:00:00Z`).toLocaleDateString('en-US', {timeZone: 'UTC', month: 'short', day: 'numeric'});

/** "Sep 20, 9:32 PM" (Manila). */
const stamp = (iso: string): string =>
  new Date(iso).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila'});

function websiteText(v: SpinVoucherInfo | undefined): {text: string; tone: 'good' | 'muted'} {
  if (v?.state === 'ordered') return {text: `Ordered ${fmtPhDate(v.orderAt)}`, tone: 'good'};
  if (v?.state === 'not_used') return {text: 'No order', tone: 'muted'};
  if (v?.state === 'no_email') return {text: 'No email to check', tone: 'muted'};
  return {text: 'Unknown', tone: 'muted'};
}

// RET-26 (P4): Stop is a flag across statuses, not a status, so it is its own shortcut and not a Status checkbox.
const STOP_LABEL = `${ATTEMPT_LIMIT}+ contacts, no reply`;

/** A quick filter beside the heading: one click = only that Status, again = back to the saved ticks. The count is the checklist's. */
function StatusToggle({on, onToggle, icon: Icon, label, count, crit = false}: {on: boolean; onToggle: () => void; icon: typeof CircleDashed; label: string; count: number; crit?: boolean}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] motion-reduce:transition-none',
        crit
          ? on
            ? 'border-[var(--status-crit)] bg-[var(--status-crit)] text-background hover:bg-[color-mix(in_oklab,var(--status-crit)_80%,var(--foreground))]'
            : cn(CRIT_TINT, 'hover:bg-[color-mix(in_oklab,var(--status-crit)_14%,transparent)]')
          : on
            ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90'
            : 'border-primary/40 bg-primary/5 text-primary hover:bg-primary/10',
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {label} <span className="tabular-nums opacity-80">({count.toLocaleString()})</span>
    </button>
  );
}

export function LeadsContacts({
  leads,
  matches,
  data,
  logRead,
  legacy = false,
  onLog,
  onDetails,
}: {
  leads: SpinLead[];
  matches?: Record<string, LeadMatch>;
  data: LeadsContactsData;
  /** False = the contact log could not be read: every status is Unknown. */
  logRead: boolean;
  /** The log was read without the Instagram / mobile columns: bulk logging keeps the email only, like the single log. */
  legacy?: boolean;
  onLog: (l: SpinLead) => void;
  /** RET-32/33: opens a lead's details (the ⋯ menu's Details); absent = no Details item. */
  onDetails?: (l: SpinLead) => void;
}) {
  const {vouchers, statuses, passports, pawsportRead} = data;
  const [page, setPage] = useState(1);
  const [size, setSize] = usePageSize('zoomy-leads-contacts');
  const [q, setQ] = useState('');
  const [event, setEvent] = useState('all');
  const [prize, setPrize] = useState('all');
  const [collectedFrom, setCollectedFrom] = useState('all');
  const [collectedTo, setCollectedTo] = useState('all');
  // RET-26 (P5): the ticked statuses. `saved` = the ticks remembered on this browser; a shortcut sets a temporary `shown`, and
  // turning it off returns to `saved`. Stop is a separate flag (P4), ANDed with the ticks; turning it on shows every status.
  const [shown, setShown] = useState<Set<ContactState>>(() => new Set(STATUS_CHOICES));
  const [saved, setSaved] = useState<Set<ContactState>>(() => new Set(STATUS_CHOICES));
  const [stopOnly, setStopOnly] = useState(false);
  const [customerOnly, setCustomerOnly] = useState(false);
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(STATUS_HIDDEN_KEY);
    } catch {
      /* blocked storage: show every status */
    }
    const next = shownFrom(readHidden(raw));
    setShown(next);
    setSaved(next);
  }, []);
  const [unused, setUnused] = useState(false);
  // RET-19: Source All / Booth / Added by hand; the add dialog; the row to flash after "Open lead".
  const [source, setSource] = useState<'all' | 'booth' | 'hand'>('all');
  const [adding, setAdding] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(null);
  // RET-18 P1b: PawSport All / Has / None / Can't tell. Unread Shopify = All, so a stale choice can't empty the list.
  const [psFilter, setPsFilter] = useState<PawsportFilter>('all');
  const psEffective: PawsportFilter = pawsportRead.status === 'ok' ? psFilter : 'all';
  const statusOf = (l: SpinLead): ContactStatus => statuses[leadKey(l)] ?? UNKNOWN;
  // RET-19 bulk: the selected leads (leadKey). A filter or search change clears it: the bar always says what it acts on.
  const [bulkOpen, setBulkOpen] = useState(false);
  // RET-22: how many of the selection were already at Stop when the bulk Log opened, for the toast ("· 2 already had 3+ contacts, no reply").
  const [bulkAtLimit, setBulkAtLimit] = useState(0);
  // RET-32: the handle popover: which lead, anchored where (the ✎ or the row's ⋯). A press on the open anchor closes it.
  const [editing, setEditing] = useState<{lead: SpinLead; anchor: HTMLElement} | null>(null);
  const editHandle = (lead: SpinLead) => (anchor: HTMLElement) => setEditing((cur) => (cur?.anchor === anchor ? null : {lead, anchor}));
  const router = useRouter();
  const {toasts, push, dismiss} = useToasts(10000);
  const [marking, startMarking] = useTransition();
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
    clear();
  };

  const prizes = useMemo(() => prizeTally(leads), [leads]);
  const events = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of leads) if (l.campaign) m.set(l.campaign, (m.get(l.campaign) ?? 0) + 1);
    return [...m];
  }, [leads]);
  const days = useMemo(() => [...new Set(leads.map((l) => manilaDayKey(l.collectedAt)))].sort().reverse(), [leads]);
  const voucherStats = useMemo(() => {
    const s = {winners: 0, ordered: 0, noEmail: 0, notUsed: 0, unknown: 0};
    for (const l of leads) {
      if (!isVoucherPrize(l.prize)) continue;
      const st = vouchers[leadKey(l)]?.state;
      s.winners++;
      if (st === 'ordered') s.ordered++;
      else if (st === 'no_email') s.noEmail++;
      else if (st === 'not_used') s.notUsed++;
      else s.unknown++;
    }
    return s;
  }, [leads, vouchers]);

  // Every filter but Status, so the Status counts say what each choice would show ("Not contacted 512").
  const scoped = useMemo(
    () =>
      leads
        .filter(
          (l) =>
            (!unused || vouchers[leadKey(l)]?.state === 'not_used') &&
            (source === 'all' || (source === 'hand') === addedByHand(l)) &&
            (event === 'all' || l.campaign === event) &&
            (prize === 'all' || l.prize === prize) &&
            inDayRange(manilaDayKey(l.collectedAt), collectedFrom, collectedTo) &&
            matchesLeadSearch(l, q),
        )
        // Newest first, so "Not contacted yet" starts with the freshest leads.
        .sort((a, b) => Date.parse(b.collectedAt) - Date.parse(a.collectedAt)),
    [leads, unused, vouchers, source, event, prize, collectedFrom, collectedTo, q],
  );
  // Status and PawSport each count over the other's choice, so every count says what picking it would show.
  const psScoped = useMemo(
    () => (psEffective === 'all' ? scoped : scoped.filter((l) => matchesPawsportFilter(psEffective, leadPawsport(l, passports, pawsportRead)))),
    [scoped, psEffective, passports, pawsportRead],
  );
  const counts = useMemo(() => countStates(psScoped, statuses), [psScoped, statuses]);
  const psCounts = useMemo(
    () => countPawsportStates(byStatuses(scoped, shown, stopOnly, statuses, customerOnly), (l) => leadPawsport(l, passports, pawsportRead)),
    [scoped, shown, stopOnly, customerOnly, statuses, passports, pawsportRead],
  );
  const filtered = useMemo(() => byStatuses(psScoped, shown, stopOnly, statuses, customerOnly), [psScoped, shown, stopOnly, customerOnly, statuses]);
  const filtering = filtered.length !== leads.length;

  const pageCount = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pageCount);
  const start = (current - 1) * size;
  const rows = filtered.slice(start, start + size);

  const {selected, clear, toggle, toggleRange, togglePage, allOnPage, pageBox} = useBulkSelection(rows, leadKey);
  // Only leads still shown count, so a stale key can never be logged.
  const chosen = useMemo(() => filtered.filter((l) => selected.has(leadKey(l))), [filtered, selected]);
  const canSelect = logRead;
  const chosenHandles = chosen.flatMap((l) => (leadHandle(l) ? [`@${leadHandle(l)}`] : []));
  // Task 9 / RET-21: one click logs "Wrong / can't find IG" or "Private IG" on Instagram, no dialog (the row's buttons, and the bulk bar for the selection).
  // Leads without a handle are skipped and counted by the server; a database without the Result column answers with its own
  // "not set up yet ... Nothing was saved." message, shown as a toast.
  const igOf = (l: SpinLead): string | null => loggableKeys({email: null, instagram: leadHandle(l), mobile: null}).instagram;
  // RET-24: customers are left out of both bulk marks (and Private IG leads out of Wrong IG), like the row buttons.
  const wrongTargets = chosen.filter((l) => igMarkTarget(statusOf(l).state, 'invalid_handle', statusOf(l).customer));
  const privateTargets = chosen.filter((l) => igMarkTarget(statusOf(l).state, 'private_account', statusOf(l).customer));
  const customerTargets = chosen.filter((l) => !statusOf(l).customer);
  // RET-32: the row's Mark menu; an off mark says why (markOptions mirrors the old row-button rules, igMarkShown included).
  const marksOf = (l: SpinLead): MarkOption[] => markOptions({handle: igOf(l), hasKey: hasContactKey(l), status: statusOf(l), logReady: logRead && !legacy});
  // RET-23 (P2): attempts can be set by hand where they are counted; the server checks the status again.
  const canEditAttempts = (l: SpinLead): boolean => logRead && !legacy && hasContactKey(l) && canSetAttempts(statusOf(l));
  async function saveAttempts(l: SpinLead, n: number): Promise<boolean> {
    const res = await setAttempts(leadPerson(l), n);
    if (!res.ok) {
      push({kind: 'error', text: res.error});
      return false;
    }
    const id = res.id;
    push({
      kind: 'ok',
      text: `Times contacted set to ${n} for ${leadName(l)}`,
      action: {
        label: 'Undo',
        onClick: () => {
          void undoAttempts(id).then((r) => {
            push(r.ok ? {kind: 'ok', text: `Times contacted for ${leadName(l)} restored`} : {kind: 'error', text: r.error});
            if (r.ok) router.refresh();
          });
        },
      },
    });
    router.refresh();
    return true;
  }
  // The pill sits beside the editor button, not inside it (no button in a button).
  const attemptsFor = (l: SpinLead, compact = false) => (
    <span className="relative inline-flex items-center gap-1.5">
      {canEditAttempts(l) ? <AttemptsEditor status={statusOf(l)} name={leadName(l)} compact={compact} onSave={(n) => saveAttempts(l, n)} /> : <AttemptsText status={statusOf(l)} compact={compact} />}
      <StopPill status={statusOf(l)} />
    </span>
  );
  function markOutcome(people: SpinLead[], outcome: Extract<ContactOutcome, 'invalid_handle' | 'private_account' | 'customer'>, clearAfter = false) {
    startMarking(async () => {
      const res = await logContacts(people.map((l) => {
        const p = leadPerson(l);
        return {email: p.email, instagram: p.instagram, mobile: p.mobile};
      }), {channel: outcome === 'customer' ? 'other' : 'instagram', outcome}, legacy);
      if (!res.ok) return push({kind: 'error', text: res.error});
      if (clearAfter) clear();
      bulkLoggedToast(res, push, () => router.refresh());
      router.refresh();
    });
  }
  // RET-34: removes a lead's Customer tag (every Customer mark behind it); Undo logs one back on the day the newest was.
  function removeCustomer(l: SpinLead) {
    startMarking(async () => {
      const p = leadPerson(l);
      const res = await removeCustomerTag(p);
      if (!res.ok) return push({kind: 'error', text: res.error});
      const name = leadName(l);
      push({
        kind: 'ok',
        text: `Customer tag removed from ${name}`,
        action: {
          label: 'Undo',
          onClick: () => {
            void logContacts([{email: p.email, instagram: p.instagram, mobile: p.mobile}], {channel: 'other', outcome: 'customer', contactedAt: restoreDay(res.newestAt)}, legacy).then((r) => {
              push(r.ok ? {kind: 'ok', text: `Customer tag back on ${name}`} : {kind: 'error', text: r.error});
              if (r.ok) router.refresh();
            });
          },
        },
      });
      router.refresh();
    });
  }
  const rowActions = (l: SpinLead, card = false) => (
    <LeadRowActions
      lead={l}
      status={statusOf(l)}
      marks={marksOf(l)}
      push={push}
      onMark={(kind) => markOutcome([l], kind)}
      onRemoveCustomer={() => removeCustomer(l)}
      onEditHandle={l.leadId ? editHandle(l) : undefined}
      onDetails={onDetails ? () => onDetails(l) : undefined}
      busy={marking}
      card={card}
    />
  );
  function onBulkLogged(res: {logged: number; skipped: number; noInstagram?: number; ids: string[]}) {
    setBulkOpen(false);
    clear();
    bulkLoggedToast(res, push, () => router.refresh(), bulkAtLimit);
  }

  // "Open lead" from the duplicate warning: clear every filter, go to the page that holds it, then scroll to it and flash it.
  function openLead(lead: SpinLead) {
    setAdding(false);
    setQ('');
    setEvent('all');
    setPrize('all');
    setCollectedFrom('all');
    setCollectedTo('all');
    setShown(new Set(STATUS_CHOICES));
    setStopOnly(false);
    setCustomerOnly(false);
    setPsFilter('all');
    setUnused(false);
    setSource('all');
    clear();
    const order = [...leads].sort((a, b) => Date.parse(b.collectedAt) - Date.parse(a.collectedAt));
    setPage(Math.floor(order.findIndex((l) => leadKey(l) === leadKey(lead)) / size) + 1);
    setHighlight(leadKey(lead));
  }
  useEffect(() => {
    if (!highlight) return;
    const els = [...document.querySelectorAll<HTMLElement>('[data-lead-key]')].filter((el) => el.dataset.leadKey === highlight && el.offsetParent !== null);
    els[0]?.scrollIntoView({block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
    const t = setTimeout(() => setHighlight(null), 3000);
    return () => clearTimeout(t);
  }, [highlight]);

  const handles = filtered.flatMap((l) => (leadHandle(l) ? [`@${leadHandle(l)}`] : []));
  const emails = filtered.flatMap((l) => (l.email ? [l.email] : []));
  const mobiles = filtered.flatMap((l) => (l.mobile ? [l.mobile] : []));
  const exportCsv = () => {
    const asOf = new Date().toISOString();
    if (unused) {
      // RET-13B's export, unchanged: the voucher winners with no website order since.
      const lastOf = (l: SpinLead) => (statusOf(l).state === 'unknown' ? null : statusOf(l).lastAt);
      downloadCsv(`spin-voucher-winners (${filtered.length}).csv`, spinVoucherCsv(filtered.map((l) => ({lead: l, state: vouchers[leadKey(l)]?.state ?? null, orderAt: vouchers[leadKey(l)]?.orderAt ?? null, lastContactAt: lastOf(l)})), asOf));
    } else downloadCsv(`event-leads (${filtered.length}).csv`, leadsCsv(filtered, statuses, vouchers, asOf));
  };
  const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
  // RET-26: a checkbox change is remembered on this browser; a shortcut is a temporary view over the saved ticks.
  const tick = (next: Set<ContactState>) => {
    reset(setShown)(next);
    setSaved(next);
    try {
      window.localStorage.setItem(STATUS_HIDDEN_KEY, writeHidden(new Set(STATUS_CHOICES.filter((s) => !next.has(s)))));
    } catch {
      /* blocked storage: the ticks hold until reload */
    }
  };
  // A shortcut or Stop sets a temporary view (not saved); see shortcutView / stopView.
  const view = (v: StatusView) => {
    reset(setShown)(v.shown);
    setStopOnly(v.stopOnly);
    setCustomerOnly(v.customerOnly);
  };
  // RET-30: the summary bars. Collected is the "everything" view, so it is only lit right after it was pressed and while nothing
  // narrows the list (owner v8.4: no bar reads as selected when nothing is filtered); activeBand never returns it.
  const [collectedOn, setCollectedOn] = useState(false);
  const summary = useMemo(() => leadsSummary(leads, statuses, logRead), [leads, statuses, logRead]);
  const narrowed = q.trim() !== '' || event !== 'all' || prize !== 'all' || collectedFrom !== 'all' || collectedTo !== 'all' || source !== 'all' || psFilter !== 'all' || unused;
  const lit: Band | null = litBand({shown, stopOnly, customerOnly}, collectedOn, narrowed);
  // Any change that leaves "everything" (a toggle, tick, search, filter) ends the Collected press, so it cannot relight later.
  useEffect(() => {
    if (collectedOn && lit !== 'collected') setCollectedOn(false);
  }, [collectedOn, lit]);
  const pressBand = (bar: Band) => {
    const v = bandView(bar, lit, saved);
    view(v);
    setCollectedOn(bar === 'collected' && lit !== 'collected');
    if (v.clearFilters) {
      setQ('');
      setEvent('all');
      setPrize('all');
      setCollectedFrom('all');
      setCollectedTo('all');
      setSource('all');
      setPsFilter('all');
      setUnused(false);
    }
  };
  const shortcut = (s: ContactState) => view(shortcutView(s, shown, saved, stopOnly || customerOnly));
  const onOf = (s: ContactState) => isOnly(shown, s) && !stopOnly && !customerOnly;
  const hidden = hiddenText(shown);

  return (
    <section aria-labelledby="leads-contacts-title" className="flex flex-col gap-3">
      <div className="mb-3">
        <LeadsSummary summary={summary} active={lit} onBar={pressBand} />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="leads-contacts-title" className="text-sm font-semibold">
            Contacts
            <span className="ml-2 font-normal tabular-nums text-muted-foreground">
              {filtering ? `${filtered.length.toLocaleString()} of ${leads.length.toLocaleString()}` : leads.length.toLocaleString()}
            </span>
          </h2>
          {!logRead && <p className="mt-0.5 text-xs text-muted-foreground">The contact log could not be read, so every status shows as Unknown.</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusToggle on={onOf('not_contacted')} onToggle={() => shortcut('not_contacted')} icon={CircleDashed} label="Not contacted yet" count={counts.not_contacted} />
          <StatusToggle on={onOf('invalid_handle')} onToggle={() => shortcut('invalid_handle')} icon={TriangleAlert} label="Wrong IG" count={counts.invalid_handle} />
          <StatusToggle on={onOf('private_account')} onToggle={() => shortcut('private_account')} icon={Lock} label="Private IG" count={counts.private_account} />
          <StatusToggle on={customerOnly} onToggle={() => view(customerView(!customerOnly, saved))} icon={ShoppingBag} label="Customer" count={counts.customer} />
          <StatusToggle on={stopOnly} onToggle={() => view(stopView(!stopOnly, saved))} icon={OctagonX} label={STOP_LABEL} count={counts.stop} crit />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-card px-3 py-2.5">
        <input
          type="search"
          value={q}
          onChange={(e) => reset(setQ)(e.target.value)}
          placeholder="Search name, @handle, email, mobile"
          aria-label="Search contacts"
          className="h-8 w-64 rounded-lg border border-border bg-background px-3 text-xs outline-none placeholder:text-muted-foreground focus-visible:border-primary max-sm:w-full"
        />
        {events.length > 1 && (
          <FilterSelect label="Event" value={event} onChange={reset(setEvent)} options={[['all', 'All events'], ...events.map(([e, n]): [string, string] => [e, `${eventLabel(e)} (${n})`])]} />
        )}
        {days.length > 1 && (
          <>
            <FilterSelect
              label="Collected"
              value={collectedFrom}
              onChange={(v) => {
                reset(setCollectedFrom)(v);
                if (v !== 'all' && collectedTo !== 'all' && collectedTo < v) setCollectedTo(v);
              }}
              options={[['all', 'First day'], ...[...days].reverse().map((d): [string, string] => [d, dayShort(d)])]}
            />
            <FilterSelect
              label="to"
              value={collectedTo}
              onChange={reset(setCollectedTo)}
              options={[['all', 'Last day'], ...days.filter((d) => collectedFrom === 'all' || d >= collectedFrom).map((d): [string, string] => [d, dayShort(d)])]}
            />
          </>
        )}
        <FilterSelect
          label="Source"
          value={source}
          onChange={(v) => reset(setSource)(v as 'all' | 'booth' | 'hand')}
          options={[['all', 'All'], ['booth', 'Booth'], ['hand', 'Added by hand']]}
        />
        <FilterSelect label="Prize" value={prize} onChange={reset(setPrize)} options={[['all', 'All prizes'], ...prizes.map((p): [string, string] => [p.prize, `${p.prize} (${p.count})`])]} />
        <StatusChecklist shown={shown} counts={counts} onChange={tick} />
        <FilterSelect
          label="PawSport"
          value={psEffective}
          disabled={pawsportRead.status !== 'ok'}
          title={
            pawsportRead.status !== 'ok'
              ? 'Unavailable: Shopify could not be read through the CRM, so no lead can be checked'
              : `Can't tell: leads with no email or mobile (Instagram-only) can't be matched to a holder${pawsportRead.incomplete ? ', nor can anyone past where the PawSport list was cut off' : ''}`
          }
          onChange={(v) => reset(setPsFilter)(v as PawsportFilter)}
          options={
            pawsportRead.status === 'ok'
              ? [
                  ['all', 'All'],
                  ['has', `Has · ${psCounts.has.toLocaleString()}`],
                  ['none', `None · ${psCounts.none.toLocaleString()}`],
                  ['unknown', `Can't tell · ${psCounts.unknown.toLocaleString()}`],
                ]
              : [['all', 'Unavailable']]
          }
        />
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-primary/40 bg-primary/5 px-2.5 text-xs font-semibold text-primary transition-[background-color,transform] duration-150 hover:bg-primary/10 active:scale-[0.97] motion-reduce:transition-none"
        >
          <Plus className="size-3.5" aria-hidden />
          Add lead
        </button>
        <button
          type="button"
          aria-pressed={unused}
          onClick={() => reset(setUnused)(!unused)}
          className={cn(
            'inline-flex h-8 items-center rounded-lg border px-2.5 text-xs transition-[color,border-color] duration-150',
            unused ? 'border-primary text-primary' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          Won voucher, no order <span className="ml-1 tabular-nums">({voucherStats.notUsed})</span>
        </button>
      </div>

      <p className="text-xs text-muted-foreground">
        {voucherStats.winners} voucher winners, {voucherStats.ordered} ordered on the website since, {voucherStats.noEmail} Instagram-only (no email, can&rsquo;t check)
        {voucherStats.unknown > 0 && <>, {voucherStats.unknown} unknown (website orders unavailable)</>}. Any website order after the spin counts as used.
      </p>

      <div className="flex flex-wrap items-center gap-1.5">
        <CopyButton text={handles.join('\n')} className={cn(!handles.length && 'pointer-events-none opacity-50')}>Copy {plural(handles.length, 'IG handle')}</CopyButton>
        <CopyButton text={emails.join('\n')} className={cn(!emails.length && 'pointer-events-none opacity-50')}>Copy {plural(emails.length, 'email')}</CopyButton>
        <CopyButton text={mobiles.join('\n')} className={cn(!mobiles.length && 'pointer-events-none opacity-50')}>Copy {plural(mobiles.length, 'mobile')}</CopyButton>
        <button
          type="button"
          onClick={exportCsv}
          disabled={filtered.length === 0}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium text-muted-foreground transition-[color,border-color,transform] duration-150 hover:border-primary hover:text-foreground active:scale-[0.97] disabled:opacity-50"
        >
          <Download className="size-3.5" aria-hidden />
          CSV
        </button>
      </div>

      {/* Desktop: one table. Phone: a card per lead with the chip and the actions. */}
      <div className="hidden overflow-x-auto rounded-xl border md:block">
        {/* RET-31: fixed layout, so every column holds one x on every row and page; the Lead and Contact cells are always two 22px
            lines, so every row is one height. Widths fit a 1280px window with the rail (table ~1135px, no sideways scroll); Lead takes
            the slack. Pet, Website and Bought at booth moved to the lead's details. */}
        <table className="w-full table-fixed text-[13px]">
          <colgroup>
            {canSelect && <col className="w-10" />}
            <col className="w-[164px]" />
            <col className="w-[112px]" />
            <col />
            <col className="w-[196px]" />
            <col className="w-[200px]" />
            <col className="w-[150px]" />
            <col className="w-20" />
          </colgroup>
          <thead className="whitespace-nowrap border-b bg-muted/40 text-left text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
            <tr>
              {canSelect && (
                <th className="px-3 py-2">
                  <input ref={pageBox} type="checkbox" checked={allOnPage} onChange={togglePage} aria-label="Select all shown" className="size-3.5 cursor-pointer accent-[var(--primary)]" />
                </th>
              )}
              <th className="px-2 py-2 font-semibold">Status</th>
              <th className="whitespace-normal px-3 py-2 font-semibold leading-tight">Times contacted</th>
              <th className="px-3 py-2 font-semibold">Lead</th>
              <th className="px-3 py-2 font-semibold">Contact</th>
              <th className="px-1.5 py-2 font-semibold">Actions</th>
              <th className="px-3 py-2 font-semibold">Prize</th>
              <th className="px-3 py-2 text-right font-semibold">Collected</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr
                key={leadKey(l)}
                data-lead-key={leadKey(l)}
                {...(canSelect ? rowSelectHandlers<React.MouseEvent<HTMLElement>>(() => toggleRange(l), () => toggle(l)) : {})}
                className={cn('border-b last:border-0 transition-colors duration-500', selected.has(leadKey(l)) && 'bg-primary/5', highlight === leadKey(l) && 'bg-accent ring-2 ring-inset ring-primary/40')}>
                {canSelect && (
                  <td className="px-3 py-1">
                    <input type="checkbox" checked={selected.has(leadKey(l))} onClick={(e) => (clickIntent(e, 'box') === 'range' ? toggleRange(l) : toggle(l))} onChange={() => {}} aria-label={`Select ${leadName(l)}`} className="size-3.5 cursor-pointer accent-[var(--primary)]" />
                  </td>
                )}
                <td className="px-2 py-1">
                  <StatusChip status={statusOf(l)} onLog={hasContactKey(l) ? () => onLog(l) : undefined} name={leadName(l)} />
                </td>
                <td className="px-3 py-1">{attemptsFor(l)}</td>
                <td className="px-3 py-1" data-cell="lead">
                  <LeadLines lead={l} status={statusOf(l)} badge={passports[leadKey(l)]} onEditHandle={editHandle(l)} />
                </td>
                <td className="px-3 py-1" data-cell="contact">
                  <ContactLines lead={l} push={push} />
                </td>
                <td className="px-1.5 py-1">{rowActions(l)}</td>
                <td className="px-3 py-1">
                  <div className={TWO_LINES}>
                    <span className="truncate">{l.prize}</span>
                    <span className="truncate text-xs text-muted-foreground">{eventLabel(l.campaign)}</span>
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-1 text-right tabular-nums text-muted-foreground">{phDayShort(l.collectedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <div className="px-3 py-8 text-center text-xs text-muted-foreground">No leads match these filters.</div>}
      </div>

      {canSelect && rows.length > 0 && (
        <label className="flex items-center gap-2 px-1 text-xs text-muted-foreground md:hidden">
          <input type="checkbox" checked={allOnPage} onChange={togglePage} className="size-4 cursor-pointer accent-[var(--primary)]" />
          Select all shown
        </label>
      )}
      <ul className="flex flex-col divide-y rounded-xl border md:hidden">
        {rows.map((l) => {
          const w = websiteText(vouchers[leadKey(l)]);
          return (
            <li key={leadKey(l)} data-lead-key={leadKey(l)} className={cn('flex flex-col gap-2 px-3.5 py-3 transition-colors duration-500', selected.has(leadKey(l)) && 'bg-primary/5', highlight === leadKey(l) && 'bg-accent ring-2 ring-inset ring-primary/40')}>
              <div className="flex items-start gap-3">
                {canSelect && (
                  <input type="checkbox" checked={selected.has(leadKey(l))} onChange={() => toggle(l)} aria-label={`Select ${leadName(l)}`} className="mt-1 size-4 shrink-0 cursor-pointer accent-[var(--primary)]" />
                )}
                <div className="flex min-w-0 flex-1 flex-col">
                  <LeadLines lead={l} status={statusOf(l)} badge={passports[leadKey(l)]} onEditHandle={editHandle(l)} card />
                  <ContactLines lead={l} push={push} card />
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                    <StatusChip status={statusOf(l)} onLog={hasContactKey(l) ? () => onLog(l) : undefined} name={leadName(l)} />
                    {attemptsFor(l, true)}
                  </div>
                </div>
              </div>
              <div className="text-xs text-muted-foreground">
                {[l.prize, eventLabel(l.campaign), stamp(l.collectedAt)].filter(Boolean).join(' · ')}
                <span className={cn('block', w.tone === 'good' && 'text-[var(--status-good)]')}>Website: {w.text}</span>
              </div>
              {rowActions(l, true)}
            </li>
          );
        })}
        {rows.length === 0 && <li className="px-3 py-8 text-center text-xs text-muted-foreground">No leads match these filters.</li>}
      </ul>

      {hidden && (
        <p className="px-1 text-xs text-muted-foreground">
          {hidden} ·{' '}
          <button type="button" onClick={() => tick(new Set(STATUS_CHOICES))} className="font-medium text-primary underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none">
            Show all
          </button>
        </p>
      )}
      {filtered.length > 0 && (
        <PagerBar
          page={current}
          pageCount={pageCount}
          total={filtered.length}
          size={size}
          onPage={setPage}
          onSize={(n) => {
            setSize(n);
            setPage(1);
          }}
          noun="leads"
          label="Contacts pagination"
        />
      )}
      {canSelect && (
        <BulkLogBar count={chosen.length} scope="from the current filter" noun="leads" onClear={() => clear()} onLog={() => {
          setBulkAtLimit(chosen.filter((l) => statusOf(l).stop).length);
          setBulkOpen(true);
        }}>
          <CopyButton text={chosenHandles.join('\n')} disabled={!chosenHandles.length} className={BULK_BAR_BTN}>
            Copy IG handles
          </CopyButton>
          {!legacy && (
            <>
              <button type="button" onClick={() => markOutcome(wrongTargets, 'invalid_handle', true)} disabled={marking || wrongTargets.length > BULK_MAX || !wrongTargets.some((l) => igOf(l))} className={BULK_BAR_BTN}>
                <TriangleAlert className="size-3.5" aria-hidden />
                Mark wrong IG
              </button>
              <button type="button" onClick={() => markOutcome(privateTargets, 'private_account', true)} disabled={marking || privateTargets.length > BULK_MAX || !privateTargets.some((l) => igOf(l))} className={BULK_BAR_BTN}>
                <Lock className="size-3.5" aria-hidden />
                Mark private IG
              </button>
              <button type="button" onClick={() => markOutcome(customerTargets, 'customer', true)} disabled={marking || customerTargets.length === 0 || customerTargets.length > BULK_MAX} className={BULK_BAR_BTN}>
                <ShoppingBag className="size-3.5" aria-hidden />
                Mark customer
              </button>
            </>
          )}
        </BulkLogBar>
      )}
      {bulkOpen && chosen.length > 0 && (
        <ContactLogDialog name="" legacy={legacy} bulk={{people: chosen.map(leadPerson), onLogged: onBulkLogged}} onClose={() => setBulkOpen(false)} />
      )}
      {adding && (
        <AddLeadDialog
          leads={leads}
          events={events.map(([e]) => e)}
          legacy={legacy}
          onClose={() => setAdding(false)}
          onOpenLead={openLead}
          onAdded={(text) => push({kind: 'ok', text})}
        />
      )}
      {editing && (
        <HandleEditPopover
          key={leadKey(editing.lead)}
          lead={editing.lead}
          wrong={statusOf(editing.lead).state === 'invalid_handle'}
          anchor={editing.anchor}
          onClose={() => setEditing(null)}
          onSaved={(h) => handleSavedToast({before: editing.lead, name: leadName(editing.lead), handle: h, push, refresh: () => router.refresh()})}
        />
      )}
      <ToastStack toasts={toasts} dismiss={dismiss} />
      <p className="text-xs text-muted-foreground">
        Nothing is sent from Coop: Instagram opens the profile, email opens your mail app, and clicking a status logs a contact you already made.
        Public codes like GRAND300 have no recipient list: Coop can only show who used them (Website CRM &rarr; Used code (any order)).
      </p>
    </section>
  );
}
