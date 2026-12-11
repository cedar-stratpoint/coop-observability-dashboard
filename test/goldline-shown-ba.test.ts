import {describe, expect, it} from 'vitest';
import {shownBa, type StoreBa} from '../src/goldline-ba';

// Owner QA, Dec 1: store 317's pages read the BA as "Aia Nikta Trazona", "Aira Nikka Trazona" and
// "Ara Nikka Tirazona"; the BA list has Ara Nikka Trazona at store 317 from Oct 16.
const store317: StoreBa[] = [{name: 'Ara Nikka Trazona', started_on: '2026-10-16', ended_on: null}];
const known = ['Ara Nikka Trazona', 'Leonisa Ramos', 'Ma. Sofia Lucero'];

describe('shownBa', () => {
  it('a misread first name falls back to the store BA for the period', () => {
    expect(shownBa({written: 'Aia Nikta Trazona', storeBas: store317, known, periodEnd: '2026-10-31'})).toEqual({name: 'Ara Nikka Trazona', from: 'store'});
    expect(shownBa({written: 'Aira Nikka Trazona', storeBas: store317, known, periodEnd: '2026-10-31'})).toEqual({name: 'Ara Nikka Trazona', from: 'store'});
  });
  it('a surname slip takes the recorded spelling', () => {
    expect(shownBa({written: 'Ara Nikka Tirazona', storeBas: store317, known, periodEnd: '2026-10-31'})).toEqual({name: 'Ara Nikka Trazona', from: 'read'});
  });
  it('no name on the page uses the store BA for the period', () => {
    expect(shownBa({written: '', storeBas: store317, known, periodEnd: '2026-10-31'})).toEqual({name: 'Ara Nikka Trazona', from: 'store'});
  });
  it('keeps the read when the store has no BA for that period', () => {
    expect(shownBa({written: 'Aia Nikta Trazona', storeBas: store317, known, periodEnd: '2026-10-15'})).toEqual({name: 'Aia Nikta Trazona', from: 'read'});
    expect(shownBa({written: 'Aia Nikta Trazona', storeBas: [], known, periodEnd: null})).toEqual({name: 'Aia Nikta Trazona', from: 'read'});
  });
  it('a known BA at another store stays as read', () => {
    expect(shownBa({written: 'Leonisa Ramos', storeBas: store317, known, periodEnd: '2026-10-31'})).toEqual({name: 'Leonisa Ramos', from: 'read'});
  });
});
