"use client";

// Goldline Restock · one product. Its last 12 months of POS Sales Data with last year's
// window and safety month marked, then the run's months forecast from those same months,
// stock running down with and without the send, and the working behind the number. One
// store, or every store in view added up (with a row per store). The saved run's line and
// the owner's decision win; with no run yet the numbers are a preview.

import Link from "next/link";
import { DateField } from "@/components/analyst/date-field";
import { usePathname, useRouter } from "next/navigation";
import { ReturnLink } from "@/components/analyst/back-nav";
import {
  ArrowLeft,
  CalendarClock,
  ChevronRight,
  Info,
  PackageSearch,
  RotateCcw,
  Warehouse,
} from "lucide-react";
import { useState } from "react";
import { PageHeader, type HeaderStat } from "@/components/analyst/page-header";
import { InfoTip } from "@/components/analyst/info-tip";
import { RowMenu } from "@/components/analyst/table-parts";
import { SearchableSelect } from "@/components/analyst/searchable-select";
import { PagerBar, usePageSize } from "@/components/analyst/pager-bar";
import type { RestockItemData } from "@/src/goldline-restock-item-data";
import type { Decision } from "@/src/goldline-restock";
import {
  restockItemHref,
  type ItemStoreLine,
} from "@/src/goldline-restock-item";
import { Card, CardContent } from "@/components/ui/card";
import { fmtDay, ToneChip } from "@/components/analyst/goldline-ops-shared";
import {
  HOLD_LABEL,
  monthLabel,
  num,
  span,
} from "@/components/analyst/goldline-restock-inputs";
import { RestockYearChart } from "@/components/analyst/restock-year-chart";
import { cn } from "@/lib/utils";
import { GL_PAGE } from "@/src/goldline-ui";

export type RestockItemViewData = RestockItemData & {
  runDate: string;
  today: string;
  preview: boolean;
};

const DECISION: Record<Decision, { label: string; tone: string | null }> = {
  pending: { label: "To decide", tone: "var(--status-warn)" },
  approved: { label: "Approved", tone: "var(--status-good)" },
  edited: { label: "Edited", tone: "var(--status-warn)" },
  rejected: { label: "Rejected", tone: "var(--status-crit)" },
};
const list = (xs: string[]) =>
  xs.length <= 1
    ? xs.join("")
    : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
const storeLabel = (code: string, name: string | null) =>
  name ? `${code} · ${name}` : `Store ${code}`;
const ALL = "__all";
/** The line's state in words, for the To send pill's hover. */
function lineStatusText(l: RestockItemData["lines"][number]): string {
  if (l.state === "held")
    return `No number yet: ${l.holds.map((h) => HOLD_LABEL[h].label.toLowerCase()).join(", ")}.`;
  if (l.state === "covered") return "The store has enough for the window.";
  return l.decision
    ? `${DECISION[l.decision].label}${l.decision === "edited" ? ` to ${num(l.finalQty ?? 0)}` : ""}.`
    : "Preview: no saved run yet.";
}

