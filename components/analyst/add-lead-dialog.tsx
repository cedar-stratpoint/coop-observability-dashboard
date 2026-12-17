'use client';

// RET-19 Task 7: "Add a lead by hand" (mockup D). Records a person the team met or heard from; nothing is sent. A duplicate warning
// (same Instagram, original or fixed, email or mobile) offers to open that lead, but saving anyway stays possible. Optionally logs a
// first contact right after the insert.
import {useId, useMemo, useRef, useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {UserPlus, X} from 'lucide-react';
import {addLead} from '@/src/spin-leads-actions';
import {logContact} from '@/src/customer-contacts-actions';
import {ADDED_BY_HAND, findDuplicateLead, logNowInput} from '@/src/spin-leads-add';
import {CONTACT_OUTCOMES, loggableKeys, outcomeLabel, type ContactOutcome} from '@/src/customer-contacts';
import {emailKey, phoneKey} from '@/src/contacts-merge';
import {igHandle} from '@/src/customer-links';
import {leadHandle, type SpinLead} from '@/src/spin-leads-types';
import {fmtPhDate} from '@/src/crm-compute';
import {manilaDayKey} from '@/src/pos-sales-compute';
import {ModalShell, useModalExit} from './modal-shell';
import {useDialogA11y} from './use-dialog-a11y';

const field = 'mt-1 h-9 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50';
const label = 'text-xs font-medium text-muted-foreground';
// Private IG is not offered here yet (RET-21 Task 3).
const RESULTS: (ContactOutcome | null)[] = [null, ...CONTACT_OUTCOMES.filter((o) => o !== 'private_account')];

export function AddLeadDialog({
  leads,
  events,
  legacy = false,
  onClose,
  onOpenLead,
  onAdded,
}: {
  leads: readonly SpinLead[];
  /** Existing event slugs; "Added by hand" is always first. */
  events: readonly string[];
  /** The contact log lacks the Result column (supabase/customer_contacts_lead_keys.sql): no Result choice. */
  legacy?: boolean;
  onClose: () => void;
  /** Close and scroll to / highlight the matching lead. */
  onOpenLead: (lead: SpinLead) => void;
  onAdded: (message: string) => void;
}) {
  const {closing, close} = useModalExit(onClose);
  const router = useRouter();
  const ids = [useId(), useId(), useId(), useId(), useId(), useId(), useId(), useId()];
  const [titleId, nameId, igId, emailId, mobileId, petId, eventId, dateId] = ids;
  const errId = useId();
  const box = useRef<HTMLDivElement>(null);
  const today = manilaDayKey(new Date().toISOString());
  const [f, setF] = useState({name: '', instagram: '', email: '', mobile: '', pet: '', campaign: ADDED_BY_HAND, date: today});
  const [logIt, setLogIt] = useState(false);
  const [outcome, setOutcome] = useState<ContactOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  useDialogA11y(box, close);
  const set = (k: keyof typeof f) => (e: {target: {value: string}}) => {
    setF((p) => ({...p, [k]: e.target.value}));
    setError(null);
  };

  const dup = useMemo(
    () => findDuplicateLead(leads, {instagram: igHandle(f.instagram), email: emailKey(f.email), mobile: f.mobile}),
    [leads, f.instagram, f.email, f.mobile],
  );
  const dupWhy = dup && igHandle(f.instagram) && [dup.instagram, leadHandle(dup)].some((h) => igHandle(h) === igHandle(f.instagram)) ? `@${igHandle(f.instagram)}` : dup && emailKey(f.email) && emailKey(dup.email) === emailKey(f.email) ? emailKey(f.email) : dup && phoneKey(f.mobile) ? f.mobile.trim() : '';
  const canSave = Boolean(igHandle(f.instagram) || emailKey(f.email));
  // Wrong IG is about a handle (I1): offered only once there is a valid one; a result already picked is dropped if the handle goes.
  const hasIg = Boolean(loggableKeys({email: null, instagram: f.instagram, mobile: null}).instagram);
  const results = RESULTS.filter((o) => o !== 'invalid_handle' || hasIg);
  const chosen = outcome === 'invalid_handle' && !hasIg ? null : outcome;
  // The error is announced with the field that caused it (it is not always one field: this ties it to every input).
  const err = error ? {'aria-describedby': errId, 'aria-invalid': true as const} : {};

  function save() {
    setError(null);
    startTransition(async () => {
      const res = await addLead(f);
      if (!res.ok) return setError(res.error);
      let message = 'Lead added. It is marked Added by hand.';
      if (logIt) {
        const keys = loggableKeys(res.keys, legacy);
        const logged = await logContact(logNowInput(keys, chosen, legacy));
        message = logged.ok ? 'Lead added and the contact logged.' : `Lead added, but logging the contact failed: ${logged.error}`;
      }
      router.refresh();
      onAdded(message);
      onClose();
    });
  }

  return (
    <ModalShell closing={closing} onBackdropClick={close} labelledBy={titleId} panelClassName="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-border bg-popover shadow-lg">
      <div ref={box}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
            <div className="min-w-0">
              <h2 id={titleId} className="flex items-center gap-2 text-base font-semibold">
                <UserPlus className="size-4" aria-hidden /> Add a lead by hand
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Needs an Instagram handle or an email. It is marked Added by hand.</p>
            </div>
            <button type="button" onClick={close} aria-label="Close" className="text-muted-foreground transition-colors hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
          <div className="flex flex-col gap-3 px-5 py-4">
            <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
              <div>
                <label htmlFor={nameId} className={label}>Name</label>
                <input id={nameId} {...err} data-autofocus value={f.name} onChange={set('name')} autoComplete="off" className={field} />
              </div>
              <div>
                <label htmlFor={igId} className={label}>Instagram</label>
                <input id={igId} {...err} value={f.instagram} onChange={set('instagram')} placeholder="@handle" autoComplete="off" autoCapitalize="none" spellCheck={false} className={field} />
              </div>
            </div>
            {dup && (
              <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--amber-fg)]/30 bg-[var(--amber-bg)] px-3 py-2 text-xs text-[var(--bhr-warn)] dark:text-[var(--amber-fg)]">
                <span>
                  {dupWhy || 'This person'} is already a lead from {dup.campaign ?? 'an event'}, {fmtPhDate(dup.collectedAt)}. Open that lead instead?
                </span>
                <button type="button" onClick={() => onOpenLead(dup)} className="h-7 rounded-md border border-current/40 px-2 text-[11px] font-semibold transition-transform duration-150 hover:bg-background/40 active:scale-[0.97]">
                  Open lead
                </button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
              <div>
                <label htmlFor={emailId} className={label}>Email</label>
                <input id={emailId} {...err} type="email" value={f.email} onChange={set('email')} placeholder="optional" autoComplete="off" className={field} />
              </div>
              <div>
                <label htmlFor={mobileId} className={label}>Mobile</label>
                <input id={mobileId} {...err} type="tel" value={f.mobile} onChange={set('mobile')} placeholder="optional" autoComplete="off" className={field} />
              </div>
            </div>
            <div>
              <label htmlFor={petId} className={label}>Pet</label>
              <input id={petId} {...err} value={f.pet} onChange={set('pet')} placeholder="Kitkat / Corgi" autoComplete="off" className={field} />
            </div>
            <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
              <div>
                <label htmlFor={eventId} className={label}>Event</label>
                <select id={eventId} {...err} value={f.campaign} onChange={set('campaign')} className={field}>
                  <option value={ADDED_BY_HAND}>Added by hand</option>
                  {events.filter((e) => e !== ADDED_BY_HAND).map((e) => (
                    <option key={e} value={e}>{e}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={dateId} className={label}>Date</label>
                <input id={dateId} {...err} type="date" value={f.date} max={today} onChange={set('date')} className={field} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={logIt} onChange={(e) => setLogIt(e.target.checked)} className="size-3.5 accent-[var(--primary)]" />
              Also log a contact now
            </label>
            {logIt && !legacy && (
              <fieldset className="flex flex-wrap gap-1.5">
                <legend className={label}>Result</legend>
                {results.map((o) => (
                  <label key={o ?? 'none'} className={`mt-1 inline-flex h-7 cursor-pointer items-center rounded-full border px-2.5 text-[11px] font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50 ${chosen === o ? 'border-primary bg-accent text-accent-foreground' : 'text-muted-foreground hover:border-primary'}`}>
                    <input type="radio" name="add-lead-result" checked={chosen === o} onChange={() => setOutcome(o)} className="sr-only" />
                    {outcomeLabel(o)}
                  </label>
                ))}
              </fieldset>
            )}
            {error && <p id={errId} role="alert" className="text-xs text-destructive">{error}</p>}
          </div>
          <div className="flex justify-end gap-2 border-t px-5 py-3">
            <button type="button" onClick={close} className="h-8 rounded-md border px-3 text-xs font-medium transition-[background-color,transform] duration-150 hover:bg-muted active:scale-[0.97]">Cancel</button>
            <button
              type="submit"
              disabled={pending || !canSave}
              className="h-8 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? 'Adding…' : 'Add lead'}
            </button>
          </div>
        </form>
      </div>
    </ModalShell>
  );
}
