'use client';

import {TabPanel, UnderlineTabs} from '@/components/analyst/underline-tabs';
import {PagerBar, usePageSize} from '@/components/analyst/pager-bar';
import {useEffect, useRef, useState, useTransition} from 'react';
import {useSlideOnChange} from '@/components/analyst/leaving';
import {ToastStack, useToasts} from '@/components/analyst/toast-stack';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {ArrowUpRight, Search, Store, UserPlus, UserRound, UsersRound} from 'lucide-react';
import {ModalShell, useModalExit} from '@/components/analyst/modal-shell';
import {SearchableSelect} from '@/components/analyst/searchable-select';
import {DateField} from '@/components/analyst/date-field';
import type {BaDirectory, BaScorecard, BaScoreRow, BaStoreRow} from '@/src/goldline-ba-data';
import {FLAG_CAUSES, type BaTag} from '@/src/goldline-checks';
import {CAUSE, TAG, tint, toneVar} from '@/components/analyst/goldline-flags';
import {NativeSelect} from '@/components/ui/native-select';
import {assignBaAction, renameBaAction, type BaActionResult} from '@/app/bas/actions';
import {Button} from '@/components/ui/button';
import {PageHeader} from '@/components/analyst/page-header';
import {InfoTip} from '@/components/analyst/info-tip';
import {GL_PAGE, GL_SCROLL_ROW_MOBILE, titleName} from '@/src/goldline-ui';
import {cn} from '@/lib/utils';

// BAs: the scorecard (F8) and the BA list (A1). The scorecard is each BA's month across
// every store they covered: points, tag (Clear · At risk · Delinquent), category and an
// auto remark, with each store linking to its tile on Flags.
// The BA list: which BA covers which store from when, learned from the names written
// on uploaded forms (Oct 27: no list is typed in). A form with no name counts against
// the store's BA, and "Liza M." resolves to "Liza Mendoza". Admins can correct a
// store's BA here. Stores whose saved forms have no BA come first. Full names only.
// Oct 28 look: same language as SKU linking (underline tabs, one quiet list with column
// headers, generous padding), a stat strip by the title, a soft banner with one action,
// initials avatars for BAs and monograms for stores.

const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmtMonth = (ym: string) => `${FULL_MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
type Tab = 'scorecard' | 'list';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDay = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}, ${iso.slice(0, 4)}`;
const monthStart = () => `${new Date().toISOString().slice(0, 7)}-01`;
const field =
  'h-9 w-full rounded-md border border-border bg-background px-3 text-sm outline-none transition-colors hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40';
const LIST_COLS = 'md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_9rem_7rem]';

/** Two letters for an avatar: first and last word ("Liza Mendoza" → LM, "Cubao" → CU). */
const initials = (name: string) => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  if (!w.length) return '?';
  return (w.length === 1 ? w[0].slice(0, 2) : w[0][0] + w[w.length - 1][0]).toUpperCase();
};

