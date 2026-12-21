"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getAllSpreads } from "@aethertarot/domain-tarot";
import type { DrawnCard } from "@aethertarot/shared-types";
import { drawCardsForSpread } from "@/lib/tarotDraw";
import { getQuickReadingTarget } from "@/lib/quickReadingFlow";
import { beginGrowthReadingFlow } from "@/lib/growth-attribution";
import { useReading } from "@/context/ReadingContext";
import IntroCover from "../IntroCover";
import QuickDrawOverlay from "../QuickDrawOverlay";

const singleSpread = getAllSpreads().find((spread) => spread.id === "single");

interface IntroSectionProps {
  anonymousDailyReadingLimit: number;
}

export default function IntroSection({ anonymousDailyReadingLimit }: IntroSectionProps) {
  const router = useRouter();
  const {
    setQuestion,
    setSelectedSpread,
    setAgentProfile,
    setDrawSource,
    completeRitual,
  } = useReading();

  const [drawnCard, setDrawnCard] = useState<DrawnCard | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);
  const quickDrawTriggerRef = useRef<HTMLButtonElement>(null);

  const handleDrawClick = () => {
    if (drawnCard || isNavigating || !singleSpread) return;
    const [card] = drawCardsForSpread(singleSpread.positions);
    if (card) setDrawnCard(card);
  };

  const handleDeepReading = useCallback((flowId: string | null) => {
    if (isNavigating || !drawnCard || !singleSpread) return;
    setIsNavigating(true);
    const target = getQuickReadingTarget();
    setQuestion(target.question, target.source);
    setAgentProfile("lite");
    setDrawSource("digital_random");
    setSelectedSpread(singleSpread);
    beginGrowthReadingFlow(flowId);
    completeRitual([drawnCard]);
    router.push(target.path);
  }, [
    isNavigating,
    drawnCard,
    setQuestion,
    setAgentProfile,
    setDrawSource,
    setSelectedSpread,
    completeRitual,
    router,
  ]);

  return (
    <>
      <IntroCover
        triggerRef={quickDrawTriggerRef}
        onDraw={handleDrawClick}
        isNavigating={isNavigating}
      />

      <QuickDrawOverlay
        origin="home"
        anonymousDailyReadingLimit={anonymousDailyReadingLimit}
        drawnCard={drawnCard}
        triggerRef={quickDrawTriggerRef}
        onClose={() => setDrawnCard(null)}
        onDeepReading={handleDeepReading}
      />
    </>
  );
}
