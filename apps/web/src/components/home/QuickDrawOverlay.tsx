"use client";

import {
  type RefObject,
  type SyntheticEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { m, AnimatePresence, useReducedMotion } from "motion/react";
import Image from "next/image";
import type { DrawnCard } from "@aethertarot/shared-types";
import LegacyIcon from "@/components/ui/LegacyIcon";
import { useReading } from "@/context/ReadingContext";
import { getRevealCardImageUrl } from "@/lib/card-assets";
import { buildLocalQuickAnalysis } from "@/lib/quickAnalysis";

import { useFirstVisible } from "@/lib/use-first-visible";
import {
  createGrowthQuickDrawFlow,
  trackGrowthQuickDrawFlipped,
  trackGrowthQuickDrawVisible,
} from "@/lib/growth-attribution";

type Phase = "card-back" | "flipping" | "revealed";

type QuickDrawOverlayProps = {
  anonymousDailyReadingLimit: number;
  drawnCard: DrawnCard | null;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  origin: "home" | "new";
  onDeepReading: (flowId: string | null) => void;
};

export default function QuickDrawOverlay({
  anonymousDailyReadingLimit,
  drawnCard,
  triggerRef,
  onClose,
  origin,
  onDeepReading,
}: QuickDrawOverlayProps) {
  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence onExitComplete={() => triggerRef.current?.focus({ preventScroll: true })}>
      {drawnCard && (
        <QuickDrawOverlayContent
          drawnCard={drawnCard}
          anonymousDailyReadingLimit={anonymousDailyReadingLimit}
          onClose={onClose}
          origin={origin}
          onDeepReading={onDeepReading}
        />
      )}
    </AnimatePresence>,
    document.body,
  );
}

