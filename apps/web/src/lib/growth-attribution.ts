export const GROWTH_EVENT_TYPES = [
  "page_view",
  "quick_draw_flipped",
  "quick_analysis_viewed",
  "reading_started",
  "reading_failed",
  "reading_quota_limited",
  "reading_safety_intercepted",
  "reading_completed",
  "reading_result_viewed",
  "feedback_submitted",
  "share_image_generated",
  "share_downloaded",
  "share_completed",
] as const;

export type GrowthEventType = (typeof GROWTH_EVENT_TYPES)[number];
export const GROWTH_ENTRY_POINTS = ["home", "new", "ritual"] as const;
export type GrowthEntryPoint = (typeof GROWTH_ENTRY_POINTS)[number];
export const GROWTH_LANDING_PATHS = [
  "/", "/new", "/encyclopedia", "/privacy", "/login", "/journey", "/history",
  "/ritual", "/ritual/draw", "/offline-draw", "/reveal", "/quick-reading", "/reading",
] as const;
export const CAMPAIGN_TAG = /^[a-z0-9][a-z0-9_.-]{0,119}$/i;
export const REFERRER_HOST = /^[a-z0-9][a-z0-9.-]{0,253}[a-z0-9]$/i;

interface GrowthFlow {
  id: string;
  entry: GrowthEntryPoint;
  events: GrowthEventType[];
  localViewPending?: boolean;
}

export interface StoredGrowthAttribution {
  attributionId: string;
  capturedAt: number;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
  landingPath: string;
  referrerHost: string | null;
}

interface GrowthContext {
  attribution: StoredGrowthAttribution;
  sessionId: string;
}

const ATTRIBUTION_STORAGE_KEY = "aethertarot:growth-attribution:v1";
const SESSION_ID_STORAGE_KEY = "aethertarot:growth-session:v1";
const CURRENT_FLOW_STORAGE_KEY = "aethertarot:growth-reading-flow:v2";
const VISIT_STORAGE_KEY = "aethertarot:growth-visit:v2";
const ATTRIBUTION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UTM_KEYS = ["source", "medium", "campaign", "content", "term"] as const;

let memoryContext: GrowthContext | null = null;
let currentFlow: GrowthFlow | null | undefined;
let completedReadingId: string | null = null;
let visitTracked = false;

export function normalizeGrowthValue(
  value: string | null | undefined,
  maxLength = 120,
) {
  if (!value) return null;
  const normalized = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return normalized ? normalized.slice(0, maxLength) : null;
}

function normalizeLandingPath(pathname: string) {
  return GROWTH_LANDING_PATHS.find((path) => path === pathname) ?? "/";
}

function campaignTag(value: string | null) {
  const tag = typeof value === "string" ? value.trim() : "";
  return tag && CAMPAIGN_TAG.test(tag) ? tag : null;
}

function getReferrerHost(referrer: string, currentHost: string) {
  if (!referrer) return null;
  try {
    const host = new URL(referrer).hostname.toLowerCase();
    return REFERRER_HOST.test(host) && host !== currentHost.toLowerCase()
      ? host
      : null;
  } catch {
    return null;
  }
}

function isStoredAttribution(value: unknown): value is StoredGrowthAttribution {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Partial<StoredGrowthAttribution>;
  return (
    typeof record.attributionId === "string"
    && UUID_PATTERN.test(record.attributionId)
    && typeof record.capturedAt === "number"
    && Number.isFinite(record.capturedAt)
    && typeof record.landingPath === "string"
  );
}

function createUuid() {
  return globalThis.crypto?.randomUUID?.() ?? null;
}

