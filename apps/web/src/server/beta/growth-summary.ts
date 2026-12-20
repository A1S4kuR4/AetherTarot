import {
  CAMPAIGN_TAG,
  type GrowthEntryPoint,
  type GrowthEventType,
} from "@/lib/growth-attribution";
import type { Database } from "@/lib/supabase/database.types";

type GrowthEventRow = Pick<Database["public"]["Tables"]["growth_events"]["Row"],
  "event_type" | "utm_source" | "session_id" | "flow_id" | "reading_id" |
  "entry_point" | "flow_step" | "created_at"
>;

export function emptyGrowthFunnel() {
  return {
    visits: 0, flippedSessions: 0, resultSessions: 0, feedbackSessions: 0,
    flips: 0, localViews: 0, readingStarts: 0, readingCompletions: 0,
    resultViews: 0, feedbackSubmissions: 0,
    images: 0, downloads: 0, shares: 0,
    failed: 0, quotaLimited: 0, safetyIntercepted: 0,
  };
}

export type GrowthFunnelCounts = ReturnType<typeof emptyGrowthFunnel>;

function sourceName(value: string | null) {
  const name = value?.trim().toLowerCase();
  return name && CAMPAIGN_TAG.test(name) ? name : "direct";
}

// One flag per flow and milestone. Client sequence numbers survive network reordering.
function milestones(rows: GrowthEventRow[]) {
  const events = new Set<GrowthEventType>();
  const entry = rows[0].entry_point;
  let completedId: string | null = null;
  let step = 0;
  rows.sort((a, b) => (a.flow_step ?? 0) - (b.flow_step ?? 0)
    || a.created_at.localeCompare(b.created_at));
  for (const row of rows) {
    if (row.entry_point !== entry || (row.flow_step && row.flow_step <= step)) continue;
    step = row.flow_step ?? 0;
    const type = row.event_type;
    const flipped = events.has("quick_draw_flipped");
    const started = events.has("reading_started");
    if (type === "quick_draw_flipped") {
      if (entry === "ritual" || started) continue;
    } else if (type === "quick_analysis_viewed") {
      if (!flipped || started) continue;
    } else if (type === "reading_started") {
      if ((entry === "home" || entry === "new") && !flipped) continue;
    } else if (!started) {
      continue;
    } else if (type === "reading_completed") {
      if (!row.reading_id || completedId) continue;
      completedId = row.reading_id;
    } else if (type === "reading_failed" || type === "reading_quota_limited"
      || type === "reading_safety_intercepted") {
      if (completedId) continue;
    } else {
      if (!completedId || row.reading_id !== completedId) continue;
      if (entry && type !== "reading_result_viewed" && !events.has("reading_result_viewed")) continue;
      if ((type === "share_completed" || type === "share_downloaded")
        && !events.has("share_image_generated")) continue;
    }
    events.add(type);
  }
  return events;
}

function addFlow(counts: GrowthFunnelCounts, events: Set<GrowthEventType>) {
  if (events.has("quick_draw_flipped")) counts.flips++;
  if (events.has("quick_analysis_viewed")) counts.localViews++;
  if (events.has("reading_started")) counts.readingStarts++;
  if (events.has("reading_completed")) counts.readingCompletions++;
  if (events.has("reading_result_viewed")) counts.resultViews++;
  if (events.has("feedback_submitted")) counts.feedbackSubmissions++;
  if (events.has("share_image_generated")) counts.images++;
  if (events.has("share_downloaded")) counts.downloads++;
  if (events.has("share_completed")) counts.shares++;
  if (events.has("reading_failed")) counts.failed++;
  if (events.has("reading_quota_limited")) counts.quotaLimited++;
  if (events.has("reading_safety_intercepted")) counts.safetyIntercepted++;
}

export function summarizeGrowthEvents(rows: GrowthEventRow[], sourceFilter?: string) {
  const growthFunnel = emptyGrowthFunnel();
  const sources = new Map<string, GrowthFunnelCounts>();
  const entries = new Map<GrowthEntryPoint | "legacy", GrowthFunnelCounts>();
  const visits = new Map<string, string>();
  const flows = new Map<string, Map<string, GrowthEventRow[]>>();
  let excludedVisits = 0;
  for (const row of rows) {
    if (row.event_type === "page_view") {
      visits.set(row.session_id, sourceName(row.utm_source));
    } else if (row.flow_id) {
      const session = flows.get(row.session_id) ?? new Map<string, GrowthEventRow[]>();
      const steps = session.get(row.flow_id) ?? [];
      steps.push(row);
      session.set(row.flow_id, steps);
      flows.set(row.session_id, session);
    }
  }

  const availableSources = new Set<string>();
  const selectedSource = sourceFilter?.trim().toLowerCase() || null;
  for (const [sessionId, source] of visits) {
    if (/^(?:audit_internal|internal|test|qa|e2e)(?:[._-]|$)/.test(source)) {
      excludedVisits++;
      continue;
    }
    availableSources.add(source);
    if (selectedSource && source !== selectedSource) continue;
    const bySource = sources.get(source) ?? emptyGrowthFunnel();
    sources.set(source, bySource);
    const sessionCounts = new Map<GrowthFunnelCounts, Set<GrowthEventType>>([
      [growthFunnel, new Set()], [bySource, new Set()],
    ]);

    for (const flow of flows.get(sessionId)?.values() ?? []) {
      const events = milestones(flow);
      if (!events.size) continue;
      const entry = flow[0].entry_point ?? "legacy";
      const byEntry = entries.get(entry) ?? emptyGrowthFunnel();
      entries.set(entry, byEntry);
      for (const counts of [growthFunnel, bySource, byEntry]) {
        addFlow(counts, events);
        const seen = sessionCounts.get(counts) ?? new Set<GrowthEventType>();
        for (const event of events) {
          if (event === "feedback_submitted" && !events.has("reading_result_viewed")) continue;
          seen.add(event);
        }
        sessionCounts.set(counts, seen);
      }
    }
    for (const [counts, events] of sessionCounts) {
      counts.visits++;
      if (events.has("quick_draw_flipped")) counts.flippedSessions++;
      if (events.has("reading_result_viewed")) {
        counts.resultSessions++;
        if (events.has("feedback_submitted")) counts.feedbackSessions++;
      }
    }
  }

  return {
    growthFunnel,
    growthBySource: Object.fromEntries(sources),
    growthByEntry: Object.fromEntries(entries),
    availableSources: [...availableSources].sort(),
    selectedSource,
    excludedVisits,
  };
}