function QuickDrawOverlayContent({
  drawnCard,
  anonymousDailyReadingLimit,
  onClose,
  origin,
  onDeepReading,
}: Omit<QuickDrawOverlayProps, "drawnCard" | "triggerRef"> & { drawnCard: DrawnCard }) {
  const { isGuest } = useReading();
  const reduceMotion = useReducedMotion();
  const [phase, setPhase] = useState<Phase>("card-back");
  const [flowId, setFlowId] = useState<string | null>(null);
  const revealedId = phase === "revealed" ? flowId : null;
  const cardRef = useFirstVisible<HTMLButtonElement>(revealedId, trackGrowthQuickDrawFlipped);
  const coreRef = useFirstVisible<HTMLParagraphElement>(revealedId, trackGrowthQuickDrawVisible);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const privacyRef = useRef<HTMLAnchorElement>(null);
  const revealTimerRef = useRef(0);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const handleClose = useCallback(() => onCloseRef.current(), []);

  // Keep the modal claim true for keyboard and assistive-technology users.
  useEffect(() => {
    closeButtonRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClose();
        return;
      }

      if (e.key === "Tab" && dialogRef.current) {
        if (document.activeElement === titleRef.current) {
          e.preventDefault();
          (e.shiftKey ? closeButtonRef : privacyRef).current?.focus();
          return;
        }

        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) return;

        const activeIndex = focusable.indexOf(
          document.activeElement as HTMLElement,
        );
        if (e.shiftKey && activeIndex <= 0) {
          e.preventDefault();
          focusable[focusable.length - 1].focus();
        } else if (
          !e.shiftKey
          && (activeIndex === -1 || activeIndex === focusable.length - 1)
        ) {
          e.preventDefault();
          focusable[0].focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleClose]);

  // Lock body scroll when overlay is open
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
      if (revealTimerRef.current) {
        window.clearTimeout(revealTimerRef.current);
      }
    };
  }, []);

  const handleCardClick = useCallback(() => {
    if (phase !== "card-back") return;
    setFlowId(createGrowthQuickDrawFlow(origin));

    if (reduceMotion) {
      setPhase("revealed");
      return;
    }

    setPhase("flipping");
    // After flip animation completes, transition to revealed
    revealTimerRef.current = window.setTimeout(() => {
      revealTimerRef.current = 0;
      setPhase("revealed");
    }, 850);
  }, [origin, phase, reduceMotion]);

  useEffect(() => {
    if (phase !== "revealed") return;
    const frame = window.requestAnimationFrame(() => titleRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [phase]);

  const { card, isReversed } = drawnCard;
  const { keywords, core, action } = buildLocalQuickAnalysis(drawnCard);

  const isFlipped = phase === "flipping" || phase === "revealed";
  const isRevealed = phase === "revealed";

  return (
    <m.div
      key="quick-draw-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.35, ease: "easeOut" }}
      className="fixed inset-0 z-[80] overflow-y-auto overscroll-contain md:flex md:items-start bg-ink/60 p-0 [scrollbar-width:none] backdrop-blur-[3px] [&::-webkit-scrollbar]:hidden md:p-9"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="当下之镜"
        className="relative min-h-[100dvh] w-full bg-paper-raised shadow-[0_24px_58px_rgba(24,23,19,0.28)] md:h-[clamp(360px,calc(100dvh-72px),760px)] md:m-auto md:min-h-0 md:max-w-[1120px] md:overflow-hidden"
      >
        <div className="sticky inset-x-0 top-0 z-20 flex items-center justify-between border-t-4 border-terracotta bg-paper-muted px-4 py-1 md:pointer-events-none md:absolute md:bg-transparent md:pl-8 md:pr-5 md:pt-4">
          <span className="font-mono text-xs font-semibold tracking-[0.16em] text-terracotta-ink">当下之镜</span>
          <m.button
            ref={closeButtonRef}
            type="button"
            onClick={handleClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: reduceMotion ? 0 : 0.2 }}
            className="pointer-events-auto flex h-11 w-11 rounded-full bg-paper-raised items-center justify-center text-text-muted transition-colors hover:text-terracotta focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo"
            aria-label="关闭当下之镜"
          >
            <LegacyIcon name="close" className="text-2xl" />
          </m.button>
        </div>

        <div className={`min-h-[calc(100dvh-3.5rem)] md:h-full md:min-h-0 ${isRevealed ? "md:grid md:grid-cols-[minmax(300px,0.86fr)_minmax(0,1.14fr)]" : "flex items-center justify-center"}`}>
          <section
            className={`relative flex flex-col items-center justify-center bg-paper-muted px-7 md:min-h-0 md:px-11 ${isRevealed ? "pb-5 pt-1 md:h-full md:py-10" : "min-h-[calc(100dvh-3.5rem)] w-full gap-4 pb-8 pt-4 md:h-full md:min-h-0 md:pt-16"}`}
            aria-label="抽到的塔罗牌"
          >
            <m.div
              initial={reduceMotion ? false : { scale: 0.92, opacity: 0, y: 24 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1], delay: 0.12 }}
              className="perspective-card shrink-0"
            >
              <button
                type="button"
                onClick={handleCardClick}
                ref={cardRef}
                disabled={phase !== "card-back"}
                className="block cursor-pointer rounded-[12px] disabled:cursor-default focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo"
                aria-label={phase === "card-back" ? "翻开牌面" : "塔罗牌"}
              >
                <div
                  className={`card-flip-inner relative aspect-[1/1.7] w-auto rounded-[12px] ${isRevealed ? "h-[clamp(9rem,26dvh,15rem)] md:h-[min(48dvh,25rem)]" : "h-[min(44dvh,98vw,27rem)]"} ${
                    isFlipped ? "[transform:rotateY(180deg)]" : ""
                  }`}
                >
                  <div className="card-flip-face overflow-hidden rounded-[12px] shadow-[0_15px_30px_rgba(24,23,19,0.22)]">
                    <Image
                      src="/cardsV2/back.png"
                      alt="塔罗牌背面"
                      width={500}
                      height={850}
                      loading="eager"
                      sizes="(max-width: 767px) 220px, 270px"
                      quality={80}
                      className="h-full w-full rounded-[12px] object-cover"
                    />
                  </div>
                  <div className="card-flip-face card-flip-front overflow-hidden rounded-[12px] shadow-[0_15px_30px_rgba(24,23,19,0.22)]">
                    <Image
                      src={getRevealCardImageUrl(card.imageUrl)}
                      alt={card.name}
                      width={500}
                      height={850}
                      loading="eager"
                      unoptimized
                      onError={(event: SyntheticEvent<HTMLImageElement>) => {
                        event.currentTarget.src = card.imageUrl;
                      }}
                      className={`h-full w-full rounded-[12px] object-cover ${isReversed ? "rotate-180" : ""}`}
                    />
                  </div>
                </div>
              </button>
            </m.div>
            {phase === "card-back" && (
              <div className="flex flex-col items-center">
                <p className="max-w-[18rem] text-center font-serif text-sm italic leading-relaxed text-text-muted">
                  请在安静里停留片刻。
                </p>
                <button
                  type="button"
                  onClick={handleCardClick}
                  className="min-h-11 font-sans text-sm font-medium tracking-[0.1em] text-terracotta-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo"
                >
                  点击卡牌，翻开牌面
                </button>
              </div>
            )}
          </section>

          <AnimatePresence>
            {isRevealed && (
              <m.section
                key="card-info"
                initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4, delay: 0.08, ease: "easeOut" }}
                className="px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-10 md:overflow-y-auto md:pl-[clamp(2rem,5vw,4.625rem)] md:pr-[4.5rem] md:pb-8 md:pt-16 md:[scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                aria-labelledby="quick-draw-card-title"
              >
                <div className="mx-auto max-w-[34rem]">
                  <h2
                    ref={titleRef}
                    id="quick-draw-card-title"
                    tabIndex={-1}
                    className="mb-1 scroll-mt-20 font-serif text-[clamp(2.1rem,4vw,3.1rem)] font-semibold leading-tight tracking-[-0.03em] text-ink outline-none"
                  >
                    {card.name}
                  </h2>
                  <p className="mb-3 text-sm tracking-[0.06em] text-text-muted">{card.englishName}</p>
                  <span className={`inline-block font-serif text-sm ${isReversed ? "border-t-2 border-indigo pt-2 text-indigo-ink" : "border-b-2 border-terracotta pb-2 text-terracotta-ink"}`}>
                    {isReversed ? "逆位 · REVERSED" : "正位 · UPRIGHT"}
                  </span>

                  {keywords.length > 0 && (
                    <div className="my-4 flex flex-wrap gap-x-4 gap-y-1 border-y border-paper-border py-3 font-serif text-sm text-text-muted">
                      {keywords.map((keyword) => (
                        <span key={keyword} className="before:mr-2 before:text-terracotta before:content-['·']">
                          {keyword}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="font-serif text-[1.0625rem] leading-[1.8] text-text-body">
                    <p ref={coreRef} className="mb-4 font-semibold text-ink">{core}</p>
                    <aside className="mt-6 border-l border-terracotta pl-4 text-terracotta-ink">
                      <span className="mb-1 block font-mono text-xs font-semibold tracking-[0.11em]">今天可以试试</span>
                      <p className="italic">{action}</p>
                    </aside>
                  </div>

                  <p className="mt-5 border-t border-paper-border pt-4 text-sm leading-relaxed text-text-body">
                    {isGuest
                      ? `继续解读将使用 1 次 AI 额度，游客每日最多 ${anonymousDailyReadingLimit} 次。`
                      : "普通账号每次初读使用 1 次 AI 额度。"}{" "}
                    <a ref={privacyRef} tabIndex={0} href="/privacy" target="_blank" rel="noopener noreferrer" className="whitespace-nowrap underline underline-offset-4">使用与隐私说明</a>
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
                    <m.button
                      type="button"
                      onClick={() => onDeepReading(flowId)}
                      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.3, duration: 0.3 }}
                      className="inline-flex min-h-12 items-center gap-3 bg-terracotta-ink px-5 py-3 font-serif text-base text-paper transition-colors hover:bg-terracotta-active focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo"
                    >
                      <span>继续 AI 解读</span>
                      <LegacyIcon name="arrow_forward" className="text-base" />
                    </m.button>
                    <button
                      type="button"
                      onClick={handleClose}
                      className="inline-flex min-h-11 items-center text-sm text-text-muted underline decoration-paper-border underline-offset-4 transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo"
                    >
                      先停在这里
                    </button>
                  </div>
                </div>
              </m.section>
            )}
          </AnimatePresence>
        </div>
      </div>
    </m.div>
  );
}
