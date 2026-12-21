'use client';

// "Log contact" (RET-05, RET-17): record a DM, SMS, call, hand-sent email or other contact that a team member already made with a
// website customer or an event lead (by email, Instagram or mobile), the Result (no reply yet / liked / replied / wrong IG / private IG),
// and on which day ("When", the editable last contacted). With `bulk` the same fields log one contact for many people at once
// (RET-19): no per-person history, one insert, all or nothing. It records, it never sends: there is no send control anywhere
// here. A wrong entry is fixed by deleting it and logging again (bulk: Undo on the toast). Only the person who logged a contact
// sees its Delete control; the server action checks again.
import {useId, useRef, useState, useTransition} from 'react';
import {createPortal} from 'react-dom';
import {useRouter} from 'next/navigation';
import {MessageSquarePlus, Trash2, X} from 'lucide-react';
import {cn} from '@/lib/utils';
import {fmtPh} from '@/src/crm-compute';
import {CHANNEL_LABEL, CONTACT_CHANNELS, CONTACT_NOTE_MAX, hasLoggableKey, loggableKeys, needsInstagram, outcomeLabel, resultChoices, type BulkLogResult, type ContactChannel, type ContactOutcome, type CustomerContact} from '@/src/customer-contacts';
import {deleteContact, logContact, logContacts} from '@/src/customer-contacts-actions';
import {manilaDayKey} from '@/src/pos-sales-compute';
import {ATTEMPT_LIMIT, type ContactStatus, type Person} from '@/src/person-identity';
import {timesContactedSoFar} from '@/src/spin-leads-types';
import {CRIT_TINT, OUTCOME_UI, STOP_CHIP} from './contact-outcome-ui';
import {useDialogA11y} from './use-dialog-a11y';

/** "2026-11-20" → "Nov 20". */
const fmtDay = (day: string): string => new Date(`${day}T12:00:00+08:00`).toLocaleDateString('en-US', {timeZone: 'Asia/Manila', month: 'short', day: 'numeric'});

// The Result choices come from resultChoices(); picking Wrong IG or Private IG also picks Instagram (you only find out on Instagram).
/** The icon of a result, from the shared map. */
function OutcomeIcon({outcome}: {outcome: ContactOutcome}) {
  const Icon = OUTCOME_UI[outcome].icon;
  return <Icon className="size-3" aria-hidden />;
}

const NO_REPLY_ON = 'border-primary bg-primary/10 text-primary';

const label = 'mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground';

/** Bulk mode: log one contact for each of these people. `onLogged` gets the saved result (the page toasts and clears its selection). */
export type BulkLog = {people: Person[]; onLogged: (res: Extract<BulkLogResult, {ok: true}>) => void; /** What the people are called in the title (default "leads"). */ noun?: string};

const EMPTY_PERSON: Person = {email: null, instagram: null, mobile: null};

