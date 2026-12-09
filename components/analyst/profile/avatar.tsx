'use client';

import {useEffect, useState} from 'react';
import {initialsOf} from '@/src/profile-rules';
import {cn} from '@/lib/utils';

// A person's face: their photo over their initials. The initials are always
// there underneath, so a photo still loading (or failing) never leaves a blank
// circle; the photo fades in over 200ms once it has decoded (instant from cache).
// When the photo changes, the old one stays up until the new one is ready.
// `tone="me"` is the brand-green chip the header has always used; `tone="team"`
// is the quiet muted chip for other people in lists.

// Photos this tab has already decoded: a menu or list that mounts later shows them at
// once instead of flashing initials for a frame. Empty on the server and at
// hydration, so the first render matches.
const LOADED = new Set<string>();

export function Avatar({
  src,
  name,
  size = 32,
  tone = 'team',
  className,
}: {
  src: string | null | undefined;
  /** Name or email, for the initials and the alt text. */
  name: string | null | undefined;
  size?: number;
  tone?: 'me' | 'team';
  className?: string;
}) {
  // `ready` is the last photo that finished loading; it stays up while a new `src` loads.
  const [ready, setReady] = useState<string | null>(() => (src && LOADED.has(src) ? src : null));

  useEffect(() => {
    if (!src) {
      setReady(null);
      return;
    }
    let live = true;
    const img = new Image();
    img.onload = () => {
      LOADED.add(src);
      if (live) setReady(src);
    };
    img.onerror = () => live && setReady((r) => (r === src ? null : r));
    img.src = src;
    if (img.complete && img.naturalWidth) {
      LOADED.add(src);
      setReady(src);
    }
    return () => {
      live = false;
    };
  }, [src]);

  const photo = src ? ready : null;
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold',
        tone === 'me' ? 'text-primary-foreground' : 'bg-muted text-muted-foreground',
        className,
      )}
      style={{width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.36)), ...(tone === 'me' ? {backgroundColor: 'var(--primary)'} : null)}}
    >
      <span aria-hidden>{initialsOf(name)}</span>
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element -- our own /api/avatar route (or a local preview), already sized
        <img
          key={photo}
          src={photo}
          alt={name ? `${name}'s photo` : 'Profile photo'}
          width={size}
          height={size}
          draggable={false}
          className="absolute inset-0 size-full object-cover animate-in fade-in-0 duration-200 motion-reduce:animate-none"
        />
      )}
      {/* A hairline so a light photo keeps its edge on a light surface. */}
      {photo && <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-black/10 dark:ring-white/10" />}
    </span>
  );
}
