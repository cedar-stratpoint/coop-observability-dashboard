'use client';

// Keyboard and focus behaviour of a modal dialog, shared by the leads dialogs (Log, Add lead, Lead details): focus moves to the
// `data-autofocus` control on open and back to what opened it on close; Escape closes; Tab stays inside `box`.
// Escape is caught in the capture phase, so no inner control can keep it for itself: a future dialog with a nested menu, combobox
// or confirm will close whole on Escape. An IME composition's Escape (isComposing) is left alone.
import {useEffect, type RefObject} from 'react';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';

/**
 * `returnTo`: the control to hand focus back to on close, for dialogs opened from a menu (which has already closed and dropped focus
 * by the time this mounts, so document.activeElement is no longer the real opener). Default: whatever had focus on open.
 */
export function useDialogA11y(box: RefObject<HTMLElement | null>, onClose: () => void, returnTo?: HTMLElement | null) {
  useEffect(() => {
    const opener = returnTo ?? (document.activeElement as HTMLElement | null);
    const first = box.current?.querySelector<HTMLInputElement>('[data-autofocus]');
    first?.focus();
    first?.select?.();
    // A closing menu can hand focus back to its trigger just after this mounts: take it again so focus is inside the dialog.
    const again = setTimeout(() => {
      if (box.current && !box.current.contains(document.activeElement)) first?.focus();
    }, 50);
    return () => {
      clearTimeout(again);
      if (opener?.isConnected) opener.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opener is read once, at open
  }, [box]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) onClose();
      if (e.key !== 'Tab' || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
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
    // Capture phase on the document: Escape closes wherever focus is (even on <body>), and no inner control can swallow it.
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [box, onClose]);
}
