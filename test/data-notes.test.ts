import {describe, it, expect} from 'vitest';
import {groupNotes} from '../src/data-notes';

describe('groupNotes', () => {
  it('puts each note under the first channel it names, in channel order, the rest under All channels', () => {
    const g = groupNotes(['Offline net: Aug event costs are not in yet.', 'Shopee: 3 days missing.', 'Ad spend uses 4 windows.', 'Lazada and Shopee overlap on Sep 1.']);
    expect(g).toEqual([
      {group: 'Shopee', items: ['3 days missing.']},
      {group: 'Lazada', items: ['Lazada and Shopee overlap on Sep 1.']},
      {group: 'Offline', items: ['Net: Aug event costs are not in yet.']},
      {group: 'All channels', items: ['Ad spend uses 4 windows.']},
    ]);
  });
  it('drops the channel name only when a colon follows it', () => {
    expect(groupNotes(['Shopee ads: Jul 9 overlaps.'])[0].items).toEqual(['Ads: Jul 9 overlaps.']);
    expect(groupNotes(['Lazada: 14 windows.'])[0].items).toEqual(['14 windows.']);
  });
  it('is empty for no notes', () => {
    expect(groupNotes([])).toEqual([]);
  });
});
