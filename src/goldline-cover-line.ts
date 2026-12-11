// "Enough stock to last until March, based on last year's January to March sales" (Dec 9 Words page),
// replacing "Covers Jan 2027 to Mar 2027 · First half of December run, from last year's Jan 2026 to Mar 2026".
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const long = (ym: string | undefined) => (ym && /^\d{4}-\d{2}/.test(ym) ? (LONG[Number(ym.slice(5, 7)) - 1] ?? '') : '');

export function coverLine(months: string[], lastYear: string[]): string {
  const until = long(months[months.length - 1]);
  if (!until) return 'Enough stock for the coming months';
  const from = long(lastYear[0]);
  const to = long(lastYear[lastYear.length - 1]);
  const basis = from && to ? (from === to ? `last year's ${from} sales` : `last year's ${from} to ${to} sales`) : "last year's sales";
  return `Enough stock to last until ${until}, based on ${basis}`;
}
