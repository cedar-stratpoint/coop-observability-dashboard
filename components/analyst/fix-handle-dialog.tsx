'use client';

// RET-19 Task 6: "Fix Instagram handle" (mockup C). Shows what the lead wrote (read-only) and takes the correct handle. The fix is kept
// beside the original; logs under either handle stay in the lead's history and a Wrong IG status clears. Empty or the original = remove the fix.
import {useEffect, useId, useRef, useState, useTransition} from 'react';
import {createPortal} from 'react-dom';
import {useRouter} from 'next/navigation';
import {AtSign, X} from 'lucide-react';
import {fixLeadInstagram} from '@/src/spin-leads-actions';
import {validateFix} from '@/src/spin-leads-fix';
import {igHandle} from '@/src/customer-links';
import {leadHandle, type SpinLead} from '@/src/spin-leads-types';

export function FixHandleDialog({lead, name, onClose, onSaved}: {lead: SpinLead; name: string; onClose: () => void; onSaved?: (handle: string | null) => void}) {
  const router = useRouter();
  const titleId = useId();
  const inputId = useId();
  const errId = useId();
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(leadHandle(lead) ? `@${leadHandle(lead)}` : '');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const original = lead.instagram ? `@${lead.instagram}` : '—';
  const check = validateFix(value, lead.instagram);

  // Focus moves in on open and back to what opened it on close (the pencil / Fix handle button).
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    input.current?.focus();
    input.current?.select();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab' || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])')];
      if (!f.length) return;
      const [a, z] = [f[0], f[f.length - 1]];
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault();
        z.focus();
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault();
        a.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  function save() {
    if (!lead.leadId) return setError('This lead cannot be fixed here. Refresh the page.');
    if (!check.ok) return setError(check.error);
    setError(null);
    startTransition(async () => {
      const res = await fixLeadInstagram(lead.leadId as string, value);
      if (!res.ok) return setError(res.error);
      router.refresh();
      onSaved?.(res.handle);
      onClose();
    });
  }

  const unchanged = igHandle(value) === igHandle(leadHandle(lead));
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 cursor-default bg-foreground/40 backdrop-blur-[1px] animate-in fade-in-0 duration-200 motion-reduce:animate-none" />
      <div ref={box} className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-border bg-popover shadow-lg animate-in fade-in-0 zoom-in-[0.97] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:animate-none">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
            <div className="min-w-0">
              <h2 id={titleId} className="flex items-center gap-2 text-base font-semibold">
                <AtSign className="size-4" aria-hidden /> Fix Instagram handle
              </h2>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{name}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="text-muted-foreground transition-colors hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
          <div className="flex flex-col gap-3 px-5 py-4">
            <div>
              <div className="text-xs font-medium text-muted-foreground">They wrote</div>
              <div className="mt-1 h-9 rounded-lg border bg-muted/40 px-3 text-sm leading-9 text-muted-foreground" aria-label={`They wrote ${original}`}>{original}</div>
            </div>
            <div>
              <label htmlFor={inputId} className="text-xs font-medium text-muted-foreground">Correct handle</label>
              <input
                id={inputId}
                ref={input}
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  setError(null);
                }}
                placeholder="@handle"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={Boolean(error) || !check.ok}
                aria-describedby={error ? errId : undefined}
                className="mt-1 h-9 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              />
            </div>
            <p className="text-xs leading-snug text-muted-foreground">
              The original stays on record. Logs under either handle stay in this lead&rsquo;s history, and the Wrong IG status clears. Leave it empty, or type the original, to remove the fix.
            </p>
            {error && <p id={errId} role="alert" className="text-xs text-destructive">{error}</p>}
          </div>
          <div className="flex justify-end gap-2 border-t px-5 py-3">
            <button type="button" onClick={onClose} className="h-8 rounded-md border px-3 text-xs font-medium transition-[background-color,transform] duration-150 hover:bg-muted active:scale-[0.97]">Cancel</button>
            <button
              type="submit"
              disabled={pending || unchanged || !check.ok}
              className="h-8 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? 'Saving…' : 'Save handle'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
