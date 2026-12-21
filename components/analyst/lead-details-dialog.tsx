'use client';

// RET-33: Lead details (version C, mock v89). What the table no longer carries: the team's logged contacts (a fixed-height scroll
// list), then Pet, Prize & event, Website order since spin, Collected at (with source and what they bought at the booth), and the
// Instagram handle fix. Nothing is sent from Coop. "Log a contact" closes this and opens the live Log dialog.
import {useId, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {cn} from '@/lib/utils';
import type {CustomerContact} from '@/src/customer-contacts';
import {leadHandle, type SpinLead} from '@/src/spin-leads-types';
import {addedByHand} from '@/src/spin-leads-add';
import {treatPhrase, type LeadMatch} from '@/src/lead-order-match';
import type {SpinVoucherInfo} from '@/src/spin-voucher';
import {ContactHistoryList} from './contact-history-list';
import {HandleEditForm} from './handle-edit';
import {useDialogA11y} from './use-dialog-a11y';
import {eventLabel, leadName, stamp, wasOf, websiteText} from './lead-fields';

const FIELD = 'font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground';
const BTN = 'h-8 rounded-md px-3 text-xs font-medium transition-[background-color,opacity,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none max-md:h-11';

function Field({label, children}: {label: string; children: React.ReactNode}) {
  return (
    <div className="min-w-0">
      <div className={cn(FIELD, 'mb-1')}>{label}</div>
      {children}
    </div>
  );
}

/** What a booth-time website order was, as one line ("Bought at booth: …"); "—" when none matched. */
function boughtText(m: LeadMatch | undefined): string {
  if (!m) return '—';
  return m.confidence === 'unsure' ? `${treatPhrase(m.products)} (unsure match)` : treatPhrase(m.products);
}

export function LeadDetailsDialog({
  lead,
  history,
  viewer,
  voucher,
  match,
  onClose,
  onLog,
  returnTo,
}: {
  lead: SpinLead;
  /** This lead's logged contacts, newest first; null = the log could not be read. */
  history: CustomerContact[] | null;
  viewer: string | null;
  voucher: SpinVoucherInfo | undefined;
  match: LeadMatch | undefined;
  onClose: () => void;
  /** Closes the details and opens the Log dialog for this lead. */
  onLog: () => void;
  /** The ⋯ button that opened this: focus goes back to it on close. */
  returnTo?: HTMLElement | null;
}) {
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  const [saved, setSaved] = useState(false);
  // A history delete's outcome (as in the Log dialog): a failure is never silent.
  const [msg, setMsg] = useState<{ok: boolean; text: string} | null>(null);
  useDialogA11y(box, onClose, returnTo);

  if (typeof document === 'undefined') return null;
  const handle = leadHandle(lead);
  const mobile = lead.mobile;
  const sub = [handle ? `@${handle}` : null, mobile].filter(Boolean).join(' · ');
  const web = websiteText(voucher);
  const old = wasOf(lead);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 cursor-default bg-foreground/40 backdrop-blur-[1px] animate-in fade-in-0 duration-200 motion-reduce:animate-none" />
      <div ref={box} className="relative flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-popover shadow-lg animate-in fade-in-0 zoom-in-[0.97] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:animate-none">
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="truncate text-base font-semibold">{leadName(lead)}</h2>
            {sub && <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close details" className="grid shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 max-md:-m-3.5 max-md:size-11">
            <X className="size-4" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-4">
          {history === null ? (
            <p className="rounded-lg border border-dashed px-3 py-2 text-xs leading-snug text-muted-foreground">Contact history unavailable. The log could not be read right now.</p>
          ) : (
            <div>
              <ContactHistoryList scroll history={history} viewer={viewer} onDeleted={setMsg} />
              {msg && (
                <p role="status" className={cn('mt-2 text-xs', msg.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive')}>
                  {msg.text}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
            <Field label="Pet">{lead.pet ? <span>{lead.pet}</span> : <span className="text-muted-foreground">—</span>}</Field>
            <Field label="Prize & event">
              <div>{lead.prize ?? '—'}</div>
              {lead.campaign && <div className="text-xs text-muted-foreground">{eventLabel(lead.campaign)}</div>}
            </Field>
            <Field label="Website order since spin">
              <div className={cn(web.tone === 'good' && 'text-[var(--status-good)]')}>{web.text}</div>
              {voucher?.state === null && <div className="text-xs text-muted-foreground">Shopify could not be read through the CRM</div>}
            </Field>
            <Field label="Collected at">
              <div>{stamp(lead.collectedAt)}</div>
              <div className="text-xs text-muted-foreground">
                {addedByHand(lead) ? 'Added by hand' : 'Spin the wheel'}, bought at booth: {boughtText(match)}
              </div>
            </Field>
          </div>

          <Field label="Fix handle">
            {old && <p className="mb-1.5 text-xs text-muted-foreground">Handle was @{old} when they signed up.</p>}
            <HandleEditForm lead={lead} autoFocus={false} inline onSaved={() => setSaved(true)} />
            {saved && <p role="status" className="mt-1 text-xs text-muted-foreground">Handle saved.</p>}
          </Field>
        </div>

        <div className="flex items-center justify-between gap-3 border-t bg-muted/40 px-5 py-3">
          <span className="font-mono text-[10.5px] text-muted-foreground">Nothing is sent from Coop</span>
          <span className="flex items-center gap-2">
            <button type="button" data-autofocus onClick={onClose} className={cn(BTN, 'border bg-background hover:bg-muted')}>
              Close
            </button>
            <button type="button" onClick={onLog} className={cn(BTN, 'bg-primary font-semibold text-primary-foreground hover:opacity-90')}>
              Log a contact
            </button>
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
