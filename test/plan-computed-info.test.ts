// BHR-10 (owner design 2026-12-03): computed lines are never typed over. Clicking one explains it: the formula in words and buttons to the editable
// lines that feed it (typed lines, and the synced GMV channels, which can be typed over after a warning).
import {describe, expect, it} from 'vitest';
import {SHEET_ROWS, actualKind, actualSource, computedInfo} from '../src/plan-sheet';

describe('computedInfo', () => {
  it('Total GMV (row 51) adds the three channels and points to them', () => {
    const c = computedInfo(51, 'actual')!;
    expect(c.formula).toBe('Marketplace GMV + Website GMV + Events GMV');
    expect(c.feeds.map((f) => f.line)).toEqual(['gmv_marketplace', 'gmv_website', 'gmv_events']);
  });
  it('CM1 (row 56): Total GMV − Total COGS; feeds = the GMV channels and the COGS lines (one button for the block)', () => {
    const c = computedInfo(56, 'actual')!;
    expect(c.formula).toMatch(/GMV − Total COGS/);
    expect(c.feeds.map((f) => [f.label, f.line])).toEqual([['COGS lines', 'marketplace_cogs'], ['Marketplace GMV', 'gmv_marketplace'], ['Website GMV', 'gmv_website'], ['Events GMV', 'gmv_events']]);
  });
  it('EBITDA (row 75) groups its many inputs into a few buttons', () => {
    const c = computedInfo(75, 'actual')!;
    expect(c.feeds.length).toBeLessThanOrEqual(6);
    expect(c.feeds.map((f) => f.label)).toEqual(expect.arrayContaining(['Overhead lines', 'Ad spend lines', 'COGS lines']));
  });
  it('cash (row 90) also points to the opening cash, first month only', () => {
    expect(computedInfo(90, 'actual')!.feeds).toContainEqual({label: 'Opening cash', row: 90, line: 'opening_cash', once: true});
  });
  it('a percent row (57) is computed too: formula, no input', () => {
    expect(computedInfo(57, 'actual')!.formula).toContain('÷');
  });
  it('typed and synced actual lines are not computed', () => {
    for (const row of [33, 52, 48, 49, 50, 9, 87]) expect(computedInfo(row, 'actual'), `row ${row}`).toBeNull();
  });
  it('every actual line Coop computes explains itself, and every feed is an editable line', () => {
    for (const r of SHEET_ROWS) {
      if (actualKind(r.row) !== 'computed' || [48, 49, 50].includes(r.row)) continue;
      const c = computedInfo(r.row, 'actual');
      expect(c, `row ${r.row}`).not.toBeNull();
      expect(c!.formula.length, `row ${r.row}`).toBeGreaterThan(0);
      expect(c!.formula, `row ${r.row}`).not.toMatch(/\b(?!12\b)\d{2,3}\b/); // named, never a raw row number (× 12 is the formula)
    }
    expect(actualSource(51)?.kind).toBe('auto');
  });
  it('every computed TARGET line explains itself (formula and check rows); input targets do not', () => {
    for (const r of SHEET_ROWS.filter((x) => x.kind === 'formula' || x.kind === 'check')) {
      const c = computedInfo(r.row, 'target');
      expect(c?.formula, `row ${r.row}`).toBeTruthy();
      expect(c!.feeds, `row ${r.row}`).toEqual([]);
    }
    for (const row of [8, 24, 33, 87]) expect(computedInfo(row, 'target'), `row ${row}`).toBeNull();
  });
});

describe('channelInfo (CM3 by channel)', () => {
  it('names the lines, never a row number, and an actual points to the editable lines it uses', async () => {
    const {CM3_CHANNEL_ROWS, channelInfo} = await import('../src/plan-sheet');
    for (const ch of CM3_CHANNEL_ROWS) {
      const a = channelInfo(ch, 'actual');
      expect(a.formula).not.toMatch(/\b\d{2,3}\b/);
      expect(a.feeds.length).toBeGreaterThan(3);
      expect(channelInfo(ch, 'target').feeds).toEqual([]);
    }
    const ev = channelInfo(CM3_CHANNEL_ROWS.find((c) => c.id === 'ev')!, 'actual');
    expect(ev.feeds.map((f) => f.line)).toEqual(expect.arrayContaining(['events_cogs', 'event_costs', 'event_marketing', 'content_socials', 'other_spend', 'gmv_events']));
    expect(ev.formula).toContain('Events cost');
  });
});
