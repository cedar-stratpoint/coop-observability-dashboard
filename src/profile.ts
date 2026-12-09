import 'server-only';
import {cache} from 'react';
import {randomUUID} from 'node:crypto';
import {createClient, type SupabaseClient} from '@supabase/supabase-js';
import type {CompanyRole, Membership} from './company';
import {AVATAR_KEY_RE, AVATAR_MAX_BYTES, avatarExt, avatarUrl, canSeeProfile, googlePhotoUrl, isThemePref, sniffAvatar, type AvatarSource, type AvatarType, type ThemePref} from './profile-rules';

// Coop profiles (owner ask 2026-12-10): photo, display name, theme. One row per
// email in company_user_profiles; photos in the private `avatars` bucket, served
// only through /api/avatar/<key>, which checks the viewer shares a company with
// the owner (src/profile-rules.ts canSeeProfile). Service-role key, server only.

export const AVATAR_BUCKET = 'avatars';

export type Profile = {displayName: string | null; avatarKey: string | null; theme: ThemePref | null; avatarSource: AvatarSource | null; googlePicture: string | null};
export type TeamFace = {name: string | null; avatar: string | null};

type Row = {user_email: string; display_name: string | null; avatar_path: string | null; theme: string | null; avatar_source?: string | null; google_picture?: string | null};
const COLS = 'user_email,display_name,avatar_path,theme,avatar_source,google_picture';
const asSource = (v: unknown): AvatarSource | null => (v === 'google' || v === 'upload' || v === 'none' ? v : null);

let client: SupabaseClient | null = null;
function db(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL_ARCHIVE;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY_ARCHIVE;
  if (!url || !key) return null;
  client ??= createClient(url, key, {auth: {persistSession: false}});
  return client;
}

const toProfile = (r: Row | undefined): Profile | null =>
  r
    ? {displayName: r.display_name, avatarKey: r.avatar_path, theme: isThemePref(r.theme) ? r.theme : null, avatarSource: asSource(r.avatar_source), googlePicture: r.google_picture ?? null}
    : null;

/** The signed-in person's profile, once per request (React cache). `.uncached` reads fresh, for writes that must see the latest row. */
async function readProfile(email: string | null | undefined): Promise<Profile | null> {
  const addr = email?.toLowerCase();
  const sb = db();
  if (!addr || !sb) return null;
  // pagination-ok: single row by primary key.
  const {data, error} = await sb.from('company_user_profiles').select(COLS).eq('user_email', addr).limit(1);
  if (error) {
    console.error('profile: read failed', error.message);
    return null;
  }
  return toProfile((data as Row[])[0]);
}

export const getProfile = Object.assign(cache(readProfile), {uncached: readProfile});

/** Upsert part of a profile (only the fields given change). */
type Patch = {display_name?: string | null; avatar_path?: string | null; theme?: ThemePref | null; avatar_source?: AvatarSource | null; google_picture?: string | null};
export async function saveProfile(email: string, patch: Patch): Promise<boolean> {
  const sb = db();
  if (!sb) return false;
  const {error} = await sb
    .from('company_user_profiles')
    .upsert({user_email: email.toLowerCase(), ...patch, updated_at: new Date().toISOString()}, {onConflict: 'user_email'});
  if (error) console.error('profile: save failed', error.message);
  return !error;
}

/** Store a new photo (already cropped, WebP or JPEG), point the profile at it, then drop the old file. */
export async function replaceAvatar(email: string, bytes: Uint8Array, type: AvatarType): Promise<{ok: true; key: string} | {ok: false}> {
  const sb = db();
  if (!sb) return {ok: false};
  const before = await getProfile(email);
  const key = `${randomUUID()}.${avatarExt(type)}`;
  const up = await sb.storage.from(AVATAR_BUCKET).upload(key, bytes, {contentType: type, upsert: false});
  if (up.error) {
    console.error('profile: avatar upload failed', up.error.message);
    return {ok: false};
  }
  if (!(await saveProfile(email, {avatar_path: key, avatar_source: 'upload'}))) {
    await sb.storage.from(AVATAR_BUCKET).remove([key]);
    return {ok: false};
  }
  if (before?.avatarKey) await sb.storage.from(AVATAR_BUCKET).remove([before.avatarKey]);
  return {ok: true, key};
}

/** Clear the photo (back to initials) and delete the file. 'none' = removed on purpose, so Google isn't copied back. */
export async function removeAvatar(email: string): Promise<boolean> {
  const sb = db();
  if (!sb) return false;
  const before = await getProfile(email);
  if (!(await saveProfile(email, {avatar_path: null, avatar_source: 'none'}))) return false;
  if (before?.avatarKey) await sb.storage.from(AVATAR_BUCKET).remove([before.avatarKey]);
  return true;
}

/**
 * Copy the person's Google photo into their profile (owner, Dec 10: "whenever a user signs in
 * with Google, use their image automatically. But if they have uploaded an image already, don't
 * overwrite that"). Rules, enforced in the database write itself so two tabs can't race past them:
 *  - an uploaded photo is never replaced, and a photo removed on purpose stays removed;
 *  - a photo that came from Google is refreshed when the Google picture changes;
 *  - each Google picture URL is tried once (a failure is remembered, not retried on every page).
 * `force` is Settings' "Use my Google photo": the person's explicit choice, so it replaces anything.
 * The picture comes from the session (never the client) and only from Google's image host.
 */
