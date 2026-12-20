"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import type { FollowupAnswer, ReadingCardResult } from "@aethertarot/shared-types";
import { useReading } from "@/context/ReadingContext";
import { cn } from "@/lib/utils";
import { getSpreadExperience } from "@/lib/spreadExperience";
import { ReadingLayout } from "./interpretation/ReadingLayout";
import { ReadingHero } from "./interpretation/ReadingHero";
import { MobileReadingNav } from "./interpretation/MobileReadingNav";
import { SpreadHeroGrid } from "./interpretation/SpreadHeroGrid";
import { CoreMessage } from "./interpretation/CoreMessage";
import { EvidencePanel } from "./interpretation/EvidencePanel";
import { CardByCardSection } from "./interpretation/CardByCardSection";
import { SynthesisSection } from "./interpretation/SynthesisSection";
import { GuidanceSection } from "./interpretation/GuidanceSection";
import {
  FollowupSection,
  FollowupAnswerFormSection,
} from "./interpretation/FollowupSection";
import { BoundaryNote } from "./interpretation/BoundaryNote";
import { EnergyRadarSection } from "./interpretation/EnergyRadarSection";
import { ReadingFeedback } from "./interpretation/ReadingFeedback";
import { NotesSection } from "./interpretation/NotesSection";
import { ReadingSidebar } from "./interpretation/ReadingSidebar";
import { ReadingFooter } from "./interpretation/ReadingFooter";
import { LoadingState } from "./interpretation/LoadingState";
import { ExpiredDraft, ErrorState } from "./interpretation/ErrorState";
import { SafetyIntercept } from "./interpretation/SafetyIntercept";
import { SoberCheckGate } from "./interpretation/SoberCheckGate";
import { ReadingShareDialog } from "@/components/share/ReadingShareDialog";
import { SharePrompt } from "./interpretation/SharePrompt";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { LOADING_STAGES } from "./interpretation/constants";
import { QUESTION_TYPE_LABELS } from "./interpretation/constants";
import { READING_NAV_ITEMS } from "./interpretation/constants";
import { getReadingChapterLabels } from "./interpretation/constants";
import {
  getLeadSentence,
  getPreferredScrollBehavior,
  uniqueStrings,
} from "./interpretation/utils";

interface TrustPathCard extends ReadingCardResult {
  keywords: string[];
}

