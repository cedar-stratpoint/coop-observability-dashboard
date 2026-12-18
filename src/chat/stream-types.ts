// Shared contract for the Talk to Data chat stream and tool plumbing (F4 + F5). Types only, no logic.
// Design: knowledge/architecture/2026-10-01-talk-to-data-design.md §§ 3, 4, 7 (slice 1), 7b (F4, F5).
import type {ChatBlock} from './block-types';
import type {ReportSession} from './report-session';
import type {ReportSpec} from './report-types';

/** One line of the NDJSON response body of POST /api/chat. The report event is F8; saved reports are F9. */
export type ChatStreamEvent =
  | {t: 'status'; text: string} // short plain-language progress ("Looking at bundle sales")
  | {t: 'text'; d: string} // a text delta of the answer (markdown, may contain <suggest>/<go> tags)
  | {t: 'block'; block: ChatBlock} // a stat tile, chart or table bound by the server from a stored result (F7)
  | {t: 'report'; spec: ReportSpec | null} // F8: the report after this turn changed it (null = nothing open); the client keeps it and sends it back
  | {t: 'untrusted'} // Train 4: the answer may quote customer-entered text (CRM lists, Explore rows); the drawer renders its links as plain text
  | {t: 'done'; steps: number; usage: ChatUsage}
  | {t: 'error'; message: string};

export interface ChatUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/** A strict custom tool as sent to the Messages API. Every parameter is required; enums and sentinels, no optionals. */
export interface ToolDefinition {
  name: string;
  description: string;
  strict: boolean;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required: string[];
    additionalProperties: false;
  };
  cache_control?: {type: 'ephemeral'};
}

/** What the tool executors need. `data` may be loaded lazily and is cached by the caller. */
export interface ChatToolContext {
  data: () => Promise<import('./result-types').MetricData>;
  /** F10: the stored digests, loaded lazily through the digest adapter. Absent means get_digest says it is unavailable. */
  digest?: () => Promise<import('./digest-lookup').DigestSource>;
  /** The saved per-day Shopee and Lazada sales (marketplace_daily_sales) as digests carrying `daily`, merged into get_channel_report's rollup. Absent or empty: the stored digests alone. */
  daily?: () => Promise<import('../period-rollup').RollupDigest[]>;
  /** Lazada live from its API (the Sales page's reader) for fromDay..toDay (PH days, toDay already capped to today); it wins per day over the
   * stored digests. Null or a throw (not configured, token expired, API down) leaves the stored digests in charge. Absent: no live read. */
  lazadaLive?: (fromDay: string, toDay: string) => Promise<import('../period-rollup').RollupDigest | null>;
  /** F.6: live CRM orders for get_channel_report's Website row, read lazily. Absent means the CRM is not connected. */
  crmOrders?: () => Promise<{orders: import('../custom-range').RangeOrder[]; asOf: string}>;
  now: Date;
  user: string | null;
  /** F7: the render tools call this with each block they bind; the route forwards it to the stream. */
  emitBlock?: (block: ChatBlock) => void;
  /** F8: the open report for this request (validated and hydrated by the route). Absent means an empty report. */
  report?: ReportSession;
  /** F8: called after every tool call that changed the report; the route forwards it to the stream as {t: 'report'}. */
  emitReport?: (spec: ReportSpec | null) => void;
  /** Explore: the run_query executor, present only for an allowed user (route-gated). Absent means the tool is not registered. */
  explore?: (input: unknown) => Promise<unknown>;
  /** list_tables / describe_table (Explore users only), built with the same read-only runner. */
  exploreSchema?: {list_tables: (input: unknown) => Promise<unknown>; describe_table: (input: unknown) => Promise<unknown>};
  /** Train 4: the GET-only website CRM client for this request; present only when the CRM is configured and CHAT_CRM_TOOLS is not off. Absent means the four CRM tools are not registered. */
  crm?: import('./crm/client').CrmClient;
  /** The `contacts` tool's source: booth leads and events, read lazily by the route's server seam (app/api/chat/leads-seam.ts). Present only for an allowlisted user; absent means the tool is not registered. */
  leads?: () => Promise<import('./contacts/leads').LeadsSource>;
  /** The manual contact log for list_crm_customers' audiences (RET-05), read by the route's server seam (app/api/chat/contacts-log-seam.ts). Absent: manual_contacts reads unknown. */
  manualContacts?: import('./crm/tools').ManualContactsRead;
  /** RET-10 9B: the saved cohorts (rules only) for list_crm_customers' cohort filters and propose_crm_cohort, read by the route's server seam (app/api/chat/cohorts-seam.ts). Absent: cohorts read "not set up". */
  cohorts?: import('./crm/tools').SavedCohortsRead;
  /** compare_sku: the server seam's loaders for the alias table and the Shopee weekly SKU rows (app/api/chat/sku-seam.ts). Absent means the tool is not registered. */
  sku?: {aliases: () => Promise<import('../sku-compare').AliasRow[]>; shopee: (from: string, to: string) => Promise<import('../sku-compare-readers').ShopeeSkuRow[]>};
  /** RET-18 P2: the team's contact log, the Same person links and the PawSport holders, read by the route's server seam (app/api/chat/people-seam.ts). Absent: contact status and PawSport read unknown. */
  people?: import('./contacts/status').PeopleFactsRead;
  /** BHR-14 get_plan_pnl: the /health-report inputs, read by the route's server seam (app/api/chat/plan-seam.ts) with the page's own loaders. Absent means the tool is not registered. */
  plan?: () => Promise<import('../plan-pnl').PlanPnlSource>;
  /** The user may read customer identity (names, contact, pets) through crm_query: the same EXPLORE_ALLOWED_EMAILS decision that registers `contacts`. Absent means false. */
  identity?: boolean;
  /** Where audit lines go (tests pass a fake). Absent means console. */
  sink?: import('./audit').AuditSink;
}
