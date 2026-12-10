// The stock flow's five steps, Count › Check › Decide › Ship › Receive (Dec 9 first-glance plan, D4; Check
// added Dec 10, owner: "Inventory is also an important step"). One step, one page: the lit step is the job
// done on that page.
// Pure: the step list, where each one goes, and the counts behind it (stepCounts is unit-tested;
// goldline-stock-jobs.ts reads the rows on the server). One colour per step, the app's job
// colours: Count red like Upload, Decide green like Approve, Ship amber like Order, Receive blue
// like Review, Check plum (Inventory's own colour).

export type StepKey = 'count' | 'check' | 'decide' | 'ship' | 'receive';
/** The page a strip sits on: it lights that page's step, and a step pointing at this page isn't a link. */
export type StepPage = 'overview' | 'uploads' | 'inventory' | 'restock' | 'orders';

export type StockJobs = {
  /** Scan pages waiting for review (Count). */
  scans: number;
  /** Products Inventory says to send today (Check): its Send today pill. */
  sendToday: number;
  /** This half month's suggested lines nobody has decided yet (Decide), and the stores they're at. */
  toDecide: number;
  decideStores: number;
  /** Approved lines with no purchase order yet (Ship). */
  readyToSend: number;
  /** PO lines not received yet (Receive), and POs with a line that has arrived but isn't recorded. */
  onTheWay: number;
  toRecord: number;
  /** PO lines on those arrived POs, not recorded yet (Overview: "N products to record"). */
  toRecordLines: number;
};

export type Step = {
  key: StepKey;
  n: number;
  label: string;
  /** The job colour (a CSS colour) and its light tint for the number circle. */
  colour: string;
  tint: string;
  href: string;
  /** The page it opens, for "Go to …". */
  dest: string;
  /** One line on hover and focus: what the number is and what a click does. */
  hint: (v: number) => string;
  value: (j: StockJobs) => number;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export const STEPS: Step[] = [
  {
    key: 'count',
    n: 1,
    label: 'Count',
    colour: 'var(--status-crit)',
    tint: 'color-mix(in oklab, var(--status-crit) 14%, var(--card))',
    href: '/uploads',
    dest: 'Uploads',
    hint: (v) => (v ? `${plural(v, 'scan page')} waiting for review on Uploads. Opens Uploads.` : 'Every scan is reviewed. Opens Uploads.'),
    value: (j) => j.scans,
  },
  {
    key: 'check',
    n: 2,
    label: 'Check',
    colour: 'var(--sheet-3)',
    tint: 'color-mix(in oklab, var(--sheet-3) 14%, var(--card))',
    href: '/stock',
    dest: 'Inventory',
    hint: (v) => (v ? `${plural(v, 'product')} to send today on Inventory, and what's running low. Opens Inventory.` : "Nothing has to go out today. Opens Inventory, to see what's running low."),
    value: (j) => j.sendToday,
  },
  {
    key: 'decide',
    n: 3,
    label: 'Decide',
    colour: 'var(--status-good)',
    tint: 'color-mix(in oklab, var(--status-good) 14%, var(--card))',
    href: '/stock/restock?show=to_decide',
    dest: 'Restock',
    hint: (v) => (v ? `${plural(v, 'suggested line')} waiting for your OK on Restock. Opens Restock.` : 'Nothing waiting for a decision. Opens Restock.'),
    value: (j) => j.toDecide,
  },
  {
    key: 'ship',
    n: 4,
    label: 'Ship',
    colour: 'var(--status-warn)',
    tint: 'color-mix(in oklab, var(--status-warn) 14%, var(--card))',
    href: '/stock/restock?show=ready',
    dest: 'Restock',
    hint: (v) => (v ? `${plural(v, 'approved line')} with no purchase order yet. Opens them on Restock.` : 'Every approved line is on a purchase order. Opens Restock.'),
    value: (j) => j.readyToSend,
  },
  {
    key: 'receive',
    n: 5,
    label: 'Receive',
    colour: 'var(--sheet-2)',
    tint: 'color-mix(in oklab, var(--sheet-2) 14%, var(--card))',
    href: '/stock/orders',
    dest: 'Orders',
    hint: (v) => (v ? `${plural(v, 'line')} on purchase orders not received yet. Opens Orders.` : 'Everything sent has been received. Opens Orders.'),
    value: (j) => j.onTheWay,
  },
];

/** Which step a page lights. */
export const STEP_OF: Record<StepPage, StepKey | null> = {overview: null, uploads: 'count', inventory: 'check', restock: 'decide', orders: 'receive'};
/** The page each step's link lands on (a step whose page is the current one isn't a link, except Ship, which filters Restock). */
const PAGE_OF: Record<StepKey, StepPage> = {count: 'uploads', check: 'inventory', decide: 'restock', ship: 'restock', receive: 'orders'};

/** How the strip shows one step on one page: lit, a link (and its hover words), or both. Restock holds two
 *  steps: Decide (its suggestions) and Ship (?show=ready, the approved lines with no order yet); `current`
 *  says which one is showing, and the other one switches to it in place. */
export function stepView(step: Step, page: StepPage, current?: StepKey | null): {on: boolean; link: boolean; go: string} {
  const lit = current ?? STEP_OF[page];
  const on = lit === step.key;
  if (page === 'restock' && (step.key === 'ship' || step.key === 'decide')) return {on, link: !on, go: step.key === 'ship' ? 'Show them' : 'Show them'};
  return {on, link: PAGE_OF[step.key] !== page, go: `Go to ${step.dest}`};
}

type Rec = {id: string; storeCode: string; state: 'send' | 'covered' | 'held'; decision: string; finalQty: number | null};
type PoLineLite = {poId: string; recommendationId: string | null; received: boolean; arrivesOn: string | null};

/** The four counts from this half month's lines and every PO line (today = Manila date). */
export function stepCounts(input: {scans: number; recs: Rec[]; poLines: PoLineLite[]; today: string}): StockJobs {
  const onPo = new Set(input.poLines.map((l) => l.recommendationId).filter(Boolean) as string[]);
  const pending = input.recs.filter((r) => r.state === 'send' && r.decision === 'pending');
  const ready = input.recs.filter((r) => (r.decision === 'approved' || r.decision === 'edited') && (r.finalQty ?? 0) > 0 && !onPo.has(r.id));
  const open = input.poLines.filter((l) => !l.received);
  // No delivery-time estimate (Dec 10): every line sent and not received is one to record.
  const arrived = open;
  const arrivedPos = new Set(arrived.map((l) => l.poId));
  return {
    scans: input.scans,
    sendToday: 0, // from Inventory's board, filled in by stockJobs
    toDecide: pending.length,
    decideStores: new Set(pending.map((r) => r.storeCode)).size,
    readyToSend: ready.length,
    onTheWay: open.length,
    toRecord: arrivedPos.size,
    toRecordLines: arrived.length,
  };
}
