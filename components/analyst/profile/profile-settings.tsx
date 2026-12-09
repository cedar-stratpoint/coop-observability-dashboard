'use client';

import {useEffect, useRef, useState, type ReactNode} from 'react';
import {Camera, Check, Loader2, Trash2, Upload} from 'lucide-react';
import {GoogleMark} from './google-mark';
import {Button} from '@/components/ui/button';
import {Card, CardContent} from '@/components/ui/card';
import {ToastStack, useToasts} from '@/components/analyst/toast-stack';
import {NAME_MAX} from '@/src/profile-rules';
import {cn} from '@/lib/utils';
import {Avatar} from './avatar';
import {PhotoCropDialog} from './photo-crop-dialog';
import {useProfile} from './profile-context';
import {ThemeCards} from './theme-switch';

// Settings → Profile + Appearance (owner ask, Dec 10). Everything saves on its own,
// optimistically: the avatar menu changes the moment you do, and a failure puts
// the old value back with the reason. The name saves on Enter or when you leave
// the field (so nothing typed is ever left unsaved); Escape puts it back.

const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif';

/** Who sees the profile, in plain words. */
function audience(companies: string[], coopAdmin: boolean): string {
  if (companies.length === 0) return coopAdmin ? 'Other Coop Admins see your photo and name in Users & Roles.' : 'Your photo and name show in your menu.';
  const list = companies.length === 1 ? companies[0] : `${companies.slice(0, -1).join(', ')} and ${companies[companies.length - 1]}`;
  return `Your teammates at ${list} see your photo and name. Other companies never do.`;
}

