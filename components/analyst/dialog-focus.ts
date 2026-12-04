// BHR-13 review: the shared dialog overlay's initial focus (components/analyst/breakdown-modal.tsx DialogShell). Pure, no React.
/**
 * Focus into a dialog that just opened: unless its content already focused something inside it (BHR-11 focuses its first field itself), the panel
 * takes focus (tabIndex -1), so focus never stays on the button behind an aria-modal dialog.
 */
export function focusInto(panel: Pick<HTMLElement, 'contains' | 'focus'> | null, active: Element | null): void {
  if (panel && !panel.contains(active)) panel.focus({preventScroll: true});
}
