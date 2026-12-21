import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

// RET-34: anyone may delete a Customer mark, so both such deletes must stay filtered on outcome = 'customer'.
// Without the filter they would reach any other log. Source-text guard: the action file needs a live database to run.
describe('customer-mark deletes', () => {
  it('keep .eq(outcome, customer) on both queries', () => {
    const src = readFileSync('src/customer-contacts-actions.ts', 'utf8');
    const deletes = src.split('\n').filter((l) => l.includes('.delete()') && !l.trim().startsWith('//'));
    const open = deletes.filter((l) => !l.includes(".eq('created_by'"));
    expect(open.length).toBe(2);
    for (const l of open) expect(l).toContain(".eq('outcome', 'customer')");
  });
});
