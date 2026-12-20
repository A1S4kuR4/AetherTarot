"use client";

import { useEffect, useRef, useState } from "react";
import { trackGrowthFeedbackSubmitted } from "@/lib/growth-attribution";
import { FeedbackSection } from "./FeedbackSection";
import type { FeedbackLabel } from "./constants";

// The parent keys this form by reading ID, including when switching history.
export function ReadingFeedback({ readingId, chapterLabel }: {
  readingId: string;
  chapterLabel?: string;
}) {
  const [labels, setLabels] = useState<FeedbackLabel[]>([]);
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const pending = useRef<AbortController | null>(null);

  useEffect(() => () => pending.current?.abort(), []);

  const submit = async () => {
    if (!labels.length || pending.current || status === "sent") return;
    const controller = new AbortController();
    pending.current = controller;
    setStatus("sending");
    try {
      const response = await fetch("/api/reading-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          reading_id: readingId,
          labels,
          note: note.trim() || undefined,
          replay_consent: consent,
        }),
      });
      const result = await response.json() as { ok?: boolean; duplicate?: boolean };
      if (!response.ok || result?.ok !== true) throw new Error();
      if (controller.signal.aborted) return;
      setStatus("sent");
      if (!result.duplicate) trackGrowthFeedbackSubmitted(readingId);
    } catch {
      if (!controller.signal.aborted) setStatus("failed");
    } finally {
      pending.current = null;
    }
  };

  return (
    <FeedbackSection
      labels={labels}
      note={note}
      replayConsent={consent}
      isSubmitted={status === "sent"}
      isSubmitting={status === "sending"}
      error={status === "failed" ? "反馈暂未提交，请稍后重试。" : null}
      onToggleLabel={(label) => setLabels((current) => current.includes(label)
        ? current.filter((item) => item !== label) : [...current, label])}
      onNoteChange={setNote}
      onReplayConsentChange={setConsent}
      onSubmit={() => void submit()}
      chapterLabel={chapterLabel}
    />
  );
}
