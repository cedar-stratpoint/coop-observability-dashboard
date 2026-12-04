// BHR-11: the grid's cell popovers (computed formula, synced warning, edited cell) are replaced by the breakdown modal
// (components/analyst/breakdown-modal.tsx). What stays is the small pill button the History drawer and the toast use.

/** A small pill button: 28px tall (44px on a phone), quiet by default. */
export const POP_BTN = 'min-h-7 rounded-full border border-border bg-card px-3 text-xs font-medium transition-[border-color,transform] duration-150 ease-out enabled:hover:border-primary enabled:active:scale-[0.97] disabled:opacity-50 motion-reduce:transition-none max-md:min-h-11 max-md:px-4';