function readStorage(storage: "localStorage" | "sessionStorage", key: string) {
  try {
    return window[storage].getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(storage: "localStorage" | "sessionStorage", key: string, value: string) {
  try {
    window[storage].setItem(key, value);
  } catch {}
}

function readStoredAttribution(now: number, storage: "localStorage" | "sessionStorage") {
  const raw = readStorage(storage, ATTRIBUTION_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      isStoredAttribution(parsed)
      && now - parsed.capturedAt <= ATTRIBUTION_MAX_AGE_MS
    ) {
      return parsed;
    }
  } catch {}
  return null;
}

function getSessionId() {
  const existing = readStorage("sessionStorage", SESSION_ID_STORAGE_KEY);
  if (existing && UUID_PATTERN.test(existing)) return existing;
  const created = createUuid();
  if (created) writeStorage("sessionStorage", SESSION_ID_STORAGE_KEY, created);
  return created;
}

export function parseGrowthAttribution({
  search,
  pathname,
  referrer,
  currentHost,
  now,
  attributionId,
}: {
  search: string;
  pathname: string;
  referrer: string;
  currentHost: string;
  now: number;
  attributionId: string;
}): StoredGrowthAttribution {
  const params = new URLSearchParams(search);
  const values = Object.fromEntries(
    UTM_KEYS.map((key) => [
      key,
      campaignTag(params.get(`utm_${key}`)),
    ]),
  ) as Record<(typeof UTM_KEYS)[number], string | null>;

  return {
    attributionId,
    capturedAt: now,
    utmSource: values.source,
    utmMedium: values.medium,
    utmCampaign: values.campaign,
    utmContent: values.content,
    utmTerm: values.term,
    landingPath: normalizeLandingPath(pathname),
    referrerHost: getReferrerHost(referrer, currentHost),
  };
}

function initializeGrowthContext(): GrowthContext | null {
  if (typeof window === "undefined") return null;
  if (memoryContext) return memoryContext;

  const sessionId = getSessionId();
  if (!sessionId) return null;

  const now = Date.now();
  const params = new URLSearchParams(window.location.search);
  const hasCampaign = UTM_KEYS.some((key) =>
    Boolean(campaignTag(params.get(`utm_${key}`))),
  );
  // Keep this tab's source stable across refreshes and other tabs' campaigns.
  const session = readStoredAttribution(now, "sessionStorage");
  const previous = readStoredAttribution(now, "localStorage");
  // A tagged share visit cannot be inferred from a previous browser session.
  const priorSource = campaignTag(previous?.utmSource ?? null)?.toLowerCase();
  let attribution = session ?? (!hasCampaign && priorSource !== "share" ? previous : null);
  if (!attribution) {
    const attributionId = createUuid();
    if (!attributionId) return null;
    attribution = parseGrowthAttribution({
      search: window.location.search,
      pathname: window.location.pathname,
      referrer: document.referrer,
      currentHost: window.location.hostname,
      now,
      attributionId,
    });
    writeStorage("localStorage", ATTRIBUTION_STORAGE_KEY, JSON.stringify(attribution));
  }
  writeStorage("sessionStorage", ATTRIBUTION_STORAGE_KEY, JSON.stringify(attribution));
  memoryContext = { attribution, sessionId };
  return memoryContext;
}

function sendGrowthEvent(
  eventType: GrowthEventType,
  flow: GrowthFlow | null,
  readingId: string | null = null,
) {
  const context = initializeGrowthContext();
  const eventId = createUuid();
  if (!context || !eventId) return;
  if (flow) {
    if (flow.events.includes(eventType)) return;
    flow.events.push(eventType);
    // Persist only a pending generation. Reopening history cannot revive a finished flow.
    if (flow.events.includes("reading_started")) {
      writeStorage(
        "sessionStorage",
        CURRENT_FLOW_STORAGE_KEY,
        completedReadingId ? "" : JSON.stringify(flow),
      );
    }
  }

  const { attribution, sessionId } = context;
  void fetch("/api/growth-events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    keepalive: true,
    body: JSON.stringify({
      event_id: eventId,
      event_type: eventType,
      session_id: sessionId,
      attribution_id: attribution.attributionId,
      flow_id: flow?.id ?? null,
      entry_point: flow?.entry ?? null,
      flow_step: flow?.events.length ?? null,
      reading_id: readingId,
      utm_source: campaignTag(attribution.utmSource),
      utm_medium: campaignTag(attribution.utmMedium),
      utm_campaign: campaignTag(attribution.utmCampaign),
      utm_content: campaignTag(attribution.utmContent),
      utm_term: campaignTag(attribution.utmTerm),
      landing_path: normalizeLandingPath(attribution.landingPath),
      referrer_host: typeof attribution.referrerHost === "string" && REFERRER_HOST.test(attribution.referrerHost)
        ? attribution.referrerHost : null,
    }),
  }).catch(() => undefined);
}

