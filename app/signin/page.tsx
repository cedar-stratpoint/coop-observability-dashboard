import {signIn, auth} from '@/auth';
import {redirect} from 'next/navigation';
import {Boxes, ChartNoAxesColumn, Flag, LockKeyhole, TriangleAlert} from 'lucide-react';

export const metadata = {title: 'Sign in · Coop'};

// Sign in (redesigned Nov 30, owner: "modernize Coop's login screen"). Two panes on a wide
// screen: the brand on the left (wordmark, promise, and a quiet composition of what Coop does,
// drawn from its own UI with illustrative content, never a tenant's data), the sign-in on the
// right. One column on a phone. Auth errors land here (`pages.error` in auth.ts), so a refused
// account gets a plain sentence instead of a silent bounce.

const ERRORS: Record<string, string> = {
  AccessDenied: 'That Google account doesn’t have access to Coop yet. Ask your Coop admin to add it, or try another account.',
  Verification: 'That sign-in link has expired. Try again.',
};
const errorText = (code: string | undefined) => (code ? (ERRORS[code] ?? 'Sign-in didn’t go through. Please try again.') : null);

/** The staggered entrance: each block rises a beat after the one before (reduced motion: none). */
const rise = (i: number) => ({animationDelay: `${80 + i * 70}ms`});

export default async function SignIn(props: {searchParams: Promise<{callbackUrl?: string; error?: string}>}) {
  const searchParams = await props.searchParams;
  const session = await auth();
  if (session?.user) redirect(searchParams.callbackUrl || '/');
  const error = errorText(searchParams.error);

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <BrandPane />

      <main className="flex flex-col px-6 py-10 sm:px-10">
        <div className="flex flex-1 flex-col items-center justify-center">
          <div className="flex w-full max-w-[22rem] flex-col">
            <Wordmark className="coop-intro-rise mb-10 text-[2.25rem] lg:hidden" style={rise(0)} />
            <h1 className="coop-intro-rise font-serif text-[2rem] leading-tight font-normal tracking-tight text-balance" style={rise(1)}>
              Sign in to Coop
            </h1>
            <p className="coop-intro-rise mt-2 text-[15px] leading-relaxed text-muted-foreground" style={rise(2)}>
              Use the Google account your team added to Coop.
            </p>

            {error && (
              <div
                role="alert"
                className="coop-intro-rise mt-6 flex gap-3 rounded-xl border px-4 py-3 text-sm leading-snug"
                style={{
                  ...rise(3),
                  borderColor: 'color-mix(in oklab, var(--status-crit) 35%, transparent)',
                  background: 'color-mix(in oklab, var(--status-crit) 8%, transparent)',
                }}
              >
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" style={{color: 'var(--status-crit)'}} />
                <span>{error}</span>
              </div>
            )}

            <form
              className="coop-intro-rise mt-8"
              style={rise(4)}
              action={async () => {
                'use server';
                await signIn('google', {redirectTo: searchParams.callbackUrl || '/'});
              }}
            >
              <button
                type="submit"
                className="group/google relative inline-flex h-12 w-full items-center justify-center gap-3 rounded-full bg-foreground px-5 text-[15px] font-medium text-background outline-none transition-[transform,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] pointer-fine:hover:shadow-[0_10px_28px_-12px_color-mix(in_oklab,var(--foreground)_55%,transparent)] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.98] active:duration-100 motion-reduce:active:scale-100"
              >
                <span className="grid size-7 place-items-center rounded-full bg-white">
                  <GoogleGlyph />
                </span>
                Continue with Google
              </button>
            </form>

            <p className="coop-intro-rise mt-5 flex items-start gap-2 text-[13px] leading-relaxed text-muted-foreground" style={rise(5)}>
              <LockKeyhole aria-hidden className="mt-0.5 size-3.5 shrink-0" />
              Access is by invitation. If you can’t get in, ask your Coop admin to add your email.
            </p>
          </div>
        </div>
        <p className="text-center text-xs text-muted-foreground/80">Coop · The Brand Operating System</p>
      </main>
    </div>
  );
}

function Wordmark({className, style}: {className?: string; style?: React.CSSProperties}) {
  return (
    <span className={`select-none font-sans leading-none font-extrabold tracking-tight text-foreground ${className ?? ''}`} style={style} aria-label="Coop">
      co<span style={{color: 'var(--primary)'}}>o</span>p
    </span>
  );
}

/** The left pane: wordmark, promise, and three small cards in Coop's own style showing what it
 *  does (sales, stock, flags). Illustrative only: no tenant's names or figures. */
