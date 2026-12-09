'use client';

import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {chooseGooglePhotoAction, removeAvatarAction, setDisplayNameAction, setThemeAction, syncGooglePhotoAction, uploadAvatarAction} from '@/app/actions/profile';
import {shownName, type AvatarSource, type ThemePref} from '@/src/profile-rules';
import {applyTheme, storedTheme} from './theme';

// One copy of "me" for the whole shell: the avatar menu, the phone sheet and
// Settings → Profile all read it, so a change shows everywhere at once. Every
// setter is optimistic: the UI changes first, the server action follows, and a
// failure puts the old value back and returns the reason for the caller to show.

export type Me = {
  email: string | null;
  googleName: string | null;
  displayName: string | null;
  avatar: string | null;
  theme: ThemePref | null;
  /** Where the photo came from (null = never set). */
  avatarSource: AvatarSource | null;
  /** Google gave a photo for this sign-in (Settings offers "Use my Google photo"). */
  hasGooglePhoto: boolean;
  /** The Google photo should be copied in now (computed on the server, src/profile-rules shouldSyncGoogle). */
  googlePending: boolean;
};

type Outcome = {ok: true} | {ok: false; error: string};

type Ctx = {
  me: Me;
  name: string;
  setDisplayName: (raw: string) => Promise<Outcome>;
  setTheme: (t: ThemePref) => Promise<Outcome>;
  /** `preview` is a local object URL shown at once while the upload runs. */
  setPhoto: (photo: Blob, preview: string) => Promise<Outcome>;
  removePhoto: () => Promise<Outcome>;
  chooseGooglePhoto: () => Promise<Outcome>;
  photoBusy: boolean;
};

const ProfileCtx = createContext<Ctx | null>(null);

export function ProfileProvider({initial, children}: {initial: Me; children: ReactNode}) {
  const [me, setMe] = useState<Me>(initial);
  const [photoBusy, setPhotoBusy] = useState(false);
  const meRef = useRef(me);
  meRef.current = me;

  // A server refresh (revalidate after a save, or another tab) brings new props:
  // take them, but never while a photo upload is still landing.
  const busyRef = useRef(false);
  useEffect(() => {
    if (busyRef.current) return;
    setMe((m) => ({...initial, theme: initial.theme ?? m.theme, avatar: initial.avatar ?? (initial.googlePending ? m.avatar : null), avatarSource: initial.avatarSource ?? m.avatarSource}));
  }, [initial.email, initial.googleName, initial.displayName, initial.avatar, initial.theme, initial.avatarSource]); // eslint-disable-line react-hooks/exhaustive-deps

  // First load: when the profile has no theme yet, show what this browser last used.
  useEffect(() => {
    if (!initial.theme) setMe((m) => ({...m, theme: m.theme ?? storedTheme()}));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Google photo (owner, Dec 10): copied in right after the page shows, never over an upload or
  // a removal. Runs once per page load that needs it; the photo fades in when it lands.
  const synced = useRef(false);
  useEffect(() => {
    if (!initial.googlePending || synced.current) return;
    synced.current = true;
    void syncGooglePhotoAction()
      .then((r) => {
        if (r.ok) setMe((m) => (m.avatarSource === 'upload' || m.avatarSource === 'none' ? m : {...m, avatar: r.url, avatarSource: 'google'}));
      })
      .catch(() => {});
  }, [initial.googlePending]);

  // "System" follows the computer live (sunset switch, Control Center toggle).
  useEffect(() => {
    if (me.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => applyTheme('system');
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [me.theme]);

  const setDisplayName = useCallback(async (raw: string): Promise<Outcome> => {
    const before = meRef.current.displayName;
    const next = raw.replace(/\s+/g, ' ').trim() || null;
    setMe((m) => ({...m, displayName: next}));
    const r = await setDisplayNameAction(raw);
    if (!r.ok) {
      setMe((m) => ({...m, displayName: before}));
      return r;
    }
    setMe((m) => ({...m, displayName: r.name}));
    return {ok: true};
  }, []);

  const setTheme = useCallback(async (t: ThemePref): Promise<Outcome> => {
    // The page switches now and stays switched on this device even if the
    // profile save fails (the theme is cached locally); only the cross-device
    // part is lost, and the message says so.
    applyTheme(t);
    setMe((m) => ({...m, theme: t}));
    return setThemeAction(t);
  }, []);

  const setPhoto = useCallback(async (photo: Blob, preview: string): Promise<Outcome> => {
    const before = meRef.current.avatar;
    const beforeSource = meRef.current.avatarSource;
    busyRef.current = true;
    setPhotoBusy(true);
    setMe((m) => ({...m, avatar: preview, avatarSource: 'upload'}));
    const form = new FormData();
    form.set('photo', photo);
    const r = await uploadAvatarAction(form).catch(() => ({ok: false as const, error: 'Couldn’t reach Coop. Your old photo is still there, try again.'}));
    busyRef.current = false;
    setPhotoBusy(false);
    // Keep showing the local preview (already decoded, no flash); the server URL
    // takes over on the next page load.
    if (!r.ok) {
      setMe((m) => ({...m, avatar: before, avatarSource: beforeSource}));
      return r;
    }
    return {ok: true};
  }, []);

  const removePhoto = useCallback(async (): Promise<Outcome> => {
    const {avatar: before, avatarSource: beforeSource} = meRef.current;
    setMe((m) => ({...m, avatar: null, avatarSource: 'none'}));
    const r = await removeAvatarAction();
    if (!r.ok) setMe((m) => ({...m, avatar: before, avatarSource: beforeSource}));
    return r;
  }, []);

  // Not optimistic: there is no local copy of the Google photo to show until the server has it.
  const chooseGooglePhoto = useCallback(async (): Promise<Outcome> => {
    busyRef.current = true;
    setPhotoBusy(true);
    const r = await chooseGooglePhotoAction().catch(() => ({ok: false as const, error: 'Couldn’t reach Coop. Try again.'}));
    busyRef.current = false;
    setPhotoBusy(false);
    if (!r.ok) return r;
    setMe((m) => ({...m, avatar: r.url, avatarSource: 'google'}));
    return {ok: true};
  }, []);

  const value = useMemo<Ctx>(
    () => ({me, name: shownName(me), setDisplayName, setTheme, setPhoto, removePhoto, chooseGooglePhoto, photoBusy}),
    [me, setDisplayName, setTheme, setPhoto, removePhoto, chooseGooglePhoto, photoBusy],
  );
  return <ProfileCtx.Provider value={value}>{children}</ProfileCtx.Provider>;
}

export function useProfile(): Ctx {
  const c = useContext(ProfileCtx);
  if (!c) throw new Error('useProfile needs <ProfileProvider> (the dashboard shell).');
  return c;
}
