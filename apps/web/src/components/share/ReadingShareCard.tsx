"use client";

import { getRevealCardImageUrl } from "@/lib/card-assets";
import { cn } from "@/lib/utils";
import {
  getContentBudget,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
  SHARE_FIXED_COPY as copy,
  type ShareMode,
} from "./constants";
import type { ShareCardItem, ShareCardModel } from "./share-model";
import { truncateByCharBudget, truncateLinesByBudget } from "./share-image";

// The preview and PNG use the same fixed 600 × 900 sheet. Scale only the outer preview.
const PAGE_MARGIN = 44;
const COLUMN_WIDTH = SHARE_CARD_WIDTH - 2 * PAGE_MARGIN;
// The embedded serif's visible glyphs occupy about 91% of its em box.
const NOTICE_SIZE = Math.ceil((Math.min(SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT) * 0.05) / 0.91);

function orientation(card: ShareCardItem) {
  return card.orientation === "reversed" ? copy.positionReversed : copy.positionUpright;
}

function Masthead({ exportedAt }: { exportedAt: string }) {
  const date = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(exportedAt)).replaceAll("/", " . ");

  return (
    <header className="flex h-[86px] shrink-0 items-center gap-3 border-b border-[#d7cbb7] pt-[8px]">
      <svg aria-hidden="true" width="34" height="38" viewBox="0 0 34 38" className="text-terracotta-ink">
        <circle cx="17" cy="19" r="13" fill="none" stroke="currentColor" />
        <path fill="currentColor" d="M17 0C18 16 20 17 34 19C20 21 18 22 17 38C16 22 14 21 0 19C14 17 16 16 17 0Z" />
        <circle cx="17" cy="19" r="2" fill="#faf6ed" />
      </svg>
      <span className="text-[24px] leading-none tracking-[0.08em] text-ink">{copy.brand}</span>
      <span className="mt-1 text-[13px] tracking-[0.12em] text-text-muted">{copy.brandKicker}</span>
      <time className="ml-auto mt-1 font-sans text-[15px] tabular-nums tracking-[0.06em] text-text-muted">
        {date}
      </time>
    </header>
  );
}

function ShareFooter({ mode }: { mode: ShareMode }) {
  return (
    <footer className="flex h-[80px] shrink-0 items-center justify-between border-t border-[#d7cbb7] pb-[8px]">
      <span className="text-[17px] tracking-[0.08em] text-text-muted">{copy.brandUrl}</span>
      <span
        data-testid="share-ai-notice"
        role="img"
        aria-label={mode === "minimal" ? "主题由 AI 生成" : "解读由 AI 生成"}
        className="whitespace-nowrap font-normal leading-none text-[#736c60]"
        style={{ fontSize: NOTICE_SIZE }}
      >
        AI 生成
      </span>
    </footer>
  );
}

// Fine engraved lines sit behind the single card, clear of the printed text.
function Sunburst({ size }: { size: number }) {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 -translate-1/2 text-[#b68e53]"
      width={size}
      height={size}
      viewBox="-160 -160 320 320"
      fill="none"
      stroke="currentColor"
    >
      <circle r="148" strokeWidth=".7" opacity=".6" />
      <circle r="137" strokeWidth="12" strokeDasharray=".8 5.178" opacity=".55" />
      <circle r="126" strokeWidth=".8" opacity=".6" />
      <circle r="99" strokeWidth="48" strokeDasharray=".55 3.77" opacity=".45" />
      <path d="M-159 0H159M0-159V159" strokeWidth=".8" />
      <path d="M-153 0l5 -5 5 5 -5 5Z M143 0l5 -5 5 5 -5 5Z" fill="currentColor" />
    </svg>
  );
}

function CardFace({ card, width }: { card: ShareCardItem; width: number }) {
  const url = getRevealCardImageUrl(card.imageUrl);
  return (
    <div
      data-testid="share-card-face"
      className={cn(
        "relative shrink-0 overflow-hidden bg-paper-muted shadow-[0_8px_18px_rgba(51,37,16,0.18)]",
        // WebKit can clip a box shadow into a solid strip in an SVG foreignObject.
        "supports-[-webkit-nbsp-mode:space]:shadow-none supports-[-webkit-nbsp-mode:space]:drop-shadow-[0_8px_9px_rgba(51,37,16,0.18)]",
        card.isMajor && "ring-1 ring-[#af854d]/65",
      )}
      style={{ width, height: Math.round(width * 1.7), borderRadius: Math.round(width * 0.055) }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={card.name}
          loading="eager"
          decoding="sync"
          className={cn("h-full w-full object-cover", card.orientation === "reversed" && "rotate-180")}
        />
      ) : (
        <span className="flex h-full items-center justify-center text-center text-sm text-text-muted">{card.name}</span>
      )}
    </div>
  );
}

