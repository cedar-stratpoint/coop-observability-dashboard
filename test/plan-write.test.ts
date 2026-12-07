// BHR-11 Task 4 fix round 2: the breakdown modal's save order (src/plan-write.ts). Fake save actions; synthetic values.
import {describe, expect, it, vi} from 'vitest';
import {NOTHING_MOVED, nothingChanged, writeParts, type WriteIo, type WriteResult} from '../src/plan-write';
import {lineLabel} from '../src/plan-model';
import {lineName} from '../src/plan-history';
import type {TypedMeta} from '../src/plan-compute';

const targets = [{month: '2026-10-01', metric: 'aov', value: 450}];
const actuals = [{month: '2026-10-01', metric: 'bridge_funding', amountPhp: 7_000, expected: 1_000}, {month: '2026-10-01', metric: 'freight_onetime', amountPhp: 2_000, expected: null}];
const typed: TypedMeta = {line: 90, side: 'actual', month: '2026-10-01', value: 80_000};
/** Fake actions: each answers in turn from its list (null = saved). */
function io(t: (string | null | typeof NOTHING_MOVED)[], l: (string | null)[]): WriteIo & {saveTargets: ReturnType<typeof vi.fn>; saveLine: ReturnType<typeof vi.fn>} {
  return {saveTargets: vi.fn(async () => t.shift() ?? null), saveLine: vi.fn(async () => l.shift() ?? null)};
}

describe('writeParts', () => {
  it('(a) the version is refused: nothing saved, the raw error, no line written; the typed result was sent with the version', async () => {
    const f = io(['Someone else saved first.'], []);
    const r = await writeParts({targets, actuals, reason: 'why', typed}, f);
    expect(r).toEqual({err: 'Someone else saved first.', savedTargets: false, unchangedTargets: false, savedActuals: [], typedOn: 'targets'});
    expect(f.saveTargets).toHaveBeenCalledWith(targets, 'why', typed);
    expect(f.saveLine).not.toHaveBeenCalled();
  });
  it('(b) the version saves, the first actual fails: says the version saved and which line did not; the typed result is on the version (History names it)', async () => {
    const f = io([null], ['That month is closed.']);
    const r = await writeParts({targets, actuals, reason: 'why', typed}, f);
    expect(r.err).toBe("Plan version saved; Bridge funding in actual for Oct'26 not saved: That month is closed.");
    expect(r.savedTargets).toBe(true);
    expect(r.savedActuals).toEqual([]);
    expect(r.typedOn).toBe('targets');
    expect(f.saveTargets.mock.calls[0][2]).toEqual(typed);
    expect(f.saveLine).toHaveBeenCalledTimes(1);
    expect(f.saveLine.mock.calls[0][1]).toBeUndefined(); // not twice
  });
  it('(c) the version and one actual save, the second fails: both named as saved, the failed line named', async () => {
    const f = io([null], [null, 'Someone else changed it.']);
    const r = await writeParts({targets, actuals, reason: 'why', typed}, f);
    expect(r.err).toBe(`Plan version saved, 1 actual line saved; ${lineName('freight_onetime')} actual for Oct'26 not saved: Someone else changed it.`);
    expect(lineName('freight_onetime')).toBeTruthy();
    expect(r.savedActuals).toEqual([actuals[0]]);
    expect(f.saveLine.mock.calls.map((c) => c[1])).toEqual([undefined, undefined]);
  });
  it('no target part: the typed result rides on the first actual line only; all saved = no error', async () => {
    const f = io([], [null, null]);
    const r = await writeParts({targets: [], actuals, reason: 'why', typed}, f);
    expect(r).toEqual({err: null, savedTargets: false, unchangedTargets: false, savedActuals: actuals, typedOn: 'actual'});
    expect(f.saveTargets).not.toHaveBeenCalled();
    expect(f.saveLine.mock.calls.map((c) => c[1])).toEqual([typed, undefined]);
  });
  it('actual lines only, the first fails: nothing saved, the raw error', async () => {
    const r = await writeParts({targets: [], actuals, reason: 'why', typed: null}, io([], ['Enter a number.']));
    expect(r).toEqual({err: 'Enter a number.', savedTargets: false, unchangedTargets: false, savedActuals: [], typedOn: null});
  });
});

describe('writeParts: target parts that move nothing (BHR-11 final review)', () => {
  it('no version, not an error: unchangedTargets, the actual lines still written', async () => {
    const f = io([NOTHING_MOVED], []);
    const r = await writeParts({targets, actuals, reason: 'why', typed: null}, f);
    expect(r).toEqual({err: null, savedTargets: false, unchangedTargets: true, savedActuals: actuals, typedOn: null});
  });
  it('targets only: nothing saved and no error (the page says "Nothing changed")', async () => {
    const r = await writeParts({targets, actuals: [], reason: 'why', typed: null}, io([NOTHING_MOVED], []));
    expect(r).toEqual({err: null, savedTargets: false, unchangedTargets: true, savedActuals: [], typedOn: null});
    expect(nothingChanged(r)).toBe(true);
  });
  it('nothingChanged is false once anything saved or failed', () => {
    const base: WriteResult = {err: null, savedTargets: false, unchangedTargets: true, savedActuals: [], typedOn: null};
    expect(nothingChanged({...base, savedActuals: actuals})).toBe(false);
    expect(nothingChanged({...base, savedTargets: true, unchangedTargets: false})).toBe(false);
    expect(nothingChanged({...base, err: 'no'})).toBe(false);
  });
});

describe('row 46 is named by month', () => {
  it('first month: the stock-up buffer (an input); later months: the website share of GMV', () => {
    expect(lineLabel(46, 0)).toBe('Batch stock-up buffer');
    expect(lineLabel(46, 3)).toBe('Website share of GMV');
    expect(lineLabel(46)).toBe('Batch stock-up buffer');
    expect(lineLabel(56, 3)).toBe('CM1');
  });
});
