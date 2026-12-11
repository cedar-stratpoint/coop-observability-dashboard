// The reader returns a form's period as it saw it written ("10/16/2026", "SEPTEMBER 16, 2026",
// "Oct 16 2024", "06-16"), not the YYYY-MM-DD an <input type="date"> needs. A non-ISO value
// makes the browser blank the box, so the review showed empty period fields. This turns the
// common written shapes into YYYY-MM-DD, and returns null for anything it can't read safely
// (better an honest empty box than a guessed date). Pure.

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** 1..12 for a month name or a real abbreviation of one ("Sept", "Oct."), else null. A word
 *  that only starts like a month ("Octember") is not one. */
function monthOf(word: string): number | null {
  const w = word.toLowerCase().replace(/\.$/, '');
  if (w.length < 3) return null;
  const i = MONTH_NAMES.findIndex((name) => name.startsWith(w));
  return i >= 0 ? i + 1 : null;
}

const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate();

function build(y: number, m: number, d: number, clampEnd = false): string | null {
  if (!(y >= 2000 && y <= 2100) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return null;
  // An impossible day (Sep 31) is refused rather than rolled over by the date input. As a period's
  // END it means the month's end (BAs write "Sept 16 to 31"), so clampEnd takes the last day.
  const last = lastDay(y, m);
  if (d > last && !clampEnd) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

const fullYear = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));

/** A written period date as YYYY-MM-DD, or null. `fallbackYear` fills a date written
 *  without a year ("06-16"); without it such a date stays null. */