// canRename: the roster is shared by every store, so only roles that see every store can fix a spelling (renameBaAction).
export function GoldlineBas({company, data, scorecard, canEdit, canRename = canEdit}: {company: string; data: BaDirectory; scorecard: BaScorecard; canEdit: boolean; canRename?: boolean}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState<{kind: 'ok' | 'err'; text: string} | null>(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize('bas-stores');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [adding, setAdding] = useState(false);

  // Dec 10 motion pass, part 3: a saved BA says so in a toast (was a line of grey text above the tabs), and when the
  // store leaves "Needs a BA" or moves in the list, the rows glide instead of jumping.
  const {toasts, push: toast, dismiss} = useToasts();
  const listRef = useRef<HTMLUListElement>(null);
  const armList = useSlideOnChange(listRef, data.stores);
  function act(fn: () => Promise<BaActionResult>, after?: () => void) {
    setNotice(null);
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast({kind: 'ok', text: res.note});
        after?.();
        armList();
        router.refresh();
      } else setNotice({kind: 'err', text: res.error});
    });
  }

  const needsBa = (s: BaStoreRow) => !s.ba && s.formsNoBa > 0;
  const missing = data.stores.filter(needsBa).length;
  const needle = q.trim().toLowerCase();
  const list = data.stores.filter((s) => (!onlyMissing || needsBa(s)) && (!needle || `${s.code} ${s.name} ${s.ba ?? ''}`.toLowerCase().includes(needle)));
  const pageCount = Math.max(1, Math.ceil(list.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const rows = list.slice((safePage - 1) * pageSize, safePage * pageSize);
  // Open on the list while forms are landing with no BA and nothing is scored yet.
  const [tab, setTab] = useState<Tab>(scorecard.scores.length || !missing ? 'scorecard' : 'list');
  // The scorecard opens on the newest month; its tab counts that month's BAs, not every month's rows.
  const latestMonth = scorecard.months[0] ?? '';
  const latestScored = scorecard.scores.filter((r) => r.month === latestMonth).length;
  const showMissing = () => {
    setTab('list');
    setOnlyMissing(true);
    setQ('');
    setPage(1);
  };

  return (
    <div className={GL_PAGE}>
      {/* Page anatomy (Dec 10, owner: "quite a lot before reaching the actual contents"): the header, one row of
          pills, the tabs, then the table. "Stores with no BA" was said three times (a number, two banners); now once,
          as one amber pill that opens them. Add BA is the page's one button. The rules live in the ⓘ. */}
      <PageHeader
        icon={UsersRound}
        title={
          <span className="inline-flex items-center gap-2">
            BAs
            <InfoTip text="Every flag counts against the BA named on the form; a form with no name uses the store's BA. In a month, a BA's flags count as points, and the points set the tag: Clear, At risk or Delinquent. Coop learns each store's BA from the names written on the forms; change it here only to correct it." />
          </span>
        }
        subtitle="Each BA's month, and who covers each store"
        actions={
          // Add BA (Dec 10, owner's usability test: "What I expected… is that it will add a new BA"). The old
          // "Set BAs" only repeated the amber pill below, which still lists the stores with no BA.
          canEdit && (
            <Button onClick={() => setAdding(true)}>
              <UserPlus className="size-4" /> Add BA
            </Button>
          )
        }
        stats={[
          {key: 'stores', value: data.stores.length, label: data.stores.length === 1 ? 'store' : 'stores', hint: 'Stores with a saved form, in your view.'},
          {key: 'bas', value: data.bas.length, label: data.bas.length === 1 ? 'BA' : 'BAs', hint: 'BAs Coop has read from the forms.'},
          ...(missing > 0
            ? [
                {
                  key: 'missing',
                  value: missing,
                  label: `${missing === 1 ? 'store needs' : 'stores need'} a BA`,
                  tone: 'var(--status-warn)',
                  hint: 'Their saved forms have no BA name, so their flags count against nobody until a BA is set. Click to list them.',
                  onClick: showMissing,
                  active: tab === 'list' && onlyMissing,
                },
              ]
            : []),
        ]}
      />

      {notice && !adding && (
        <p role="status" className={cn('-my-2 text-sm', notice.kind === 'ok' ? 'text-muted-foreground' : 'text-destructive')}>
          {notice.text}
        </p>
      )}
      <ToastStack toasts={toasts} dismiss={dismiss} />

      <div className="flex flex-col gap-4">
        <div className={GL_SCROLL_ROW_MOBILE}>
          <UnderlineTabs
            id="bas"
            label="Show"
            active={tab}
            onChange={(k) => setTab(k as Tab)}
            tabs={[
              {key: 'scorecard', label: 'Scorecard', count: latestScored},
              {key: 'list', label: 'BA list', count: data.stores.length},
            ]}
            className="w-full"
          />
        </div>
      </div>

      <TabPanel tab={tab} className="flex flex-col gap-6">
      {tab === 'scorecard' ? (
        <Scorecard data={scorecard} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 max-md:w-full">
              <div className="relative max-md:w-full">
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="search"
                  aria-label="Search stores or BAs"
                  placeholder="Search store or BA…"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                  className={cn(field, 'pl-8 md:w-72')}
                />
              </div>
              {missing > 0 && (
                <div role="group" aria-label="Filter" className="flex rounded-md bg-muted/60 p-0.5 text-xs">
                  {(
                    [
                      [false, 'All'],
                      [true, 'Needs a BA'],
                    ] as Array<[boolean, string]>
                  ).map(([v, label]) => (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={onlyMissing === v}
                      onClick={() => {
                        setOnlyMissing(v);
                        setPage(1);
                      }}
                      className={cn(
                        'h-7 rounded px-3 transition-colors duration-150',
                        onlyMissing === v ? 'bg-background font-medium text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {list.length} {list.length === 1 ? 'store' : 'stores'}
              {missing > 0 && !onlyMissing ? ', the ones needing a BA first' : ''}
            </p>
          </div>

          {rows.length === 0 ? (
            <Empty
              Icon={Store}
              title={data.stores.length ? 'No stores match' : 'No stores yet'}
              text={data.stores.length ? 'Try another name or code.' : 'Stores and their BAs appear here as forms are uploaded.'}
            />
          ) : (
            <div className="overflow-hidden rounded-xl border">
              <div className={cn('hidden gap-8 border-b px-6 py-3 text-xs font-medium text-muted-foreground md:grid', LIST_COLS)}>
                <span>Store</span>
                <span>BA</span>
                <span>Last form</span>
                <span className="sr-only">Action</span>
              </div>
              <ul ref={listRef} className="divide-y">
                {rows.map((s) => (
                  <StoreLine key={s.code} s={s} company={company} canEdit={canEdit} canRename={canRename} pending={pending} act={act} />
                ))}
              </ul>
            </div>
          )}
          <PagerBar
            page={safePage}
            pageCount={pageCount}
            total={list.length}
            size={pageSize}
            onPage={setPage}
            onSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
            noun={list.length === 1 ? 'store' : 'stores'}
            label="Store pages"
          />
        </>
      )}
      </TabPanel>

      {adding && (
        <AddBaDialog
          stores={data.stores}
          bas={data.bas}
          pending={pending}
          error={notice?.kind === 'err' ? notice.text : null}
          onClose={() => {
            setAdding(false);
            setNotice(null);
          }}
          onSave={(v) => act(() => assignBaAction({company, store: v.store, name: v.name, from: v.from}), () => setAdding(false))}
        />
      )}

      <datalist id="ba-directory-names">
        {data.bas.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
    </div>
  );
}


function Empty({Icon, title, text}: {Icon: typeof Store; title: string; text: string}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-14 text-center">
      <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
        <Icon aria-hidden className="size-5" />
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}

function Avatar({name, round = true, muted = false}: {name: string; round?: boolean; muted?: boolean}) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-9 shrink-0 place-items-center text-xs font-semibold tracking-wide',
        round ? 'rounded-full' : 'rounded-lg',
        muted ? 'bg-muted text-muted-foreground' : 'bg-primary/15 text-primary',
      )}
    >
      {initials(name)}
    </span>
  );
}

type Act = (fn: () => Promise<BaActionResult>, after?: () => void) => void;

function StoreLine({s, company, canEdit, canRename, pending, act}: {s: BaStoreRow; company: string; canEdit: boolean; canRename: boolean; pending: boolean; act: Act}) {
  // 'change': give the store another BA from a date. 'spell': fix how this BA's name is spelled everywhere.
  const [mode, setMode] = useState<null | 'change' | 'spell'>(null);
  const editing = mode !== null;
  const [spelling, setSpelling] = useState(s.ba ?? '');
  const [name, setName] = useState(s.ba ?? '');
  const [from, setFrom] = useState(s.since ?? monthStart());
  const noBa = !s.ba && s.formsNoBa > 0;
  const storeName = titleName(s.name);
  return (
    <li data-flip-key={s.code}>
      <div className={cn('grid gap-x-8 gap-y-3 px-6 py-4 transition-colors duration-150 hover:bg-muted/30 md:items-center', LIST_COLS, editing && 'bg-muted/30')}>
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={storeName} round={false} muted />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="truncate text-sm font-medium" title={s.name}>
              {storeName}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">Store {s.code}</p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-3">
          {s.ba ? (
            <>
              <Avatar name={s.ba} />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="truncate text-sm">{s.ba}</p>
                {s.since && <p className="text-xs text-muted-foreground">since {fmtDay(s.since)}</p>}
              </div>
            </>
          ) : (
            <div className="flex min-w-0 flex-col items-start gap-1">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
                style={noBa ? {color: toneVar('warn'), background: tint('warn', 14)} : undefined}
              >
                <span className="size-1.5 rounded-full" style={{background: noBa ? toneVar('warn') : 'var(--muted-foreground)'}} aria-hidden />
                <span className={noBa ? '' : 'text-muted-foreground'}>No BA yet</span>
              </span>
              {s.formsNoBa > 0 && (
                <p className="text-xs text-muted-foreground">
                  {s.formsNoBa} {s.formsNoBa === 1 ? 'form' : 'forms'} with no BA name
                </p>
              )}
            </div>
          )}
        </div>

        <p className="text-sm tabular-nums">
          <span className="text-xs text-muted-foreground md:hidden">Last form </span>
          {s.lastForm ? fmtDay(s.lastForm) : <span className="text-muted-foreground">No form yet</span>}
        </p>

        <div className="md:text-right">
          {canEdit && !editing && (
            <span className="inline-flex flex-wrap gap-2 md:justify-end">
              {s.ba && canRename && (
                <Button size="sm" variant="ghost" onClick={() => { setSpelling(s.ba ?? ''); setMode('spell'); }}>
                  Fix spelling
                </Button>
              )}
              <Button size="sm" variant={noBa ? 'default' : 'outline'} onClick={() => setMode('change')}>
                {s.ba ? 'Change' : 'Set BA'}
              </Button>
            </span>
          )}
        </div>
      </div>

      {mode === 'spell' && s.ba && (
        <div className="flex flex-col gap-4 bg-muted/30 px-6 pt-1 pb-5">
          <label className="flex max-w-[22rem] flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            Correct spelling of {s.ba}
            <input value={spelling} onChange={(e) => setSpelling(e.target.value)} maxLength={80} autoComplete="off" autoFocus className={field} />
          </label>
          <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Changes how this BA&apos;s name is spelled everywhere: the BA list, every saved count and Coop&apos;s checks. It is still the same
            person. To give the store a different BA, use Change.
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={pending || spelling.trim().length < 2 || spelling.replace(/\s+/g, ' ').trim() === s.ba}
              onClick={() => act(() => renameBaAction({company, from: s.ba!, to: spelling}), () => setMode(null))}
            >
              {pending ? 'Saving…' : 'Save spelling'}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setMode(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {mode === 'change' && (
        <div className="flex flex-col gap-4 bg-muted/30 px-6 pt-1 pb-5">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,22rem)_11rem]">
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
              BA’s full name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                list="ba-directory-names"
                maxLength={80}
                placeholder="e.g. Liza Mendoza"
                autoComplete="off"
                autoFocus
                className={field}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
              Covers the store from
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={field} />
            </label>
          </div>
          <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Forms from this date with no BA name are saved under this BA, and their flags count against them. Names written on a form stay as written.
          </p>
          <div className="flex gap-2">
            <Button size="sm" disabled={pending || name.trim().length < 2 || !from} onClick={() => act(() => assignBaAction({company, store: s.code, name, from}), () => setMode(null))}>
              {pending ? 'Saving…' : 'Save'}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setMode(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

const plural = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

/** "Padding 2 times, incorrect total 1 time": the auto remark, most first. */
function remarkOf(r: BaScoreRow): string {
  return FLAG_CAUSES.filter((c) => r.byCause[c] > 0)
    .sort((a, b) => r.byCause[b] - r.byCause[a])
    .map((c, i) => `${i === 0 ? CAUSE[c].label : CAUSE[c].label.toLowerCase()} ${plural(r.byCause[c], 'time')}`)
    .join(', ');
}

const TAG_RULE: Record<BaTag, string> = {
  delinquent: '3 or more flags, or any padding',
  at_risk: '1 to 2 flags',
  clear: 'No flags this month',
};
const SCORE_COLS = 'lg:grid-cols-[minmax(0,1.1fr)_4rem_minmax(0,1.2fr)_6rem_minmax(0,1fr)]';

function Scorecard({data}: {data: BaScorecard}) {
  const [month, setMonth] = useState(data.months[0] ?? '');
  const [tag, setTag] = useState<BaTag | 'all'>('all');
  const inMonth = data.scores.filter((r) => r.month === month);
  const counts = {delinquent: 0, at_risk: 0, clear: 0} as Record<BaTag, number>;
  for (const r of inMonth) counts[r.tag]++;
  const rows = inMonth.filter((r) => tag === 'all' || r.tag === tag);
  const noBa = data.noBa[month] ?? 0;
  // Points per BA for the six months up to the one in view, oldest first.
  const window = data.months.filter((m) => m <= month).slice(0, 6).reverse();
  const pointsOf = new Map(data.scores.map((r) => [`${r.ba}|${r.month}`, r]));
  const max = Math.max(1, ...data.scores.map((r) => r.points));

  if (!data.months.length) {
    return <Empty Icon={UsersRound} title="No scores yet" text="Each BA gets a monthly score once their store’s form is saved. The BA list shows who covers each store." />;
  }
  return (
    <div className="flex flex-col gap-5">
      {/* One row: the month, then the tags as pills that filter the table (Dec 10; were three tiles and a banner). */}
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)}>
          {data.months.map((m) => (
            <option key={m} value={m}>
              {fmtMonth(m)}
            </option>
          ))}
        </NativeSelect>
        {(['delinquent', 'at_risk', 'clear'] as BaTag[]).map((t) => {
          const {label, tone} = TAG[t];
          const on = tag === t;
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              title={`${TAG_RULE[t]}. ${on ? 'Click to show every BA.' : 'Click to show only these.'}`}
              onClick={() => setTag(on ? 'all' : t)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border bg-card px-3 text-xs outline-none transition-[border-color,background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] pointer-fine:hover:border-foreground/25 motion-reduce:active:scale-100',
              )}
              style={on ? {borderColor: toneVar(tone), background: tint(tone, 10)} : undefined}
            >
              <span aria-hidden className="size-2 rounded-full" style={{background: toneVar(tone)}} />
              <b className="font-semibold tabular-nums">{counts[t]}</b>
              <span className="text-muted-foreground">{label}</span>
            </button>
          );
        })}
        {noBa > 0 && (
          <span className="text-xs text-muted-foreground" title="Forms with no BA name: their flags count against nobody until a BA is set.">
            · {plural(noBa, 'flag')} on forms with no BA, counted against nobody
          </span>
        )}
      </div>

      {rows.length === 0 ? (
        <Empty
          Icon={UserRound}
          title={inMonth.length ? 'No BAs with this tag' : 'No BA named yet'}
          text={inMonth.length ? 'Pick another tag, or show every tag.' : `No BA is named on ${fmtMonth(month)}’s forms yet. BAs are read from the forms as they’re uploaded.`}
        />
      ) : (
        <div role="table" aria-label={`BA scorecard, ${fmtMonth(month)}`} className="overflow-hidden rounded-xl border">
          <div role="rowgroup" className="max-lg:sr-only">
            <div role="row" className={cn('grid gap-6 border-b px-6 py-3 text-xs font-medium text-muted-foreground', SCORE_COLS)}>
              <span role="columnheader">BA</span>
              <span role="columnheader" className="text-right">Points</span>
              <span role="columnheader">Remarks</span>
              <span role="columnheader">{window.length > 1 ? `Last ${window.length} months` : 'This month'}</span>
              <span role="columnheader">Stores</span>
            </div>
          </div>
          <ul role="rowgroup" className="divide-y">
            {rows.map((r) => {
              const t = TAG[r.tag];
              return (
                <li role="row" key={`${r.ba}|${r.month}`} className={cn('grid gap-x-6 gap-y-3 px-6 py-4 transition-colors duration-150 hover:bg-muted/30 lg:items-center', SCORE_COLS)}>
                  {/* The tag shows only when it says something (At risk, Delinquent); a clear BA gets no
                      tag and no "No flags" line. The name reads in name case. Dec 3 table audit. */}
                  <div role="rowheader" className="flex min-w-0 items-center gap-3">
                    <Avatar name={r.ba} />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-medium" title={r.ba}>
                        {titleName(r.ba)}
                      </span>
                      {r.tag !== 'clear' && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium" style={{color: toneVar(t.tone)}}>
                          <t.Icon aria-hidden className="size-3.5" />
                          {t.label}
                        </span>
                      )}
                      <span className="text-xs text-muted-foreground tabular-nums lg:hidden">{plural(r.points, 'point')}</span>
                    </span>
                  </div>
                  <p role="cell" className="text-right text-sm tabular-nums max-lg:hidden">
                    <span className={cn(!r.points && 'text-muted-foreground')}>{r.points}</span>
                  </p>
                  <div role="cell" className="min-w-0 text-xs leading-relaxed">
                    {r.points ? (
                      <>
                        {r.category && r.points > 1 && <span className="block font-medium">Mostly {CAUSE[r.category].label.toLowerCase()}</span>}
                        <span className="text-muted-foreground">{remarkOf(r)}</span>
                      </>
                    ) : null}
                  </div>
                  <span role="cell" className="max-lg:hidden">
                  <span className="flex h-7 items-end gap-1" role="img" aria-label={window.map((m) => `${fmtMonth(m)}: ${pointsOf.get(`${r.ba}|${m}`)?.points ?? 'no form'}`).join(', ')}>
                    {window.map((m) => {
                      const s = pointsOf.get(`${r.ba}|${m}`);
                      return (
                        <i
                          key={m}
                          className="block w-2.5 rounded-sm"
                          style={{
                            height: s ? `${Math.max(14, (s.points / max) * 100)}%` : '14%',
                            background: s ? toneVar(TAG[s.tag].tone) : 'var(--border)',
                            opacity: m === month ? 1 : 0.5,
                          }}
                        />
                      );
                    })}
                  </span>
                  </span>
                  <div role="cell" className="flex flex-wrap gap-1.5">
                    {r.stores.map((code, i) => (
                      <Link
                        key={code}
                        href={`/flags?view=ba&open=${encodeURIComponent(`${code}|${r.month}|${r.ba}`)}`}
                        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition-colors hover:border-foreground/30 hover:bg-muted/40"
                      >
                        {titleName(r.storeNames[i])}
                        <ArrowUpRight aria-hidden className="size-3 text-muted-foreground" />
                      </Link>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Add BA (Dec 10): a person, the store they cover and the day they started. Saves the same way a store's
 *  "Set BA" does, so a new name becomes a BA and that store's saved forms from that day count against them. */
function AddBaDialog({stores, bas, pending, error, onClose, onSave}: {stores: BaStoreRow[]; bas: string[]; pending: boolean; error: string | null; onClose: () => void; onSave: (v: {name: string; store: string; from: string}) => void}) {
  const {closing, close} = useModalExit(onClose);
  // Esc closes, like the other dialogs (a picker's own Esc is caught first and only closes the picker).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pending) close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pending, close]);
  // Start on a store that needs a BA, if any: the likely reason to add one.
  const firstMissing = stores.find((s) => !s.ba && s.formsNoBa > 0)?.code ?? '';
  // Started on: the first of the month of the store's latest form, so its saved forms with no BA name
  // count against the new BA (today's month would leave them counting against nobody).
  const startFor = (code: string) => {
    const last = stores.find((s) => s.code === code)?.lastForm;
    return last ? `${last.slice(0, 7)}-01` : monthStart();
  };
  const [name, setName] = useState('');
  const [store, setStoreRaw] = useState(firstMissing);
  const [from, setFrom] = useState(() => startFor(firstMissing));
  const setStore = (code: string) => {
    setStoreRaw(code);
    setFrom(startFor(code));
  };
  const known = bas.some((b) => b.toLowerCase() === name.trim().toLowerCase());
  const ok = name.trim().length >= 2 && store && from;
  const label = 'mb-1.5 block text-xs font-medium text-muted-foreground';
  return (
    <ModalShell closing={closing} onBackdropClick={close} backdropLabel="Cancel" labelledBy="add-ba-title" panelClassName="w-full max-w-md rounded-2xl border bg-popover p-6 shadow-lg">
      <h2 id="add-ba-title" className="font-heading text-lg font-semibold">
        Add a BA
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Who covers which store, from when. Forms from that day with no BA name count against them.</p>
      <div className="mt-5 flex flex-col gap-4">
        <div>
          <span id="add-ba-name" className={label}>
            Full name
          </span>
          <SearchableSelect
            ariaLabel="BA's full name"
            value={name}
            onChange={setName}
            allowCustom
            placeholder="Type their full name"
            searchPlaceholder="Full name, as on the form"
            options={bas.map((b) => ({value: b, label: titleName(b)}))}
            className="w-full"
          />
          {name.trim().length >= 2 && (
            <p className="mt-1.5 text-xs text-muted-foreground">{known ? 'Already a BA: this moves them to the store below.' : 'New BA.'}</p>
          )}
        </div>
        <div>
          <span className={label}>Store</span>
          <SearchableSelect
            ariaLabel="Store"
            value={store}
            onChange={setStore}
            placeholder="Pick a store"
            searchPlaceholder="Store or code"
            options={stores.map((s) => ({value: s.code, label: `${titleName(s.name)} · ${s.code}${s.ba ? ` (now ${titleName(s.ba)})` : s.formsNoBa ? ' (needs a BA)' : ''}`}))}
            className="w-full"
          />
        </div>
        <div>
          <span id="add-ba-from" className={label}>
            Started on
          </span>
          <DateField labelId="add-ba-from" value={from} onChange={setFrom} allowFuture={false} />
        </div>
      </div>
      {/* A refused save says why here, not on the page behind the dialog (Dec 10 QA stories). */}
      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button onClick={() => ok && onSave({name: name.trim(), store, from})} disabled={!ok || pending} aria-busy={pending || undefined}>
          <UserPlus className="size-4" /> {pending ? 'Adding…' : 'Add BA'}
        </Button>
      </div>
    </ModalShell>
  );
}
