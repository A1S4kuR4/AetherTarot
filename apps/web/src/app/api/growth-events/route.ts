import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  CAMPAIGN_TAG,
  GROWTH_ENTRY_POINTS,
  GROWTH_EVENT_TYPES,
  GROWTH_LANDING_PATHS,
  REFERRER_HOST,
} from "@/lib/growth-attribution";
import {
  E2E_ACCESS_BYPASS_HEADER,
  isE2eAccessBypassEnabled,
  resolvePublicFeatureActor,
  type PublicFeatureActor,
} from "@/server/beta/access";
import { getClientIpHash } from "@/server/beta/ip";
import {
  INVALID_JSON_BODY_MESSAGE,
  readBoundedJsonBody,
} from "@/server/http/json-body";
import { isReadingServiceError, ReadingServiceError } from "@/server/reading/errors";

export const runtime = "nodejs";
const MAX_GROWTH_EVENT_BYTES = 8 * 1024;
const GROWTH_EVENT_IP_LIMIT_PER_MINUTE = 120;
const optionalCampaignValue = z.string().trim().regex(CAMPAIGN_TAG).nullable().optional();

export const growthEventPayloadSchema = z.strictObject({
  event_id: z.string().uuid(),
  event_type: z.enum(GROWTH_EVENT_TYPES),
  session_id: z.string().uuid(),
  attribution_id: z.string().uuid(),
  flow_id: z.string().uuid().nullable().optional(),
  entry_point: z.enum(GROWTH_ENTRY_POINTS).nullable().optional(),
  flow_step: z.number().int().min(1).max(GROWTH_EVENT_TYPES.length).nullable().optional(),
  reading_id: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/).nullable().optional(),
  utm_source: optionalCampaignValue,
  utm_medium: optionalCampaignValue,
  utm_campaign: optionalCampaignValue,
  utm_content: optionalCampaignValue,
  utm_term: optionalCampaignValue,
  landing_path: z.enum(GROWTH_LANDING_PATHS),
  referrer_host: z.string().regex(REFERRER_HOST).nullable().optional(),
}).superRefine((payload, context) => {
  const isVisit = payload.event_type === "page_view";
  const hasFlow = Boolean(payload.flow_id && payload.entry_point && payload.flow_step);
  if (isVisit ? (payload.flow_id || payload.entry_point || payload.flow_step) : !hasFlow) {
    context.addIssue({
      code: "custom",
      message: "流程标识、入口与步骤必须和事件匹配。",
      path: ["flow_id"],
    });
  }
  if (payload.event_type.startsWith("quick_") && payload.entry_point === "ritual") {
    context.addIssue({ code: "custom", message: "完整仪式不包含本地快抽。", path: ["entry_point"] });
  }
  const needsReading = [
    "reading_completed", "reading_result_viewed", "feedback_submitted",
    "share_image_generated", "share_downloaded", "share_completed",
  ].includes(payload.event_type);
  if (needsReading !== Boolean(payload.reading_id)) {
    context.addIssue({
      code: "custom",
      message: "解读标识与事件不匹配。",
      path: ["reading_id"],
    });
  }
});

type GrowthEventPayload = z.infer<typeof growthEventPayloadSchema>;

interface GrowthEventRouteDependencies {
  resolveActor: () => Promise<PublicFeatureActor>;
  getIpHash: (request: Request) => string;
  persist: (input: {
    actor: PublicFeatureActor;
    ipHash: string;
    payload: GrowthEventPayload;
  }) => Promise<"inserted" | "duplicate">;
}

export async function persistGrowthEvent({
  actor,
  ipHash,
  payload,
}: {
  actor: PublicFeatureActor;
  ipHash: string;
  payload: GrowthEventPayload;
}): Promise<"inserted" | "duplicate"> {
  const adminClient = createAdminClient();
  if (!adminClient) {
    throw new ReadingServiceError(
      "provider_unavailable",
      "运营统计未配置 Supabase service role key。",
      503,
    );
  }

  const { data: quotaAllowed, error: quotaError } = await adminClient.rpc(
    "consume_growth_event_quota",
    {
      p_ip_hash: ipHash,
      p_ip_minute_limit: GROWTH_EVENT_IP_LIMIT_PER_MINUTE,
    },
  );

  if (quotaError) {
    throw new ReadingServiceError(
      "provider_unavailable",
      "运营事件限流暂时不可用。",
      503,
    );
  }

  if (quotaAllowed !== true) {
    throw new ReadingServiceError(
      "rate_limited",
      "运营事件提交过于频繁。",
      429,
    );
  }

  const { error } = await adminClient.from("growth_events").insert({
    event_id: payload.event_id,
    event_type: payload.event_type,
    session_id: payload.session_id,
    attribution_id: payload.attribution_id,
    flow_id: payload.flow_id ?? null,
    entry_point: payload.entry_point ?? null,
    flow_step: payload.flow_step ?? null,
    reading_id: payload.reading_id ?? null,
    user_id: actor.userId,
    ip_hash: ipHash,
    utm_source: payload.utm_source ?? null,
    utm_medium: payload.utm_medium ?? null,
    utm_campaign: payload.utm_campaign ?? null,
    utm_content: payload.utm_content ?? null,
    utm_term: payload.utm_term ?? null,
    landing_path: payload.landing_path,
    referrer_host: payload.referrer_host ?? null,
  });

  if (error?.code === "23505") return "duplicate";
  if (error) {
    throw new ReadingServiceError(
      "provider_unavailable",
      "运营事件记录失败。",
      503,
    );
  }
  return "inserted";
}

const DEFAULT_DEPENDENCIES: GrowthEventRouteDependencies = {
  resolveActor: () => resolvePublicFeatureActor(),
  getIpHash: getClientIpHash,
  persist: persistGrowthEvent,
};

function errorResponse(code: string, message: string, status: number) {
  return Response.json({ error: { code, message } }, { status });
}

export async function handleGrowthEventPost(
  request: Request,
  dependencies: Partial<GrowthEventRouteDependencies> = {},
) {
  const deps = { ...DEFAULT_DEPENDENCIES, ...dependencies };
  let body: unknown;
  try {
    body = await readBoundedJsonBody(
      request,
      MAX_GROWTH_EVENT_BYTES,
      "运营事件",
    );
  } catch (error) {
    if (isReadingServiceError(error)) {
      return errorResponse(error.code, error.message, error.status);
    }
    return errorResponse("invalid_request", INVALID_JSON_BODY_MESSAGE, 400);
  }

  try {
    const payload = growthEventPayloadSchema.parse(body);
    const actor = await deps.resolveActor();
    const ipHash = deps.getIpHash(request);
    if (isE2eAccessBypassEnabled(request.headers.get(E2E_ACCESS_BYPASS_HEADER))) {
      return Response.json({ ok: true });
    }
    const result = await deps.persist({ actor, ipHash, payload });
    return Response.json({ ok: true, duplicate: result === "duplicate" });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return errorResponse(
        "invalid_request",
        error.issues[0]?.message ?? "运营事件参数无效。",
        400,
      );
    }
    if (isReadingServiceError(error)) {
      return errorResponse(error.code, error.message, error.status);
    }
    return errorResponse("generation_failed", "运营事件记录失败。", 500);
  }
}

export async function POST(request: Request) {
  return handleGrowthEventPost(request);
}
