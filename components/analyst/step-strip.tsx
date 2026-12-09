import Link from 'next/link';
import {ArrowRight} from 'lucide-react';
import {STEPS, stepView, type StepPage, type StockJobs} from '@/src/goldline-steps';

// The Count › Decide › Ship › Receive strip on every stock page (Dec 9 first-glance plan, D4).
// The page's own step is lit; every other step is a link that, on hover or focus, fills with its
// job colour and says where it goes ("Go to Restock →"). Numbers come from stockJobs(), the same
// counts as the drawer and Overview's Needs you. `note` adds a short muted phrase after the lit
// step's number (Inventory: "scans not in yet").

export function StepStrip({page, jobs, note, className}: {page: StepPage; jobs: StockJobs; note?: string; className?: string}) {
  return (
    <nav aria-label="Stock steps" className={['gl-steps', className].filter(Boolean).join(' ')}>
      {STEPS.map((s, i) => {
        const v = s.value(jobs);
        const view = stepView(s, page);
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