export function ProfileSettings({companies, coopAdmin, aside}: {companies: string[]; coopAdmin: boolean; /** Sections for the right column under Appearance (Starting view). */ aside?: ReactNode}) {
  const {me, name, setDisplayName, setPhoto, removePhoto, chooseGooglePhoto, photoBusy} = useProfile();
  const {toasts, push, dismiss} = useToasts();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);

  // Name field: local draft, saved on Enter / blur.
  const [draft, setDraft] = useState(me.displayName ?? '');
  const [nameState, setNameState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [nameErr, setNameErr] = useState<string | null>(null);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(me.displayName ?? '');
  }, [me.displayName]);
  useEffect(() => {
    if (nameState !== 'saved') return;
    const t = setTimeout(() => setNameState('idle'), 1800);
    return () => clearTimeout(t);
  }, [nameState]);
  const dirty = draft.replace(/\s+/g, ' ').trim() !== (me.displayName ?? '');

  async function saveName() {
    if (!dirty || nameState === 'saving') return;
    setNameState('saving');
    setNameErr(null);
    const r = await setDisplayName(draft);
    if (r.ok) setNameState('saved');
    else {
      setNameState('error');
      setNameErr(r.error);
    }
  }

  function pick(f: File | null | undefined) {
    if (!f) return;
    if (!f.type.startsWith('image/') && !/\.(heic|heif)$/i.test(f.name)) {
      push({kind: 'error', text: 'That isn’t a photo. Pick a JPG or PNG.'});
      return;
    }
    setFile(f);
  }

  async function onCropped(photo: Blob, preview: string) {
    setFile(null);
    const r = await setPhoto(photo, preview);
    push(r.ok ? {kind: 'ok', text: 'Photo saved. Your teammates will see it on their next page.'} : {kind: 'error', text: r.error});
  }

  async function onGoogle() {
    const r = await chooseGooglePhoto();
    push(r.ok ? {kind: 'ok', text: 'Using your Google photo.'} : {kind: 'error', text: r.error});
  }

  async function onRemove() {
    const r = await removePhoto();
    push(r.ok ? {kind: 'ok', text: 'Photo removed. Your initials show instead.'} : {kind: 'error', text: r.error});
  }

  // The whole page width (owner, Dec 10): Profile on the left; Appearance and Starting view on the
  // right from xl, stacked below that.
  return (
    <div className="grid items-start gap-x-6 gap-y-8 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <section id="profile" className="scroll-mt-24">
        <SectionHead title="Profile" note={audience(companies, coopAdmin)} />
        <Card>
          <CardContent className="flex flex-col gap-6 p-5 sm:p-6">
            <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
              {/* The photo: click or drop a file on it. */}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  pick(e.dataTransfer.files?.[0]);
                }}
                aria-label={me.avatar ? 'Change photo' : 'Add a photo'}
                className={cn(
                  'group/ph relative shrink-0 rounded-full outline-none transition-[transform,box-shadow] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.97]',
                  dragOver && 'scale-[1.04] ring-2 ring-primary ring-offset-2 ring-offset-background',
                )}
              >
                <Avatar src={me.avatar} name={name} size={88} tone="me" />
                <span
                  aria-hidden
                  className={cn(
                    'absolute inset-0 flex flex-col items-center justify-center gap-0.5 rounded-full bg-black/45 text-[11px] font-medium text-white opacity-0 transition-opacity duration-200 pointer-fine:group-hover/ph:opacity-100 group-focus-visible/ph:opacity-100',
                    dragOver && 'opacity-100',
                  )}
                >
                  <Camera className="size-4" />
                  {dragOver ? 'Drop' : me.avatar ? 'Change' : 'Add'}
                </span>
                {/* Uploading: a ring sweeps round the photo until it lands. */}
                {photoBusy && (
                  <span aria-hidden className="absolute -inset-1 animate-spin rounded-full [background:conic-gradient(from_0deg,transparent_0_70%,var(--primary)_100%)] [mask:radial-gradient(farthest-side,transparent_calc(100%-3px),#000_calc(100%-3px))] motion-reduce:animate-none" />
                )}
              </button>
              <input ref={fileRef} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ''))} />

              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-heading text-lg font-semibold tracking-tight">{name}</span>
                  <span className="truncate text-[13px] text-muted-foreground">{me.email} · signed in with Google</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={photoBusy}>
                    {photoBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                    {photoBusy ? 'Saving photo…' : me.avatar ? 'Change photo' : 'Upload photo'}
                  </Button>
                  {me.hasGooglePhoto && me.avatarSource !== 'google' && !photoBusy && (
                    <Button variant="ghost" size="sm" onClick={onGoogle} title="Uses the photo on your Google account. It updates when you change it there.">
                      <GoogleMark className="size-3.5" /> Use Google photo
                    </Button>
                  )}
                  {me.avatar && !photoBusy && (
                    <Button variant="ghost" size="sm" onClick={onRemove} title="Removes your photo. Your initials show instead, and Coop won't put your Google photo back." className="text-muted-foreground">
                      <Trash2 className="size-3.5" /> Remove
                    </Button>
                  )}
                </div>
                {me.avatarSource === 'google' && me.avatar && (
                  <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    <GoogleMark className="size-3" /> From your Google account. Upload one to use a different photo.
                  </span>
                )}
              </div>
            </div>

            <div className="h-px bg-border" />

            <div className="flex flex-col gap-1.5">
              <label htmlFor="display-name" className="text-[13px] font-medium">
                Display name
              </label>
              <div className="relative max-w-md">
                <input
                  id="display-name"
                  value={draft}
                  maxLength={NAME_MAX}
                  placeholder={me.googleName ?? 'Your name'}
                  autoComplete="name"
                  onFocus={() => (focused.current = true)}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (nameState === 'error') setNameState('idle');
                  }}
                  onBlur={() => {
                    focused.current = false;
                    void saveName();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void saveName();
                    } else if (e.key === 'Escape') {
                      setDraft(me.displayName ?? '');
                      setNameState('idle');
                    }
                  }}
                  className={cn(
                    'h-10 w-full rounded-lg border bg-background px-3 pr-28 text-sm outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground/70 focus-visible:border-primary/60 focus-visible:ring-3 focus-visible:ring-primary/15',
                    nameState === 'error' && 'border-[var(--status-warn)]',
                  )}
                />
                <span aria-live="polite" className="pointer-events-none absolute inset-y-0 right-3 flex items-center gap-1 text-[12px]">
                  {nameState === 'saving' && (
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <Loader2 className="size-3.5 animate-spin" /> Saving…
                    </span>
                  )}
                  {nameState === 'saved' && (
                    <span className="flex items-center gap-1 animate-in fade-in-0 slide-in-from-right-1 duration-200 motion-reduce:animate-none" style={{color: 'var(--status-good)'}}>
                      <Check className="size-3.5" /> Saved
                    </span>
                  )}
                  {nameState === 'idle' && dirty && <span className="text-muted-foreground animate-in fade-in-0 duration-150">Enter to save</span>}
                </span>
              </div>
              {nameErr && nameState === 'error' ? (
                <p className="text-[12px] text-[var(--status-warn)]">{nameErr}</p>
              ) : (
                <p className="text-[12px] text-muted-foreground">
                  How Coop names you. Leave it empty to use your Google name{me.googleName ? ` (${me.googleName})` : ''}.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </section>

      <div className="flex min-w-0 flex-col gap-8">
      <section id="appearance" className="scroll-mt-24">
        <SectionHead title="Appearance" note="Your choice follows you to any computer you sign in on." />
        <Card>
          <CardContent className="p-4 sm:p-5">
            <ThemeCards onError={(text) => push({kind: 'error', text})} />
          </CardContent>
        </Card>
      </section>
      {aside}
      </div>

      {file && <PhotoCropDialog file={file} onCancel={() => setFile(null)} onSave={onCropped} />}
      <ToastStack toasts={toasts} dismiss={dismiss} />
    </div>
  );
}

export function SectionHead({title, note}: {title: string; note?: string}) {
  return (
    <div className="mb-3 flex flex-col gap-0.5">
      <h2 className="font-heading text-[15px] font-semibold tracking-tight">{title}</h2>
      {note && <p className="text-[13px] text-muted-foreground">{note}</p>}
    </div>
  );
}
