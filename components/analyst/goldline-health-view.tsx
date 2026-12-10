'use client';

import {useMemo, useState} from 'react';
import Link from 'next/link';
import {HeartPulse, Upload} from 'lucide-react';
import {PageHeader} from '@/components/analyst/page-header';
import type {FormTimeliness, StoreHealth} from '@/src/goldline-movement';
import {SegmentedControl} from '@/components/analyst/segmented-control';
import {Card, CardContent} from '@/components/ui/card';
import {buttonVariants} from '@/components/ui/button';
import {cn} from '@/lib/utils';
import {compactPeso, fmtRange, ToneChip} from '@/components/analyst/goldline-ops-shared';
import {GL_PAGE, titleName} from '@/src/goldline-ui';
import {InfoTip} from '@/components/analyst/info-tip';
import {Exception, TableScroll, TodoChip} from '@/components/analyst/table-parts';

// Goldline store & stock health (plan §04 "Business Health", redefined for data Goldline
// actually has — no orders/CAC, so no QRR). One score per store for the current form
// period, from in-stock rate, days of cover, dead stock and whether the form came in on
// time; the company score is the average of stores that have a count.

export type HealthRow = {storeCode: string; storeName: string | null; health: StoreHealth};

const scoreTone = (s: number | null) => (s == null ? null : s >= 80 ? 'var(--status-good)' : s >= 60 ? 'var(--status-warn)' : 'var(--status-crit)');
const FORM: Record<FormTimeliness, {label: string; tone: string | null}> = {
  on_time: {label: 'On time', tone: 'var(--status-good)'},
  late: {label: 'Late', tone: 'var(--status-warn)'},
  missing: {label: 'Missing', tone: 'var(--status-crit)'},
};
const SCORE_HELP =
  "Score out of 100: in-stock rate 40, days of cover 25 (full marks at a cycle or more), stock that's moving 15, form committed within 3 days of the period end 20 (late counts half). Cover and dead stock need two counts; until then they score neutral. A store with no count has no score.";
const pct = (f: number | null) => (f == null ? '—' : `${Math.round(f * 100)}%`);
const days = (d: number | null) => (d == null ? '—' : Number.isFinite(d) ? `${Math.round(d)}d` : 'no sales');

