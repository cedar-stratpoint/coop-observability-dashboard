'use client';

// RET-32: edit or add a lead's Instagram handle in place (mock v9-edit). Lifted from the old Fix handle dialog: the same validateFix and
// fixLeadInstagram, so the original stays on record beside the fix, logs under either handle stay in the lead's history and a Wrong IG
// status clears. Empty (or the original) removes the fix. The popover anchors to the ✎ beside the handle or to the row's ⋯.
import {useEffect, useId, useRef, useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {Popover} from '@base-ui/react/popover';
import {cn} from '@/lib/utils';
import {fixLeadInstagram} from '@/src/spin-leads-actions';
import {validateFix, type FixResult} from '@/src/spin-leads-fix';
import {igHandle} from '@/src/customer-links';
import {handleUndoValue} from '@/src/lead-marks';
import {leadHandle, type SpinLead} from '@/src/spin-leads-types';

type Fix = (leadId: string, handle: string) => Promise<FixResult>;
type Push = (t: {kind: 'ok' | 'error'; text: string; action?: {label: string; onClick: () => void}}) => void;

export const handleEditTitle = (l: SpinLead): string => (leadHandle(l) ? 'Edit Instagram handle' : 'Add Instagram handle');

/** Checks the typed handle, then saves it. Never calls `fix` for an invalid handle or a lead without an id. */
export async function submitHandle(lead: SpinLead, value: string, fix: Fix = fixLeadInstagram): Promise<FixResult> {
  if (!lead.leadId) return {ok: false, error: 'This lead cannot be edited here. Refresh the page.'};
  const check = validateFix(value, lead.instagram);
  if (!check.ok) return {ok: false, error: check.error};
  return fix(lead.leadId, value);
}

/**
 * The toast after a save: "Handle for Ana saved as @x", with Undo putting back the handle `before` had (its fix, or none).
 * `before` is the lead as it was when the edit opened.
 */
export function handleSavedToast({before, name, handle, push, refresh, fix = fixLeadInstagram}: {before: SpinLead; name: string; handle: string | null; push: Push; refresh: () => void; fix?: Fix}) {
  const leadId = before.leadId;
  push({
    kind: 'ok',
    text: handle ? `Handle for ${name} saved as @${handle}` : `Fix removed for ${name}; the original handle is back`,
    action: leadId
      ? {
          label: 'Undo',
          onClick: () => {
            void fix(leadId, handleUndoValue(before)).then((r) => {
              push(r.ok ? {kind: 'ok', text: `Handle for ${name} restored`} : {kind: 'error', text: r.error});
              if (r.ok) refresh();
            });
          },
        }
      : undefined,
  });
}

// Phone (<768px): the field and both buttons are 44px tap targets.
const BTN = 'h-8 rounded-md px-3 text-xs font-medium transition-[background-color,opacity,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none max-md:h-11';

/**
 * The handle form: the field (focused and selected on open), an inline error, and Cancel / Save. Enter saves; Esc cancels.
 * `compact` = the popover (short help); otherwise the longer note on what a fix does. `inline` (Lead details) has no Cancel,
 * and Esc is left to the dialog, which closes.
 */
export function HandleEditForm({
  lead,
  wrong = false,
  onSaved,
  onCancel,
  compact = false,
  autoFocus = true,
  inline = false,
  inputRef,
  titleId: titleIdProp,
  busyRef,
}: {
  lead: SpinLead;
  /** The handle is logged as wrong (Wrong IG): the help says saving clears it. */
  wrong?: boolean;
  onSaved: (handle: string | null) => void;
  onCancel?: () => void;
  compact?: boolean;
  /** Focus and select the field on open (default). Off when the form sits inside a bigger dialog that owns focus. */
  autoFocus?: boolean;
  /** Inside Lead details: no title (the section is labelled) and no Cancel (the dialog's Close does that). */
  inline?: boolean;
  inputRef?: React.RefObject<HTMLInputElement>;
  /** The title's id, when the popover names its dialog by it. */
  titleId?: string;
  /** True while a save is in flight, so the popover can refuse to close and lose a failed save's error. */
  busyRef?: React.MutableRefObject<boolean>;
}) {
  const router = useRouter();
  const ownTitleId = useId();
  const titleId = titleIdProp ?? ownTitleId;
  const errId = useId();
  const own = useRef<HTMLInputElement>(null);
  const input = inputRef ?? own;
  const [value, setValue] = useState(leadHandle(lead) ? `@${leadHandle(lead)}` : '');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const check = validateFix(value, lead.instagram);
  const unchanged = igHandle(value) === igHandle(leadHandle(lead));
  const wrote = lead.instagramFixed && lead.instagram && lead.instagramFixed !== lead.instagram ? lead.instagram : null;

  useEffect(() => {
    if (!autoFocus) return;
    input.current?.focus();
    input.current?.select();
  }, [input, autoFocus]);

  function save() {
    if (pending) return;
    if (unchanged) return onCancel?.();
    if (busyRef) busyRef.current = true;
    startTransition(async () => {
      let res: FixResult;
      try {
        res = await submitHandle(lead, value);
      } catch {
        // The request itself failed (offline, server down): say so instead of silently un-pending.
        res = {ok: false, error: 'Could not save. Check your connection and try again.'};
      } finally {
        if (busyRef) busyRef.current = false;
      }
      if (!res.ok) return setError(res.error);
      router.refresh();
      onSaved(res.handle);
    });
  }

  const saveButton = (
    <button
      type="submit"
      disabled={pending || !check.ok}
      className={cn(
        BTN,
        inline
          ? 'h-9 border bg-background hover:bg-muted max-md:h-11 disabled:cursor-not-allowed disabled:opacity-50'
          : 'bg-primary font-semibold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50',
      )}
    >
      {pending ? 'Saving…' : 'Save'}
    </button>
  );

  return (
    <form
      aria-labelledby={inline ? undefined : titleId}
      aria-label={inline ? 'Fix handle' : undefined}
      className={cn('flex flex-col gap-2', compact && 'w-[270px] max-w-[calc(100vw-24px)]')}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {!inline && (
        <h3 id={titleId} className="text-[11.5px] font-medium text-muted-foreground">
          {handleEditTitle(lead)}
        </h3>
      )}
      <div className={cn(inline && 'flex items-center gap-2')}>
      <input
        ref={input}
        data-autofocus={autoFocus ? '' : undefined}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onCancel?.();
          }
        }}
        placeholder="@handle"
        aria-label="Instagram handle"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-invalid={Boolean(error) || !check.ok}
        aria-describedby={error ? errId : undefined}
        className="h-9 w-full min-w-0 flex-1 rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 aria-[invalid=true]:border-destructive max-md:h-11"
      />
      {inline && saveButton}
      </div>
      {error ? (
        <p id={errId} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        !check.ok && <p className="text-xs text-destructive">{check.error}</p>
      )}
      {wrote && <p className="text-xs text-muted-foreground">They wrote @{wrote}. Leave it empty to go back to it.</p>}
      <p className="text-xs leading-snug text-muted-foreground">
        {wrong ? 'Logged as wrong handle. Saving a new one clears the Wrong IG mark.' : 'Saving clears a Wrong IG mark.'}
        {!compact && !inline && ' The original stays on record, and logs under either handle stay in this lead’s history.'}
      </p>
      {!inline && (
        <div className="mt-1 flex items-center justify-between gap-2">
          <button type="button" onClick={onCancel} className={cn(BTN, 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
            Cancel
          </button>
          {saveButton}
        </div>
      )}
    </form>
  );
}

