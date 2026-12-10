import {describe, expect, it} from 'vitest';
import {STEPS, stepCounts, stepView} from './goldline-steps';

const rec = (id: string, over: Partial<{storeCode: string; state: 'send' | 'covered' | 'held'; decision: string; finalQty: number | null}> = {}) => ({
  id,
  storeCode: '473',
  state: 'send' as const,
  decision: 'pending',
  finalQty: null,
  ...over,
});

describe('stepCounts', () => {
  it('counts pending send lines, and the stores they are at', () => {
    const j = stepCounts({scans: 5, recs: [rec('a'), rec('b', {storeCode: '854'}), rec('c', {state: 'covered'}), rec('d', {decision: 'approved', finalQty: 3})], poLines: [], today: '2026-12-09'});
    expect(j.scans).toBe(5);
    expect(j.toDecide).toBe(2);
    expect(j.decideStores).toBe(2);
  });

  it('ready to send = approved or edited with a quantity and no PO line yet', () => {
    const recs = [rec('a', {decision: 'approved', finalQty: 4}), rec('b', {decision: 'edited', finalQty: 2}), rec('c', {decision: 'approved', finalQty: 0}), rec('d', {decision: 'rejected'})];
    const j = stepCounts({scans: 0, recs, poLines: [{poId: 'p1', recommendationId: 'b', received: false, arrivesOn: null}], today: '2026-12-09'});
    expect(j.readyToSend).toBe(1);
  });

  it('on the way = unreceived PO lines; to record = POs with any unreceived line (no arrival estimate, Dec 10)', () => {
    const poLines = [
      {poId: 'p1', recommendationId: null, received: false, arrivesOn: '2026-12-04'},
      {poId: 'p1', recommendationId: null, received: false, arrivesOn: '2026-12-04'},
      {poId: 'p2', recommendationId: null, received: false, arrivesOn: '2026-12-12'},
      {poId: 'p3', recommendationId: null, received: true, arrivesOn: '2026-12-01'},
    ];
    const j = stepCounts({scans: 0, recs: [], poLines, today: '2026-12-09'});
    expect(j.onTheWay).toBe(3);
    expect(j.toRecord).toBe(2);
    expect(j.toRecordLines).toBe(3);
  });
});

describe('STEPS', () => {
  it('five steps, one page each, numbered in order', () => {
    expect(STEPS.map((s) => `${s.n} ${s.label}`)).toEqual(['1 Count', '2 Check', '3 Decide', '4 Ship', '5 Receive']);
  });
});

describe('stepView', () => {
  const step = (k: string) => STEPS.find((s) => s.key === k)!;
  it('lights the page’s own step and keeps links to other pages', () => {
    expect(stepView(step('count'), 'uploads')).toEqual({on: true, link: false, go: 'Go to Uploads'});
    expect(stepView(step('check'), 'inventory')).toEqual({on: true, link: false, go: 'Go to Inventory'});
    expect(stepView(step('count'), 'inventory')).toEqual({on: false, link: true, go: 'Go to Uploads'});
    expect(stepView(step('check'), 'restock')).toEqual({on: false, link: true, go: 'Go to Inventory'});
    expect(stepView(step('decide'), 'restock')).toEqual({on: true, link: false, go: 'Show them'});
    expect(stepView(step('receive'), 'orders')).toEqual({on: true, link: false, go: 'Go to Orders'});
    expect(stepView(step('decide'), 'overview')).toEqual({on: false, link: true, go: 'Go to Restock'});
  });
  it('Ship on Restock filters the page instead of going anywhere', () => {
    expect(stepView(step('ship'), 'restock')).toEqual({on: false, link: true, go: 'Show them'});
    expect(stepView(step('ship'), 'restock', 'ship')).toEqual({on: true, link: false, go: 'Show them'});
    expect(stepView(step('decide'), 'restock', 'ship')).toEqual({on: false, link: true, go: 'Show them'});
    expect(stepView(step('ship'), 'orders').go).toBe('Go to Restock');
  });
  it('step copy has no dashes', () => {
    for (const s of STEPS) for (const v of [0, 1, 12]) expect(s.hint(v)).not.toMatch(/[–—]/);
  });
});