export function toIsoDate(raw: string | null | undefined, fallbackYear?: number | null, opts: {clampEnd?: boolean} = {}): string | null {
  const s = raw?.trim();
  if (!s) return null;
  const c = Boolean(opts.clampEnd);
  let m: RegExpExecArray | null;
  // 2024-10-16 (also 2024/10/16)
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) return build(Number(m[1]), Number(m[2]), Number(m[3]), c);
  // 10/16/2024, 10-16-24 (month first: how the Goldline forms are written)
  if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(s))) return build(fullYear(m[3]), Number(m[1]), Number(m[2]), c);
  // 10/16, 06-16 (no year)
  if ((m = /^(\d{1,2})[-/.](\d{1,2})$/.exec(s))) return fallbackYear ? build(fallbackYear, Number(m[1]), Number(m[2]), c) : null;
  // SEPTEMBER 16, 2026 · Oct 16 2024 · Oct. 16
  if ((m = /^([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?(?:\s+(\d{2}|\d{4}))?$/.exec(s))) {
    const mo = monthOf(m[1]);
    const y = m[3] ? fullYear(m[3]) : fallbackYear;
    return mo && y ? build(y, mo, Number(m[2]), c) : null;
  }
  // October-16-2026 · Oct-16-2026 · Oct/16/26 (how the BAs write it on the form's header line)
  if ((m = /^([A-Za-z]+)\.?[-/](\d{1,2})[-/,](\d{2}|\d{4})$/.exec(s))) {
    const mo = monthOf(m[1]);
    return mo ? build(fullYear(m[3]), mo, Number(m[2]), c) : null;
  }
  // 16 October 2024
  if ((m = /^(\d{1,2})\s+([A-Za-z]+)\.?,?(?:\s+(\d{2}|\d{4}))?$/.exec(s))) {
    const mo = monthOf(m[2]);
    const y = m[3] ? fullYear(m[3]) : fallbackYear;
    return mo && y ? build(y, mo, Number(m[1]), c) : null;
  }
  return null;
}

/** The day of the month as written, in the same shapes toIsoDate reads, else null. */
function writtenDay(raw: string | null | undefined): number | null {
  const s = raw?.trim() ?? '';
  const m =
    /^\d{4}[-/.]\d{1,2}[-/.](\d{1,2})$/.exec(s) ??
    /^\d{1,2}[-/.](\d{1,2})(?:[-/.](?:\d{2}|\d{4}))?$/.exec(s) ??
    /^[A-Za-z]+\.?[-/](\d{1,2})[-/,](?:\d{2}|\d{4})$/.exec(s) ??
    /^[A-Za-z]+\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?(?:\s+(?:\d{2}|\d{4}))?$/.exec(s) ??
    /^(\d{1,2})\s+[A-Za-z]+/.exec(s);
  return m ? Number(m[1]) : null;
}

/** The first value that is already a valid YYYY-MM-DD (a real date: "2026-09-31" is not), else the
 *  first raw one that converts. */
export function firstIsoDate(...candidates: Array<string | null | undefined>): string | null {
  for (const c of candidates) {
    const t = c?.trim();
    if (t && /^\d{4}-\d{2}-\d{2}$/.test(t) && toIsoDate(t) === t) return t;
  }
  for (const c of candidates) {
    const iso = toIsoDate(c);
    if (iso) return iso;
  }
  return null;
}

/** A period's two ends as YYYY-MM-DD. Each end prefers an already-ISO candidate (the page
 *  sort's year-checked date), else converts the written one; a written end without a year
 *  ("10/16") borrows the year from the other end ("10/31/2024"). An end it can't place stays null. */
export function isoPeriod(
  start: Array<string | null | undefined>,
  end: Array<string | null | undefined>,
): {start: string | null; end: string | null; endDayRead?: number; readAs?: {start: string; end: string}} {
  let s = firstIsoDate(...start);
  let e = firstIsoDate(...end);
  const yearOf = (iso: string | null) => (iso ? Number(iso.slice(0, 4)) : null);
  if (!s && e) s = start.map((c) => toIsoDate(c, yearOf(e))).find(Boolean) ?? null;
  if (!e && s) e = end.map((c) => toIsoDate(c, yearOf(s))).find(Boolean) ?? null;
  // An end written past the month's last day ("Sept 16 to 31") is the month's end (QA Nov 29: it was
  // dropped, then the year snap turned it into the 28th). endDayRead keeps the day as written.
  let endDayRead: number | null = null;
  if (!e) {
    for (const c of end) {
      const clamped = toIsoDate(c, yearOf(s), {clampEnd: true});
      if (!clamped) continue;
      e = clamped;
      endDayRead = writtenDay(c);
      break;
    }
  }
  // The page sort lists a period's two dates low to high, so a period written backwards
  // ("October-16-2024 / October-01-2024") arrives as Oct 1 to 16 and was committed that way (owner
  // QA, Dec 1: Lee Plaza page 8). When the written dates are backwards and are the same two days,
  // the written order decides (fixInvertedPeriod then reads it as the 16th to the month's end).
  if (s && e) {
    const isIso = (c: string | null | undefined) => /^\d{4}-\d{2}-\d{2}$/.test(c?.trim() ?? '');
    const rs = toIsoDate(start.find((c) => c?.trim() && !isIso(c)), yearOf(s));
    const re = toIsoDate(end.find((c) => c?.trim() && !isIso(c)), yearOf(e));
    const day = (iso: string) => iso.slice(5);
    if (rs && re && day(re) < day(rs) && s <= e && day(s) === day(re) && day(e) === day(rs)) {
      [s, e] = [`${e.slice(0, 4)}${rs.slice(4)}`, `${s.slice(0, 4)}${re.slice(4)}`];
    }
  }
  const fixed = fixInvertedPeriod({start: s, end: e});
  return {
    start: fixed.start,
    end: fixed.end,
    ...(endDayRead != null && e && endDayRead !== Number(e.slice(8)) ? {endDayRead} : {}),
    ...(fixed.readAs ? {readAs: fixed.readAs} : {}),
  };
}

/** A period whose end comes before its start (QA Nov 29: "October-16-2026 to October-01-2026").
 *  A Nichido form covers the 1st to the 15th or the 16th to the month's end, so the start's cut-off
 *  is used: a start on the 16th or later runs to the month's end, a start on the 1st to the 15th.
 *  Any other start keeps the two dates, swapped. `readAs` is the period as read. Pure. */
export function fixInvertedPeriod(p: {start: string | null; end: string | null}): {start: string | null; end: string | null; readAs?: {start: string; end: string}} {
  const {start, end} = p;
  if (!start || !end || end >= start) return {start, end};
  const y = Number(start.slice(0, 4));
  const m = Number(start.slice(5, 7));
  const d = Number(start.slice(8, 10));
  const fixedEnd = d >= 16 ? `${start.slice(0, 8)}${String(lastDay(y, m)).padStart(2, '0')}` : d === 1 ? `${start.slice(0, 8)}15` : null;
  return fixedEnd ? {start, end: fixedEnd, readAs: {start, end}} : {start: end, end: start, readAs: {start, end}};
}

/** A date safe to store, from a read period. A valid YYYY-MM-DD passes; an end day past the
 *  month's last ("Sept 16 to 31" read as 2026-09-31) means the month's end and becomes its last
 *  day; anything else unusable is null, since the database refuses an impossible date and that
 *  failed a whole store assignment. */
export function storableDate(s: string | null | undefined, end = false): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s?.trim() ?? '');
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1) return null;
  const last = new Date(y, mo, 0).getDate();
  if (d <= last) return `${m[1]}-${m[2]}-${m[3]}`;
  return end && d <= 31 ? `${m[1]}-${m[2]}-${String(last).padStart(2, '0')}` : null;
}