function BrandPane() {
  return (
    <aside className="relative hidden overflow-hidden border-border lg:m-3 lg:flex lg:flex-col lg:rounded-[1.75rem] lg:border lg:bg-card">
      {/* Texture: a faint dot grid fading out, and one soft glow of the brand green. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_30%_20%,black,transparent_75%)]"
        style={{backgroundImage: 'radial-gradient(color-mix(in oklab, var(--foreground) 14%, transparent) 1px, transparent 1px)', backgroundSize: '22px 22px'}}
      />
      <div aria-hidden className="pointer-events-none absolute -top-40 -left-32 size-[34rem] rounded-full opacity-60 blur-3xl" style={{background: 'color-mix(in oklab, var(--primary) 22%, transparent)'}} />

      <div className="relative flex flex-1 flex-col justify-between p-12 xl:p-14">
        <Wordmark className="coop-intro-rise text-[2rem]" style={rise(0)} />

        <div className="flex flex-col gap-10">
          <div className="flex max-w-xl flex-col gap-4">
            <h2 className="coop-intro-rise font-serif text-[3.25rem] leading-[1.05] font-normal tracking-tight text-balance xl:text-[3.75rem]" style={rise(1)}>
              The Brand Operating System
            </h2>
            <p className="coop-intro-rise max-w-md text-[17px] leading-relaxed text-muted-foreground" style={rise(2)}>
              A new way to run a brand: sales, stock and every store’s counts in one place, with what needs you first.
            </p>
          </div>
          <Showcase />
        </div>

        <ul className="coop-intro-rise flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground" style={rise(7)}>
          <li className="flex items-center gap-2">
            <ChartNoAxesColumn aria-hidden className="size-4 text-primary" /> Sales from every channel
          </li>
          <li className="flex items-center gap-2">
            <Boxes aria-hidden className="size-4 text-primary" /> Stock counts read from paper
          </li>
          <li className="flex items-center gap-2">
            <Flag aria-hidden className="size-4 text-primary" /> Flags that point to the fix
          </li>
        </ul>
      </div>
    </aside>
  );
}

const TONE = {good: 'var(--status-good)', warn: 'var(--status-warn)', crit: 'var(--status-crit)'} as const;
const chip = (tone: keyof typeof TONE) => ({color: `color-mix(in oklab, ${TONE[tone]} 72%, var(--foreground))`, background: `color-mix(in oklab, ${TONE[tone]} 14%, transparent)`});

/** Three small cards, slightly offset, in the dashboard's own language. */
function Showcase() {
  const bars = [38, 46, 41, 58, 52, 64, 60, 78];
  return (
    <div aria-hidden className="relative grid max-w-2xl grid-cols-[1.1fr_1fr] gap-4">
      <div className="coop-intro-rise flex flex-col gap-4 rounded-2xl border border-border bg-background/80 p-5 shadow-[0_18px_40px_-24px_rgb(0_0_0/0.45)] backdrop-blur-sm" style={rise(3)}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">Units sold</span>
          <span className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={chip('good')}>
            ↗ Up this month
          </span>
        </div>
        <div className="flex min-h-24 flex-1 items-end gap-1.5">
          {bars.map((h, i) => (
            <span key={i} className="flex-1 rounded-md" style={{height: `${h}%`, background: i === bars.length - 1 ? 'var(--primary)' : 'color-mix(in oklab, var(--primary) 28%, transparent)'}} />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <div className="coop-intro-rise flex flex-col gap-2.5 rounded-2xl border border-border bg-background/80 p-4 shadow-[0_18px_40px_-24px_rgb(0_0_0/0.45)] backdrop-blur-sm" style={rise(4)}>
          <span className="text-xs font-medium text-muted-foreground">Stock by store</span>
          {(
            [
              ['Reorder', 'warn', 70],
              ['Healthy', 'good', 92],
              ['Out', 'crit', 34],
            ] as const
          ).map(([label, tone, w]) => (
            <div key={label} className="flex items-center gap-3">
              <span className="w-[4.25rem] shrink-0 rounded-full px-2 py-0.5 text-center text-[11px] font-medium" style={chip(tone)}>
                {label}
              </span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full" style={{width: `${w}%`, background: `color-mix(in oklab, ${TONE[tone]} 70%, transparent)`}} />
              </span>
            </div>
          ))}
        </div>

        <div className="coop-intro-rise flex flex-col gap-3 rounded-2xl border border-border bg-background/80 p-4 shadow-[0_18px_40px_-24px_rgb(0_0_0/0.45)] backdrop-blur-sm" style={rise(5)}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Price written</span>
            <span className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={chip('crit')}>
              Pick the price
            </span>
          </div>
          <div className="flex gap-1.5">
            <span className="rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground">Use written</span>
            <span className="rounded-md border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground">Keep printed</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function GoogleGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden>
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.02-3.7H.96v2.34A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.98 10.72a5.4 5.4 0 0 1 0-3.44V4.94H.96a9 9 0 0 0 0 8.12l3.02-2.34z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.46 3.44 1.35l2.58-2.58C13.46.9 11.43 0 9 0A9 9 0 0 0 .96 4.94l3.02 2.34C4.68 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}