function Themes({ themes, stacked = false }: { themes: string[]; stacked?: boolean }) {
  if (!themes.length) return null;
  return (
    <div
      data-testid="reading-share-themes"
      className={cn("text-text-accent", stacked ? "text-[20px] leading-[34px]" : "text-center text-[18px] leading-[28px]")}
    >
      {stacked ? themes.map((theme, i) => (
        <div className="flex items-center gap-3" key={i}>
          <span className="size-[5px] shrink-0 rotate-45 bg-[#b78b53]" />
          <span className="truncate">{theme}</span>
        </div>
      )) : (
        <p className="line-clamp-2 wrap-anywhere">{themes.join("　·　")}</p>
      )}
    </div>
  );
}

function SingleCard({ model }: { model: ShareCardModel }) {
  const card = model.cards[0];
  const minimal = model.mode === "minimal";
  const width = minimal ? 248 : model.question || model.safetyNote ? 184 : 204;
  return (
    <div
      data-testid="reading-share-card-item"
      className={cn(
        "flex w-full items-center justify-center",
        minimal ? "flex-col gap-[30px] text-center" : "gap-[54px]",
      )}
    >
      <div className="relative">
        <Sunburst size={minimal ? 452 : width + 70} />
        <CardFace card={card} width={width} />
      </div>
      <div className={cn("relative min-w-0", minimal ? "w-full" : "flex-1")}>
        <h2
          data-testid="share-card-title"
          className="leading-[1.2] tracking-[0.045em] text-ink"
          style={{ fontSize: card.name.length > 4 ? 40 : 54 }}
        >
          {card.name}
        </h2>
        <p className="mt-2 text-[16px] uppercase leading-[22px] tracking-[0.1em] text-text-muted">
          {card.englishName}
        </p>
        <p className="mt-[18px] text-[17px] leading-[26px] text-text-body">
          <span className={card.orientation === "reversed" ? "text-indigo-ink" : "text-terracotta-ink"}>
            {orientation(card)}
          </span>
          <span className="mx-2 text-[#aa926c]">/</span>{model.spreadName}
          {card.position && card.position !== model.spreadName && <> · {card.position}</>}
        </p>
        {model.themes.length > 0 && (
          <div className={minimal ? "mt-5" : "mt-6 border-t border-[#d7cbb7] pt-5"}>
            <Themes themes={model.themes} stacked={!minimal} />
          </div>
        )}
      </div>
    </div>
  );
}

function CompactCardList({ cards }: { cards: ShareCardItem[] }) {
  return (
    <div data-testid="reading-share-card-list" className="grid grid-cols-2 gap-x-6 gap-y-[10px]">
      {cards.map((card, index) => (
        <div key={card.positionId} data-testid="reading-share-card-item" className="flex items-baseline gap-2 text-[16px] leading-[24px]">
          <span className="font-sans text-[12px] tabular-nums text-terracotta-ink">{String(index + 1).padStart(2, "0")}</span>
          <span className="min-w-0 flex-1 truncate text-text-muted">{card.position}</span>
          <span>{card.name}</span>
          <span className={cn("text-[14px] text-text-muted", card.orientation === "reversed" && "text-indigo-ink")}>
            {orientation(card)}
          </span>
        </div>
      ))}
    </div>
  );
}

// Widths correspond to 2–10 cards. Summaries at eight or more use the list.
const FACE_WIDTHS = {
  minimal: [204, 152, 126, 126, 126, 106, 106, 88, 88],
  summary: [138, 138, 62, 62, 62, 62],
};

