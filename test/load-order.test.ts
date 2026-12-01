import {describe, it, expect, vi} from 'vitest';

// A value import from contacts-merge back into spin-leads-types/crm-compute once made customer-contacts -> contacts-merge ->
// spin-leads-types -> crm-compute -> customer-contacts a cycle, so crm-compute read CHANNEL_LABEL before it was set.
describe('module load order', () => {
  it('importing customer-contacts first still gives crm-compute the channel labels', async () => {
    vi.resetModules();
    await import('../src/customer-contacts');
    const {CONTACT_KIND_LABEL} = await import('../src/crm-compute');
    expect(CONTACT_KIND_LABEL.instagram).toBe('Instagram');
  });
});
