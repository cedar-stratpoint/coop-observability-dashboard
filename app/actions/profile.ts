'use server';

import {revalidatePath} from 'next/cache';
import {getSession} from '@/src/active-context';
import {importGooglePhoto, removeAvatar, replaceAvatar, saveProfile} from '@/src/profile';
import {AVATAR_MAX_BYTES, avatarUrl, cleanDisplayName, isThemePref, sniffAvatar, type ThemePref} from '@/src/profile-rules';

// Settings → Profile and the avatar menu's theme switch. Every action works on the
// signed-in person's own row only (the email comes from the session, never the
// client). The UI updates optimistically and rolls back on {ok:false}.

type Result<T = object> = ({ok: true} & T) | {ok: false; error: string};

async function me(): Promise<string | null> {
  const s = await getSession();
  return s?.user?.email?.toLowerCase() ?? null;
}

const NOT_SIGNED_IN = {ok: false as const, error: 'Your session ended. Sign in again to save.'};

export async function setDisplayNameAction(raw: string): Promise<Result<{name: string | null}>> {
  const email = await me();
  if (!email) return NOT_SIGNED_IN;
  let name: string | null;
  try {
    name = cleanDisplayName(raw);
  } catch (e) {
    return {ok: false, error: (e as Error).message};
  }
  if (!(await saveProfile(email, {display_name: name}))) return {ok: false, error: 'Couldn’t save your name. Nothing changed, try again.'};
  revalidatePath('/', 'layout');
  return {ok: true, name};
}

export async function setThemeAction(theme: ThemePref): Promise<Result> {
  const email = await me();
  if (!email) return NOT_SIGNED_IN;
  if (!isThemePref(theme)) return {ok: false, error: 'Pick Light, Dark or System.'};
  // No revalidate: the browser already switched, and the next page load reads the profile.
  if (!(await saveProfile(email, {theme}))) return {ok: false, error: 'Couldn’t save your theme to your profile. It still applies on this device.'};
  return {ok: true};
}

export async function uploadAvatarAction(form: FormData): Promise<Result<{url: string}>> {
  const email = await me();
  if (!email) return NOT_SIGNED_IN;
  const file = form.get('photo');
  if (!(file instanceof Blob)) return {ok: false, error: 'Pick a photo first.'};
  if (file.size > AVATAR_MAX_BYTES) return {ok: false, error: 'That photo is too large. Try a smaller one.'};
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffAvatar(bytes);
  if (!type) return {ok: false, error: 'That file isn’t a photo Coop can use. Try a JPG or PNG.'};
  const r = await replaceAvatar(email, bytes, type);
  if (!r.ok) return {ok: false, error: 'Couldn’t save your photo. Your old one is still there, try again.'};
  revalidatePath('/', 'layout');
  return {ok: true, url: avatarUrl(r.key) as string};
}

export async function removeAvatarAction(): Promise<Result> {
  const email = await me();
  if (!email) return NOT_SIGNED_IN;
  if (!(await removeAvatar(email))) return {ok: false, error: 'Couldn’t remove your photo. Try again.'};
  revalidatePath('/', 'layout');
  return {ok: true};
}

/**
 * After a page loads: copy the Google photo if the profile should have it (no photo yet, or the
 * Google photo changed and the current one came from Google). Never touches an upload or a
 * removal (src/profile.ts importGooglePhoto). The picture URL comes from the session.
 */
export async function syncGooglePhotoAction(): Promise<{ok: true; url: string} | {ok: false}> {
  const s = await getSession();
  const email = s?.user?.email;
  if (!email) return {ok: false};
  const r = await importGooglePhoto(email, s.user?.image);
  if (!r.ok) return {ok: false};
  revalidatePath('/', 'layout');
  return {ok: true, url: avatarUrl(r.key) as string};
}

/** Settings → "Use my Google photo": the person's explicit choice, so it replaces an upload. */
export async function chooseGooglePhotoAction(): Promise<Result<{url: string}>> {
  const s = await getSession();
  const email = s?.user?.email;
  if (!email) return NOT_SIGNED_IN;
  const r = await importGooglePhoto(email, s.user?.image, {force: true});
  if (!r.ok) return {ok: false, error: 'Couldn’t get your Google photo right now. Try again, or upload one.'};
  revalidatePath('/', 'layout');
  return {ok: true, url: avatarUrl(r.key) as string};
}