export async function importGooglePhoto(email: string, picture: string | null | undefined, {force = false}: {force?: boolean} = {}): Promise<{ok: true; key: string} | {ok: false; reason: string}> {
  const sb = db();
  const addr = email.toLowerCase();
  const src = googlePhotoUrl(picture);
  if (!sb || !src || !picture) return {ok: false, reason: 'no Google photo'};
  const before = await getProfile.uncached(addr);
  if (!force) {
    if (before?.avatarSource === 'upload' || before?.avatarSource === 'none') return {ok: false, reason: 'kept the person’s own choice'};
    if (before?.googlePicture === picture) return {ok: false, reason: 'already tried this picture'};
  }
  // Make sure the row exists so the guarded update below has something to match.
  await sb.from('company_user_profiles').upsert({user_email: addr}, {onConflict: 'user_email', ignoreDuplicates: true});
  const remember = () =>
    sb.from('company_user_profiles').update({google_picture: picture, updated_at: new Date().toISOString()}).eq('user_email', addr).or('avatar_source.is.null,avatar_source.eq.google');

  let bytes: Uint8Array;
  try {
    const res = await fetch(src, {headers: {accept: 'image/jpeg'}, signal: AbortSignal.timeout(6000), redirect: 'error'});
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length > AVATAR_MAX_BYTES) throw new Error('too large');
  } catch (e) {
    if (!force) await remember();
    return {ok: false, reason: `couldn’t fetch the Google photo (${(e as Error).message})`};
  }
  const type = sniffAvatar(bytes);
  if (!type) {
    if (!force) await remember();
    return {ok: false, reason: 'Google sent a format Coop doesn’t store'};
  }
  const key = `${randomUUID()}.${avatarExt(type)}`;
  const up = await sb.storage.from(AVATAR_BUCKET).upload(key, bytes, {contentType: type, upsert: false});
  if (up.error) return {ok: false, reason: 'storage upload failed'};
  let q = sb
    .from('company_user_profiles')
    .update({avatar_path: key, avatar_source: 'google', google_picture: picture, updated_at: new Date().toISOString()})
    .eq('user_email', addr);
  if (!force) q = q.or('avatar_source.is.null,avatar_source.eq.google');
  const {data, error} = await q.select('user_email');
  if (error || !data?.length) {
    // Lost to an upload or a removal that landed meanwhile: theirs wins, drop ours.
    await sb.storage.from(AVATAR_BUCKET).remove([key]);
    return {ok: false, reason: 'the person changed their photo meanwhile'};
  }
  if (before?.avatarKey && before.avatarKey !== key) await sb.storage.from(AVATAR_BUCKET).remove([before.avatarKey]);
  return {ok: true, key};
}

/** Memberships for many emails at once (suspended rows dropped), keyed by email. */
async function membershipsFor(emails: string[]): Promise<Map<string, Membership[]>> {
  const out = new Map<string, Membership[]>();
  const sb = db();
  if (!sb || !emails.length) return out;
  // pagination-ok: bounded by the emails asked for (a page's worth of people).
  const {data, error} = await sb.from('company_users').select('user_email,company_id,role,status').in('user_email', emails).neq('status', 'suspended');
  if (error) return out;
  for (const r of data as Array<{user_email: string; company_id: string | null; role: CompanyRole; status: Membership['status']}>) {
    const list = out.get(r.user_email) ?? [];
    list.push({companyId: r.company_id, role: r.role, status: r.status});
    out.set(r.user_email, list);
  }
  return out;
}

/**
 * The photo file for /api/avatar/<key>, or null when the key is unknown or the
 * viewer may not see its owner (same answer for both, so keys can't be probed).
 */
export async function avatarFor(key: string, viewerEmail: string, viewer: Membership[]): Promise<Blob | null> {
  const sb = db();
  if (!sb || !AVATAR_KEY_RE.test(key)) return null;
  // pagination-ok: unique index on avatar_path.
  const {data} = await sb.from('company_user_profiles').select('user_email').eq('avatar_path', key).limit(1);
  const owner = (data as Array<{user_email: string}> | null)?.[0]?.user_email;
  if (!owner) return null;
  if (owner !== viewerEmail.toLowerCase()) {
    const target = (await membershipsFor([owner])).get(owner) ?? [];
    if (!canSeeProfile(viewer, target)) return null;
  }
  const file = await sb.storage.from(AVATAR_BUCKET).download(key);
  return file.error ? null : file.data;
}

/**
 * Faces for a list of people the viewer is looking at (Users & Roles, "uploaded by"):
 * name + photo URL for those who share a company with the viewer, nothing for the rest.
 * Values that aren't emails ('reader', null) are skipped. Fails soft to {}.
 */
export async function teamFaces(emails: Array<string | null | undefined>, viewer: Membership[]): Promise<Record<string, TeamFace>> {
  const wanted = [...new Set(emails.filter((e): e is string => Boolean(e && e.includes('@'))).map((e) => e.toLowerCase()))];
  const sb = db();
  if (!sb || !wanted.length) return {};
  const [members, rows] = await Promise.all([
    membershipsFor(wanted),
    // pagination-ok: bounded by the emails asked for.
    sb.from('company_user_profiles').select(COLS).in('user_email', wanted),
  ]);
  if (rows.error) return {};
  const out: Record<string, TeamFace> = {};
  for (const r of rows.data as Row[]) {
    if (!canSeeProfile(viewer, members.get(r.user_email) ?? [])) continue;
    if (!r.display_name && !r.avatar_path) continue;
    out[r.user_email] = {name: r.display_name, avatar: avatarUrl(r.avatar_path)};
  }
  return out;
}