const POPUP =
  'origin-[var(--transform-origin)] rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-[0_12px_32px_-12px_rgb(0_0_0/0.4)] outline-none transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 motion-reduce:transition-none';

/**
 * The handle form in a popover anchored to `anchor` (the ✎ or the row's ⋯). Open while mounted; Esc, Cancel, Save or a click outside
 * closes it, except while a save is in flight (its error would be lost with the form). Focus goes back to the anchor unless the close
 * came from a click elsewhere. A press on the anchor itself is left to the anchor (it toggles the popover), so it does not close and
 * reopen. The popup (role=dialog) is named by the form's title.
 */
export function HandleEditPopover({lead, wrong, anchor, onClose, onSaved, busyRef}: {lead: SpinLead; wrong?: boolean; anchor: HTMLElement; onClose: () => void; onSaved: (handle: string | null) => void; busyRef?: React.MutableRefObject<boolean>}) {
  const input = useRef<HTMLInputElement>(null);
  const own = useRef(false);
  const busy = busyRef ?? own;
  const titleId = useId();
  const close = (refocus: boolean) => {
    if (busy.current) return;
    if (refocus && anchor.isConnected) anchor.focus();
    onClose();
  };
  return (
    <Popover.Root
      open
      onOpenChange={(open, details) => {
        if (open) return;
        const outside = details.reason === 'outside-press';
        if (outside && details.event?.target instanceof Node && anchor.contains(details.event.target)) return;
        close(!outside);
      }}
    >
      <Popover.Portal>
        <Popover.Positioner anchor={anchor} side="bottom" align="start" sideOffset={6} collisionPadding={12} className="z-50">
          <Popover.Popup initialFocus={input} finalFocus={false} aria-labelledby={titleId} className={POPUP}>
            <HandleEditForm
              lead={lead}
              wrong={wrong}
              compact
              inputRef={input}
              titleId={titleId}
              busyRef={busy}
              onCancel={() => close(true)}
              onSaved={(h) => {
                close(true);
                onSaved(h);
              }}
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
