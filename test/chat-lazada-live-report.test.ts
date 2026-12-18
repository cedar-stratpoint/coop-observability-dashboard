import {describe, expect, it} from 'vitest';
import {createExecutors} from '../src/chat/tool-executors';
import type {DigestSource} from '../src/chat/digest-lookup';
import {toLiveDigest} from '../src/lazada-live';
import {goldenData} from './support/golden-cases';

// Owner 2026-12-18: Ask Coop could not answer Lazada for a day the Sales page shows live. get_channel_report now reads the live Lazada API
// for the asked dates (capped to today, PH), the same reader the Sales page uses; a failure leaves the stored digests in charge.
const NOW = new Date('2026-12-18T04:00:00Z'); // Dec 18 noon PH
const empty = (): DigestSource => ({source: 'live', rows: [], index: [], rowAt: async () => null});
const live = (from: string, to: string) => toLiveDigest([{day: '2026-12-17', revenue: 900, gross: 1200, orders: 3, units: 4}], from, to, NOW.toISOString());
const ASK = {from: '2026-12-17', to: '2026-12-17', channels: ['lazada'], granularity: 'total'};
type Report = {rows: Record<string, unknown>[]};

describe('get_channel_report with live Lazada', () => {
  it('reads the live days for the asked dates and reports them', async () => {
    const calls: [string, string][] = [];
    const ex = createExecutors({data: async () => goldenData(), now: NOW, user: null, digest: async () => empty(), lazadaLive: async (f, t) => (calls.push([f, t]), live(f, t))});
    const r = (await ex.get_channel_report?.(ASK)) as Report;
    expect(calls).toEqual([['2026-12-17', '2026-12-17']]);
    expect(r.rows[0]).toMatchObject({channel: 'Lazada', revenue: 900, orders: 3});
  });
  it('caps the live read at today (PH), never asks the API for the future', async () => {
    const calls: [string, string][] = [];
    const ex = createExecutors({data: async () => goldenData(), now: NOW, user: null, digest: async () => empty(), lazadaLive: async (f, t) => (calls.push([f, t]), live(f, t))});
    await ex.get_channel_report?.({...ASK, from: '2026-12-15', to: '2026-12-31'});
    expect(calls).toEqual([['2026-12-15', '2026-12-18']]);
  });
  it('a failed or unconfigured live read falls back to the stored data, never breaks the report', async () => {
    for (const lazadaLive of [async () => null, async () => { throw new Error('down'); }]) {
      const ex = createExecutors({data: async () => goldenData(), now: NOW, user: null, digest: async () => empty(), lazadaLive});
      const r = (await ex.get_channel_report?.(ASK)) as Report;
      expect(r.rows[0]).toMatchObject({channel: 'Lazada', revenue: null});
    }
  });
  it('is not called when Lazada is not asked for', async () => {
    let called = false;
    const ex = createExecutors({data: async () => goldenData(), now: NOW, user: null, digest: async () => empty(), lazadaLive: async (f, t) => ((called = true), live(f, t))});
    await ex.get_channel_report?.({...ASK, channels: ['shopee']});
    expect(called).toBe(false);
  });
  it('still answers Lazada from live when the stored digests cannot be read', async () => {
    const ex = createExecutors({data: async () => goldenData(), now: NOW, user: null, digest: async () => { throw new Error('down'); }, lazadaLive: async (f, t) => live(f, t)});
    const r = (await ex.get_channel_report?.(ASK)) as Report;
    expect(r.rows[0]).toMatchObject({channel: 'Lazada', revenue: 900});
  });
});
