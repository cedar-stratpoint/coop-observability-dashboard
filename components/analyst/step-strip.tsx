import Link from 'next/link';
import {ArrowRight} from 'lucide-react';
import {STEPS, stepView, type StepKey, type StepPage, type StockJobs} from '@/src/goldline-steps';

// The Count › Decide › Ship › Receive strip on every stock page (Dec 9 first-glance plan, D4).
// The page's own step is lit; every other step is a link that, on hover or focus, fills with its
// job colour and says where it goes ("Go to Restock →"). Numbers come from stockJobs(), the same
// counts as the drawer and Overview's Needs you. `note` adds a short muted phrase after the lit
// step's number (Inventory: "scans not in yet").

export function StepStrip({page, jobs, note, className, current}: {page: StepPage; jobs: StockJobs; note?: string; className?: string; current?: StepKey | null}) {
  return (
    <nav aria-label="Stock steps" className={['gl-steps', className].filter(Boolean).join(' ')}>
      {STEPS.map((s, i) => {
        const v = s.value(jobs);
        const view = stepView(s, page, current);
        const style = {'--step-c': s.colour, '--step-t': s.tint} as React.CSSProperties;
        const rest = (
          <>
            {s.label} <b>{v.toLocaleString('en-US')}</b>
            {view.on && note ? <span className="text-muted-foreground"> {note}</span> : null}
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
              <Link href={s.href} className="gl-step" data-on={view.on || undefined} style={style} aria-label={`${s.n} ${s.label}, ${s.hint(v)}`} prefetch={false}>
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
              <span className="gl-step" data-on={view.on || undefined} style={style} aria-current={view.on ? 'page' : undefined}>
                <span className="gl-step-k" aria-hidden>
                  {s.n}
                </span>
                <span>{rest}</span>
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
 * filled in Decide green, opening that store on Restock (or Restock for every store). Same shape and
 * colour as the strip's Decide step, so it reads as the same thing.
 */
export function NextDecide({store}: {store: string | null}) {
  const s = STEPS[1];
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
