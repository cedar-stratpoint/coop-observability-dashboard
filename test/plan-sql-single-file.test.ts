// The Business Health Report ships ONE SQL file, the final schema only (2026-11-06): no hosted database ever had the plan tables (staging
// checked), so there is nothing to migrate and nothing to drop. Source checks; the local integration tests (npm run test:plan-local) apply it.
import {readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';

const root = path.resolve(__dirname, '..');
const read = (f: string) => readFileSync(path.join(root, f), 'utf8');
const planFiles = (text: string) => [...text.matchAll(/supabase\/(plan_[a-z_]+\.sql)|`(plan_[a-z_]+\.sql)`/g)].map((m) => m[1] ?? m[2]);
const sql = read('supabase/plan_report.sql');

describe('the plan SQL is one file, final schema only', () => {
  it('supabase/plan_report.sql is the only supabase/plan_*.sql file', () => {
    expect(readdirSync(path.join(root, 'supabase')).filter((f) => /^plan_.*\.sql$/.test(f))).toEqual(['plan_report.sql']);
  });
  it('drops no plan_ table; the only plan_ function drops are the two signatures BHR-11 superseded, each created again with a defaulted p_meta', () => {
    expect(sql).not.toMatch(/drop\s+table\s+(if\s+exists\s+)?(public\.)?plan_/i);
    // Postgres cannot add a parameter to a function in place: the old signature is dropped, the new one keeps an old call working (p_meta default null).
    const drops = [...sql.matchAll(/drop\s+function\s+(?:if\s+exists\s+)?(?:public\.)?(plan_\w+)\(([^)]*)\)/gi)].map((m) => `${m[1]}(${m[2]})`);
    expect(drops).toEqual(['plan_set_actual(date, text, numeric, numeric, text)', 'plan_edit_targets(jsonb, text, text, bigint)']);
    expect(sql).toMatch(/create or replace function public\.plan_set_actual\([^)]*p_by text, p_meta jsonb default null\)/);
    expect(sql).toMatch(/create or replace function public\.plan_edit_targets\([^)]*p_expected_version bigint, p_meta jsonb default null\)/);
  });
  it('is ONE transaction: begin; before the first statement, commit; after the last (BHR-11: no window with a dropped or PUBLIC-executable function)', () => {
    const statements = sql.split('\n').filter((l) => l.trim() && !l.trim().startsWith('--'));
    expect(statements[0].trim()).toBe('begin;');
    expect(statements.at(-1)!.trim()).toBe('commit;');
    expect(sql.match(/^[ \t]*(begin|commit|rollback|start transaction)[ \t]*;/gim)?.map((x) => x.trim())).toEqual(['begin;', 'commit;']); // no inner commit splits it (a plpgsql body closes with end;, not commit;) (a plpgsql body ends with end;, not a commit)
    expect(sql).not.toMatch(/\bconcurrently\b/i); // nothing that cannot run in a transaction
  });
  it('has no source column on plan_actuals', () => {
    expect(sql).not.toMatch(/\bsource\b/i);
  });
  it('the local stack applies plan_report.sql and no other plan_ file', () => {
    expect(planFiles(read('scripts/local-supabase/up.sh'))).toEqual(['plan_report.sql']);
  });
  it('the CHANGELOG apply note names plan_report.sql only', () => {
    const note = read('CHANGELOG.md').split('\n').find((l) => l.startsWith('Apply on staging by hand'))!;
    expect(planFiles(note)).toEqual(['plan_report.sql']);
  });
});
