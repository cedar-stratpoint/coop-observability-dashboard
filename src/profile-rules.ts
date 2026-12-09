// Pure rules for Coop profiles (no I/O, safe on client and server). The data
// layer is src/profile.ts; this file is what the tests pin.

import type {Membership} from './company';

export type ThemePref = 'light' | 'dark' | 'system';
export const THEME_PREFS: ThemePref[] = ['light', 'dark', 'system'];
export const isThemePref = (v: unknown): v is ThemePref => v === 'light' || v === 'dark' || v === 'system';

/** The longest display name a person can save (matches the DB check). */
export const NAME_MAX = 60;

/** Profile photos: what the browser sends after crop (and what the bucket accepts). */
export const AVATAR_PX = 512;
export const AVATAR_MAX_BYTES = 512 * 1024;
export const AVATAR_KEY_RE = /^[0-9a-f-]{36}\.(webp|jpg)$/;
export type AvatarType = 'image/webp' | 'image/jpeg';
/** Where a photo came from: copied from Google, uploaded in Settings, or removed on purpose. */
export type AvatarSource = 'google' | 'upload' | 'none';
export const avatarExt = (t: AvatarType) => (t === 'image/webp' ? 'webp' : 'jpg');
export const avatarTypeOf = (key: string): AvatarType => (key.endsWith('.jpg') ? 'image/jpeg' : 'image/webp');

/** Trim and collapse spaces. Empty means "use my Google name" (null). Throws on too long. */
export function cleanDisplayName(raw: string | null | undefined): string | null {
  const s = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  if (s.length > NAME_MAX) throw new Error(`Keep it to ${NAME_MAX} characters.`);
  return s;
}

/** What the bytes really are (by their first bytes, never the client's label): WebP, JPEG, or neither. */
export function sniffAvatar(bytes: Uint8Array): AvatarType | null {
  if (bytes.length >= 12) {
    const tag = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
    if (tag(0) === 'RIFF' && tag(8) === 'WEBP') return 'image/webp';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  return null;
}

/**
 * May `viewer` see `target`'s photo and name? Owner decision (Dec 10): teammates in
 * the same company, never across companies. A Coop Admin (who grants roles to
 * everyone in Users & Roles) sees everyone. Suspended memberships never count.
 */
export function canSeeProfile(viewer: Membership[], target: Membership[]): boolean {
  const live = (m: Membership) => m.status !== 'suspended';
  const v = viewer.filter(live);
  if (v.some((m) => m.role === 'coop_admin')) return true;
  const mine = new Set(v.map((m) => m.companyId).filter((c): c is string => Boolean(c)));
  return target.filter(live).some((m) => m.companyId !== null && mine.has(m.companyId));
}

/** The name to show: the saved display name, else the Google name, else the email's first part. */
export function shownName(p: {displayName?: string | null; googleName?: string | null; email?: string | null}): string {
  return p.displayName || p.googleName || (p.email ? p.email.split('@')[0] : '') || 'Signed in';
}

/** Up to two initials from a name or an email. */
export function initialsOf(nameOrEmail: string | null | undefined): string {
  const s = (nameOrEmail ?? '').trim();
  if (!s) return '?';
  const parts = (s.includes('@') && !s.includes(' ') ? s.split('@')[0] : s).split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[1][0] : (parts[0]?.[1] ?? ''))).toUpperCase() || '?';
}

export const avatarUrl = (key: string | null | undefined): string | null => (key && AVATAR_KEY_RE.test(key) ? `/api/avatar/${key}` : null);

/**
 * The Google picture to copy, at 512px, or null when it isn't a Google image URL. Only
 * Google's own image host is ever fetched (the server downloads it, so no other host).
 */
export function googlePhotoUrl(picture: string | null | undefined): string | null {
  if (!picture) return null;
  let u: URL;
  try {
    u = new URL(picture);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || !/(^|\.)googleusercontent\.com$/.test(u.hostname)) return null;
  // Google sizes by a suffix on the path ("=s96-c"); ask for 512px, square-cropped, as JPEG (-rj:
  // it otherwise sends PNG, which Coop doesn't store).
  const path = /=[a-z0-9-]+$/i.test(u.pathname) ? u.pathname.replace(/=[a-z0-9-]+$/i, '=s512-c-rj') : `${u.pathname}=s512-c-rj`;
  return `${u.origin}${path}`;
}

/**
 * Should this page load copy the Google photo in? Yes when Google gave a picture this profile
 * hasn't tried yet, and the person hasn't uploaded their own or removed theirs on purpose.
 * (The database write re-checks the same rule, so a race can't break it.)
 */
export function shouldSyncGoogle(picture: string | null | undefined, p: {avatarSource: AvatarSource | null; googlePicture: string | null} | null): boolean {
  if (!googlePhotoUrl(picture)) return false;
  if (p?.avatarSource === 'upload' || p?.avatarSource === 'none') return false;
  return p?.googlePicture !== picture;
}
