'use client';

// Keyboard and focus behaviour of a modal dialog, shared by the small leads dialogs (Fix handle, Add lead): focus moves to the
// `data-autofocus` control on open and back to what opened it on close; Escape closes; Tab stays inside `box`.
import {useEffect, type RefObject} from 'react';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';

export function useDialogA11y(box: RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLInputElement>('[data-autofocus]');
    first?.focus();
    first?.select?.();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, [box]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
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
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [box, onClose]);
}
