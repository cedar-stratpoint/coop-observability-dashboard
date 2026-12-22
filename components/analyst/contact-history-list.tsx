'use client';

// "Logged by the team (N)": one person's logged contacts, newest first, with the two-step Delete. Shared by the Log dialog and the
// Lead details modal (RET-33/34). The Delete control follows canDeleteContact (own rows, plus a Customer mark by anyone); the server
// action checks the same rule again.
import {useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {Trash2} from 'lucide-react';
import {cn} from '@/lib/utils';
import {fmtPh} from '@/src/crm-compute';
import {CHANNEL_LABEL, canDeleteContact, outcomeLabel, type ContactOutcome, type CustomerContact} from '@/src/customer-contacts';
import {deleteContact} from '@/src/customer-contacts-actions';
import {OUTCOME_UI} from './contact-outcome-ui';

/** The icon of a result, from the shared map. */
function OutcomeIcon({outcome}: {outcome: ContactOutcome}) {
  const Icon = OUTCOME_UI[outcome].icon;
  return <Icon className="size-3" aria-hidden />;
}

const label = 'mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground';

export function ContactHistoryList({
  history,
  viewer,
  onDeleted,
  scroll = false,
  className,
}: {
  history: CustomerContact[];
  viewer: string | null;
  /** Called with the outcome of a delete (the list refreshes the page itself on success). */
  onDeleted?: (res: {ok: boolean; text: string}) => void;
  /** Fixed-height scroll area (Lead details): focusable and named so the keyboard can scroll it. */
  scroll?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove(id: string) {
    if (confirming !== id) {
      setConfirming(id);
      return;
    }
    startTransition(async () => {
      const res = await deleteContact(id);
      setConfirming(null);
      if (res.ok) {
        onDeleted?.({ok: true, text: 'Contact deleted.'});
        router.refresh();
      } else onDeleted?.({ok: false, text: res.error});
    });
  }

  return (
    <div className={className}>
      <span className={label}>Logged by the team ({history.length})</span>
      {history.length === 0 ? (
        <p className="text-xs text-muted-foreground">No manual contacts logged yet.</p>
      ) : (
        <ul
          className={cn('divide-y divide-border rounded-lg border', scroll && 'max-h-[196px] max-md:max-h-[168px] overflow-y-auto overscroll-contain [scrollbar-gutter:stable]')}
          tabIndex={scroll ? 0 : undefined}
          aria-label={scroll ? 'Logged by the team' : undefined}
        >
          {history.map((h) => {
            const mine = viewer !== null && h.createdBy === viewer;
            return (
              <li key={h.id} className="flex items-start justify-between gap-3 px-3 py-2">
                <div className="min-w-0 text-xs">
                  <div className="font-medium text-foreground">
                    {CHANNEL_LABEL[h.channel] ?? h.channel}
                    {h.outcome && (
                      <span className={cn('ml-1.5 inline-flex items-center gap-0.5 text-[11px] font-medium', OUTCOME_UI[h.outcome].text)}>
                        <OutcomeIcon outcome={h.outcome} /> {outcomeLabel(h.outcome)}
                        {h.oldHandle && ' (old handle)'}
                      </span>
                    )}
                    <span className="ml-1.5 font-normal text-muted-foreground">
                      {fmtPh(h.contactedAt)}, {mine ? 'you' : h.createdBy}
                    </span>
                  </div>
                  {h.note && <p className="mt-0.5 whitespace-pre-wrap break-words text-muted-foreground">{h.note}</p>}
                </div>
                {canDeleteContact(h, viewer) && (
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
  );
}
