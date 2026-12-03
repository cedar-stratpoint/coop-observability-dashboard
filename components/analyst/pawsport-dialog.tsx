'use client';

// RET-20: the PawSport pet card. One dialog for the three places a PawSport shows (Website CRM cell, customer profile header,
// Event leads chip). Owner 2026-12-03: a simple card, not the storefront's passport art. The photo is a plain <img> (no
// next/image: 28px thumbnails need no optimizer) and only ever a https://cdn.shopify.com/ URL (src/pawsport.ts drops any other
// host, and the CSP allows only that one, security-headers.mjs). A photo that fails to load falls back to the paw icon (AC 5).
import {useEffect, useId, useRef, useState, type ReactNode} from 'react';
import {PawPrint, X} from 'lucide-react';
import {cn} from '@/lib/utils';
import {instagramUrl} from '@/src/instagram';
import {birthdayText, joinedText, petSubline, type PawsportBadge} from '@/src/pawsport';
import {ModalShell, useModalExit} from './modal-shell';

/** The pet's photo, or the paw icon on sage when there is none or it fails to load. */
function PetPhoto({src, className, iconClassName, onFail}: {src: string | null; className?: string; iconClassName?: string; onFail?: () => void}) {
  const [failed, setFailed] = useState<string | null>(null);
  const show = src !== null && failed !== src;
  const img = useRef<HTMLImageElement>(null);
  // A server-rendered <img> can fail before React hydrates, and then onError never fires: catch that on mount (AC 5).
  useEffect(() => {
    const el = img.current;
    if (el && src && el.complete && el.naturalWidth === 0) {
      setFailed(src);
      onFail?.();
    }
  }, [src, onFail]);
  return (
    <span className={cn('flex items-center justify-center overflow-hidden bg-[var(--sage)] text-primary', className)}>
      {show ? (
        <img
          ref={img}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => {
            setFailed(src);
            onFail?.();
          }}
          className="size-full object-cover"
        />
      ) : (
        <PawPrint className={iconClassName} aria-hidden />
      )}
    </span>
  );
}

/** A small round pet photo (or paw) for a PawSport; decorative, the text beside it names the pet. */
export function PawsportAvatar({badge, size = 28}: {badge: PawsportBadge; size?: 28 | 36}) {
  return <PetPhoto src={badge.pet.photoUrl} className={cn('shrink-0 rounded-full', size === 28 ? 'size-7' : 'size-9')} iconClassName={size === 28 ? 'size-3.5' : 'size-4'} />;
}

/**
 * A button that opens the pet card for one PawSport, holding its own open state so callers stay simple. `onOpenChange` lets a
 * host dialog (the customer profile drawer) pause its own Escape and Tab trap while the card is over it.
 */
export function PawsportCardButton({badge, className, label, title, onOpenChange, children}: {badge: PawsportBadge; className?: string; label?: string; title?: string; onOpenChange?: (open: boolean) => void; children: ReactNode}) {
  const [open, setOpen] = useState(false);
  const toggle = (v: boolean) => {
    setOpen(v);
    onOpenChange?.(v);
  };
  return (
    <>
      <button type="button" onClick={() => toggle(true)} aria-label={label} title={title} aria-haspopup="dialog" className={className}>
        {children}
      </button>
      {open && <PawsportDialog badge={badge} onClose={() => toggle(false)} />}
    </>
  );
}

const dash = (v: string | null) => v ?? '—';

export function PawsportDialog({badge, onClose}: {badge: PawsportBadge; onClose: () => void}) {
  const {closing, close} = useModalExit(onClose);
  const titleId = useId();
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const {pet} = badge;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [close]);
  // Focus the close button on open and give it back to the button that opened the card on close (AC 10).
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    return () => opener?.focus?.();
  }, []);

  const ig = pet.instagram;
  const igHref = instagramUrl(ig);
  const rows: Array<[string, ReactNode]> = [
    ['Birthday', dash(birthdayText(pet.birthday))],
    ['Fur parent', dash(pet.furparent)],
    [
      'Instagram',
      ig ? (
        igHref ? (
          <a href={igHref} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-2">
            @{ig}
          </a>
        ) : (
          `@${ig}`
        )
      ) : (
        '—'
      ),
    ],
    ['Joined', joinedText(badge)],
  ];

  return (
    <ModalShell closing={closing} onBackdropClick={close} labelledBy={titleId} panelClassName="w-full max-w-[420px] overflow-hidden rounded-2xl border border-border bg-popover shadow-lg">
      <div className="flex items-center justify-between gap-3 border-b px-5 py-3.5">
        <h2 id={titleId} className="truncate text-sm font-semibold tabular-nums">
          PawSport {badge.number ?? '(no number)'}
        </h2>
        <button ref={closeBtn} type="button" onClick={close} aria-label="Close" className="-mr-1.5 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>
      <div className="relative aspect-[7/6]">
        <PetPhoto src={pet.photoUrl} className="size-full" iconClassName="size-16 opacity-80" onFail={() => setPhotoFailed(true)} />
        {(!pet.photoUrl || photoFailed) && (
          <span className="absolute bottom-2.5 left-3 rounded-md bg-card px-2 text-xs leading-5 text-muted-foreground">{pet.photoUrl ? 'Photo could not load' : 'No photo uploaded'}</span>
        )}
      </div>
      <div className="px-5 pb-2 pt-4">
        <p className="font-serif text-3xl font-normal leading-tight tracking-tight">{dash(pet.name)}</p>
        {petSubline(pet) && <p className="mt-0.5 text-sm text-muted-foreground">{petSubline(pet)}</p>}
        <dl className="mt-3.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13.5px]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="min-w-0 break-words">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex justify-end px-5 pb-4 pt-2">
        <button type="button" onClick={close} className="rounded-md border px-3 py-1.5 text-xs font-medium text-muted-foreground transition-[color,transform] duration-150 hover:text-foreground active:scale-[0.97]">
          Close
        </button>
      </div>
    </ModalShell>
  );
}
