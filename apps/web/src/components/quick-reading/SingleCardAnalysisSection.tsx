"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import CardImage from "@/components/ui/CardImage";
import type { DrawnCard, ReadingCardResult } from "@aethertarot/shared-types";

interface SingleCardAnalysisSectionProps {
  readingCard: ReadingCardResult;
  drawnCard: DrawnCard;
}

export function SingleCardAnalysisSection({
  readingCard,
  drawnCard,
}: SingleCardAnalysisSectionProps) {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const evidenceKeywords = (
    drawnCard.isReversed
      ? drawnCard.card.reversedKeywords
      : drawnCard.card.uprightKeywords
  ).filter((keyword) => keyword.trim()).slice(0, 3);

  return (
    <section id="reading-cards" className="reading-card scroll-mt-32 space-y-5">
      <div>
        <p className="font-sans text-[11px] font-medium uppercase tracking-[0.15em] text-text-muted">
          单牌
        </p>
        <h2 className="mt-1 font-serif text-2xl text-ink">牌面解析</h2>
      </div>
      <motion.article
        initial={shouldReduceMotion ? false : { opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-50px" }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="border-t border-paper-border pt-6"
      >
        <div className="flex flex-col gap-6 md:flex-row md:items-start">
          <div className="mx-auto w-[140px] shrink-0 overflow-hidden rounded-card-md border border-paper-border shadow-sm md:mx-0 md:w-[180px]">
            <CardImage
              src={drawnCard.card.thumbnailUrl ?? drawnCard.card.imageUrl}
              alt={drawnCard.card.name}
              sizes="(min-width: 768px) 180px, 140px"
              quality={75}
              isReversed={drawnCard.isReversed}
            />
          </div>
          <div className="min-w-0 flex-1 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip-warm text-[10px]">{readingCard.position}</span>
              <span className="font-sans text-[11px] font-medium text-text-muted">
                {readingCard.orientation === "reversed" ? "逆位" : "正位"}
              </span>
            </div>
            <div>
              <h3 className="font-serif text-xl text-ink">
                <Link
                  href={`/encyclopedia?card=${encodeURIComponent(readingCard.card_id)}`}
                  className="inline-flex min-h-11 items-center underline-offset-4 transition hover:text-terracotta hover:underline"
                >
                  {readingCard.name}
                </Link>
              </h3>
              <p className="text-sm text-text-muted">{readingCard.english_name}</p>
            </div>
            {evidenceKeywords.length > 0 && (
              <p className="font-serif text-sm leading-relaxed text-text-muted">
                {evidenceKeywords.join(" · ")}
              </p>
            )}
            <p className="whitespace-pre-line font-serif text-lg leading-[1.85] text-text-body">
              {readingCard.interpretation}
            </p>
          </div>
        </div>
      </motion.article>
    </section>
  );
}
