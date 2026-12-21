"use client";

import { useReading } from "@/context/ReadingContext";

export function HistoryStatus() {
  const { isGuest, history, historyStatus, retryHistoryLoad } = useReading();
  const showStorageNotice = isGuest && (history.length > 0 || historyStatus === "error");
  if (!showStorageNotice && historyStatus === "ready") return null;
  return (
    <div className="space-y-3 border-l border-paper-border pl-4 text-sm leading-6 text-text-body">
      {showStorageNotice && <p>游客的解读和手记仅保存在当前浏览器。清除网站数据后将无法找回。</p>}
      {historyStatus === "loading" && <p role="status">正在读取历史记录…</p>}
      {historyStatus === "error" && (
        <div className="flex flex-wrap items-center gap-x-5">
          <p role="alert">{isGuest
            ? "暂时无法读取本机历史。请检查浏览器的存储权限，保留原有数据。"
            : "账号历史暂时无法读取。请检查网络或登录状态。"}</p>
          <button type="button" onClick={() => void retryHistoryLoad()}
            className="min-h-11 text-terracotta-ink underline underline-offset-4">
            重新读取
          </button>
        </div>
      )}
    </div>
  );
}
