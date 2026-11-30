import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {beforeAll, describe, expect, it} from 'vitest';
import {matchPoForm, poFormPhrases, type CatalogProduct, type PoFormResult} from '../src/goldline-po-form';
import {poFormCellsFromGrid, readPoFormPaper, readPoFormXlsx} from '../src/goldline-po-form-xlsx';
import {poFamilies, spellOut, tidyLabel, type PoLine} from '../src/goldline-po-form-families';

// The real PO form Nichido sent (Nov 23, "PO FILE PAGE 1-2.xlsx") against the Staging
// catalog. Pins what the matcher reads so a change to it can't silently drop products.
const catalog = JSON.parse(readFileSync(join(__dirname, 'fixtures/goldline-catalog.json'), 'utf8')) as CatalogProduct[];

describe('PO form · the real sample', () => {
  let result: PoFormResult;
  const on = (code: string) => result.matches.some((m) => m.item_code === code);
  const from = (code: string) => result.matches.find((m) => m.item_code === code)?.phrase.text;

  beforeAll(async () => {
    const cells = await readPoFormXlsx(readFileSync(join(__dirname, 'fixtures/goldline-po-form.xlsx')));
    result = matchPoForm(poFormPhrases(cells), catalog);
  });

  it('reads most of the catalog and leaves only a couple of lines unmatched', () => {
    expect(result.matches.length).toBeGreaterThanOrEqual(240);
    expect(result.unmatched.length).toBeLessThanOrEqual(3);
  });

  it('one product per printed line', () => {
    const codes = result.matches.map((m) => m.item_code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('expands the form’s abbreviations within the right family', () => {
    expect(from('TSP01202')).toMatch(/I\. Glow/); // TSP · I. Glow = Ivory Glow
    expect(from('PF09113')).toMatch(/S\. Beige/); // Powder Plus Foundation · S. Beige
    expect(from('TCES1731')).toMatch(/C\. Pearl/); // TCC E/S · C. Pearl
    expect(from('MPEPTE')).toMatch(/T\. Eye/); // Tiger Eye, not Taupe
    expect(from('MPEPT')).toMatch(/Taupe/);
  });

  it('numbered shades and lash codes land on the right product', () => {
    expect(from('PEP092')).toMatch(/#802/);
    expect(from('PEP093')).toMatch(/#803/);
    expect(from('TWC01152')).toMatch(/#2/);
    expect(from('TLDL6619')).toMatch(/86619/); // De Luxe, not Glamour
    expect(from('TLGL4552')).toMatch(/84552/);
    expect(from('ELN4455')).toMatch(/N4455/); // shade on the heading's own line
  });

  it('keeps notes and instructions out', () => {
    expect(result.unmatched.some((u) => /bestseller|keywords|sayo|flashback/i.test(u.text))).toBe(false);
  });

  it('matches an accessory named by a word no other product has', () => {
    expect(from('EXT193')).toMatch(/Extractor/); // "Extractor ( Stainless Steel )"
    expect(result.unmatched.map((u) => u.text)).toEqual([expect.stringMatching(/Refresh All Day/)]);
  });

  it('leaves discontinued products off (inactive)', () => {
    for (const code of ['EFTT1064', 'BGPL01', 'FCPP01131', 'TCES1734', 'BC01191']) expect(on(code)).toBe(false);
  });
});

describe('poFormCellsFromGrid', () => {
  it('takes only the DESCRIPTION columns under the header', () => {
    const grid = [['PURCHASE ORDER FORM'], ['QTY.', 'DESCRIPTION', '', 'QTY.', 'DESCRIPTION'], ['•', 'Bronzing Powder - Go Bronze', 'note', '', 'Lashpad']];
    expect(poFormCellsFromGrid(grid, '1').map((c) => [c.column, c.text])).toEqual([
      [0, 'Bronzing Powder - Go Bronze'],
      [1, 'Lashpad'],
    ]);
  });
});

describe('PO form · drawn as printed (side by side)', () => {
  it('draws both printed pages and every read line lands on a drawn description cell', async () => {
    const bytes = readFileSync(join(__dirname, 'fixtures/goldline-po-form.xlsx'));
    const {sheets, cells} = await readPoFormPaper(bytes);
    expect(sheets.map((s) => s.page)).toEqual(['PAGE 1', 'PAGE 2']);
    // The same cells the upload reads, so locations match what was stored.
    expect(cells).toEqual(await readPoFormXlsx(bytes));
    const phrases = poFormPhrases(cells);
    expect(phrases.length).toBeGreaterThan(200);
    for (const ph of phrases) {
      const sheet = sheets.find((s) => s.page === ph.page)!;
      const row = sheet.rows.find((r) => r.r === ph.row);
      expect(row?.cells.some((c) => c.c === sheet.desc[ph.column ?? -1]), ph.text).toBe(true);
    }
  });
});

describe('PO form · clean view (families)', () => {
  let fams: ReturnType<typeof poFamilies>;
  const find = (page: string, title: string) => fams.get(page)!.find((f) => f.title === title);
  const labels = (page: string, title: string) => find(page, title)?.entries.map((e) => e.label);

  beforeAll(async () => {
    const {cells} = await readPoFormPaper(readFileSync(join(__dirname, 'fixtures/goldline-po-form.xlsx')));
    const phrases = poFormPhrases(cells);
    const {matches, unmatched} = matchPoForm(phrases, catalog);
    const item = new Map(matches.map((m) => [m.phrase, m.item_code]));
    const miss = new Set(unmatched);
    const lines: PoLine[] = phrases.map((p) => ({page: p.page, row: p.row ?? -1, column: p.column ?? 0, heading: p.heading, shade: p.shade, item: item.get(p) ?? null, unmatched: miss.has(p)}));
    fams = poFamilies(lines);
  });

  it('groups shades under their family, in printed order', () => {
    expect(labels('PAGE 1', 'Flawless Beauty Pressed Powder (black case)')).toEqual(['Salmon', 'Golden Tan', 'Almond', 'Sand', 'Natural']);
    expect(labels('PAGE 2', 'Nichido Trulashes De Luxe')).toEqual(['86619', '84474', '85295', '86617', '87035', '85255']);
  });

  it('spells out the form’s abbreviations and keeps the printed heading', () => {
    const twc = find('PAGE 1', 'Two Way Cake Matte');
    expect(twc?.printed).toBe('TWC Matte');
    expect(find('PAGE 1', 'True Colors Eye Shadow')?.printed).toBe('TCC E/S');
  });

  it('a heading that is a product itself heads its shades', () => {
    const tsp = find('PAGE 1', 'Translucent Setting Powder So Natural');
    expect(tsp?.head?.item).toBeTruthy();
    expect(tsp?.entries.map((e) => e.label)).toEqual(['I. Glow', 'P. Glow', 'C. Glow']);
  });

  it('a bare heading collects the one-line products right under it', () => {
    expect(labels('PAGE 1', 'Icy Pout Serum Lip Stain')).toEqual(['Caramel Swirl', 'Honey Waffle', 'Pumpkin Pie', 'Pink Lemonade', 'Spiced Candy', 'Sparkling Rose', 'Cherry Fizz', 'Frozen Berry', 'Iced Praline']);
  });

  it('keeps runs of one-line products together, untitled', () => {
    const palettes = fams.get('PAGE 1')!.find((f) => f.title == null && f.entries.some((e) => e.label === 'Bombshell Eyeshadow Palette'));
    expect(palettes?.entries.map((e) => e.label)).toContain('Nichido Contour Palette');
  });

  it('shows every line the paper marks, once', () => {
    const shown = [...fams.values()].flat().flatMap((f) => [...(f.head ? [f.head] : []), ...f.entries]);
    const keys = shown.map((e) => `${e.page}|${e.column}|${e.row}|${e.label}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(shown.filter((e) => e.item).length).toBe(new Set(shown.filter((e) => e.item).map((e) => e.item)).size);
    expect(shown.some((e) => e.unmatched)).toBe(true);
  });

  it('tidies printed fragments', () => {
    expect(tidyLabel('Non Transfer / Quick Dry -')).toBe('Non Transfer / Quick Dry');
    expect(tidyLabel('Onyx  (keywords)')).toBe('Onyx');
    expect(spellOut('Eye Pencil w/ Brush')).toBe('Eye Pencil with Brush');
  });
});
