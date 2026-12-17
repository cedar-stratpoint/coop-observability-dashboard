'use client';

// RET-19: the row selection both bulk tables share (Event leads, Website CRM Customers): a set of keys, "Select all shown" for the
// current page, and the header checkbox's indeterminate state. And the toast a finished bulk log shows, with Undo.
import {useEffect, useRef, useState} from 'react';
import {bulkLoggedText} from '@/src/customer-contacts';
import {undoContacts} from '@/src/customer-contacts-actions';
import type {ToastItem} from './toast-stack';

/** `resetKey`: when it changes (a filter, a search, a tab) the selection clears, so the bar always says what it acts on. */
export function useBulkSelection<T>(pageRows: readonly T[], keyOf: (row: T) => string, resetKey = '') {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => setSelected(new Set()), [resetKey]);
  const allOnPage = pageRows.length > 0 && pageRows.every((r) => selected.has(keyOf(r)));
  const someOnPage = pageRows.some((r) => selected.has(keyOf(r)));
  const toggle = (row: T) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (!next.delete(keyOf(row))) next.add(keyOf(row));
      return next;
    });
  // "Select all shown": the current page of the filtered list only.
  const togglePage = () =>
    setSelected((cur) => {
      const next = new Set(cur);
      for (const r of pageRows) allOnPage ? next.delete(keyOf(r)) : next.add(keyOf(r));
      return next;
    });
  const pageBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (pageBox.current) pageBox.current.indeterminate = someOnPage && !allOnPage;
  }, [someOnPage, allOnPage]);
  return {selected, clear: () => setSelected(new Set()), toggle, togglePage, allOnPage, someOnPage, pageBox};
}

/**
 * What to do when a bulk log saved: the "N logged · M skipped" toast with Undo, which deletes those rows and refreshes.
 * `atLimit` (RET-22, Event leads only): how many were already at Stop before the log, added as "· k already had 3+ attempts".
 */
export function bulkLoggedToast(res: {logged: number; skipped: number; noInstagram?: number; ids: string[]}, push: (t: Omit<ToastItem, 'id'>) => void, refresh: () => void, atLimit = 0) {
  const ids = res.ids;
  push({
    kind: 'ok',
    text: bulkLoggedText(res, atLimit),
    action: {
      label: 'Undo',
      onClick: () => {
        void undoContacts(ids).then((r) => {
          push(r.ok ? {kind: 'ok', text: `${r.undone.toLocaleString()} undone${r.undone < ids.length ? ` (${(ids.length - r.undone).toLocaleString()} could not be undone)` : ''}`} : {kind: 'error', text: r.error});
          if (r.ok) refresh();
        });
      },
    },
  });
}
