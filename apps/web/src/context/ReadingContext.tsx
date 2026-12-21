"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useSession } from "next-auth/react";
import { findCardById, findSpreadById, getAllSpreads } from "@aethertarot/domain-tarot";
import type {
  AgentProfile,
  DrawSource,
  DrawnCard,
  FollowupAnswer,
  ReadingRequestPayload,
  ReadingHistoryEntry,
  ReadingRequestCardInput,
  Spread,
  StructuredReading,
} from "@aethertarot/shared-types";
import { restoreAgentProfile } from "@aethertarot/shared-types";
import {
  buildReadingDraftSnapshot,
  parseReadingDraftSnapshot,
  READING_DRAFT_STORAGE_KEY,
} from "@/lib/reading-draft-storage";
import { requestReading, ReadingRequestError } from "@/lib/reading-request";
import {
  DRAFT_LIFETIME_MS, getReadingFailure, restoreProgress, permitsRetry,
  type ReadingFailure, type ReadingProgress,
} from "@/lib/reading-recovery";
import { clearGrowthReadingFlow, trackGrowthReadingCompleted, trackGrowthReadingFailure } from "@/lib/growth-attribution";
import { isQuickReadingState } from "@/lib/quickReadingFlow";
import { historyQuestionLabel, historyQuestionOrigin, type QuestionOrigin } from "@/lib/question-origin";
import {
  enqueueAccountReading,
  readAccountReadingOutbox,
  removeAccountReadingFromOutbox,
} from "@/lib/account-reading-outbox";
import {
  IdentityRequestLifecycle,
  type IdentityRequest,
} from "@/lib/identity-request-lifecycle";
import {
  GUEST_HISTORY_STORAGE_KEY,
  mergeGuestHistoryEntry,
  readGuestHistory,
} from "@/lib/guest-reading-history";
import {
  loadIdentityHistory,
  saveIdentityNotes,
  type ReadingIdentity,
} from "@/lib/identity-reading-history";

const READING_DRAFT_IDENTITY_KEY = "aether_tarot_reading_draft_identity_v1";
const DEFAULT_AGENT_PROFILE: AgentProfile = "standard";
const DEFAULT_DRAW_SOURCE: DrawSource = "digital_random";
const allSpreads = getAllSpreads();
const DEFAULT_SPREAD: Spread | null =
  allSpreads.find((spread) => spread.id === "single") ?? allSpreads[0] ?? null;
const EMPTY_SOBER_GATE: SoberGateState = {
  readingId: null,
  input: "",
  isPassed: false,
};

type SoberGateState = {
  readingId: string | null;
  input: string;
  isPassed: boolean;
};

export type ContinuitySource = {
  readingId: string;
  threadId: string;
  capsule: string;
  question: string;
  spreadName: string;
  themes: string[];
};

type ReadingContextValue = {
  question: string;
  questionOrigin: QuestionOrigin;
  selectedSpread: Spread | null;
  agentProfile: AgentProfile;
  drawSource: DrawSource;
  drawnCards: DrawnCard[];
  reading: StructuredReading | null;
  failure: ReadingFailure | null;
  expiredDraft: boolean;
  followupDrafts: string[];
  updateFollowupDraft: (index: number, value: string) => void;
  safetyIntercept: { reason: string; referral_links?: string[] } | null;
  soberGate: SoberGateState;
  continuitySource: ContinuitySource | null;
  setSoberGate: (gate: SoberGateState) => void;
  isLoading: boolean;
  isHydrated: boolean;
  history: ReadingHistoryEntry[];
  isGuest: boolean;
  historyStatus: "loading" | "ready" | "error";
  retryHistoryLoad: () => Promise<void>;
  historySyncError: string | null;
  retryHistorySync: () => Promise<boolean>;
  setQuestion: (question: string, origin?: QuestionOrigin) => void;
  setSelectedSpread: (spread: Spread | null) => void;
  setAgentProfile: (profile: AgentProfile) => void;
  setDrawSource: (source: DrawSource) => void;
  startRitual: () => boolean;
  startDailyRitual: (dailyQuestion: string, spreadId: string) => boolean;
  completeRitual: (cards: DrawnCard[]) => void;
  interpretReading: () => Promise<boolean>;
  submitFollowupAnswers: (answers: FollowupAnswer[]) => Promise<boolean>;
  selectHistoryReading: (reading: ReadingHistoryEntry) => void;
  continueFromHistoryReading: (reading: ReadingHistoryEntry) => boolean;
  clearContinuitySource: () => void;
  clearContinuityMemory: () => Promise<boolean>;
  resetReading: () => void;
  updateHistoryNotes: (id: string, notes: string) => Promise<"saved_to_browser" | "synced">;
};

