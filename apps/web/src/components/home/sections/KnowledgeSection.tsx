"use client";

import { m } from "motion/react";

export default function KnowledgeSection() {
  return (
    <section
      id="symbolism"
      className="flex min-h-[calc(100dvh-4rem)] w-full items-center px-6 py-14 sm:px-10 lg:h-full lg:min-h-0 lg:px-16 lg:py-10"
    >
      <m.div
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.55, ease: "easeOut" }}
        className="mx-auto w-full max-w-[1120px]"
      >
        <span className="mb-3 block font-mono text-xs font-semibold tracking-[0.2em] text-terracotta">
          CHAPTER II
        </span>
        <h2 className="mb-8 font-serif text-[clamp(2.25rem,4vw,3.5rem)] font-semibold leading-[1.16] tracking-[-0.03em] text-ink">
          灵魂的 78 个切面
        </h2>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,2.2fr)_minmax(13rem,1fr)] lg:gap-16">
          <div className="max-w-[44rem] font-serif text-lg leading-[1.9] text-text-body">
            <h3 className="mb-4 font-serif text-2xl font-semibold text-ink">大阿尔卡纳 · Major Arcana</h3>
            <p className="mb-9">
              从「愚者」到「世界」，22 张牌描绘了出发、选择、改变与完成。你可以从画面里找一处熟悉的细节，想想自己正走到哪里。
            </p>
            <h3 className="mb-4 font-serif text-2xl font-semibold text-ink">小阿尔卡纳 · Minor Arcana</h3>
            <p>
              另外 56 张牌分为四组，贴近日常生活。同一件烦心事，可以从行动、感受、想法和手边的资源四个角度看一看。
            </p>
          </div>
          <aside className="space-y-8 self-start lg:mt-2">
            <div className="border-l border-terracotta pl-4 font-serif text-sm italic leading-relaxed text-terracotta">
              <span className="mb-1 block font-mono text-[0.7rem] not-italic font-semibold tracking-[0.12em]">MAJOR ARCANA</span>
              出发 / 选择 / 改变 / 完成
            </div>
            <div className="border-l border-terracotta pl-4 font-serif text-sm italic leading-relaxed text-terracotta">
              <span className="mb-1 block font-mono text-[0.7rem] not-italic font-semibold tracking-[0.12em]">MINOR ARCANA</span>
              权杖（意志）/ 圣杯（情感）/ 宝剑（逻辑）/ 星币（物质）
            </div>
          </aside>
        </div>
      </m.div>
    </section>
  );
}
