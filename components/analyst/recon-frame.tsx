'use client';

import {Suspense, useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import Link from 'next/link';
import {usePathname, useSearchParams} from 'next/navigation';
import {cn} from '@/lib/utils';
import {GL_PAGE} from '@/src/goldline-ui';
import {InfoTip} from '@/components/analyst/info-tip';
import {NextStep} from '@/components/analyst/next-step';

// The Reconcile frame (owner QA, Nov 30): By store, By product and the PO form are three
// routes, and each drew its own header, so the switcher sat lower on the PO form and every
// switch swapped the whole page (the PO form even fell back to the Inventory skeleton). Now
// one layout keeps the title and the switcher mounted across all three; only the view below
// changes, with its own skeleton. The highlight slides to the tab you pick the moment you
// click, before the view arrives. It's a CSS transition, so a second click mid-slide retargets
// it from where it is. Reduced motion: no slide.

type View = 'store' | 'products' | 'po';

const TABS: {view: View; href: string; label: string}[] = [
  {view: 'store', href: '/stock/audit', label: 'By store'},
  {view: 'products', href: '/stock/audit/products', label: 'By product'},
  {view: 'po', href: '/stock/po-form', label: 'PO form'},
];

const HELP: Record<View, string> = {
  store:
    'Watsons, the inventory form and the PO, side by side. Each product gets a yes or no on three legs and one recommendation. A mark with no data behind it shows as not known, never as a no.',
  products: "Every product, across every store. Each bar splits a product's stores by recommendation. Open a product to see its stores.",
  po: "The latest PO form decides which products are active. A product printed on it is still delivered; one that isn't is being phased out, and restock holds it.",
};

const viewOf = (path: string): View => (path.startsWith('/stock/po-form') ? 'po' : path.startsWith('/stock/audit/products') ? 'products' : 'store');

export function ReconFrame({children}: {children: ReactNode}) {
  const view = viewOf(usePathname());
  return (
    <div className={cn(GL_PAGE, 'gap-8')}>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="flex items-center gap-2 font-heading text-2xl font-semibold tracking-tight">
          Reconcile
          <InfoTip text={HELP[view]} />
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <Suspense fallback={<ReconTabs view={view} month={null} />}>
            <TabsWithMonth view={view} />
          </Suspense>
          <NextStep from="reconcile" />
        </div>
      </header>
      {/* Keyed by view: the new view fades up a touch under the header that stayed put. */}
      <div key={view} className="tab-panel-in flex min-w-0 flex-col gap-8">
        {children}
      </div>
    </div>
  );
}

function TabsWithMonth({view}: {view: View}) {
  // By store and By product share the month: switching keeps it.
  const month = useSearchParams().get('month');
  return <ReconTabs view={view} month={month && /^\d{4}-\d{2}$/.test(month) ? month : null} />;
}

const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function ReconTabs({view, month}: {view: View; month: string | null}) {
  // The tab shown as current: the clicked one at once, then the route catches up.
  // A quick second click (By product, then PO form) can land the first route on the way: the
  // pill stays on the latest pick instead of bouncing back to it.
  const [shown, setShown] = useState(view);
  const [pending, setPending] = useState<View | null>(null);
  const [lastView, setLastView] = useState(view);
  if (view !== lastView) {
    setLastView(view);
    if (pending == null || pending === view) setShown(view);
    setPending(null);
  }
  const navRef = useRef<HTMLElement>(null);
  const refs = useRef(new Map<View, HTMLAnchorElement>());
  const [pill, setPill] = useState<{left: number; width: number} | null>(null);
  const [animate, setAnimate] = useState(false);

  useLayoutEffect(() => {
    const follow = () => {
      const el = refs.current.get(shown);
      if (el) setPill({left: el.offsetLeft, width: el.offsetWidth});
    };
    follow();
    const ro = new ResizeObserver(follow);
    if (navRef.current) ro.observe(navRef.current);
    return () => ro.disconnect();
  }, [shown]);

  // Placed without a slide on first paint; slides from then on.
  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => setAnimate(!reduced()));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <nav ref={navRef} aria-label="Reconciliation views" className="relative inline-flex w-fit rounded-xl bg-muted p-1">
      {pill && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg bg-card shadow-sm ring-1 ring-border/60"
          style={{
            width: pill.width,
            transform: `translateX(${pill.left}px)`,
            transition: animate ? `transform 320ms ${EASE}, width 320ms ${EASE}` : 'none',
          }}
        />
      )}
      {TABS.map((t) => {
        const on = t.view === shown;
        const href = month && t.view !== 'po' ? `${t.href}?month=${month}` : t.href;
        return (
          <Link
            key={t.view}
            ref={(el) => {
              if (el) refs.current.set(t.view, el);
              else refs.current.delete(t.view);
            }}
            href={href}
            aria-current={t.view === view ? 'page' : undefined}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              setShown(t.view);
              if (t.view !== view) setPending(t.view);
            }}
            className={cn(
              'relative z-10 rounded-lg px-3.5 py-1.5 text-sm font-medium whitespace-nowrap outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring/50',
              on ? 'text-foreground' : 'text-muted-foreground pointer-fine:hover:text-foreground',
              // Before the pill is measured, the current tab carries its own fill.
              on && !pill && 'bg-card shadow-sm',
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
