// I1: the Website reading of a lead. A prize that is not a website voucher has no check to run: never "Unknown".
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/src/crm-compute', async () => await import('../src/crm-compute'));
vi.mock('@/src/spin-leads-types', async () => await import('../src/spin-leads-types'));
vi.mock('@/src/spin-leads-add', async () => await import('../src/spin-leads-add'));
import {websiteText} from '../components/analyst/lead-fields';

describe('websiteText', () => {
  it('ordered: the order day, good tone', () => expect(websiteText({state: 'ordered', orderAt: '2026-12-01T04:00:00Z'})).toEqual({text: 'Ordered Dec 1, 2026', tone: 'good'}));
  it('not used', () => expect(websiteText({state: 'not_used', orderAt: null})).toEqual({text: 'No order', tone: 'muted'}));
  it('no email', () => expect(websiteText({state: 'no_email', orderAt: null})).toEqual({text: 'No email to check', tone: 'muted'}));
  it('not a voucher prize: no website check applies', () => expect(websiteText({state: 'not_voucher', orderAt: null})).toEqual({text: 'Not a website voucher', tone: 'muted'}));
  it('CRM orders unread (null state): Unknown', () => expect(websiteText({state: null, orderAt: null})).toEqual({text: 'Unknown', tone: 'muted'}));
  it('no reading at all: Unknown', () => expect(websiteText(undefined)).toEqual({text: 'Unknown', tone: 'muted'}));
});
