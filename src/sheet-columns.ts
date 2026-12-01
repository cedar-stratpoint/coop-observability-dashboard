// Excel-style column names for the spreadsheet viewer (client and server). Pure.

/** Excel's column name for a 0-based index: 0 → A, 25 → Z, 26 → AA. Pure. */
export function columnName(i: number): string {
  let s = '';
  for (let k = i + 1; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(65 + ((k - 1) % 26)) + s;
  return s;
}