function CardGrid({ cards, mode }: { cards: ShareCardItem[]; mode: ShareMode }) {
  const count = cards.length;
  const columns = count <= 3 ? count : Math.ceil(count / 2);
  const width = FACE_WIDTHS[mode][count - 2];
  const cell = Math.floor((COLUMN_WIDTH - (columns - 1) * 10) / columns);
  const dense = mode === "summary" && count >= 4;
  const textSize = columns === 5 ? 12 : columns === 4 ? 14 : 16;
  return (
    <div className={cn("flex flex-wrap justify-center gap-x-[10px]", dense ? "gap-y-[10px]" : "gap-y-[20px]")}>
      {cards.map((card) => (
        <figure key={card.positionId} data-testid="reading-share-card-item" className="flex flex-col items-center" style={{ width: cell }}>
          <CardFace card={card} width={width} />
          <figcaption
            className={cn("w-full text-center", dense ? "mt-1 leading-[18px]" : "mt-2 leading-[22px]")}
            style={{ fontSize: textSize }}
          >
            <p className="truncate text-text-muted" style={{ fontSize: Math.max(12, textSize - 2) }}>{card.position}</p>
            <p className="whitespace-nowrap text-ink">
              {card.name}
              <span className={cn("ml-1 text-text-muted", card.orientation === "reversed" && "text-indigo-ink")}>
                {orientation(card)}
              </span>
            </p>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

function Spread({ model }: { model: ShareCardModel }) {
  const summary = model.mode === "summary";
  return (
    <div className={cn("flex w-full flex-col", summary ? "gap-[12px]" : "gap-[26px]")}>
      <h2 data-testid="share-card-title" className="text-center text-[36px] leading-[44px] tracking-[0.06em] text-ink">
        {model.spreadName}
      </h2>
      {summary && model.cards.length >= 8
        ? <CompactCardList cards={model.cards} />
        : <CardGrid cards={model.cards} mode={model.mode} />}
      <Themes themes={model.themes} />
    </div>
  );
}

function SafetySection({ text }: { text: string }) {
  return (
    <div data-testid="reading-share-safety-note" className="mt-5 border-l-2 border-safety bg-safety-bg px-4 py-3">
      <p className="mb-1 font-sans text-[15px] leading-5 text-safety-ink">{copy.safetyLabel}</p>
      <p data-testid="reading-share-safety-note-text" className="wrap-anywhere text-[15px] leading-[23px]">
        {text}
      </p>
    </div>
  );
}

function Summary({ model }: { model: ShareCardModel }) {
  const { cards, question, synthesis, guidance, safetyNote } = model;
  const budget = getContentBudget(cards.length);
  const single = cards.length === 1;
  const compact = cards.length >= 2 && cards.length <= 7;
  const size = single ? 21 : 19;
  const lines = safetyNote ? 1 : budget.maxSynthesisLines;
  const questionLines = safetyNote ? 1 : budget.maxQuestionLines;
  // Allow for the ellipsis and Chinese punctuation at a line break.
  const excerpt = truncateByCharBudget(synthesis, lines * (Math.floor(COLUMN_WIDTH / size) - 1) - 1);
  const suggestions = safetyNote ? [] : truncateLinesByBudget(guidance, budget.maxGuidanceCount, 52);

  return (
    <section
      data-testid="reading-share-summary"
      className={cn("shrink-0 border-t border-[#d7cbb7] wrap-anywhere", compact ? "py-[18px]" : "py-[28px]")}
    >
      {question && (
        <blockquote
          className="mb-3 line-clamp-2 text-[21px] leading-[29px] text-terracotta-ink"
          style={{ WebkitLineClamp: questionLines }}
        >
          {truncateByCharBudget(question, questionLines * 23 - 1)}
        </blockquote>
      )}
      <p
        data-testid="share-card-excerpt"
        className="line-clamp-4"
        style={{ fontSize: size, lineHeight: single ? "34px" : "30px", WebkitLineClamp: lines }}
      >
        {excerpt}
      </p>
      {safetyNote && <SafetySection text={safetyNote} />}
      {suggestions.length > 0 && (
        <div
          data-testid="reading-share-guidance"
          className={cn("border-l-2 border-terracotta pl-4", compact ? "mt-4" : "mt-6")}
        >
          <p className="mb-1 font-sans text-[15px] leading-[21px] tracking-[0.09em] text-terracotta-ink">
            {copy.guidanceLabel}
          </p>
          {suggestions.map((item, i) => (
            <p className="line-clamp-2 text-[18px] leading-[26px] text-text-body" key={i}>{item}</p>
          ))}
        </div>
      )}
    </section>
  );
}

export function ReadingShareCard({ model }: { model: ShareCardModel }) {
  return (
    <div
      data-testid="reading-share-card"
      className="flex flex-col overflow-hidden bg-paper-raised font-aether-serif text-text-body"
      style={{
        width: SHARE_CARD_WIDTH,
        height: SHARE_CARD_HEIGHT,
        paddingInline: PAGE_MARGIN,
        backgroundImage: "linear-gradient(150deg, #f4edde 0%, #fcf9f1 52%, #f6f0e4 100%)",
      }}
    >
      <Masthead exportedAt={model.exportedAt} />
      <div className="flex min-h-0 flex-1 items-center justify-center">
        {model.cards.length === 1 ? <SingleCard model={model} /> : <Spread model={model} />}
      </div>
      {model.mode === "summary" && <Summary model={model} />}
      <ShareFooter mode={model.mode} />
    </div>
  );
}
