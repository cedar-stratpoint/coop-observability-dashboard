// The server seam for get_channel_report's live Lazada (owner 2026-12-18: Ask Coop must see the days the Sales page shows live). It lives outside
// src/chat on purpose: src/chat may not import the data layer (test/chat-architecture.test.ts). It reuses the Sales page's own reader, which is
// soft by design: not configured, an expired token or a failed API call gives null, and the report then uses the stored digests alone.
import {getLazadaLive} from '@/src/lazada-live-data';

export const lazadaLiveSource = getLazadaLive;
