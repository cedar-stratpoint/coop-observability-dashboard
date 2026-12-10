// Which month a range calendar opens on (owner 2026-12-10: the Sales "Custom range…" calendar always opened on July, the first month with
// data). Pure, client-safe; used by components/ui/calendar.tsx.

/**
 * The month (YYYY-MM) to show first: the picked range's end (else its start) when one is picked; otherwise today's month, kept inside
 * min..max so it never opens on a month where every day is disabled. Days are YYYY-MM-DD; for Sales, `max` is today in PH time.
 */
export function openingMonth(value: {start: string | null; end: string | null}, {today, min, max}: {today: string; min?: string; max?: string}): string {
  let day = value.end ?? value.start ?? today;
  if (!value.end && !value.start) {
    if (max && day > max) day = max;
    if (min && day < min) day = min;
  }
  return day.slice(0, 7);
}