export function ContactLogDialog({
  name,
  person = EMPTY_PERSON,
  history = null,
  viewer = null,
  legacy = false,
  bulk,
  wrongIg = true,
  status,
  onClose,
}: {
  name: string;
  /** Who: the keys a contact is logged against (every key they have, so the same person matches on any of them). */
  person?: Person;
  /** This person's logged contacts (contactsOf), newest first; null = they cannot be read here (nothing can be logged). Unused in bulk mode. */
  history?: CustomerContact[] | null;
  viewer?: string | null;
  /** Log for many people at once instead of one: `person`, `history` and `viewer` are ignored. */
  bulk?: BulkLog;
  /** The log was read without the RET-17 columns: log by email only, so email logging keeps working before the SQL. */
  legacy?: boolean;
  /** Offer the handle results ("Wrong / can't find IG", "Private IG") at all (false on the Website CRM, whose customers have no Instagram handle). They also need a handle on the person (bulk: on someone selected). */
  wrongIg?: boolean;
  /** RET-22 (Event leads): this person's status, for the "Times contacted so far" line and the Stop warning. Unused in bulk mode. */
  status?: ContactStatus;
  onClose: () => void;
}) {
  const router = useRouter();
  const titleId = useId();
  const noteId = useId();
  const whenId = useId();
  const today = manilaDayKey(new Date().toISOString());
  const box = useRef<HTMLDivElement>(null);
  const [channel, setChannel] = useState<ContactChannel | null>(null);
  const [note, setNote] = useState('');
  const [outcome, setOutcome] = useState<ContactOutcome | null>(null);
  const [when, setWhen] = useState(today);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ok: boolean; text: string} | null>(null);
  // Normalised and only the keys the server accepts: a junk booth mobile never blocks a good email (legacy: email only).
  const keys = loggableKeys(person, legacy);
  const hasKey = Boolean(keys.email || keys.instagram || keys.mobile);
  const bulkable = bulk ? bulk.people.filter((p) => hasLoggableKey(p, legacy)).length : 0;
  const ready = bulk ? bulkable > 0 : history !== null && hasKey;
  const who = [person.instagram ? `@${person.instagram.replace(/^@/, '')}` : null, person.email, person.mobile].filter(Boolean).join(' · ');

  // Focus in (the first channel, once), Tab trap, Escape, and focus back to the button that opened it (use-dialog-a11y.ts).
  useDialogA11y(box, onClose);
  // Wrong IG and Private IG are about a handle (I1): only offered when there is one to mark. In bulk, people without one are skipped and counted.
  const withIg = bulk ? bulk.people.filter((p) => loggableKeys(p, legacy).instagram).length : 0;
  const wrongIgOk = wrongIg && !legacy && (bulk ? withIg > 0 : Boolean(keys.instagram));
  const results = resultChoices(wrongIgOk);
  const skippedNoIg = bulk && needsInstagram(outcome) ? bulk.people.length - withIg : 0;
  const toLog = bulk ? (needsInstagram(outcome) ? withIg : bulkable) : 1;
  // RET-28: one person only; null when unknown. Never blocks the log.
  const tally = !bulk && status ? timesContactedSoFar(status) : null;

  function pickResult(o: ContactOutcome | null) {
    setOutcome(o);
    if (needsInstagram(o)) setChannel('instagram');
  }

  function submit() {
    if (!ready || !channel) return;
    setMsg(null);
    if (bulk) {
      startTransition(async () => {
        const res = await logContacts(bulk.people, {channel, note, outcome: legacy ? null : outcome, contactedAt: when}, legacy);
        if (res.ok) {
          router.refresh();
          bulk.onLogged(res);
        } else setMsg({ok: false, text: res.error});
      });
      return;
    }
    startTransition(async () => {
      const res = await logContact({...keys, channel, note, outcome: legacy ? null : outcome, contactedAt: when});
      if (res.ok) {
        setMsg({ok: true, text: `${CHANNEL_LABEL[channel]} logged${when === today ? '' : ` for ${fmtDay(when)}`}.`});
        setChannel(null);
        setNote('');
        setOutcome(null);
        setWhen(today);
        router.refresh();
      } else setMsg({ok: false, text: res.error});
    });
  }

  function remove(id: string) {
    if (confirming !== id) {
      setConfirming(id);
      return;
    }
    setMsg(null);
    startTransition(async () => {
      const res = await deleteContact(id);
      setConfirming(null);
      if (res.ok) {
        setMsg({ok: true, text: 'Contact deleted.'});
        router.refresh();
      } else setMsg({ok: false, text: res.error});
    });
  }

  if (typeof document === 'undefined') return null;
  const left = CONTACT_NOTE_MAX - note.length;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 cursor-default bg-foreground/40 backdrop-blur-[1px] animate-in fade-in-0 duration-200 motion-reduce:animate-none" />
      <div ref={box} className="relative flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-popover shadow-lg animate-in fade-in-0 zoom-in-[0.97] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:animate-none">
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="flex items-center gap-2 text-base font-semibold">
              <MessageSquarePlus className="size-4" /> {bulk ? `Log contact for ${bulk.people.length.toLocaleString()} ${bulk.noun ?? 'leads'}` : 'Log a contact'}
            </h2>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {bulk
                ? bulk.people.slice(0, 4).map((p) => (p.instagram ? `@${p.instagram.replace(/^@/, '')}` : (p.email ?? p.mobile ?? 'no contact info'))).join(', ') + (bulk.people.length > 4 ? ` and ${bulk.people.length - 4} more` : '')
                : `${name ? `${name}${who ? ', ' : ''}` : ''}${who || (name ? '' : 'no email, Instagram or mobile')}`}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-muted-foreground transition-colors hover:text-foreground">
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!bulk && history === null ? (
            <p className="rounded-lg border border-dashed px-3 py-2 text-xs leading-snug text-muted-foreground">
              {legacy
                ? 'Contacts by Instagram or mobile are not set up in this environment yet (supabase/customer_contacts_lead_keys.sql), so this person’s status is unknown and nothing can be logged here.'
                : 'The contact log is not set up in this environment yet, so contacts cannot be logged here and the manual count shows as unavailable.'}
            </p>
          ) : !bulk && !hasKey ? (
            <p className="rounded-lg border border-dashed px-3 py-2 text-xs leading-snug text-muted-foreground">
              No email, Instagram or mobile on file, so a contact cannot be logged against this person.
            </p>
          ) : (
            <>
              <p className="mb-4 text-xs text-muted-foreground">
                {bulk
                  ? 'Record the same contact you already made by hand for each person, on the day it happened. Each gets its own entry. Nothing is sent from here; after saving you can undo it.'
                  : 'Record a contact you already made by hand, on the day it happened. It counts toward times contacted, apart from the automated emails. Nothing is sent from here; to fix a wrong entry, delete yours below and log it again.'}
              </p>
              {tally && (
                <div className="mb-4 flex flex-col gap-1.5">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    {tally.label}:{' '}
                    <span className={cn('font-semibold tabular-nums text-foreground', tally.stop && 'text-[var(--status-crit)]')}>{tally.n.toLocaleString()}</span>
                    {tally.stop && (
                      <span className={STOP_CHIP}>Stop</span>
                    )}
                  </p>
                  {tally.stop && (
                    <p className={cn('rounded-lg border px-3 py-2 text-xs font-medium leading-snug', CRIT_TINT)}>
                      Already {ATTEMPT_LIMIT} contacts in a row with no reply. You can still log it.
                      {tally.reason && <span className="mt-0.5 block font-normal">{tally.reason}</span>}
                    </p>
                  )}
                </div>
              )}
              {bulk && bulk.people.length > bulkable && (
                <p className="mb-4 rounded-lg border border-dashed px-3 py-2 text-xs leading-snug text-muted-foreground">
                  {(bulk.people.length - bulkable).toLocaleString()} of {bulk.people.length.toLocaleString()} have no email, Instagram or mobile we can log against and will be skipped.
                </p>
              )}
              {skippedNoIg > 0 && (
                <p className="mb-4 rounded-lg border border-dashed px-3 py-2 text-xs leading-snug text-muted-foreground">
                  {outcome === 'private_account' ? 'Private IG' : 'Wrong IG'} needs an Instagram handle: {skippedNoIg.toLocaleString()} of {bulk!.people.length.toLocaleString()} have none and will be skipped.
                </p>
              )}
              <fieldset>
                <legend className={label}>Channel</legend>
                <div className="flex flex-wrap gap-1.5">
                  {CONTACT_CHANNELS.map((c, i) => {
                    // Wrong IG and Private IG are only ever found on Instagram: the other channels wait until another result is picked.
                    const locked = needsInstagram(outcome) && c !== 'instagram';
                    return (
                    <label
                      key={c}
                      className={cn(
                        'rounded-md border px-2.5 py-1.5 text-xs font-medium transition-[color,border-color,background-color,transform] duration-150',
                        'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50',
                        locked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer active:scale-[0.97]',
                        channel === c ? 'border-primary bg-primary/10 text-primary' : cn('text-muted-foreground', !locked && 'hover:border-primary hover:text-foreground'),
                      )}
                    >
                      <input data-autofocus={i === 0 ? '' : undefined} type="radio" name="contact-channel" value={c} checked={channel === c} disabled={locked} onChange={() => setChannel(c)} className="sr-only" />
                      {CHANNEL_LABEL[c]}
                    </label>
                    );
                  })}
                </div>
              </fieldset>

              {/* Result needs the outcome columns (supabase/customer_contacts_lead_keys.sql): hidden on the legacy log. */}
              {!legacy && (
                <fieldset className="mt-4">
                  <legend className={label}>Result</legend>
                  <div className="grid grid-cols-2 gap-1.5 max-[420px]:grid-cols-1">
                    {results.map((o) => (
                      <label
                        key={o ?? 'none'}
                        className={cn(
                          'cursor-pointer rounded-md border px-2.5 py-2 text-xs font-medium transition-[color,border-color,background-color,transform] duration-150 active:scale-[0.97]',
                          'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50',
                          outcome === o ? (o ? OUTCOME_UI[o].on : NO_REPLY_ON) : 'text-muted-foreground hover:border-primary hover:text-foreground',
                        )}
                      >
                        <input type="radio" name="contact-result" value={o ?? ''} checked={outcome === o} onChange={() => pickResult(o)} className="sr-only" />
                        {outcomeLabel(o)}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <label htmlFor={whenId} className={label}>
                    When
                  </label>
                  <input
                    id={whenId}
                    type="date"
                    value={when}
                    max={today}
                    required
                    onChange={(e) => setWhen(e.target.value || today)}
                    className="h-8 rounded-md border bg-background px-2 text-xs tabular-nums text-foreground outline-none focus-visible:border-ring"
                  />
                </div>
              </div>

              <div className="mt-4">
                <label htmlFor={noteId} className={label}>
                  Note <span className="opacity-60">(optional)</span>
                </label>
                <textarea
                  id={noteId}
                  value={note}
                  maxLength={CONTACT_NOTE_MAX}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  placeholder="e.g. replied on Instagram about the salmon treats"
                  className="w-full resize-none rounded-md border bg-background px-2.5 py-2 text-sm outline-none focus-visible:border-ring"
                />
                <span className={cn('mt-1 block text-right font-mono text-[10px] tabular-nums', left < 50 ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground')}>
                  {note.length}/{CONTACT_NOTE_MAX}
                </span>
              </div>
            </>
          )}

          {!bulk && history !== null && (
            <div className="mt-5">
              <span className={label}>Logged by the team ({history.length})</span>
              {history.length === 0 ? (
                <p className="text-xs text-muted-foreground">No manual contacts logged yet.</p>
              ) : (
                <ul className="divide-y divide-border rounded-lg border">
                  {history.map((h) => {
                    const mine = viewer !== null && h.createdBy === viewer;
                    return (
                      <li key={h.id} className="flex items-start justify-between gap-3 px-3 py-2">
                        <div className="min-w-0 text-xs">
                          <div className="font-medium text-foreground">
                            {CHANNEL_LABEL[h.channel] ?? h.channel}
                            {h.outcome && (
                              <span className={cn('ml-1.5 inline-flex items-center gap-0.5 text-[11px] font-medium', OUTCOME_UI[h.outcome].text)}>
                                <OutcomeIcon outcome={h.outcome} />{' '}
                                {outcomeLabel(h.outcome)}
                                {h.oldHandle && ' (old handle)'}
                              </span>
                            )}
                            <span className="ml-1.5 font-normal text-muted-foreground">
                              {fmtPh(h.contactedAt)}, {mine ? 'you' : h.createdBy}
                            </span>
                          </div>
                          {h.note && <p className="mt-0.5 whitespace-pre-wrap break-words text-muted-foreground">{h.note}</p>}
                        </div>
                        {mine && (
                          <button
                            type="button"
                            onClick={() => remove(h.id)}
                            onBlur={() => setConfirming((v) => (v === h.id ? null : v))}
                            disabled={pending}
                            aria-label={confirming === h.id ? 'Confirm delete' : 'Delete this contact'}
                            className={cn(
                              'flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-[color,background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-50',
                              confirming === h.id ? 'bg-destructive/10 text-destructive' : 'text-muted-foreground hover:text-destructive',
                            )}
                          >
                            <Trash2 className="size-3.5" />
                            {confirming === h.id ? 'Delete?' : null}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {msg && (
            <p role="status" className={cn('mt-3 text-xs', msg.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive')}>
              {msg.text}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t bg-muted/40 px-5 py-3">
          <span className="font-mono text-[11px] text-muted-foreground">Recorded with your account</span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-md border px-3 py-1.5 text-xs font-medium text-muted-foreground transition-[color,transform] duration-150 hover:text-foreground active:scale-[0.97]">
              Close
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={pending || !ready || !channel}
              className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-primary/90 active:scale-[0.97] disabled:opacity-50"
            >
              {pending ? 'Saving…' : bulk ? `Log ${toLog.toLocaleString()} ${toLog === 1 ? 'contact' : 'contacts'}` : 'Log contact'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
