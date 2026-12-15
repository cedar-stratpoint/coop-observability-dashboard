// The order a person works a new scan through (Justin's first session, Dec 14: "If you hadn't told me, I would not
// know"): review the pages on Uploads, link the SKUs, look at Reconcile, clear the Flags, then Inventory. When the page
// you're on has nothing left to do, its main button is the next job. The counts are the drawer's (NavBadges), so the
// button and the drawer never disagree.

export type FlowStep = 'uploads' | 'skus' | 'reconcile' | 'flags' | 'inventory';

export const FLOW: readonly FlowStep[] = ['uploads', 'skus', 'reconcile', 'flags', 'inventory'];

/** The drawer's counts for the steps that have one. Reconcile is for looking, so it has none. */
export type FlowCounts = {uploads: number; skus: number; writtenIn: number; flags: number};

export type NextStepInfo = {step: FlowStep; href: string; label: string; hint: string; colour: string};

const n = (v: number) => v.toLocaleString('en-US');
const plural = (v: number, one: string, many = `${one}s`) => `${n(v)} ${v === 1 ? one : many}`;

/** What's left to do on a step's own page (null: Reconcile and Inventory, which aren't cleared). */
export function todoOn(step: FlowStep, c: FlowCounts): number | null {
  if (step === 'uploads') return c.uploads;
  if (step === 'skus') return c.skus + c.writtenIn;
  if (step === 'flags') return c.flags;
  return null;
}

function describe(step: FlowStep, c: FlowCounts): NextStepInfo {
  switch (step) {
    case 'uploads':
      return {step, href: '/uploads', label: `Next: review ${plural(c.uploads, 'page')}`, hint: `${plural(c.uploads, 'scan page')} waiting for review. Opens Uploads.`, colour: 'var(--status-crit)'};
    case 'skus': {
      const parts = [c.skus ? `${plural(c.skus, 'Watsons SKU')}` : '', c.writtenIn ? `${plural(c.writtenIn, 'written-in product')}` : ''].filter(Boolean).join(' and ');
      return {step, href: '/stock/skus', label: `Next: SKU linking · ${n(c.skus + c.writtenIn)} to link`, hint: `${parts} to link, so their sales count. Opens SKU linking.`, colour: 'var(--status-warn)'};
    }
    case 'reconcile':
      return {step, href: '/stock/audit', label: 'Next: Reconcile', hint: 'Check the forms against Watsons sales, store by store. Opens Reconcile.', colour: 'var(--primary)'};
    case 'flags':
      return {step, href: '/flags', label: `Next: Flags · ${n(c.flags)} to do`, hint: `${plural(c.flags, 'flag')} to look at. Opens Flags.`, colour: 'var(--status-crit)'};
    case 'inventory':
      return {step, href: '/stock', label: 'Next: Inventory', hint: "See what to send today and what's running low. Opens Inventory.", colour: 'var(--sheet-3)'};
  }
}

/**
 * The next job after `from`, or null while `from` still has work of its own (that work is the page's main job).
 * Steps with nothing to do are skipped; Reconcile always counts as a step to look at.
 */
export function nextStep(from: FlowStep, c: FlowCounts): NextStepInfo | null {
  const own = todoOn(from, c);
  if (own != null && own > 0) return null;
  for (const step of FLOW.slice(FLOW.indexOf(from) + 1)) {
    const todo = todoOn(step, c);
    if (todo === 0) continue;
    return describe(step, c);
  }
  return null;
}
