'use client';

import {createContext, useContext, type ReactNode} from 'react';
import type {TeamFace} from '@/src/profile';
import {cn} from '@/lib/utils';
import {Avatar} from './avatar';
import {useProfile} from './profile-context';

// Other people, the way they chose to look (owner decision, Dec 10: teammates see
// each other's photo and display name, within the same company). A page loads the
// faces for the emails it shows once (src/profile.ts teamFaces, which already
// drops anyone outside the viewer's companies) and wraps its list in
// <TeamFacesProvider>; each <Person> reads from it. No face: initials + the email.

const FacesCtx = createContext<Record<string, TeamFace>>({});

export function TeamFacesProvider({faces, children}: {faces: Record<string, TeamFace>; children: ReactNode}) {
  return <FacesCtx.Provider value={faces}>{children}</FacesCtx.Provider>;
}

export function useFace(email: string | null | undefined): TeamFace | null {
  const faces = useContext(FacesCtx);
  return email ? (faces[email.toLowerCase()] ?? null) : null;
}

/** A small face + name for an "uploaded by" line. You always see yourself as you are now. */
export function Person({email, size = 18, className}: {email: string; size?: number; className?: string}) {
  const face = useFace(email);
  const {me, name: myName} = useProfile();
  const mine = me.email?.toLowerCase() === email.toLowerCase();
  const name = mine ? myName : (face?.name ?? null);
  const src = mine ? me.avatar : (face?.avatar ?? null);
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)} title={email}>
      <Avatar src={src} name={name ?? email} size={size} tone={mine ? 'me' : 'team'} />
      <span className="truncate">{name ?? email}</span>
    </span>
  );
}