/** A period whose year disagrees with the year most of its scan reads, moved to that year
 *  (QA Nov 27: a handwritten "2026" read as 2024, 2020, 2016 on a third of prod pages; the board
 *  already snaps them via reconcileYears, the page review did not). Month and day are kept; a
 *  Feb 29 that doesn't exist in the target year becomes Feb 28. `yearRead` is the year the page
 *  read when it was moved, else null. Pure. */
export function snapPeriodYear<P extends {start: string | null; end: string | null}>(
  p: P,
  scanYear: number | null,
): P & {yearRead: number | null} {
  const yr = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? Number(s.slice(0, 4)) : null);
  const read = yr(p.start) ?? yr(p.end);
  if (scanYear == null || read == null || read === scanYear) return {...p, yearRead: null} as P & {yearRead: number | null};
  const move = (s: string | null) => {
    if (!s || yr(s) == null) return s;
    // Same month and day in the scan's year, or that month's last day (Feb 29 → Feb 28; a stray
    // Sep 31 → Sep 30, never the 28th).
    const mo = Number(s.slice(5, 7));
    const day = Math.min(Number(s.slice(8, 10)), lastDay(scanYear, mo));
    return `${scanYear}-${s.slice(5, 7)}-${String(day).padStart(2, '0')}`;
  };
  return {...p, start: move(p.start), end: move(p.end), yearRead: read} as P & {yearRead: number | null};
}

/** A month's two form cut-offs (a Nichido form covers the 1st to the 15th, or the 16th to the
 *  month's last day), as YYYY-MM-DD with a short label ("1 to 15", "16 to 31"). `month` is 0-based. */
export function halfMonths(year: number, month: number): Array<{start: string; end: string; label: string}> {
  const mm = String(month + 1).padStart(2, '0');
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return [
    {start: `${year}-${mm}-01`, end: `${year}-${mm}-15`, label: '1 to 15'},
    {start: `${year}-${mm}-16`, end: `${year}-${mm}-${last}`, label: `16 to ${last}`},
  ];
}

/** A form period as the review shows it: "Sep 16 to 30, 2026" within one month, else
 *  "Sep 16 to Oct 3, 2026" / "Dec 16, 2025 to Jan 3, 2026"; one day as "Sep 16, 2026". */
export function periodLabel(start: string, end: string): string {
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  if (start === end) return `${M[sm - 1]} ${sd}, ${sy}`;
  if (sy === ey && sm === em) return `${M[sm - 1]} ${sd} to ${ed}, ${sy}`;
  if (sy === ey) return `${M[sm - 1]} ${sd} to ${M[em - 1]} ${ed}, ${sy}`;
  return `${M[sm - 1]} ${sd}, ${sy} to ${M[em - 1]} ${ed}, ${ey}`;
}
