import {describe, expect, it, vi} from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('../src/nichido-client', () => ({nichidoConfigured: () => false, nichidoDb: () => ({})}));
vi.mock('../src/goldline-review-marks-data', () => ({setBandMarkStatus: async () => {}}));

import {chainAnswerFor, type ChainAnswer, type PaperBand} from '../src/band-prices';
import {answerBands, chainOf} from '../src/goldline-chain-prices-data';

const band = (over: Partial<PaperBand> = {}): PaperBand => ({
  group: 'NICHIDO LIP AND CHEEK TINT PARABEN-FREE',
  amount: 3168,
  written_price: 99,
  printed_price: 125,
  pieces: 32,
  kind: 'written',
  offer_price: 99,
  first_index: 0,
  codes: ['LCTPFCB'],
  ...over,
});
const answer: ChainAnswer = {group: 'NICHIDO LIP AND CHEEK TINT PARABEN-FREE', paper: 99, printed: 125, price: 99};

describe('chainAnswerFor', () => {
  it('answers an open band with the same heading, printed price and paper price', () => {
    expect(chainAnswerFor(band(), [answer])?.price).toBe(99);
  });
  it('takes rounding within a peso: ₱213 implied vs ₱213.75 remembered, valued at this form own offer', () => {
    const b = band({group: 'ICY POUT', printed_price: 285, offer_price: 213, kind: 'implied'});
    expect(chainAnswerFor(b, [{group: 'ICY POUT', paper: 213.75, printed: 285, price: 213.75}])?.price).toBe(213);
  });
  it('the printed price can be the answer', () => {
    expect(chainAnswerFor(band(), [{...answer, price: 125}])?.price).toBe(125);
  });
  it('a different paper price, printed price or heading still asks', () => {
    expect(chainAnswerFor(band({offer_price: 100.5}), [answer])).toBeNull();
    expect(chainAnswerFor(band({printed_price: 130}), [answer])).toBeNull();
    expect(chainAnswerFor(band({group: 'OTHER'}), [answer])).toBeNull();
  });
  it('never overrides a hand pick; re-answers a chain pick only when asked', () => {
    expect(chainAnswerFor(band({use_price: 125}), [answer])).toBeNull();
    expect(chainAnswerFor(band({use_price: 125, use_source: 'chain'}), [answer])).toBeNull();
    expect(chainAnswerFor(band({use_price: 125, use_source: 'chain'}), [answer], {reanswer: true})?.price).toBe(99);
    expect(chainAnswerFor(band({use_price: 125}), [answer], {reanswer: true})).toBeNull();
  });
  it('a band with no price flag has nothing to answer', () => {
    expect(chainAnswerFor(band({kind: null, offer_price: null}), [answer])).toBeNull();
  });
});

describe('answerBands', () => {
  it('marks what it answered as from the chain and leaves the rest', () => {
    const other = band({group: 'OTHER', offer_price: 50, printed_price: 60});
    const {bands, answered} = answerBands([band(), other], [answer]);
    expect(answered).toHaveLength(1);
    expect(bands[0]).toMatchObject({use_price: 99, use_source: 'chain'});
    expect(bands[1].use_price).toBeUndefined();
  });
});

describe('chainOf', () => {
  const chains = (stores: Array<[string, 'watsons' | 'robinsons']>) => {
    const byStore = new Map(stores);
    const set = new Set(byStore.values());
    return {byStore, only: set.size === 1 ? [...set][0] : null};
  };
  it("a known store's chain; never another chain's", () => {
    const c = chains([['473', 'watsons'], ['900', 'robinsons']]);
    expect(chainOf('473', c)).toBe('watsons');
    expect(chainOf('900', c)).toBe('robinsons');
  });
  it('a page with no store yet takes the only chain, and waits once there are two', () => {
    expect(chainOf(null, chains([['473', 'watsons'], ['474', 'watsons']]))).toBe('watsons');
    expect(chainOf(null, chains([['473', 'watsons'], ['900', 'robinsons']]))).toBeNull();
  });
  it('a store code Coop does not know gets no chain', () => {
    expect(chainOf('999', chains([['473', 'watsons']]))).toBeNull();
  });
});