export function GoldlineHealthView({rows, period, canEdit}: {rows: HealthRow[]; period: {start: string; end: string} | null; canEdit: boolean}) {
  const [sort, setSort] = useState<'worst' | 'store'>('worst');
  const scored = rows.filter((r) => r.health.score != null);
  const score = scored.length ? Math.round(scored.reduce((a, r) => a + (r.health.score as number), 0) / scored.length) : null;
  const deadValue = rows.reduce((a, r) => a + r.health.deadStockValue, 0);
  const stockValue = rows.reduce((a, r) => a + r.health.stockValue, 0);
  const inStock = scored.length ? scored.reduce((a, r) => a + (r.health.inStockRate ?? 0), 0) / scored.length : null;
  const covers = scored.map((r) => r.health.medianCoverDays).filter((d): d is number => d != null && Number.isFinite(d)).sort((a, b) => a - b);
  const cover = covers.length ? covers[Math.floor(covers.length / 2)] : null;

  const ordered = useMemo(
    () =>
      [...rows].sort((a, b) =>
        sort === 'store'
          ? a.storeCode.localeCompare(b.storeCode, undefined, {numeric: true})
          : (a.health.score ?? -1) - (b.health.score ?? -1) || a.storeCode.localeCompare(b.storeCode, undefined, {numeric: true}),
      ),
    [rows, sort],
  );

  // The fact that needs someone leads (Dec 3 UI/UX laws audit, 08 · Von Restorff): the stores with no form
  // this period, named, with the job. The score is an ordinary card that says how many stores it covers.
  const missing = ordered.filter((r) => r.health.form === 'missing');
  const storeLabel = (r: HealthRow) => (r.storeName ? titleName(r.storeName) : `Store ${r.storeCode}`);
  const shownMissing = missing.slice(0, 4).map(storeLabel);
  const moreMissing = missing.length - shownMissing.length;

  return (
    <div className={GL_PAGE}>
      {/* Page anatomy (Dec 10, coop-design): header with Upload forms as the one button when stores are missing,
          one row of pills (the missing-forms card and four score cards before), then the stores. */}
      <PageHeader
        icon={HeartPulse}
        title={
          <span className="inline-flex items-center gap-2">
            Store health
            <InfoTip text={SCORE_HELP} />
          </span>
        }
        subtitle={period ? `Form period ${fmtRange(period.start, period.end)}` : 'No counts yet'}
        actions={
          period && canEdit && missing.length > 0 ? (
            <Link href="/uploads" className={buttonVariants()}>
              <Upload className="size-4" /> Upload forms
            </Link>
          ) : undefined
        }
        stats={
          period
            ? [
                ...(missing.length > 0
                  ? [{key: 'missing', value: `${missing.length} of ${rows.length}`, label: `${rows.length === 1 ? 'store' : 'stores'} sent no form`, tone: 'var(--status-crit)', hint: <>{shownMissing.join(', ')}{moreMissing > 0 ? ` and ${moreMissing} more` : ''}. Chase their BAs, then upload the forms.</>}]
                  : []),
                {key: 'score', value: score == null ? '—' : String(score), label: 'health score', hint: scored.length ? `From the ${scored.length} ${scored.length === 1 ? 'store' : 'stores'} with a count this period.` : 'No store has a count this period.'},
                {key: 'instock', value: pct(inStock), label: 'in stock', hint: 'Of the counted items.'},
                {key: 'cover', value: days(cover), label: 'typical cover', hint: cover == null ? 'Needs two counts.' : 'Median days of stock left.'},
                {key: 'dead', value: compactPeso(deadValue), label: 'dead stock', hint: stockValue ? `${pct(deadValue / stockValue)} of stock value, with no movement.` : 'No movement data yet.'},
              ]
            : undefined
        }
      />

      {!period ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <h2 className="font-heading text-base font-semibold">No counts yet</h2>
            <p className="max-w-md text-sm text-muted-foreground">
              Health is scored from each store&apos;s committed inventory count. Commit a store&apos;s form to see its score here.
            </p>
            {canEdit && (
              <Link href="/uploads" className={cn(buttonVariants({size: 'sm'}), 'mt-1')}>
                <Upload className="size-4" /> Upload a scan
              </Link>
            )}
          </CardContent>
        </Card>
      ) : (
        <>

          <Card className="py-0">
            <CardContent className="flex flex-col gap-3 px-0 pt-4 pb-3">
              <div className="flex items-center justify-between gap-2 px-4">
                <span className="text-sm font-medium">Stores ({rows.length})</span>
                <SegmentedControl<'worst' | 'store'> pill
                  ariaLabel="Sort stores"
                  value={sort}
                  onChange={setSort}
                  options={[
                    {value: 'worst', label: 'Needs attention first'},
                    {value: 'store', label: 'By store'},
                  ]}
                />
              </div>
              {/* Phones: one card per store (the table is too wide to read). */}
              <ul role="list" className="flex flex-col divide-y divide-border border-t border-border md:hidden">
                {ordered.map(({storeCode, storeName, health: h}) => (
                  <li key={storeCode} className="relative flex flex-col gap-2 px-4 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/stock?store=${encodeURIComponent(storeCode)}`}
                        className="font-medium outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                      >
                        {storeName ? `${storeCode} · ${storeName}` : `Store ${storeCode}`}
                      </Link>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {h.score == null ? <span className="text-xs text-muted-foreground">no count</span> : <ToneChip tone={scoreTone(h.score)}>{h.score}</ToneChip>}
                        <ToneChip tone={FORM[h.form].tone}>{FORM[h.form].label}</ToneChip>
                      </span>
                    </div>
                    <dl className="grid grid-cols-4 gap-x-3 text-xs">
                      {[
                        ['In stock', pct(h.inStockRate)],
                        ['Cover', days(h.medianCoverDays)],
                        ['Dead stock', h.deadStockValue ? compactPeso(h.deadStockValue) : '—'],
                        ['Low · out', h.score == null ? '—' : `${h.low - h.out} · ${h.out}`],
                      ].map(([k, v]) => (
                        <div key={k} className="flex flex-col">
                          <dt className="text-[10.5px] text-muted-foreground">{k}</dt>
                          <dd className="tabular-nums">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                ))}
              </ul>
              <TableScroll label="Stores, needs attention first" className="max-md:hidden">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-y border-border bg-muted/40 text-left text-xs font-medium text-muted-foreground">
                      <th scope="col" className="py-2 pr-3 pl-4 font-medium">Store</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Score</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">In stock</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Cover</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Dead stock</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Low · Out</th>
                      <th scope="col" className="py-2 pr-4 font-medium">To do</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ordered.map(({storeCode, storeName, health: h}) => {
                      // No count: say it once under the name and leave the cells blank (they can't hold a
                      // value this period). Missing is a job; Late is a status under the name. Dec 3 audit.
                      const none = h.score == null;
                      return (
                        <tr key={storeCode} className="border-b border-border/60 last:border-b-0 hover:bg-muted/30">
                          <th scope="row" className="py-2 pr-3 pl-4 text-left font-normal">
                            <Link href={`/stock?store=${encodeURIComponent(storeCode)}`} className="font-medium underline-offset-4 hover:underline">
                              {storeName ? titleName(storeName) : `Store ${storeCode}`}
                            </Link>
                            {storeName && <span className="ml-2 font-mono text-[11px] text-muted-foreground">{storeCode}</span>}
                            {none ? <Exception>No count this period</Exception> : h.form === 'late' ? <Exception tone="var(--status-warn)">Form came in late</Exception> : null}
                          </th>
                          <td className="py-2 pr-3 text-right">{none ? null : <ToneChip tone={scoreTone(h.score!)}>{h.score}</ToneChip>}</td>
                          <td className="py-2 pr-3 text-right text-sm tabular-nums">{none ? null : pct(h.inStockRate)}</td>
                          <td className="py-2 pr-3 text-right text-sm tabular-nums">{none ? null : days(h.medianCoverDays)}</td>
                          <td className="py-2 pr-3 text-right text-sm tabular-nums">{none ? null : h.deadStockValue ? compactPeso(h.deadStockValue) : '—'}</td>
                          <td className="py-2 pr-3 text-right text-sm tabular-nums">{none ? null : `${h.low - h.out} · ${h.out}`}</td>
                          <td className="py-2 pr-4">
                            {h.form === 'missing' && canEdit && (
                              <TodoChip
                                label="Upload form"
                                tone="var(--status-crit)"
                                href="/uploads"
                                hint="No form is committed for this period. Chase the BA for it, then upload it here."
                                srSuffix={storeName ?? `Store ${storeCode}`}
                              />
                            )}
                            {h.form === 'missing' && !canEdit && <span className="text-xs font-medium text-[var(--status-crit)]">Form missing</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TableScroll>
            </CardContent>
          </Card>

        </>
      )}
    </div>
  );
}