export function captureGrowthVisit() {
  if (typeof window === "undefined" || visitTracked || window.location.pathname === "/admin") return;
  const context = initializeGrowthContext();
  if (!context) return;
  visitTracked = true;
  if (readStorage("sessionStorage", VISIT_STORAGE_KEY) === context.sessionId) return;
  writeStorage("sessionStorage", VISIT_STORAGE_KEY, context.sessionId);
  sendGrowthEvent("page_view", null);
}

export function clearGrowthReadingFlow() {
  currentFlow = null;
  completedReadingId = null;
  writeStorage("sessionStorage", CURRENT_FLOW_STORAGE_KEY, "");
}

function pendingFlow() {
  if (currentFlow !== undefined) return currentFlow;
  currentFlow = null;
  const saved = readStorage("sessionStorage", CURRENT_FLOW_STORAGE_KEY);
  if (!saved) return null;
  try {
    const flow: Partial<GrowthFlow> = JSON.parse(saved);
    if (typeof flow.id === "string" && UUID_PATTERN.test(flow.id)
      && flow.entry && GROWTH_ENTRY_POINTS.includes(flow.entry)
      && Array.isArray(flow.events) && flow.events.every((event) => GROWTH_EVENT_TYPES.includes(event))
      && flow.events.includes("reading_started") && !flow.events.includes("reading_completed")) {
      currentFlow = { id: flow.id, entry: flow.entry, events: flow.events };
    }
  } catch {
    // A malformed or stale analytics record must never block reading.
  }
  return currentFlow;
}

function createFlow(entry: GrowthEntryPoint) {
  if (typeof window === "undefined") return null;
  const id = createUuid();
  if (!id) return null;
  captureGrowthVisit();
  clearGrowthReadingFlow();
  currentFlow = { id, entry, events: [] };
  return currentFlow;
}

export function createGrowthQuickDrawFlow(entry: "home" | "new") {
  return createFlow(entry)?.id ?? null;
}

export function trackGrowthQuickDrawFlipped(flowId: string | null) {
  if (currentFlow && currentFlow.id === flowId) {
    sendGrowthEvent("quick_draw_flipped", currentFlow);
    if (currentFlow.localViewPending) {
      currentFlow.localViewPending = false;
      sendGrowthEvent("quick_analysis_viewed", currentFlow);
    }
  }
}

export function trackGrowthQuickDrawVisible(flowId: string | null) {
  if (!currentFlow || currentFlow.id !== flowId) return;
  // Side-by-side card and text observers can fire in either order in the same frame.
  if (!currentFlow.events.includes("quick_draw_flipped")) {
    currentFlow.localViewPending = true;
    return;
  }
  sendGrowthEvent("quick_analysis_viewed", currentFlow);
}

export function beginGrowthReadingFlow(flowId?: string | null) {
  const flow = flowId === undefined ? createFlow("ritual") : currentFlow;
  if (!flow || (flowId !== undefined && flow.id !== flowId)) return null;
  sendGrowthEvent("reading_started", flow);
  return flow.id;
}

export function trackGrowthReadingFailure(reason: "failed" | "quota" | "safety") {
  const flow = pendingFlow();
  if (!flow?.events.includes("reading_started") || completedReadingId) return;
  const types = {
    failed: "reading_failed",
    quota: "reading_quota_limited",
    safety: "reading_safety_intercepted",
  } as const;
  sendGrowthEvent(types[reason], flow);
}

export function trackGrowthReadingCompleted(readingId: string) {
  const flow = pendingFlow();
  if (!flow?.events.includes("reading_started") || completedReadingId) return;
  completedReadingId = readingId;
  sendGrowthEvent("reading_completed", flow, readingId);
}

export function trackGrowthReadingVisible(readingId: string) {
  if (currentFlow && completedReadingId === readingId) {
    sendGrowthEvent("reading_result_viewed", currentFlow, readingId);
  }
}

export function trackGrowthFeedbackSubmitted(readingId: string) {
  if (currentFlow && completedReadingId === readingId) {
    sendGrowthEvent("feedback_submitted", currentFlow, readingId);
  }
}

export function trackGrowthShare(
  event: "share_image_generated" | "share_downloaded" | "share_completed",
  readingId: string,
) {
  if (currentFlow && completedReadingId === readingId) {
    sendGrowthEvent(event, currentFlow, readingId);
  }
}
