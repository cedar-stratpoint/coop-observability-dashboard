// A stored spreadsheet (a Watsons POS Sales Data .xlsx, or a POS .csv) as plain sheets of text, so
// the upload page can show it inside Coop instead of the browser downloading it (owner QA, Dec 1:
// "so Justin and his dad can inspect the contents of the excel file within Coop").
//
// Uses exceljs's streaming reader, like the Watsons import: the sales sheet carries ~74k merged
// cells and the full loader spends minutes on them. Each row keeps its row number (the stream skips
// empty rows), so the viewer numbers rows as Excel does. Capped so one huge file can't flood the page.
import ExcelJS from 'exceljs';
import {Readable} from 'node:stream';
import {cellText} from './shopee-import/cells';

export type SheetRow = {n: number; cells: string[]};
export type PreviewSheet = {name: string; rows: SheetRow[]; cols: number; truncated: boolean};
export type SheetPreview = {sheets: PreviewSheet[]; error: string | null};

export const MAX_ROWS = 250000;
export const MAX_COLS = 60;

/** Trailing empty cells dropped, capped at MAX_COLS. Pure. */
export function trimRow(cells: string[]): string[] {
  let end = Math.min(cells.length, MAX_COLS);
  while (end > 0 && !cells[end - 1]?.trim()) end--;
  return cells.slice(0, end);
}

export async function readSheetPreview(bytes: ArrayBuffer | Uint8Array | Buffer): Promise<SheetPreview> {
  const sheets: PreviewSheet[] = [];
  try {
    const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes);
    const reader = new ExcelJS.stream.xlsx.WorkbookReader(Readable.from([buf]), {sharedStrings: 'cache', worksheets: 'emit', styles: 'ignore', hyperlinks: 'ignore'});
    for await (const ws of reader as unknown as AsyncIterable<AsyncIterable<ExcelJS.Row> & {name: string}>) {
      const sheet: PreviewSheet = {name: ws.name ?? `Sheet ${sheets.length + 1}`, rows: [], cols: 0, truncated: false};
      // Every sheet is drained, even past the cap, for the stream to move on.
      for await (const row of ws) {
        if (sheet.rows.length >= MAX_ROWS) {
          sheet.truncated = true;
          continue;
        }
        const cells = trimRow(Array.from((row.values as ExcelJS.CellValue[]).slice(1), cellText));
        if (!cells.length) continue;
        sheet.cols = Math.max(sheet.cols, cells.length);
        sheet.rows.push({n: row.number, cells});
      }
      sheets.push(sheet);
    }
  } catch {
    return {sheets: [], error: 'This file couldn’t be read as a spreadsheet.'};
  }
  return {sheets, error: null};
}

/** A CSV file as one sheet. Quotes, escaped quotes ("") and commas or line breaks inside quotes. Pure. */
export function csvPreview(text: string, name = 'Sheet 1'): SheetPreview {
  const rows: SheetRow[] = [];
  let cols = 0;
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let n = 1;
  let truncated = false;
  const endRow = () => {
    row.push(cell);
    cell = '';
    const cells = trimRow(row);
    if (cells.length) {
      if (rows.length < MAX_ROWS) {
        rows.push({n, cells});
        cols = Math.max(cols, cells.length);
      } else truncated = true;
    }
    row = [];
    n++;
  };
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      endRow();
    } else cell += ch;
  }
  if (cell || row.length) endRow();
  return {sheets: [{name, rows, cols, truncated}], error: null};
}

/** One page of one sheet, for the viewer: the file's sheets with their row counts, then the rows of
 *  `sheet` that contain `q` (any cell, ignoring case), from `offset`, at most `limit`. Pure. */
export type SheetPage = {
  sheets: Array<{name: string; rows: number; truncated: boolean}>;
  sheet: number;
  cols: number;
  total: number;
  rows: SheetRow[];
};
export function sheetPage(p: SheetPreview, input: {sheet: number; q: string; offset: number; limit: number}): SheetPage {
  const ix = Math.min(Math.max(0, input.sheet), Math.max(0, p.sheets.length - 1));
  const sh = p.sheets[ix];
  const needle = input.q.trim().toLowerCase();
  const all = sh ? (needle ? sh.rows.filter((r) => r.cells.some((c) => c.toLowerCase().includes(needle))) : sh.rows) : [];
  const limit = Math.min(Math.max(1, input.limit), 500);
  const offset = Math.max(0, input.offset);
  return {
    sheets: p.sheets.map((x) => ({name: x.name, rows: x.rows.length, truncated: x.truncated})),
    sheet: ix,
    cols: sh?.cols ?? 0,
    total: all.length,
    rows: all.slice(offset, offset + limit),
  };
}
