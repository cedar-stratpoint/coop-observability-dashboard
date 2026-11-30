// Peak-end plan P2 (Nov 30): where a scan stands while it's reviewed page by page. The goal
// gradient: the finish line in view on every page, and one "Halfway there" as it's crossed.
// Pure; the strip is components/analyst/scan-progress.tsx.

export type ProgressPage = {id: string; n: number; status: string; kind: string | null; /** Opens the page (the strip's tiles are links). */ href?: string};
export type ProgressState = 'done' | 'todo' | 'reading' | 'aside' | 'failed';

const OPEN = new Set(['needs_review']);
const READING = new Set(['processing', 'queued', 'queued_batch']);

export function progressState(p: Pick<ProgressPage, 'status' | 'kind'>): ProgressState {
  if (p.status === 'committed') return 'done';
  if (p.kind === 'sales' || p.kind === 'blank' || p.status === 'rejected') return 'aside';
  if (p.status === 'failed') return 'failed';
  if (READING.has(p.status)) return 'reading';
  return OPEN.has(p.status) ? 'todo' : 'aside';
}

/** Pages that are (or will be) reviewed: committed, to review, or still being read. */
export function progressCounts(pages: Array<Pick<ProgressPage, 'status' | 'kind'>>): {done: number; total: number} {
  let done = 0;
  let total = 0;
  for (const p of pages) {
    const s = progressState(p);
    if (s === 'done') done++;
    if (s === 'done' || s === 'todo' || s === 'reading') total++;
  }
  return {done, total};
}

/** After committing page `id`: the new tally, and whether this commit crossed halfway. */
export function progressAfterCommit(pages: ProgressPage[], id: string): {done: number; total: number; halfway: boolean} {
  const before = progressCounts(pages);
  const me = pages.find((p) => p.id === id);
  const counted = me && progressState(me) !== 'done';
  const done = before.done + (counted ? 1 : 0);
  const total = Math.max(before.total, done);
  const halfway = Boolean(counted) && total >= 4 && done * 2 >= total && (done - 1) * 2 < total;
  return {done, total, halfway};
}
