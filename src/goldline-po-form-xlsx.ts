import ExcelJS from 'exceljs';
import {cellText} from './shopee-import/cells';
import type {PoFormCell} from './goldline-po-form';

// Read Nichido's PO form workbook (one sheet per printed page) into description cells.
// Each sheet has a header row with two "QTY. | DESCRIPTION" pairs; the products are the
// cells under each DESCRIPTION header. A sheet with no such header (a cover, notes) is
// skipped. Not server-only so the parser can be tested against the real sample file.

export class PoFormFileError extends Error {}

export async function readPoFormXlsx(bytes: ArrayBuffer | Uint8Array | Buffer): Promise<PoFormCell[]> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load((Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes as ArrayBuffer)) as unknown as ExcelJS.Buffer);
  } catch {
    throw new PoFormFileError('That file could not be opened as an Excel workbook.');
  }
  const cells: PoFormCell[] = [];
  wb.eachSheet((ws, sheetNo) => {
    const grid: string[][] = [];
    ws.eachRow({includeEmpty: true}, (row, r) => {
      grid[r - 1] = Array.from((row.values as ExcelJS.CellValue[]).slice(1), cellText);
    });
    cells.push(...poFormCellsFromGrid(grid, ws.name || String(sheetNo)));
  });
  if (!cells.length) throw new PoFormFileError('No "DESCRIPTION" column was found. Is this the PO form?');
  return cells;
}

/** The description cells of one sheet's grid (rows of cell text). Exported for tests. */
export function poFormCellsFromGrid(grid: string[][], page: string): PoFormCell[] {
  const headerRow = grid.findIndex((row) => (row ?? []).some((c) => /^\s*description\s*$/i.test(c ?? '')));
  if (headerRow < 0) return [];
  const cols = (grid[headerRow] ?? []).flatMap((c, i) => (/^\s*description\s*$/i.test(c ?? '') ? [i] : []));
  const out: PoFormCell[] = [];
  cols.forEach((col, column) => {
    for (let r = headerRow + 1; r < grid.length; r++) {
      const text = (grid[r]?.[col] ?? '').toString();
      if (text.trim()) out.push({page, column, row: r, text});
    }
  });
  return out;
}

// ── The form as printed (owner QA, Nov 30: "View PO form", side by side with the products) ──

export type PoSheetCell = {c: number; text: string; bold?: boolean; italic?: boolean; center?: boolean};
export type PoSheetRow = {r: number; h: number; cells: PoSheetCell[]};
/** One printed page of the workbook, enough to draw it: widths and heights in px, rows 0-based. */
export type PoSheet = {page: string; widths: number[]; rows: PoSheetRow[]; desc: number[]};

const MAX_COLS = 12;

/**
 * The workbook's printed pages (the sheets with a DESCRIPTION header) for drawing, and the
 * description cells read the same way as on upload, so each phrase's column and row point
 * at a line on the drawn page.
 */
export async function readPoFormPaper(bytes: ArrayBuffer | Uint8Array | Buffer): Promise<{sheets: PoSheet[]; cells: PoFormCell[]}> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes as ArrayBuffer)) as unknown as ExcelJS.Buffer);
  const sheets: PoSheet[] = [];
  const cells: PoFormCell[] = [];
  wb.eachSheet((ws, sheetNo) => {
    const page = ws.name || String(sheetNo);
    const grid: string[][] = [];
    ws.eachRow({includeEmpty: true}, (row, r) => {
      grid[r - 1] = Array.from((row.values as ExcelJS.CellValue[]).slice(1), cellText);
    });
    const own = poFormCellsFromGrid(grid, page);
    if (!own.length) return;
    cells.push(...own);
    const headerRow = grid.findIndex((row) => (row ?? []).some((c) => /^\s*description\s*$/i.test(c ?? '')));
    const desc = (grid[headerRow] ?? []).flatMap((c, i) => (/^\s*description\s*$/i.test(c ?? '') ? [i] : []));
    let lastRow = 0;
    let lastCol = Math.max(...desc) + 1;
    grid.forEach((row, r) =>
      (row ?? []).forEach((t, c) => {
        if ((t ?? '').trim() && c < MAX_COLS) {
          lastRow = Math.max(lastRow, r);
          lastCol = Math.max(lastCol, c);
        }
      }),
    );
    const widths = Array.from({length: lastCol + 1}, (_, c) => Math.round((ws.getColumn(c + 1).width ?? 8.43) * 7 + 5));
    const rows: PoSheetRow[] = [];
    for (let r = 0; r <= lastRow; r++) {
      const row = ws.getRow(r + 1);
      const out: PoSheetCell[] = [];
      for (let c = 0; c <= lastCol; c++) {
        const text = (grid[r]?.[c] ?? '').toString().replace(/\r/g, '');
        if (!text.trim()) continue;
        const cell = row.getCell(c + 1);
        // A merged range repeats its text in every cell: keep it on the first only.
        if (cell.isMerged && cell.master && cell.master.address !== cell.address) continue;
        out.push({c, text, ...(cell.font?.bold ? {bold: true} : {}), ...(cell.font?.italic ? {italic: true} : {}), ...(cell.alignment?.horizontal === 'center' ? {center: true} : {})});
      }
      rows.push({r, h: Math.round((row.height ?? 15) * (4 / 3)), cells: out});
    }
    sheets.push({page, widths, rows, desc});
  });
  return {sheets, cells};
}
