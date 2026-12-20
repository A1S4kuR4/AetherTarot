"use client";

import Image from "next/image";
import Link from "next/link";
import { getRevealCardImageUrl } from "@/lib/card-assets";
import { useEffect, useState } from "react";
import type { DrawnCard } from "@aethertarot/shared-types";
import { buildLocalQuickAnalysis } from "@/lib/quickAnalysis";
import { permitsLocalHint, permitsRetry, type ReadingFailure } from "@/lib/reading-recovery";

const copy = {
  daily: ["今天的 AI 解读额度已用完", "额度恢复后可以继续。"],
  rate: ["请求有些频繁", "请稍等片刻再试，无需重新抽牌。"],
  busy: ["解读服务正忙", "上一条请求可能仍在处理，请稍后再试。"],
  timeout: ["等待解读超时", "还没有收到完整结果，请检查网络后重试。"],
  network: ["网络连接中断", "恢复连接后可以继续。"],
  service: ["解读服务暂时不可用", "请稍后再试。"],
  review: ["暂时无法完成安全审核", "本次内容暂不展示。稍后可以重新审核。"],
  expired: ["这次初读已失效或已完成", "请先查看历史记录。如需重新提问，请开始新的解读。"],
  access: ["无法访问这次解读", "请确认当前登录身份，再查看自己的历史记录。"],
  invalid: ["无法继续这次解读", "请返回检查问题和牌阵。"],
} satisfies Record<ReadingFailure["kind"], [string, string]>;

export function ExpiredDraft() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-32 text-ink">
      <h1 className="font-serif text-2xl">这份解读草稿已过期或无法恢复</h1>
      <p className="my-5 text-text-body">没有重新发送请求。你可以查看已完成的解读，或重新开始。</p>
      <Link href="/new" className="btn-primary">重新开始</Link>
      <Link href="/history" className="ml-6 underline">查看历史</Link>
    </main>
  );
}

function LocalHint({ drawn }: { drawn: DrawnCard }) {
  const hint = buildLocalQuickAnalysis(drawn);
  return (
    <section className="mt-7 border-t border-paper-border pt-6 leading-8 text-text-body" aria-label="本地牌义提示">
      <div className="mb-4 flex items-center gap-5">
        <Image
          src={getRevealCardImageUrl(drawn.card.imageUrl)}
          alt={drawn.card.name} width={84} height={143} unoptimized
          className={drawn.isReversed ? "rotate-180 rounded-md" : "rounded-md"}
        />
        <div>
          <h3 className="font-serif text-xl text-ink">{drawn.card.name} · {drawn.isReversed ? "逆位" : "正位"}</h3>
          <p className="mt-2 text-sm text-text-muted">本地牌义提示 · 不消耗 AI 额度</p>
        </div>
      </div>
      <p>{hint.core}</p>
      <p className="my-3 border-l-2 border-terracotta pl-4 text-terracotta-ink">{hint.action}</p>
      <p className="text-sm text-text-muted">{hint.boundary}</p>
    </section>
  );
}

export function ErrorState({ failure, onRetry, drawn, canSubmit = true }: {
  failure: ReadingFailure;
  onRetry: () => void;
  drawn?: DrawnCard;
  canSubmit?: boolean;
}) {
  const { kind, phase, retryAt } = failure;
  const [now, setNow] = useState(() => Date.now());
  const [title, description] = copy[kind];
  const retryable = permitsRetry(failure);
  const seconds = retryAt ? Math.max(0, Math.ceil((retryAt - now) / 1000)) : 0;
  const waiting = seconds > 0;

  useEffect(() => {
    if (!retryAt || !waiting) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [retryAt, waiting]);

  return (
    <div className="border-y border-terracotta/40 py-6" data-phase={phase} data-testid="reading-failure">
      <div role="alert">
        <h2 className="font-serif text-2xl text-ink">{title}</h2>
        <p className="mt-3 leading-relaxed text-text-body">
          {description}
          {retryable && (phase === "final" ? "初读和已填答案仍在，重试只会整合这次回答。" : "本次牌阵已保留。")}
        </p>
      </div>
      {retryable && retryAt && waiting && (
        <p className="mt-3 text-sm text-terracotta-ink">
          预计 {new Date(retryAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })} 可重试（本地时间）
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
        {retryable && (
          <button
            type="button" onClick={onRetry} disabled={waiting || !canSubmit}
            className="btn-primary min-h-11 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {phase === "final" ? "重试整合" : "重新尝试"}
            {waiting && seconds <= 90 && <span aria-hidden>（{seconds} 秒）</span>}
          </button>
        )}
        {(kind === "expired" || kind === "access") && <Link href="/history" className="py-3 underline">查看历史</Link>}
        <Link href="/new" className="py-3 text-sm text-text-body underline underline-offset-4">
          {retryable ? "返回提问" : "重新提问"}
        </Link>
        {drawn && <Link href="/" className="py-3 text-sm underline">返回首页</Link>}
      </div>
      {drawn && permitsLocalHint(failure) && <LocalHint drawn={drawn} />}
    </div>
  );
}
