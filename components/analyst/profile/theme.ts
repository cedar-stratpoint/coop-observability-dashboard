'use client';

import type {ThemePref} from '@/src/profile-rules';

// Theme on the page. The pre-paint seed script in app/layout.tsx applies the same
// rule before first paint (profile choice, else this browser's last choice, else
// light); this module flips it afterwards. The choice is cached in localStorage so
// the seed has it even before the profile loads.

export const THEME_KEY = 'zoomy-theme';

export const systemDark = () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;

/** What the browser last used: a saved pref, or null for "never chose" (light-first). */
export function storedTheme(): ThemePref | null {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === 'light' || t === 'dark' || t === 'system' ? t : null;
  } catch {
    return null;
  }
}

/** Light or dark for a pref right now. Null (never chose) stays light, as Coop always has. */
export const resolveTheme = (p: ThemePref | null): 'light' | 'dark' => (p === 'dark' || (p === 'system' && systemDark()) ? 'dark' : 'light');

/**
 * Apply a pref. A real change cross-fades the page over 200ms through a View
 * Transition (a flat switch of every surface reads as a flash); reduced motion and
 * browsers without it switch at once.
 */
export function applyTheme(p: ThemePref, {animate = true}: {animate?: boolean} = {}) {
  try {
    localStorage.setItem(THEME_KEY, p);
  } catch {
    /* private mode: the class still applies for this visit */
  }
  const root = document.documentElement;
  const dark = resolveTheme(p) === 'dark';
  if (root.classList.contains('dark') === dark) return;
  const flip = () => root.classList.toggle('dark', dark);
  const doc = document as Document & {startViewTransition?: (cb: () => void) => unknown};
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!animate || reduced || !doc.startViewTransition) return flip();
  root.classList.add('theme-fading');
  const t = doc.startViewTransition(flip) as {finished?: Promise<void>};
  t.finished?.finally(() => root.classList.remove('theme-fading'));
}
