/** A PostgREST / supabase-js error, as much of it as the callers read. */
export interface DbError {
  message: string;
  code?: string;
}

/**
 * True when the table does not exist yet (PostgREST schema cache miss PGRST205, or Postgres undefined_table 42P01): the
 * environment has not run its supabase/*.sql by hand. Callers then say "not set up" instead of crashing or reading 0.
 */
export function isMissingTable(error: DbError | null | undefined): boolean {
  if (!error) return false;
  return error.code === 'PGRST205' || error.code === '42P01' || /could not find the table|relation .* does not exist/i.test(error.message);
}

/**
 * True when a column the query names does not exist yet (Postgres undefined_column 42703, or PostgREST's schema-cache miss
 * PGRST204 on a write): a newer supabase/*.sql has not been applied in this environment.
 */
export function isMissingColumn(error: DbError | null | undefined): boolean {
  if (!error) return false;
  return error.code === '42703' || error.code === 'PGRST204' || /column .* does not exist|could not find the '.*' column/i.test(error.message);
}

/**
 * A write's error, with one PostgREST quirk folded in: an insert/delete on a table that does not exist can come back as HTTP
 * 404 with an EMPTY error body (seen on PostgREST 12.2), which isMissingTable cannot recognise. That case is reported as
 * PGRST205 so callers say "not set up" instead of "saving failed".
 */
export function writeError(r: {error: {message?: string; code?: string} | null; status: number}): DbError | null {
  if (!r.error) return null;
  if (r.status === 404 && !r.error.code && !r.error.message) return {code: 'PGRST205', message: 'table not found (HTTP 404, empty body)'};
  return {message: r.error.message ?? '', ...(r.error.code ? {code: r.error.code} : {})};
}

/** The column a "does not exist" / schema-cache error names (`column "x"`, `column t.x`, `'x' column`), lower-cased; null when it names none. */
export function missingColumnName(error: DbError | null | undefined): string | null {
  const m = /could not find the '([^']+)' column/i.exec(error?.message ?? '') ?? /column\s+(?:"?[\w]+"?\.)?"?([\w]+)"?(?:\s+of relation\s+\S+)?\s+does not exist/i.exec(error?.message ?? '');
  return m ? m[1].toLowerCase() : null;
}

/** The SQL file that adds each spin_wheel_leads column the app writes. */
const SPIN_LEADS_COLUMN_FILE: Record<string, string> = {
  added_by: 'spin_wheel_leads_fixes.sql',
  instagram_fixed: 'spin_wheel_leads_fixes.sql',
  fixed_by: 'spin_wheel_leads_fixes.sql',
  fixed_at: 'spin_wheel_leads_fixes.sql',
  name: 'spin_wheel_leads_name.sql',
  pet: 'spin_wheel_leads_instagram.sql',
  instagram: 'spin_wheel_leads_instagram.sql',
};

/**
 * "Not set up yet" for a write to spin_wheel_leads that hit a missing column: names the SQL file of the column that is really
 * missing (not always the first one), or the bare column when no file is known.
 */
export function spinLeadsNotSetUp(what: string, error: DbError): string {
  const col = missingColumnName(error);
  const file = col ? SPIN_LEADS_COLUMN_FILE[col] : undefined;
  if (file) return `${what} is not set up yet in this environment (supabase/${file} has not been applied). Nothing was saved.`;
  return `${what} cannot be saved: a column is missing${col ? `: ${col}` : ''}. Nothing was saved.`;
}
