'use client';

import {useEffect, useState, useTransition} from 'react';
import Link from 'next/link';
import {usePathname, useRouter, useSearchParams} from 'next/navigation';
import {ArrowRight} from 'lucide-react';
import {STEPS, stepView, type StepKey, type StepPage, type StockJobs} from '@/src/goldline-steps';
import {startStepNav} from '@/components/analyst/step-pending';

// The Count › Decide › Ship › Receive strip on every stock page (Dec 9 first-glance plan, D4).
// One size everywhere (owner, Dec 10: "make their sizes, look, and measurements consistent"): every step
// is the same width, its words start at the same place, and nothing extra sits beside a number (the
// scans note lives in the hover). The page's own step is lit; every other step is a link that, on hover
// or focus, fills with its job colour and says where it goes.
//
// Optimistic (owner, Dec 10: "smooth… apply optimistic UI"): a click lights the clicked step at once.
// Another page opens through the router, so its loading skeleton shows straight away (the links are
// prefetched). On Restock, Decide and Ship are two views of the same page: the switch happens in place
// with history.pushState (Next keeps useSearchParams in step), so the list changes with no round trip.

function useRestockCurrent(page: StepPage): StepKey | null {
  const sp = useSearchParams();
  if (page !== 'restock') return null;
  const tab = sp.get('tab');
  if (tab === 'inputs' || tab === 'hits') return 'decide';
  return sp.get('show') === 'ready' ? 'ship' : 'decide';
}

export function StepStrip({page, jobs, className}: {page: StepPage; jobs: StockJobs; className?: string}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [, startNav] = useTransition();
  const restockCurrent = useRestockCurrent(page);
  // The step just clicked, lit before its page arrives; cleared once the address changes.
  const [optimistic, setOptimistic] = useState<StepKey | null>(null);
  const spStr = sp.toString();
  useEffect(() => setOptimistic(null), [pathname, spStr]);

  const current = optimistic ?? restockCurrent;

  const open = (e: React.MouseEvent<HTMLAnchorElement>, key: StepKey, href: string) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab etc.: let the browser do it
    e.preventDefault();
    setOptimistic(key);
    const url = new URL(href, window.location.origin);
    if (url.pathname === pathname) {
      // Same page (Restock's Decide ↔ Ship): keep the store and other filters, swap the view.
      const here = new URLSearchParams(window.location.search);
      const onTab = here.has('tab');
      const q = new URLSearchParams(here);
      q.delete('tab');
      q.delete('page');
      const show = url.searchParams.get('show');
      if (show && show !== 'to_decide') q.set('show', show);
      else q.delete('show');
      const to = `${pathname}${q.size ? `?${q}` : ''}`;
      // Restock's Data check and Accuracy tabs are drawn on the server: leaving one needs a real navigation, or only the
      // address changes (Dec 10 QA stories).
      if (onTab) {
        startNav(() => router.push(to));
        return;
      }
      window.history.pushState(null, '', to);
      return;
    }
    startStepNav(url.pathname); // the shell shows that page's skeleton now
    startNav(() => router.push(href));
  };

  return (
    <nav aria-label="Stock steps" className={['gl-steps', className].filter(Boolean).join(' ')}>
      {STEPS.map((s, i) => {
        const v = s.value(jobs);
        const view = stepView(s, page, current);
        const style = {'--step-c': s.colour, '--step-t': s.tint} as React.CSSProperties;
        const rest = (
          <>
            {s.label} <b>{v.toLocaleString('en-US')}</b>
          </>
        );
        return (
          <span key={s.key} className="contents">
            {i > 0 && (
              <span aria-hidden className="gl-step-chev">
                ›
              </span>
            )}
            {view.link ? (
              <Link
                href={s.href}
                onClick={(e) => open(e, s.key, s.href)}
                className="gl-step"
                data-on={view.on || undefined}
                style={style}
                aria-label={`${s.n} ${s.label}, ${s.hint(v)}`}
              >
                <span className="gl-step-k" aria-hidden>
                  {s.n}
                </span>
                <span className="gl-step-sw" aria-hidden>
                  <span className="gl-step-rest">{rest}</span>
                  <span className="gl-step-go">
                    {view.go} <ArrowRight strokeWidth={2.2} />
                  </span>
                </span>
              </Link>
            ) : (
              <span className="gl-step" data-on={view.on || undefined} style={style} aria-current={view.on ? 'page' : undefined} title={s.hint(v)}>
                <span className="gl-step-k" aria-hidden>
                  {s.n}
                </span>
                <span className="gl-step-sw">
                  <span className="gl-step-rest">{rest}</span>
                </span>
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

/**
 * The next step after a count is committed (Dec 9 first-glance plan, D8): "② Next: Decide for 854 →",
 * filled in Decide green, opening that store on Restock (or Restock for every store).
 */
export function NextDecide({store}: {store: string | null}) {
  // By key: STEPS[1] became Check when it got its own step (Dec 10), which painted this plum with a 2.
  const s = STEPS.find((x) => x.key === 'decide') ?? STEPS[2];
  const href = store ? `/stock/restock?store=${encodeURIComponent(store)}` : '/stock/restock';
  const label = store ? `Next: Decide for ${store}` : 'Next: Decide on Restock';
  return (
    <span className="gl-steps">
      <Link
        href={href}
        className="gl-step"
        data-filled
        style={{'--step-c': s.colour, '--step-t': s.tint} as React.CSSProperties}
        aria-label={`${label}. Opens Restock${store ? ` for store ${store}` : ''}, where its new count turns into suggestions to approve.`}
      >
        <span className="gl-step-k" aria-hidden>
          {s.n}
        </span>
        <span className="inline-flex items-center gap-1 font-semibold" aria-hidden>
          {label} <ArrowRight className="size-[13px] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5" strokeWidth={2.2} />
        </span>
      </Link>
    </span>
  );
}
