"use client";

import { useFirstVisible } from "@/lib/use-first-visible";
import { trackGrowthReadingVisible } from "@/lib/growth-attribution";
import { ChapterNumber } from "./ChapterNumber";

interface CoreMessageProps {
  completedReadingId: string | null;
  lead: string;
  chapterLabel?: string;
}

export function CoreMessage({ lead, chapterLabel, completedReadingId }: CoreMessageProps) {
  const paragraphRef = useFirstVisible<HTMLParagraphElement>(completedReadingId, trackGrowthReadingVisible);
  return (
    <section id="reading-quick" className="scroll-mt-32" aria-label="当下的关键启示">
      <ChapterNumber value={chapterLabel} />
      <h2 className="reading-section-title">当下的关键启示</h2>
      <p ref={paragraphRef} className="manuscript-drop-cap mt-5 max-w-[38rem] font-serif text-[21px] leading-[1.65] text-ink md:text-[24px] md:leading-[1.6]">
        {lead}
      </p>
    </section>
  );
}
