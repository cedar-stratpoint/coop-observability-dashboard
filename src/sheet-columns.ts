// Excel-style column names for the spreadsheet viewer (client and server). Pure.

/** Excel's column name for a 0-based index: 0 → A, 25 → Z, 26 → AA. Pure. */
export function columnName(i: number): string {
  let s = '';
  for (let k = i + 1; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(65 + ((k - 1) % 26)) + s;
  return s;
}

/** A sheet's colour and what Coop does with it, so the viewer's tabs can be told apart at a glance
 *  (owner QA, Dec 1: "color coded instead so it is easily recognizable"). Watsons' two sheets that
 *  the import reads keep fixed colours (Sales green, categories blue); any other sheet takes the
 *  next colour by its place in the file. Pure. */
export type SheetLook = {color: string; use: string};
const WATSONS: Record<string, SheetLook> = {
  per_store_per_sku: {color: 'var(--sheet-1)', use: 'Sales per store and product for the month. Coop loads this sheet into Sales.'},
  per_subclass_per_sku: {color: 'var(--sheet-2)', use: 'Each product’s category (Face, Eyes and so on). Coop reads categories from this sheet.'},
  per_sku: {color: 'var(--sheet-3)', use: 'Totals per product for the month. Watsons adds it for reference; Coop doesn’t load it.'},
  per_store_per_class: {color: 'var(--sheet-4)', use: 'Totals per store and category. Watsons adds it for reference; Coop doesn’t load it.'},
};
export function sheetLook(name: string, index: number): SheetLook {
  const known = WATSONS[name.trim().toLowerCase()];
  if (known) return known;
  return {color: `var(--sheet-${(index % 4) + 1})`, use: `Sheet ${index + 1} of this file.`};
}
