'use client';

import {useEffect, useState} from 'react';
import {Menu} from '@base-ui/react/menu';
import {Check, Monitor, Moon, Sun, type LucideIcon} from 'lucide-react';
import type {ThemePref} from '@/src/profile-rules';
import {cn} from '@/lib/utils';
import {useProfile} from './profile-context';
import {resolveTheme} from './theme';

// Light · Dark · System (owner decision, Dec 10). The pill slides to the pick at
// once (a CSS transform transition, so a second quick click retargets mid-glide),
// the page cross-fades, and the choice saves to the profile in the background.
// Null (never chose) shows as whatever the page is showing now.

const OPTS: {value: ThemePref; label: string; icon: LucideIcon; hint: string}[] = [
  {value: 'light', label: 'Light', icon: Sun, hint: 'Always light'},
  {value: 'dark', label: 'Dark', icon: Moon, hint: 'Always dark'},
  {value: 'system', label: 'System', icon: Monitor, hint: 'Follows your computer, and switches when it does'},
];

function useThemePick(onError?: (msg: string) => void) {
  const {me, setTheme} = useProfile();
  // Null = never chose: Coop is light-first (the provider fills in this browser's last pick after mount).
  const current: ThemePref = me.theme ?? 'light';
  const pick = (t: ThemePref) => {
    if (t === me.theme) return;
    void setTheme(t).then((r) => {
      if (!r.ok) onError?.(r.error);
    });
  };
  return {current, pick};
}

const TRACK = 'relative grid grid-cols-3 rounded-lg bg-muted p-0.5';
const PILL =
  'pointer-events-none absolute inset-y-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-md bg-background shadow-sm ring-1 ring-border/60 transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none dark:bg-card';
const SEG =
  'relative z-10 flex h-7 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium outline-none transition-[color,transform] duration-150 select-none active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ring';

/** The three-way switch. `inMenu` renders Base UI menu radio items so arrow keys and focus work inside the avatar menu. */
export function ThemeSwitch({inMenu = false, onError}: {inMenu?: boolean; onError?: (msg: string) => void}) {
  const {current, pick} = useThemePick(onError);
  const i = OPTS.findIndex((o) => o.value === current);
  const pill = <span aria-hidden className={PILL} style={{transform: `translateX(${Math.max(0, i) * 100}%)`}} />;

  if (inMenu) {
    return (
      <Menu.RadioGroup value={current} onValueChange={(v) => pick(v as ThemePref)} className={TRACK} aria-label="Theme">
        {pill}
        {OPTS.map((o) => (
          <Menu.RadioItem
            key={o.value}
            value={o.value}
            closeOnClick={false}
            title={o.hint}
            className={cn(SEG, 'cursor-pointer data-[highlighted]:text-foreground', current === o.value ? 'text-foreground' : 'text-muted-foreground')}
          >
            <o.icon className="size-3.5" aria-hidden />
            {o.label}
          </Menu.RadioItem>
        ))}
      </Menu.RadioGroup>
    );
  }
  return (
    <div role="radiogroup" aria-label="Theme" className={TRACK}>
      {pill}
      {OPTS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={current === o.value}
          title={o.hint}
          onClick={() => pick(o.value)}
          className={cn(SEG, current === o.value ? 'text-foreground' : 'text-muted-foreground pointer-fine:hover:text-foreground')}
        >
          <o.icon className="size-3.5" aria-hidden />
          {o.label}
        </button>
      ))}
    </div>
  );
}

// Tiny drawing of a Coop page in each theme. Fixed colours on purpose: each card
// shows that theme, whatever theme the page is in now.
const PAPER = {light: {bg: '#F8F4F1', card: '#FFFFFF', line: '#E4DDD5', ink: '#2A2620', accent: '#3E8E63'}, dark: {bg: '#17150F', card: '#24211A', line: '#3A352B', ink: '#ECE6DC', accent: '#6FBF8E'}};

function Mini({mode}: {mode: 'light' | 'dark'}) {
  const c = PAPER[mode];
  return (
    <svg viewBox="0 0 120 72" className="size-full" aria-hidden preserveAspectRatio="xMidYMid slice">
      <rect width="120" height="72" fill={c.bg} />
      <rect x="0" y="0" width="22" height="72" fill={c.card} />
      <rect x="6" y="10" width="10" height="3" rx="1.5" fill={c.accent} />
      <rect x="6" y="18" width="10" height="3" rx="1.5" fill={c.line} />
      <rect x="6" y="26" width="10" height="3" rx="1.5" fill={c.line} />
      <rect x="30" y="10" width="44" height="5" rx="2.5" fill={c.ink} opacity="0.85" />
      <rect x="30" y="22" width="82" height="20" rx="4" fill={c.card} stroke={c.line} />
      <rect x="36" y="28" width="26" height="3" rx="1.5" fill={c.ink} opacity="0.6" />
      <rect x="36" y="34" width="16" height="3" rx="1.5" fill={c.accent} />
      <rect x="30" y="48" width="39" height="16" rx="4" fill={c.card} stroke={c.line} />
      <rect x="73" y="48" width="39" height="16" rx="4" fill={c.card} stroke={c.line} />
    </svg>
  );
}

/** Settings → Appearance: three preview cards. */
export function ThemeCards({onError}: {onError?: (msg: string) => void}) {
  const {current, pick} = useThemePick(onError);
  // "System" previews split on the diagonal; label says what it resolves to now.
  const [now, setNow] = useState<'light' | 'dark' | null>(null);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const read = () => setNow(resolveTheme('system'));
    read();
    mq.addEventListener('change', read);
    return () => mq.removeEventListener('change', read);
  }, []);
  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-3">
      {OPTS.map((o) => {
        const on = current === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => pick(o.value)}
            className={cn(
              'group flex min-w-0 flex-col gap-2 rounded-xl border p-2 text-left outline-none transition-[border-color,background-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring',
              on ? 'border-primary/60 bg-primary/5 shadow-[0_0_0_3px] shadow-primary/15' : 'border-border pointer-fine:hover:border-foreground/25 pointer-fine:hover:bg-muted/40',
            )}
          >
            <span className="relative block aspect-[5/3] overflow-hidden rounded-lg ring-1 ring-black/5 dark:ring-white/10">
              {o.value === 'system' ? (
                <>
                  <span className="absolute inset-0">
                    <Mini mode="light" />
                  </span>
                  <span className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]">
                    <Mini mode="dark" />
                  </span>
                </>
              ) : (
                <Mini mode={o.value} />
              )}
            </span>
            <span className="flex items-center gap-1.5 px-0.5">
              <span
                aria-hidden
                className={cn(
                  'flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors duration-200',
                  on ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
                )}
              >
                {on && <Check className="size-2.5" strokeWidth={3.5} />}
              </span>
              <span className="truncate text-[13px] font-medium">{o.label}</span>
            </span>
            <span className="px-0.5 text-[11px] leading-snug text-pretty text-muted-foreground">
              {o.value === 'system' ? (now ? `Follows your computer · now ${now}` : 'Follows your computer') : o.hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}