export function GoldlineRestockItem({ data }: { data: RestockItemViewData }) {
  const router = useRouter();
  const pathname = usePathname();
  const { item, window: w, store, totals } = data;
  const one = store ? data.lines[0] : null;
  const asOf = data.preview ? data.runDate : null;
  const backHref = (() => {
    const q = new URLSearchParams();
    if (store) q.set("store", store);
    if (asOf) q.set("asOf", asOf);
    return q.size ? `/stock/restock?${q}` : "/stock/restock";
  })();
  const go = (next: { store?: string | null; asOf?: string | null }) => {
    const q = new URLSearchParams();
    const s = next.store === undefined ? store : next.store;
    const a = next.asOf === undefined ? asOf : next.asOf;
    if (s) q.set("store", s);
    if (a && a !== data.today) q.set("asOf", a);
    // Store / date are filters on this page, not steps: replace, so Back returns to Restock.
    router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false });
  };

  const have = one
    ? one.state === "held"
      ? null
      : Math.max(0, one.onHand ?? 0) + one.onTheWay
    : totals.ready
      ? totals.onHand + totals.onTheWay
      : null;
  const send = one ? one.send : totals.ready ? totals.send : null;
  const anySales = data.year.some((m) => (m.units ?? 0) > 0);
  const [showDate, setShowDate] = useState(data.preview);
  const runText = `A run on ${fmtDay(w.runDate)} covers ${span(w.months)}, from last year's ${span(w.lastYear)}${w.safety.length ? `, plus ${list(w.safety.map((m) => monthLabel(m, { month: "short" })))} as a buffer` : ", with no buffer"}. ${data.runSaved ? "Numbers come from the saved run." : "No run for this half month yet, so these numbers are a preview."}`;
  const status = one ? lineStatusText(one) : null;
  const stats: HeaderStat[] = [
    {
      key: "ly",
      value: one ? (one.need == null ? "·" : num(one.need)) : num(totals.need),
      label: "sold last year",
      hint: one
        ? `${span(w.lastYear)}: ${one.lyUnits.map((u) => (u == null ? "?" : num(u))).join(" · ")}`
        : `${span(w.lastYear)}, ${totals.stores} ${totals.stores === 1 ? "store" : "stores"}`,
    },
    {
      key: "buffer",
      value: one
        ? one.safety == null
          ? "·"
          : num(one.safety)
        : num(totals.safety),
      label: "buffer",
      hint: w.safety.length
        ? `One more month on top: ${list(w.safety.map((m) => monthLabel(m)))}`
        : "No buffer month",
    },
    {
      key: "onhand",
      value: one
        ? one.onHand == null
          ? "Blank"
          : num(one.onHand)
        : num(totals.onHand),
      label: `on hand${(one ? one.onTheWay : totals.onTheWay) ? ` + ${num(one ? one.onTheWay : totals.onTheWay)} on the way` : ""}`,
      hint: one
        ? one.onHandPeriodEnd
          ? `From the store's form counted ${fmtDay(one.onHandPeriodEnd)}`
          : "No counted form yet"
        : `${totals.ready} ${totals.ready === 1 ? "store" : "stores"} with a number`,
    },
    {
      key: "send",
      value: send == null ? "·" : num(send),
      label: "to send",
      tone: send ? "var(--status-good)" : undefined,
      hint: one
        ? (status ?? "")
        : `${totals.held} ${totals.held === 1 ? "store waits" : "stores wait"} for a data check`,
    },
    ...(one?.warehouseShort
      ? [
          {
            key: "short",
            value: "",
            label: "Warehouse short",
            tone: "var(--status-warn)",
            hint: `Coop wanted more, but the warehouse can't cover every store, so this store's share is ${num(one.suggested ?? 0)}.`,
          },
        ]
      : []),
  ];

  return (
    <div className={cn(GL_PAGE, "min-w-0 *:min-w-0")}>
      {/* Dec 10 (owner: "fix the UI/UX here"): page anatomy like the stock pages. The run explainer moved into the
          title's ⓘ, the four big tiles became one row of figure pills, the run date sits under ⋯ as on Restock,
          and the store picker is searchable. */}
      <ReturnLink
        listKey="restock"
        fallback={backHref}
        className="-mb-2 inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden /> Restock
      </ReturnLink>
      <PageHeader
        icon={PackageSearch}
        title={
          <span className="inline-flex items-center gap-2">
            {item.name}
            <InfoTip text={runText} />
          </span>
        }
        subtitle={`${item.itemCode}${one?.onHandPeriodEnd ? ` · counted ${fmtDay(one.onHandPeriodEnd)}` : ""}${data.preview ? ` · preview for ${fmtDay(data.runDate)}` : ""}`}
        actions={
          <>
            {data.stores.length > 0 && (
              <SearchableSelect
                ariaLabel="Store"
                value={store ?? ALL}
                onChange={(v) => go({ store: v === ALL ? null : v })}
                searchPlaceholder="Store or code"
                className="w-72"
                options={[
                  { value: ALL, label: `All stores (${data.stores.length})` },
                  ...data.stores.map((x) => ({
                    value: x.code,
                    label: storeLabel(x.code, x.name),
                  })),
                ]}
              />
            )}
            <RowMenu
              name="Product"
              items={[
                {
                  label: "Inventory view",
                  icon: Warehouse,
                  href: `/stock/${encodeURIComponent(item.itemCode)}${store ? `?store=${encodeURIComponent(store)}` : ""}`,
                },
                {
                  label: showDate
                    ? "Hide the preview date"
                    : "Preview another date",
                  icon: CalendarClock,
                  onClick: () => setShowDate((v) => !v),
                },
                ...(data.preview
                  ? [
                      {
                        label: "Back to today",
                        icon: RotateCcw,
                        onClick: () => go({ asOf: null }),
                      },
                    ]
                  : []),
              ]}
            />
          </>
        }
        stats={data.stores.length ? stats : undefined}
      />
      {showDate && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <CalendarClock className="size-3.5" aria-hidden />
          <span id="restock-item-run-date">Preview the suggestions for</span>
          <DateField
            labelId="restock-item-run-date"
            value={data.runDate}
            onChange={(d) => go({ asOf: d })}
          />
        </div>
      )}

      {data.stores.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 px-6 py-12 text-center">
            <Info className="size-6 text-muted-foreground" aria-hidden />
            <h2 className="font-heading text-base font-semibold">
              Nothing to restock yet
            </h2>
            <p className="max-w-md text-sm text-muted-foreground text-pretty">
              {item.skuLinked
                ? `No store you can see sold this product in ${span(w.lastYear)} or has it on its latest form.`
                : "This product isn't linked to a Watsons SKU, so its POS Sales Data can't be read. Link it on SKU linking."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardContent className="flex flex-col gap-3">
              <h2 className="inline-flex items-center gap-2 font-heading text-base font-semibold">
                A year of sales, then this run{store ? "" : " · all stores"}
                {anySales && (
                  <InfoTip
                    text={`Bars are pieces sold from the POS Sales Data. Last year's window is solid; the run's months (dashed) sell what the same months sold last year. The blue line is stock with the send landing at the start of the run; the dotted line is without it.${store ? "" : ` Bars add up every store; the stock line follows the ${totals.ready} ${totals.ready === 1 ? "store" : "stores"} with a number.`}`}
                  />
                )}
              </h2>
              {anySales ? (
                <>
                  <div className="-mx-1 overflow-x-auto px-1">
                    <div className="min-w-[40rem]">
                      <RestockYearChart
                        year={data.year}
                        projection={data.projection}
                        have={have}
                        send={send}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <p className="rounded-lg border border-dashed px-4 py-4 text-sm text-muted-foreground">
                  {item.skuLinked
                    ? "No sales in the last 12 months."
                    : "Not linked to a Watsons SKU, so there's no POS Sales Data to show. Link it on SKU linking."}
                </p>
              )}
              {one && <Working line={one} lastYear={w.lastYear} />}
            </CardContent>
          </Card>

          <div
            className={cn(
              "grid items-start gap-6",
              !store && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]",
            )}
          >
            <MonthsCard data={data} />
            {!store && (
              <StoresCard
                lines={data.lines}
                itemCode={item.itemCode}
                asOf={asOf}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function LineStatus({ line: l }: { line: RestockItemData["lines"][number] }) {
  if (l.state === "held")
    return (
      <span className="flex flex-wrap gap-1">
        {l.holds.map((h) => (
          <span key={h} title={HOLD_LABEL[h].hint}>
            <ToneChip tone={HOLD_LABEL[h].tone}>{HOLD_LABEL[h].label}</ToneChip>
          </span>
        ))}
      </span>
    );
  if (l.state === "covered")
    return l.warehouseShort ? (
      <ToneChip tone="var(--status-warn)">Warehouse has none to spare</ToneChip>
    ) : (
      <>Good for the window</>
    );
  return (
    <span className="flex flex-wrap items-center gap-1">
      {l.decision ? (
        <ToneChip tone={DECISION[l.decision].tone}>
          {DECISION[l.decision].label}
        </ToneChip>
      ) : (
        <ToneChip tone={null}>Preview</ToneChip>
      )}
      {l.warehouseShort && (
        <ToneChip tone="var(--status-warn)">Warehouse short</ToneChip>
      )}
    </span>
  );
}

function Working({
  line: l,
  lastYear,
}: {
  line: ItemStoreLine;
  lastYear: string[];
}) {
  const box =
    "rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground tabular-nums";
  if (l.state === "held")
    return (
      <p className={box}>
        Coop gives no number until this is cleared:{" "}
        {l.holds.map((h) => HOLD_LABEL[h].hint.toLowerCase()).join("; ")}.
      </p>
    );
  const need = l.need ?? 0;
  const safety = l.safety ?? 0;
  const raw = Math.max(
    0,
    need - Math.max(0, l.onHand ?? 0) - l.onTheWay + safety,
  );
  return (
    <p className={box}>
      Why {num(raw)}:{" "}
      {lastYear
        .map(
          (m, i) =>
            `${monthLabel(m, { month: "short" })} ${num(l.lyUnits[i] ?? 0)}`,
        )
        .join(" + ")}{" "}
      = {num(need)}, minus {num(l.onHand ?? 0)} on hand
      {l.onTheWay ? ` and ${num(l.onTheWay)} on the way` : ""}, plus{" "}
      {num(safety)} safety ={" "}
      <span className="font-semibold text-foreground">{num(raw)}</span>
      {raw === 0 && ", so the store is good for the window"}.
      {l.warehouseShort &&
        ` The warehouse can't cover every store, so this store's share is ${num(l.suggested ?? 0)}.`}
      {(l.decision === "edited" || l.decision === "rejected") &&
        ` The owner ${l.decision === "edited" ? `changed it to ${num(l.finalQty ?? 0)}` : "rejected it"}${l.remark ? `: "${l.remark}"` : ""}.`}
    </p>
  );
}

const TH = "py-2 pr-3 font-medium";
/** PagerBar paging for a card's rows (Dec 10: same pager as every other list). */
function usePaged<T>(rows: T[], key: string) {
  const [size, setSize] = usePageSize(key);
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(rows.length / size));
  const safe = Math.min(page, pageCount);
  return {
    pageRows: rows.slice((safe - 1) * size, safe * size),
    bar: (noun: string) =>
      rows.length > 0 && (
        <PagerBar
          page={safe}
          pageCount={pageCount}
          total={rows.length}
          size={size}
          onPage={setPage}
          onSize={(n) => {
            setSize(n);
            setPage(1);
          }}
          noun={noun}
          inset
        />
      ),
  };
}
const TD = "py-2 pr-3";

function MonthsCard({ data }: { data: RestockItemViewData }) {
  const rows = [
    ...data.year.map((m) => ({
      key: m.month,
      label: monthLabel(m.month),
      units: m.units,
      use: m.safety
        ? "Window and safety"
        : m.inWindow
          ? "Last year's window"
          : null,
      forecast: false,
    })),
    ...data.projection.map((m) => ({
      key: m.month,
      label: monthLabel(m.month),
      units: m.units,
      use: `Forecast, from ${monthLabel(m.lastYear)}`,
      forecast: true,
    })),
  ];
  const { pageRows, bar } = usePaged(rows, "restock-item-months");
  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-1 px-0 pt-4 pb-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4">
          <h2 className="font-heading text-base font-semibold">
            Month by month
          </h2>
          <span className="text-xs text-muted-foreground">POS Sales Data</span>
        </div>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-y border-border bg-muted/40 text-left text-[11px] tracking-wide whitespace-nowrap text-muted-foreground uppercase">
                <th className={cn(TH, "pl-4")}>Month</th>
                <th className={cn(TH, "text-right")}>Pieces</th>
                <th className={cn(TH, "pr-4")}>Used for</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((r) => (
                <tr
                  key={r.key}
                  className={cn(
                    "border-b border-border/60 last:border-b-0",
                    r.forecast && "bg-muted/30",
                  )}
                >
                  <td className={cn(TD, "pl-4 whitespace-nowrap")}>
                    {r.label}
                  </td>
                  <td
                    className={cn(TD, "text-right font-semibold tabular-nums")}
                  >
                    {r.units == null ? (
                      <span className="font-normal text-[var(--status-warn)]">
                        Not loaded
                      </span>
                    ) : (
                      `${r.forecast ? "~" : ""}${num(r.units)}`
                    )}
                  </td>
                  <td
                    className={cn(
                      TD,
                      "pr-4 text-xs",
                      r.use ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {r.use ?? "Not used"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {bar(rows.length === 1 ? "month" : "months")}
      </CardContent>
    </Card>
  );
}

function StoresCard({
  lines,
  itemCode,
  asOf,
}: {
  lines: RestockItemData["lines"];
  itemCode: string;
  asOf: string | null;
}) {
  const rank = (l: RestockItemData["lines"][number]) =>
    l.state === "send" ? 0 : l.state === "covered" ? 1 : 2;
  const sorted = [...lines].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (b.send ?? 0) - (a.send ?? 0) ||
      a.storeCode.localeCompare(b.storeCode, undefined, { numeric: true }),
  );
  const { pageRows, bar } = usePaged(sorted, "restock-item-stores");
  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-1 px-0 pt-4 pb-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4">
          <h2 className="font-heading text-base font-semibold">By store</h2>
          <span className="text-xs text-muted-foreground">
            most to send first · open a store for its year
          </span>
        </div>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-y border-border bg-muted/40 text-left text-[11px] tracking-wide whitespace-nowrap text-muted-foreground uppercase">
                <th className={cn(TH, "pl-4")}>Store</th>
                <th className={cn(TH, "text-right")}>Last year</th>
                <th className={cn(TH, "text-right")}>Buffer</th>
                <th className={cn(TH, "text-right")}>On hand</th>
                <th className={cn(TH, "text-right")}>Send</th>
                <th className={TH}>Status</th>
                <th className="w-8 py-2 pr-3" aria-hidden />
              </tr>
            </thead>
            <tbody>
              {pageRows.map((l) => (
                <tr
                  key={l.storeCode}
                  className="group relative border-b border-border/60 transition-colors duration-150 last:border-b-0 hover:bg-muted/40 has-[a:focus-visible]:bg-muted/40"
                >
                  <td className={cn(TD, "pl-4")}>
                    <Link
                      href={restockItemHref(itemCode, l.storeCode, asOf)}
                      className="font-medium whitespace-nowrap outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                    >
                      {storeLabel(l.storeCode, l.name)}
                    </Link>
                  </td>
                  <td className={cn(TD, "text-right tabular-nums")}>
                    {l.need == null ? "·" : num(l.need)}
                  </td>
                  <td className={cn(TD, "text-right tabular-nums")}>
                    {l.safety == null ? "·" : num(l.safety)}
                  </td>
                  <td
                    className={cn(
                      TD,
                      "text-right whitespace-nowrap tabular-nums",
                    )}
                  >
                    {l.onHand == null ? (
                      <span className="text-muted-foreground">·</span>
                    ) : (
                      num(l.onHand)
                    )}
                    {l.onTheWay > 0 && (
                      <span className="text-muted-foreground">
                        {" "}
                        + {num(l.onTheWay)}
                      </span>
                    )}
                  </td>
                  <td
                    className={cn(TD, "text-right font-semibold tabular-nums")}
                  >
                    {l.send == null ? (
                      <span className="font-normal text-muted-foreground">
                        ·
                      </span>
                    ) : (
                      num(l.send)
                    )}
                  </td>
                  <td className={TD}>
                    <LineStatus line={l} />
                  </td>
                  <td className="py-2 pr-3 text-muted-foreground">
                    <ChevronRight className="size-4" aria-hidden />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {bar(sorted.length === 1 ? "store" : "stores")}
      </CardContent>
    </Card>
  );
}