const ReadingContext = createContext<ReadingContextValue | null>(null);

type HydrationAwareWindow = Window & {
  __AETHERTAROT_READING_HYDRATED__?: boolean;
};

function toRequestDrawnCards(drawnCards: DrawnCard[]): ReadingRequestCardInput[] {
  return drawnCards.map((drawnCard) => ({
    positionId: drawnCard.positionId,
    cardId: drawnCard.card.id,
    isReversed: drawnCard.isReversed,
  }));
}

function getReadingAgentProfile(reading: StructuredReading | null) {
  return restoreAgentProfile(reading?.agent_profile, (original, fallback) => {
    const valueType = original === null
      ? "null"
      : Array.isArray(original)
        ? "array"
        : typeof original;

    console.warn(
      "[ReadingContext] unknown agent_profile in history/continuity; falling back to",
      fallback,
      { valueType },
    );
  });
}

function normalizeReadingAgentProfile(reading: StructuredReading) {
  const agentProfile = getReadingAgentProfile(reading);

  return reading.agent_profile === agentProfile
    ? reading
    : { ...reading, agent_profile: agentProfile };
}

function normalizeHistoryEntry(entry: ReadingHistoryEntry) {
  const reading = normalizeReadingAgentProfile(entry.reading);
  return reading === entry.reading ? entry : { ...entry, reading };
}

function normalizeHistoryEntries(entries: ReadingHistoryEntry[]) {
  if (entries.some((entry) =>
    typeof entry?.id !== "string" || !Number.isFinite(Date.parse(entry.createdAt)) ||
    typeof entry.reading?.question !== "string" || typeof entry.reading?.spread?.name !== "string" ||
    typeof entry.reading.synthesis !== "string" || !Array.isArray(entry.reading.themes) ||
    entry.reading.themes.some((theme) => typeof theme !== "string") ||
    !Array.isArray(entry.drawnCards) || entry.drawnCards.some((card) => typeof card?.cardId !== "string")
  )) {
    throw new Error("无法读取历史记录");
  }
  return entries.filter((entry) => !entry.reading.requires_followup).map(normalizeHistoryEntry);
}

function buildContinuitySource(
  entry: ReadingHistoryEntry,
): ContinuitySource | null {
  const reading = entry.reading;
  if (!reading.session_capsule) {
    return null;
  }

  return {
    readingId: reading.reading_id,
    threadId: entry.threadId ?? crypto.randomUUID(),
    capsule: reading.session_capsule,
    question: historyQuestionLabel(entry),
    spreadName: reading.spread.name,
    themes: reading.themes,
  };
}

function readActiveReadingDraft(identityKey: string) {
  try {
    const owner = sessionStorage.getItem(READING_DRAFT_IDENTITY_KEY);
    if (owner !== identityKey) {
      if (owner) clearGrowthReadingFlow();
      return null;
    }
    const raw = sessionStorage.getItem(READING_DRAFT_STORAGE_KEY);
    const draft = parseReadingDraftSnapshot(raw, { findSpreadById, findCardById });
    if (!draft || !raw) return "expired";
    // Existing v1/v2 drafts predate progress storage.
    const { progress } = JSON.parse(raw) as { progress?: unknown };
    if (progress === undefined) return { ...draft, progress: null };
    const restored = restoreProgress(progress, draft);
    return restored ? { ...draft, progress: restored } : "expired";
  } catch {
    return null;
  }
}

function clearActiveReadingDraft() {
  try {
    sessionStorage.removeItem(READING_DRAFT_STORAGE_KEY);
    sessionStorage.removeItem(READING_DRAFT_IDENTITY_KEY);
  } catch {
    // Storage can be unavailable.
  }
}

function createReadingRequestId() {
  return crypto.randomUUID();
}