export default function InterpretationView() {
  const router = useRouter();
  const {
    question,
    selectedSpread,
    drawSource,
    drawnCards,
    reading,
    failure,
    expiredDraft,
    isLoading,
    isHydrated,
    safetyIntercept,
    soberGate,
    setSoberGate,
    interpretReading,
    submitFollowupAnswers,
    followupDrafts: activeFollowupDrafts,
    updateFollowupDraft,
    history,
    historySyncError,
    retryHistorySync,
    continuitySource,
    updateHistoryNotes,
    resetReading,
  } = useReading();

  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shouldScrollToSynthesisRef = useRef(false);
  const [noteSaveStatus, setNoteSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'saved-local' | 'error'>('idle');
  const [loadingStageIndex, setLoadingStageIndex] = useState(0);
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [shareDialogKey, setShareDialogKey] = useState(0);
  const shareTriggerRef = useRef<HTMLButtonElement | null>(null);

  const activeReadingId = reading?.reading_id ?? null;
  const isSoberGateCurrent = soberGate.readingId === activeReadingId;
  const soberInput = isSoberGateCurrent ? soberGate.input : "";
  const isSoberCheckPassed = isSoberGateCurrent ? soberGate.isPassed : false;

  const currentHistoryEntry = reading
    ? history.find((entry) => entry.id === reading.reading_id) ?? null
    : null;
  const currentHistoryEntryId = currentHistoryEntry?.id ?? null;
  const savedNotes = currentHistoryEntry?.user_notes ?? "";
  const notes = currentHistoryEntryId
    ? noteDrafts[currentHistoryEntryId] ?? savedNotes
    : "";
  const isSoberInputValid = soberInput.trim().length >= 5;
  const isInitialAwaitingFollowup =
    reading?.reading_phase === "initial" && reading.requires_followup;
  const followupQuestions = reading?.follow_up_questions ?? [];
  useUnsavedWarning(Boolean(isInitialAwaitingFollowup && !safetyIntercept && !isLoading && activeFollowupDrafts.some((draft) => draft.trim())));
  const areFollowupAnswersValid =
    followupQuestions.length > 0 &&
    followupQuestions.every(
      (_, index) => {
        const length = (activeFollowupDrafts[index] ?? "").trim().length;
        return length >= 2 && length <= 600;
      },
    );
  const spreadExperience = selectedSpread
    ? getSpreadExperience(
        selectedSpread.id,
        selectedSpread.name,
        selectedSpread.positions.map((position) => position.name),
      )
    : null;
  const isCompletedReading = Boolean(reading && !reading.requires_followup);
  const radarValues = useMemo(() => {
    let fire = 0,
      water = 0,
      air = 0,
      earth = 0,
      spirit = 0,
      chaos = 0;
    const total = drawnCards.length || 1;
    drawnCards.forEach(({ card, isReversed }) => {
      const arcana = card.arcana?.toLowerCase() || "";
      const element = card.element?.toLowerCase() || "";
      if (arcana.startsWith("major")) spirit += 1;
      else {
        if (element.includes("fire") || element.includes("wands")) fire += 1;
        if (element.includes("water") || element.includes("cups")) water += 1;
        if (element.includes("air") || element.includes("swords")) air += 1;
        if (element.includes("earth") || element.includes("pentacles"))
          earth += 1;
      }
      if (isReversed) chaos += 1;
    });
    const counts = { fire, water, air, earth, spirit, chaos };
    const peakCount = Math.max(...Object.values(counts), 1);

    return {
      fire: { count: fire, total, score: fire / peakCount },
      water: { count: water, total, score: water / peakCount },
      air: { count: air, total, score: air / peakCount },
      earth: { count: earth, total, score: earth / peakCount },
      spirit: { count: spirit, total, score: spirit / peakCount },
      chaos: { count: chaos, total, score: chaos / peakCount },
    };
  }, [drawnCards]);

  const trustPathCards = useMemo<TrustPathCard[]>(() => {
    if (!reading) {
      return [];
    }

    return reading.cards.slice(0, 3).map((card) => {
      const drawnCard = drawnCards.find(
        (item) => item.positionId === card.position_id,
      );
      const keywords = drawnCard
        ? (
            drawnCard.isReversed
              ? drawnCard.card.reversedKeywords
              : drawnCard.card.uprightKeywords
          ).slice(0, 3)
        : [];

      return {
        ...card,
        keywords,
      };
    });
  }, [drawnCards, reading]);

  const coreQuickRead = useMemo(() => {
    if (!reading) {
      return null;
    }

    const keywordCandidates = uniqueStrings([
      ...reading.themes,
      ...trustPathCards.flatMap((card) => card.keywords),
      QUESTION_TYPE_LABELS[reading.question_type],
      selectedSpread?.name ?? "",
    ]);
    const keywords = keywordCandidates.slice(0, 3);

    for (const fallback of ["留意边界", "观察现实", "保留弹性"]) {
      if (keywords.length >= 3) {
        break;
      }

      if (!keywords.includes(fallback)) {
        keywords.push(fallback);
      }
    }

    return {
      core:
        getLeadSentence(reading.synthesis, keywords)
        || `这次解读的核心落在${keywords.join("、")}。`,
      keywords,
      action:
        reading.reflective_guidance[0]
        ?? "先把这次解读转成一个现实中可以观察的小信号。",
      boundary:
        reading.confidence_note
        ?? "不要把综合推断当成唯一答案；它只是把牌面和你的问题暂时连接起来。",
    };
  }, [reading, selectedSpread?.name, trustPathCards]);

  const handleResetReading = () => {
    resetReading();
    router.push("/");
  };

  const openShareDialog = (trigger: HTMLButtonElement) => {
    shareTriggerRef.current = trigger;
    setShareDialogKey((k) => k + 1);
    setShowShareDialog(true);
  };

  const handleSaveNotes = async () => {
    if (!currentHistoryEntryId) {
      return;
    }

    const trimmedNotes = notes.trim();
    if (!trimmedNotes || trimmedNotes === savedNotes.trim()) {
      return;
    }

    setNoteSaveStatus('saving');

    try {
      const result = await updateHistoryNotes(currentHistoryEntryId, trimmedNotes);
      setNoteSaveStatus(result === "saved_to_browser" ? "saved-local" : "saved");

      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }

      saveTimerRef.current = setTimeout(() => {
        setNoteSaveStatus('idle');
        saveTimerRef.current = null;
      }, 2000);
    } catch {
      setNoteSaveStatus('error');
    }
  };

  const handleSubmitFollowup = async () => {
    if (!reading || !areFollowupAnswersValid) {
      return;
    }

    const answers: FollowupAnswer[] = followupQuestions.map((prompt, index) => ({
      question: prompt,
      answer: (activeFollowupDrafts[index] ?? "").trim(),
    }));

    shouldScrollToSynthesisRef.current = true;
    const didSubmit = await submitFollowupAnswers(answers);

    if (!didSubmit) {
      shouldScrollToSynthesisRef.current = false;
    }
  };

  const handleNotesChange = (value: string) => {
    if (!currentHistoryEntryId) {
      return;
    }

    setNoteDrafts((currentDrafts) => ({
      ...currentDrafts,
      [currentHistoryEntryId]: value,
    }));
  };

  useEffect(() => {
    if (!isHydrated || expiredDraft) {
      return;
    }

    if (!selectedSpread || !question.trim()) {
      router.replace("/");
      return;
    }

    if (drawnCards.length === 0) {
      router.replace(
        drawSource === "offline_manual" ? "/offline-draw" : "/ritual",
      );
      return;
    }

    if (!reading && !failure && !isLoading && !safetyIntercept) {
      void interpretReading();
    }
  }, [
    drawnCards.length,
    drawSource,
    expiredDraft,
    failure,
    interpretReading,
    isHydrated,
    isLoading,
    question,
    reading,
    router,
    safetyIntercept,
    selectedSpread,
  ]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isLoading) {
      return;
    }

    const timers = LOADING_STAGES.map((stage, index) =>
      window.setTimeout(() => {
        setLoadingStageIndex(index);
      }, stage.delayMs),
    );

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [isLoading]);

  useEffect(() => {
    if (
      !shouldScrollToSynthesisRef.current
      || isLoading
      || reading?.reading_phase !== "final"
    ) {
      return;
    }

    const synthesisSection = document.getElementById("reading-synthesis");

    if (!synthesisSection) {
      return;
    }

    shouldScrollToSynthesisRef.current = false;
    synthesisSection.scrollIntoView({
      behavior: getPreferredScrollBehavior(),
      block: "start",
    });
  }, [isLoading, isSoberCheckPassed, reading?.reading_id, reading?.reading_phase]);

  if (isHydrated && expiredDraft) return <ExpiredDraft />;

  if (!isHydrated || !selectedSpread || drawnCards.length === 0) {
    return null;
  }

  const isContentBlocked = Boolean(safetyIntercept || (reading?.sober_check && !isSoberCheckPassed));
  const navItems = READING_NAV_ITEMS.filter((item) => {
    if (!reading || isContentBlocked) {
      return false;
    }

    switch (item.id) {
      case "reading-guidance":
        return reading.reflective_guidance.length > 0;
      case "reading-followup":
        return isInitialAwaitingFollowup || reading.follow_up_questions.length > 0;
      case "reading-radar":
        return drawnCards.length > 0;
      case "reading-feedback":
        return isCompletedReading;
      case "reading-notes":
        return Boolean(currentHistoryEntry);
      default:
        return true;
    }
  });
  const chapterLabels = getReadingChapterLabels(navItems.map((item) => item.id));

  return (
    <ReadingLayout
      sidebar={
        <ReadingSidebar
          spreadName={selectedSpread.name}
          navItems={navItems}
          coreMessage={isContentBlocked ? null : coreQuickRead?.core ?? null}
        />
      }
    >
      <ReadingHero
        phase={reading?.reading_phase ?? null}
        question={question}
        questionType={reading?.question_type ?? null}
        spreadName={selectedSpread.name}
        isOffline={drawSource === "offline_manual"}
      />

      {isLoading && !isInitialAwaitingFollowup ? (
        <LoadingState stageIndex={loadingStageIndex} />
      ) : safetyIntercept ? (
        <SafetyIntercept
          reason={safetyIntercept.reason}
          referralLinks={safetyIntercept.referral_links}
        />
      ) : failure?.phase === "initial" ? (
        <ErrorState failure={failure} onRetry={() => void interpretReading()} />
      ) : reading ? (
        reading.sober_check && !isSoberCheckPassed ? (
          <SoberCheckGate
            prompt={reading.sober_check}
            input={soberInput}
            isValid={isSoberInputValid}
            onInputChange={(value) =>
              setSoberGate({
                readingId: activeReadingId,
                input: value,
                isPassed: false,
              })
            }
            onConfirm={() =>
              setSoberGate({
                readingId: activeReadingId,
                input: soberInput,
                isPassed: true,
              })
            }
          />
        ) : (
          <div
            className={cn(
              "space-y-10",
              reading.presentation_mode === "void_narrative" &&
                "space-y-16 lg:px-4",
              reading.presentation_mode === "sober_anchor" &&
                "[&_.card-hero-glow]:shadow-none",
            )}
          >
            {historySyncError ? (
              <div className="flex items-center justify-between gap-3 rounded border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">
                <span>{historySyncError}</span>
                {!historySyncError.startsWith("本机保存失败") ? (
                  <button type="button" className="underline" onClick={() => void retryHistorySync()}>重试同步</button>
                ) : null}
              </div>
            ) : null}
            <MobileReadingNav navItems={navItems} />

            <SpreadHeroGrid
              spreadId={selectedSpread.id}
              spreadName={selectedSpread.name}
              spreadNote={
                spreadExperience?.revealFocus
                ?? spreadExperience?.readingMechanism
                ?? "牌阵按权威位置组织本轮牌面。"
              }
              drawnCards={drawnCards}
              positionNames={selectedSpread.positions.map(
                (position) => position.name,
              )}
              chapterLabel={chapterLabels["reading-spread"]}
            />

            {coreQuickRead ? (
              <CoreMessage
                completedReadingId={isCompletedReading ? activeReadingId : null}
                quickRead={coreQuickRead}
                chapterLabel={chapterLabels["reading-quick"]}
              />
            ) : null}

            <CardByCardSection
              readingCards={reading.cards}
              drawnCards={drawnCards}
              chapterLabel={chapterLabels["reading-cards"]}
            />

            <SynthesisSection
              completedReadingId={isCompletedReading ? activeReadingId : null}
              synthesis={reading.synthesis}
              chapterLabel={chapterLabels["reading-synthesis"]}
            />

            <EvidencePanel
              question={question}
              reading={reading}
              spreadName={selectedSpread.name}
              drawSourceLabel={drawSource === "offline_manual" ? "线下录入" : "线上随机洗牌"}
              trustPathCards={trustPathCards}
              spreadExperience={spreadExperience}
              continuitySource={continuitySource}
              chapterLabel={chapterLabels["reading-evidence"]}
            />

            <GuidanceSection
              guidance={reading.reflective_guidance}
              chapterLabel={chapterLabels["reading-guidance"]}
            />

            {!isInitialAwaitingFollowup && reading.follow_up_questions.length > 0 ? (
              <FollowupSection
                readingId={reading.reading_id}
                readingPhase={reading.reading_phase}
                questions={reading.follow_up_questions}
                answers={reading.followup_answers}
                chapterLabel={chapterLabels["reading-followup"]}
              />
            ) : null}

            {isInitialAwaitingFollowup ? (
              <FollowupAnswerFormSection
                readingId={reading.reading_id}
                questions={followupQuestions}
                drafts={activeFollowupDrafts}
                isValid={areFollowupAnswersValid}
                isLoading={isLoading}
                onDraftChange={updateFollowupDraft}
                retry={failure?.phase === "final" ? (
                  <ErrorState failure={failure} canSubmit={areFollowupAnswersValid} onRetry={() => void handleSubmitFollowup()} />
                ) : undefined}
                onSubmit={() => void handleSubmitFollowup()}
                chapterLabel={chapterLabels["reading-followup"]}
              />
            ) : null}

            {drawnCards.length > 0 ? (
              <EnergyRadarSection
                values={radarValues}
                chapterLabel={chapterLabels["reading-radar"]}
              />
            ) : null}

            {isCompletedReading ? (
              <div className="space-y-7">
                <ReadingFeedback
                  key={reading.reading_id}
                  readingId={reading.reading_id}
                  chapterLabel={chapterLabels["reading-feedback"]}
                />
                <SharePrompt onShare={openShareDialog} />
                <BoundaryNote
                  safetyNote={reading.safety_note}
                  confidenceNote={reading.confidence_note}
                />
              </div>
            ) : (
              <BoundaryNote
                safetyNote={reading.safety_note}
                confidenceNote={reading.confidence_note}
              />
            )}

            {currentHistoryEntry ? (
              <NotesSection
                value={notes}
                status={noteSaveStatus}
                onChange={handleNotesChange}
                onSave={handleSaveNotes}
                chapterLabel={chapterLabels["reading-notes"]}
              />
            ) : null}

            <ReadingFooter
              onReset={handleResetReading}
              onShare={isCompletedReading ? openShareDialog : undefined}
            />

            {isCompletedReading && reading ? (
              <ReadingShareDialog
                key={reading.reading_id + "-" + shareDialogKey}
                reading={reading}
                drawnCards={drawnCards}
                open={showShareDialog}
                returnFocusRef={shareTriggerRef}
                onOpenChange={setShowShareDialog}
              />
            ) : null}
          </div>
        )
      ) : null}
    </ReadingLayout>
  );
}
