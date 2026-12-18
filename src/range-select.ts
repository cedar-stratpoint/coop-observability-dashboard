// RET-27: shift-click range and Cmd/Ctrl-click select on the desktop bulk tables. Pure, so the hook and tables only wire it.

/** Every key from `anchor` to `clicked` (either direction) takes the clicked row's new state. Without a usable anchor, only `clicked` toggles. */
export function rangeSelect(selected: ReadonlySet<string>, keys: readonly string[], anchor: string | null, clicked: string): Set<string> {
  const next = new Set(selected);
  const to = keys.indexOf(clicked);
  const from = anchor === null ? -1 : keys.indexOf(anchor);
  const on = !selected.has(clicked);
  const apply = (k: string) => (on ? next.add(k) : next.delete(k));
  if (from < 0 || to < 0) {
    apply(clicked);
    return next;
  }
  for (const k of keys.slice(Math.min(from, to), Math.max(from, to) + 1)) apply(k);
  return next;
}

/** What a click does. `control` = a link, button, input, label, select or textarea inside the row: it keeps its own behaviour. */
export function clickIntent(e: {shiftKey: boolean; metaKey: boolean; ctrlKey: boolean}, where: 'box' | 'row' | 'control'): 'range' | 'toggle' | 'none' {
  if (where === 'control') return 'none';
  if (e.shiftKey) return 'range';
  if (where === 'box') return 'toggle';
  return e.metaKey || e.ctrlKey ? 'toggle' : 'none';
}

/** The row-level click handler's selector for "a control inside the row". */
export const ROW_CONTROL_SELECTOR = 'a,button,input,label,select,textarea';

type Mods = {shiftKey: boolean; metaKey: boolean; ctrlKey: boolean};

/** A click on a table row: `isControl` = the click landed on a link, button, input, label, select or textarea inside it. */
export function rowIntent(e: Mods, isControl: boolean): 'range' | 'toggle' | 'none' {
  return clickIntent(e, isControl ? 'control' : 'row');
}

/** Shift+mousedown on row whitespace would start a text selection; on a control it must behave natively. */
export function shouldBlockTextSelect(e: Mods, isControl: boolean): boolean {
  return e.shiftKey && !isControl;
}

/** Row event wiring shared by the desktop bulk tables: spread onto the `<tr>`. */
export function rowSelectHandlers<E extends Mods & {target: EventTarget; preventDefault(): void}>(onRange: () => void, onToggle: () => void) {
  const isControl = (e: E) => !!(e.target as Element).closest?.(ROW_CONTROL_SELECTOR);
  return {
    onMouseDown: (e: E) => {
      if (shouldBlockTextSelect(e, isControl(e))) e.preventDefault();
    },
    onClick: (e: E) => {
      const intent = rowIntent(e, isControl(e));
      if (intent === 'range') onRange();
      else if (intent === 'toggle') onToggle();
    },
  };
}