export function ReadingProvider({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const { data: session, status: sessionStatus } = useSession();

  if (sessionStatus === "loading") {
    return <div aria-busy="true" data-testid="reading-identity-loading">{fallback}</div>;
  }

  const identityKey = sessionStatus === "authenticated" && session?.user?.id
    ? `account:${session.user.id}`
    : "guest";

  return (
    <IdentityScopedReadingProvider key={identityKey} identityKey={identityKey}>
      {children}
    </IdentityScopedReadingProvider>
  );
}

function IdentityScopedReadingProvider({
  children,
  identityKey,
}: {
  children: ReactNode;
  identityKey: string;
}) {
  const [question, setQuestionState] = useState("");
  const [questionOrigin, setQuestionOrigin] = useState<QuestionOrigin>();
  const [selectedSpread, setSelectedSpreadState] = useState<Spread | null>(DEFAULT_SPREAD);
  const [agentProfile, setAgentProfileState] = useState<AgentProfile>(DEFAULT_AGENT_PROFILE);
  const [drawSource, setDrawSourceState] = useState<DrawSource>(DEFAULT_DRAW_SOURCE);
  const [drawnCards, setDrawnCards] = useState<DrawnCard[]>([]);
  const [reading, setReading] = useState<StructuredReading | null>(null);
  const [failure, setFailure] = useState<ReadingFailure | null>(null);
  const navigationFailure = useRef<ReadingFailure | null>(null);
  const [expiredDraft, setExpiredDraft] = useState(false);
  const [followupDrafts, setFollowupDrafts] = useState<string[]>([]);
  const [restoredCapsule, setRestoredCapsule] = useState<string | null>(null);
  const [safetyIntercept, setSafetyIntercept] = useState<{ reason: string; referral_links?: string[] } | null>(null);
  const [soberGate, setSoberGate] = useState<SoberGateState>(EMPTY_SOBER_GATE);
  const isQuestionlessQuickReading = isQuickReadingState({
    agentProfile,
    selectedSpread,
    drawnCards,
  });
  const [continuitySource, setContinuitySource] = useState<ContinuitySource | null>(null);
  const priorCapsule = continuitySource?.capsule ?? restoredCapsule;
  const [isLoading, setIsLoading] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [history, setHistory] = useState<ReadingHistoryEntry[]>([]);
  const [historyStatus, setHistoryStatus] = useState<ReadingContextValue["historyStatus"]>("loading");
  const [historySyncError, setHistorySyncError] = useState<string | null>(null);
  const identityLifecycleRef = useRef(new IdentityRequestLifecycle(identityKey));
  const renderedIdentityRef = useRef(identityKey);
  const interpretInFlightRef = useRef<IdentityRequest | null>(null);
  const interpretSignatureRef = useRef<string | null>(null);
  const initialRequestIdRef = useRef<string | null>(null);
  const finalRequestIdentityRef = useRef<{ signature: string; requestId: string } | null>(null);
  const activeThreadIdRef = useRef<string | null>(null);

  const isCurrentIdentityRequest = useCallback((request: IdentityRequest) =>
    identityLifecycleRef.current.isCurrent(request, renderedIdentityRef.current), []);

  useLayoutEffect(() => {
    const lifecycle = identityLifecycleRef.current;
    renderedIdentityRef.current = identityKey;
    lifecycle.transition(identityKey);
    return () => lifecycle.dispose();
  }, [identityKey]);

  const loadHistory = useCallback(async (request: IdentityRequest) => {
    const guest = identityKey === "guest";
    const accountId = identityKey.slice("account:".length);
    try {
      const scoped = await loadIdentityHistory({
        identity: guest ? { kind: "guest" } : { kind: "account", id: accountId },
        storage: { getItem: (key) => localStorage.getItem(key) },
        fetchImplementation: fetch,
        signal: request.signal,
      });
      if (!isCurrentIdentityRequest(request)) return;
      const pending = guest ? [] : readAccountReadingOutbox(localStorage, accountId);
      const loaded = normalizeHistoryEntries([
        ...pending,
        ...scoped.filter((entry) => !pending.some((item) => item.id === entry.id)),
      ]);
      // A successful completion during a retry must survive an older GET.
      setHistory((current) => guest ? loaded : [
        ...current,
        ...loaded.filter((entry) => !current.some((item) => item.id === entry.id)),
      ]);
      if (pending.length) setHistorySyncError(`有 ${pending.length} 条账号历史仍待同步。`);
      setHistoryStatus("ready");
    } catch {
      if (isCurrentIdentityRequest(request)) setHistoryStatus("error");
    }
  }, [identityKey, isCurrentIdentityRequest]);

  const retryHistoryLoad = async () => {
    if (historyStatus !== "error") return;
    const request = identityLifecycleRef.current.begin(identityKey);
    setHistoryStatus("loading");
    try {
      await loadHistory(request);
    } finally {
      request.finish();
    }
  };

  useEffect(() => {
    identityLifecycleRef.current.transition(identityKey);
    const hydrateRequest = identityLifecycleRef.current.begin(identityKey);

    async function hydrate() {
      try {
        await loadHistory(hydrateRequest);
      } finally {
        if (isCurrentIdentityRequest(hydrateRequest)) {
          const restoredDraft = readActiveReadingDraft(identityKey);

          if (restoredDraft === "expired") {
            setExpiredDraft(true);
            clearGrowthReadingFlow();
          } else if (restoredDraft) {
            initialRequestIdRef.current = restoredDraft.requestId ?? createReadingRequestId();
            activeThreadIdRef.current =
              restoredDraft.threadId ?? crypto.randomUUID();
            const progress = restoredDraft.progress;
            finalRequestIdentityRef.current = progress?.finalRequest ?? null;
            setFollowupDrafts(progress?.drafts ?? []);
            setRestoredCapsule(progress?.priorCapsule ?? null);
            setQuestionState(restoredDraft.question);
            setQuestionOrigin(restoredDraft.questionOrigin);
            setSelectedSpreadState(restoredDraft.selectedSpread);
            setAgentProfileState(restoredDraft.agentProfile);
            setDrawSourceState(restoredDraft.drawSource);
            setDrawnCards(restoredDraft.drawnCards);
            setReading(progress?.initial ?? null);
            setFailure(progress?.failure ?? null);
            setSafetyIntercept(null);
            setSoberGate(EMPTY_SOBER_GATE);
            interpretSignatureRef.current = null;
          }

          setIsHydrated(true);
          (window as HydrationAwareWindow).__AETHERTAROT_READING_HYDRATED__ = true;
        }
        hydrateRequest.finish();
      }
    }

    hydrate();

    return () => {
      hydrateRequest.cancel();
    };
  }, [identityKey, isCurrentIdentityRequest, loadHistory]);

  useEffect(() => {
    if (identityKey !== "guest") return;
    const syncGuestHistory = (event: StorageEvent) => {
      if (event.key === GUEST_HISTORY_STORAGE_KEY) {
        try {
          setHistory(normalizeHistoryEntries(readGuestHistory(localStorage)));
          setHistoryStatus("ready");
        } catch {
          setHistoryStatus("error");
        }
      }
    };
    window.addEventListener("storage", syncGuestHistory);
    return () => window.removeEventListener("storage", syncGuestHistory);
  }, [identityKey]);

  useEffect(() => {
    (window as HydrationAwareWindow).__AETHERTAROT_READING_HYDRATED__ = isHydrated;
  }, [isHydrated]);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }

    if (
      (!question.trim() && !isQuestionlessQuickReading)
      || !selectedSpread
      || drawnCards.length === 0
      || (reading && !reading.requires_followup)
      || safetyIntercept
    ) {
      clearActiveReadingDraft();
      return;
    }

    try {
      const requestId = initialRequestIdRef.current ?? createReadingRequestId();
      const threadId = activeThreadIdRef.current ?? crypto.randomUUID();
      initialRequestIdRef.current = requestId;
      activeThreadIdRef.current = threadId;
      const progress: ReadingProgress = {
        expiresAt: Date.now() + DRAFT_LIFETIME_MS,
        initial: reading,
        drafts: followupDrafts,
        finalRequest: finalRequestIdentityRef.current,
        failure: failure === navigationFailure.current ? null : failure,
        priorCapsule,
      };
      const snapshot = buildReadingDraftSnapshot({
        requestId, threadId, question, questionOrigin, selectedSpread, agentProfile, drawSource, drawnCards,
      });
      // Never allow a failed write to bind the next user's content to the previous owner.
      sessionStorage.removeItem(READING_DRAFT_IDENTITY_KEY);
      sessionStorage.setItem(READING_DRAFT_STORAGE_KEY, JSON.stringify({ ...snapshot, progress }));
      sessionStorage.setItem(READING_DRAFT_IDENTITY_KEY, identityKey);
    } catch {
      // Storage can be unavailable.
    }
  }, [agentProfile, drawSource, drawnCards, failure, followupDrafts, identityKey, isHydrated, isLoading, isQuestionlessQuickReading, priorCapsule, question, questionOrigin, reading, safetyIntercept, selectedSpread]);

  const persistCompletedReading = useCallback(async (
    nextReading: StructuredReading,
    sourceRequest?: IdentityRequest,
  ) => {
    if (!selectedSpread || (sourceRequest && !isCurrentIdentityRequest(sourceRequest))) {
      return;
    }

    const canonicalReading = normalizeReadingAgentProfile(nextReading);
    const requestDrawnCards = toRequestDrawnCards(drawnCards);
    const newEntry: ReadingHistoryEntry = {
      id: canonicalReading.reading_id,
      createdAt: new Date().toISOString(),
      spreadId: selectedSpread.id,
      questionOrigin,
      drawSource,
      drawnCards: requestDrawnCards,
      reading: canonicalReading,
      threadId: activeThreadIdRef.current ?? undefined,
    };

    if (identityKey === "guest") {
      try {
        if (sourceRequest && !isCurrentIdentityRequest(sourceRequest)) return;
        const merged = await mergeGuestHistoryEntry(
          localStorage,
          newEntry,
          undefined,
          () => !sourceRequest || isCurrentIdentityRequest(sourceRequest),
        );
        if (sourceRequest && !isCurrentIdentityRequest(sourceRequest)) return;
        setHistory(normalizeHistoryEntries(merged));
        setHistorySyncError(null);
      } catch {
        if (!sourceRequest || isCurrentIdentityRequest(sourceRequest)) {
          setHistorySyncError("本机保存失败，请保持当前页面并稍后重试。");
        }
      }
      return;
    }

    if (sourceRequest && !isCurrentIdentityRequest(sourceRequest)) return;
    const accountId = identityKey.slice("account:".length);
    setHistory((current) => [newEntry, ...current.filter((entry) => entry.id !== newEntry.id)]);
    let outboxSaved = false;
    try {
      await enqueueAccountReading(
        localStorage,
        accountId,
        newEntry,
        undefined,
        () => !sourceRequest || isCurrentIdentityRequest(sourceRequest),
      );
      if (sourceRequest && !isCurrentIdentityRequest(sourceRequest)) return;
      outboxSaved = true;
      setHistorySyncError("账号历史正在等待同步。");
    } catch {
      if (sourceRequest && !isCurrentIdentityRequest(sourceRequest)) return;
      setHistorySyncError("本机保存失败；账号记录尚未同步，请保持当前页面并重试。");
    }

    if (sourceRequest && !isCurrentIdentityRequest(sourceRequest)) return;
    const saveRequest = identityLifecycleRef.current.begin(identityKey);
    try {
      const response = await fetch("/api/readings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newEntry),
        signal: saveRequest.signal,
      });
      if (!isCurrentIdentityRequest(saveRequest)) return;
      if (!response.ok) throw new Error("账号历史同步失败，请稍后重试。");
      if (outboxSaved) {
        await removeAccountReadingFromOutbox(
          localStorage,
          accountId,
          newEntry.id,
          undefined,
          () => isCurrentIdentityRequest(saveRequest),
        );
      }
      if (!isCurrentIdentityRequest(saveRequest)) return;
      setHistorySyncError(null);
    } catch {
      if (!isCurrentIdentityRequest(saveRequest)) return;
      setHistorySyncError(outboxSaved
        ? "账号同步失败，记录仍待同步并保存在此浏览器。"
        : "本机保存失败；账号记录尚未同步，请保持当前页面并重试。"
      );
    } finally {
      saveRequest.finish();
    }
  }, [drawSource, drawnCards, identityKey, isCurrentIdentityRequest, questionOrigin, selectedSpread]);

  const retryHistorySync = useCallback(async () => {
    if (identityKey === "guest") return true;
    const accountId = identityKey.slice("account:".length);
    const pending = readAccountReadingOutbox(localStorage, accountId);
    if (pending.length === 0) {
      setHistorySyncError(null);
      return true;
    }
    const retryRequest = identityLifecycleRef.current.begin(identityKey);
    try {
      for (const entry of pending) {
        if (!isCurrentIdentityRequest(retryRequest)) return false;
        const response = await fetch("/api/readings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry),
          signal: retryRequest.signal,
        });
        if (!isCurrentIdentityRequest(retryRequest)) return false;
        if (!response.ok) {
          setHistorySyncError("账号历史同步失败，记录仍保存在此浏览器的待同步队列中。");
          return false;
        }
        await removeAccountReadingFromOutbox(
          localStorage,
          accountId,
          entry.id,
          undefined,
          () => isCurrentIdentityRequest(retryRequest),
        );
        if (!isCurrentIdentityRequest(retryRequest)) return false;
      }
      setHistorySyncError(null);
      return true;
    } catch {
      if (isCurrentIdentityRequest(retryRequest)) {
        setHistorySyncError("账号历史同步失败，记录仍保存在此浏览器的待同步队列中。");
      }
      return false;
    } finally {
      retryRequest.finish();
    }
  }, [identityKey, isCurrentIdentityRequest]);

  const cancelActiveRequest = () => {
    interpretInFlightRef.current?.cancel();
    interpretInFlightRef.current = null;
    setFollowupDrafts([]);
    setExpiredDraft(false);
    setRestoredCapsule(null);
  };

  const clearGeneratedState = () => {
    cancelActiveRequest();
    interpretSignatureRef.current = null;
    initialRequestIdRef.current = null;
    finalRequestIdentityRef.current = null;
    activeThreadIdRef.current = null;
    setDrawnCards([]);
    setReading(null);
    setFailure(null);
    setSafetyIntercept(null);
    setSoberGate(EMPTY_SOBER_GATE);
    setIsLoading(false);
  };

  const setQuestion = (value: string, origin: QuestionOrigin = "user") => {
    setQuestionState(value);
    setQuestionOrigin(value.trim() ? origin : undefined);
    clearGeneratedState();
  };

  const setSelectedSpread = (spread: Spread | null) => {
    setSelectedSpreadState(spread);
    clearGeneratedState();
  };

  const setAgentProfile = (profile: AgentProfile) => {
    setAgentProfileState(profile);
    clearGeneratedState();
  };

  const setDrawSource = (source: DrawSource) => {
    setDrawSourceState(source);
    clearGeneratedState();
  };

  const startRitual = () => {
    if (!question.trim() || !selectedSpread) {
      return false;
    }

    clearGeneratedState();
    activeThreadIdRef.current =
      continuitySource?.threadId ?? crypto.randomUUID();
    return true;
  };

  const startDailyRitual = (dailyQuestion: string, spreadId: string) => {
    const spread = findSpreadById(spreadId);
    if (!spread || !dailyQuestion.trim()) {
      return false;
    }
    setQuestionState(dailyQuestion.trim());
    setQuestionOrigin(undefined);
    setSelectedSpreadState(spread);
    setAgentProfileState(DEFAULT_AGENT_PROFILE);
    setDrawSourceState(DEFAULT_DRAW_SOURCE);
    setContinuitySource(null);
    clearGeneratedState();
    activeThreadIdRef.current = crypto.randomUUID();
    return true;
  };

  const completeRitual = (cards: DrawnCard[]) => {
    cancelActiveRequest();
    interpretSignatureRef.current = null;
    initialRequestIdRef.current = createReadingRequestId();
    activeThreadIdRef.current ??= continuitySource?.threadId ?? crypto.randomUUID();
    finalRequestIdentityRef.current = null;
    setDrawnCards(cards);
    setReading(null);
    setFailure(null);
    setSafetyIntercept(null);
    setSoberGate(EMPTY_SOBER_GATE);
    setIsLoading(false);
  };

  const updateFollowupDraft = (index: number, value: string) => {
    if (!reading?.requires_followup || isLoading || !reading.follow_up_questions[index]) return;
    setFollowupDrafts((current) =>
      reading.follow_up_questions.map((_, i) => i === index ? value : current[i] ?? ""),
    );
  };

  const runReading = useCallback(async (answers?: FollowupAnswer[]) => {
    if (
      (interpretInFlightRef.current && isCurrentIdentityRequest(interpretInFlightRef.current)) ||
      (!question.trim() && !isQuestionlessQuickReading) ||
      !selectedSpread || !drawnCards.length || safetyIntercept ||
      (failure && (!permitsRetry(failure) || (failure.retryAt && failure.retryAt > Date.now())))
    ) return false;

    const phase = answers ? "final" : "initial";
    if (answers) {
      if (!reading?.requires_followup || reading.reading_phase !== "initial" ||
        (reading.sober_check && !(soberGate.isPassed && soberGate.readingId === reading.reading_id)) ||
        !answers.length || answers.length !== reading.follow_up_questions.length ||
        answers.some((answer, i) => answer.question !== reading.follow_up_questions[i] || answer.answer.trim().length < 2 || answer.answer.trim().length > 600)) {
        return false;
      }
    } else if (reading) {
      return false;
    }

    activeThreadIdRef.current ??= crypto.randomUUID();
    const payload: ReadingRequestPayload = {
      question: question.trim(),
      spreadId: selectedSpread.id,
      drawnCards: toRequestDrawnCards(drawnCards),
      agent_profile: reading?.agent_profile ?? agentProfile,
      phase,
      draw_source: drawSource,
      thread_id: activeThreadIdRef.current,
      prior_session_capsule: priorCapsule,
      ...(answers ? { initial_reading_id: reading?.reading_id, followup_answers: answers } : {}),
    };

    if (answers) {
      const signature = JSON.stringify([reading?.reading_id, answers]);
      if (finalRequestIdentityRef.current?.signature !== signature) {
        finalRequestIdentityRef.current = { signature, requestId: createReadingRequestId() };
      }
      payload.request_id = finalRequestIdentityRef.current.requestId;
    } else {
      initialRequestIdRef.current ??= createReadingRequestId();
      payload.request_id = initialRequestIdRef.current;
    }
    const requestSignature = JSON.stringify(payload);
    if (interpretSignatureRef.current === requestSignature) return false;
    const request = identityLifecycleRef.current.begin(identityKey);
    interpretInFlightRef.current = request;
    interpretSignatureRef.current = requestSignature;
    setIsLoading(true);
    setFailure(null);

    // WebKit can reject fetch between beforeunload and pagehide. A reload must
    // resume the same in-flight draft, without persisting a false offline state.
    let leaving: BeforeUnloadEvent | undefined;
    const onLeave = (event: BeforeUnloadEvent) => { leaving = event; };
    window.addEventListener("beforeunload", onLeave);
    try {
      const next = await requestReading(payload, request.signal);
      if (!isCurrentIdentityRequest(request)) return false;
      setReading(next);

      if (next.sober_check && reading?.sober_check === next.sober_check &&
          soberGate.readingId === reading.reading_id && soberGate.isPassed) {
        setSoberGate({ ...soberGate, readingId: next.reading_id });
      }
      if (!next.requires_followup) {
        clearActiveReadingDraft();
        setFollowupDrafts([]);
        finalRequestIdentityRef.current = null;
        void persistCompletedReading(next, request);
        trackGrowthReadingCompleted(next.reading_id);
      }
      return true;
    } catch (error) {
      if (!isCurrentIdentityRequest(request)) return false;
      interpretSignatureRef.current = null;
      if (error instanceof ReadingRequestError && error.code === "safety_intercept") {
        setSafetyIntercept({
          reason: error.interceptReason ?? error.message,
          referral_links: error.referralLinks,
        });
        trackGrowthReadingFailure("safety");
        return false;
      }
      const issue = getReadingFailure(error, phase);
      if (issue.kind === "network" && leaving && !leaving.defaultPrevented) {
        navigationFailure.current = issue;
        setFailure(issue);
        return false;
      }
      setFailure(issue);
      trackGrowthReadingFailure(issue.kind === "daily" || issue.kind === "rate"
        ? "quota" : issue.kind === "review" ? "safety" : "failed");
      return false;
    } finally {
      window.removeEventListener("beforeunload", onLeave);
      if (interpretInFlightRef.current === request && isCurrentIdentityRequest(request)) {
        setIsLoading(false);
        interpretInFlightRef.current = null;
      }
      request.finish();
    }
  }, [agentProfile, drawSource, drawnCards, failure, identityKey, isCurrentIdentityRequest,
    isQuestionlessQuickReading, persistCompletedReading, priorCapsule, question, reading, safetyIntercept,
    selectedSpread, soberGate]);

  const interpretReading = useCallback(() => runReading(), [runReading]);
  const submitFollowupAnswers = useCallback((answers: FollowupAnswer[]) => runReading(answers), [runReading]);

  const selectHistoryReading = (historyEntry: ReadingHistoryEntry) => {
    cancelActiveRequest();
    clearGrowthReadingFlow();
    setContinuitySource(null);
    interpretSignatureRef.current = null;
    initialRequestIdRef.current = null;
    finalRequestIdentityRef.current = null;
    const canonicalEntry = normalizeHistoryEntry(historyEntry);
    activeThreadIdRef.current = canonicalEntry.threadId ?? null;
    const spread = findSpreadById(canonicalEntry.spreadId) ?? null;
    const reconstructedCards: DrawnCard[] = canonicalEntry.drawnCards
      .map((savedCard) => {
        const card = findCardById(savedCard.cardId);

        if (!card) {
          return null;
        }

        return {
          positionId: savedCard.positionId,
          card,
          isReversed: savedCard.isReversed,
        };
      })
      .filter((card): card is DrawnCard => card !== null);

    setQuestionState(canonicalEntry.reading.question);
    setQuestionOrigin(historyQuestionOrigin(canonicalEntry));
    setSelectedSpreadState(spread);
    setAgentProfileState(canonicalEntry.reading.agent_profile);
    setDrawSourceState(canonicalEntry.drawSource ?? DEFAULT_DRAW_SOURCE);
    setDrawnCards(reconstructedCards);
    setReading(canonicalEntry.reading);
    setFailure(null);
    setSafetyIntercept(null);
    setSoberGate(EMPTY_SOBER_GATE);
    setIsLoading(false);
  };

  const continueFromHistoryReading = (historyEntry: ReadingHistoryEntry) => {
    const canonicalEntry = normalizeHistoryEntry(historyEntry);
    const nextContinuitySource = buildContinuitySource(canonicalEntry);

    if (!nextContinuitySource) {
      return false;
    }

    interpretSignatureRef.current = null;
    initialRequestIdRef.current = null;
    finalRequestIdentityRef.current = null;
    cancelActiveRequest();
    clearGrowthReadingFlow();
    activeThreadIdRef.current = nextContinuitySource.threadId;
    setQuestionState("");
    setQuestionOrigin(undefined);
    setSelectedSpreadState(DEFAULT_SPREAD);
    setAgentProfileState(DEFAULT_AGENT_PROFILE);
    setDrawSourceState(DEFAULT_DRAW_SOURCE);
    setDrawnCards([]);
    setReading(null);
    setFailure(null);
    setSafetyIntercept(null);
    setSoberGate(EMPTY_SOBER_GATE);
    setIsLoading(false);
    setContinuitySource(nextContinuitySource);

    return true;
  };

  const clearContinuitySource = () => {
    setRestoredCapsule(null);
    setContinuitySource(null);
  };

  const clearContinuityMemory = async () => {
    const threadId = continuitySource?.threadId;
    if (!threadId) {
      return true;
    }
    const identityRequest = identityLifecycleRef.current.begin(identityKey);
    try {
      const response = await fetch(
        `/api/reading/threads/${encodeURIComponent(threadId)}`,
        { method: "DELETE", signal: identityRequest.signal },
      );
      return isCurrentIdentityRequest(identityRequest) && response.ok;
    } catch {
      return false;
    } finally {
      identityRequest.finish();
    }
  };

  const resetReading = () => {
    clearGrowthReadingFlow();
    clearGeneratedState();
    setContinuitySource(null);
    setQuestionState("");
    setQuestionOrigin(undefined);
    setSelectedSpreadState(DEFAULT_SPREAD);
    setAgentProfileState(DEFAULT_AGENT_PROFILE);
    setDrawSourceState(DEFAULT_DRAW_SOURCE);
  };

  const updateHistoryNotes = async (id: string, notes: string) => {
    const identityRequest = identityLifecycleRef.current.begin(identityKey);
    const identity: ReadingIdentity = identityKey === "guest"
      ? { kind: "guest" }
      : { kind: "account", id: identityKey.slice("account:".length) };
    try {
      const result = await saveIdentityNotes({
        identity,
        storage: localStorage,
        fetchImplementation: fetch,
        readingId: id,
        notes,
        signal: identityRequest.signal,
        guestShouldCommit: () => isCurrentIdentityRequest(identityRequest),
      });
      if (!isCurrentIdentityRequest(identityRequest)) {
        throw new Error("Identity changed while saving notes");
      }
      if (result.status === "failed") {
        throw new Error("Failed to save notes");
      }
      if (result.history) {
        setHistory(normalizeHistoryEntries(result.history));
        return result.status;
      }
      setHistory((currentHistory) => currentHistory.map((entry) =>
        entry.id === id ? { ...entry, user_notes: notes } : entry
      ));
      return result.status;
    } finally {
      identityRequest.finish();
    }
  };

  return (
    <ReadingContext.Provider
      value={{
        question,
        questionOrigin,
        selectedSpread,
        agentProfile,
        drawSource,
        drawnCards,
        reading,
        failure,
        expiredDraft,
        followupDrafts,
        updateFollowupDraft,
        safetyIntercept,
        soberGate,
        continuitySource,
        setSoberGate,
        isLoading,
        isHydrated,
        history,
        isGuest: identityKey === "guest",
        historyStatus,
        retryHistoryLoad,
        historySyncError,
        retryHistorySync,
        setQuestion,
        setSelectedSpread,
        setAgentProfile,
        setDrawSource,
        startRitual,
        startDailyRitual,
        completeRitual,
        interpretReading,
        submitFollowupAnswers,
        selectHistoryReading,
        continueFromHistoryReading,
        clearContinuitySource,
        clearContinuityMemory,
        resetReading,
        updateHistoryNotes,
      }}
    >
      {children}
    </ReadingContext.Provider>
  );
}

export function useReading() {
  const context = useContext(ReadingContext);

  if (!context) {
    throw new Error("useReading must be used within a ReadingProvider.");
  }

  return context;
}
