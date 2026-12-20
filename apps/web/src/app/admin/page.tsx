import { redirect } from "next/navigation";
import Link from "next/link";
import { getAdminSummary } from "@/server/beta/admin-summary";
import { isReadingServiceError } from "@/server/reading/errors";
import { 
  Activity, 
  Users, 
  CircleDollarSign, 
  Cpu, 
  CheckCircle2, 
  MessagesSquare, 
  Target,
  BarChart3,
} from "lucide-react";

export const dynamic = "force-dynamic";
type AdminSummary = Awaited<ReturnType<typeof getAdminSummary>>;

function formatCny(value: number) {
  return `￥${value.toFixed(2)}`;
}

const ERROR_CODE_LABELS: Record<string, string> = {
  "rate_limited": "触发限流",
  "provider_timeout": "模型超时",
  "provider_unavailable": "服务不可用",
  "unauthorized": "未授权",
  "forbidden": "权限不足",
  "unknown": "未知错误",
};

const FEEDBACK_LABELS: Record<string, string> = {
  "helpful": "有帮助",
  "template_like": "太模板",
  "too_agreeable": "太迎合",
  "did_not_answer": "没回答问题",
  // Historical labels remain readable in windows that span the schema change.
  "insightful": "很有启发",
  "accurate": "描述准确",
  "confusing": "令人困惑",
  "inaccurate": "不太准确",
  "too_long": "篇幅过长",
  "too_short": "篇幅过短",
};

function SummaryCard({
  label,
  value,
  icon: Icon,
  subtext,
}: {
  label: string;
  value: string | number;
  icon?: React.ElementType;
  subtext?: React.ReactNode;
}) {
  return (
    <div className="group relative overflow-hidden rounded-[20px] border border-paper-border bg-paper-raised p-6 shadow-sm transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-md">
      <div className="absolute -right-4 -top-4 opacity-[0.03] transition-transform duration-500 group-hover:scale-110 group-hover:opacity-[0.06]">
        {Icon && <Icon className="h-28 w-28" />}
      </div>
      <div className="relative z-10 flex items-center justify-between">
        <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.2em] text-text-muted">
          {label}
        </p>
        {Icon && <Icon className="h-4 w-4 text-terracotta/70" />}
      </div>
      <p className="relative z-10 mt-3 font-serif text-3xl font-medium tracking-tight text-ink drop-shadow-sm">
        {value}
      </p>
      {subtext && (
        <div className="relative z-10 mt-2 text-[10px] font-medium tracking-wide text-text-muted/80">
          {subtext}
        </div>
      )}
    </div>
  );
}

function rate(numerator: number, denominator: number) {
  return denominator ? `${(100 * numerator / denominator).toFixed(1)}%` : "暂无样本";
}

const ENTRY_LABELS: Record<string, string> = {
  home: "首页快抽", new: "提问页快抽", ritual: "完整仪式", legacy: "早期流程",
};

function GrowthFunnelTable({ summary, currentWindow }: { summary: AdminSummary; currentWindow: string }) {
  const total = summary.growthFunnel;
  const sourceRows = Object.entries(summary.growthBySource).sort(
    (a, b) => b[1].visits - a[1].visits,
  );
  const entries = Object.entries(summary.growthByEntry);
  const quickResults = entries.reduce((sum, [key, counts]) =>
    sum + (key === "home" || key === "new" ? counts.resultViews : 0), 0);

  return (
    <section id="growth" className="reading-card mt-8 scroll-mt-24 overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-paper-border/60 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-paper-muted">
              <BarChart3 className="h-5 w-5 text-terracotta/80" />
            </div>
            <h2 className="font-serif text-2xl font-medium text-ink">运营来源漏斗</h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-text-muted">
            按本时段到站会话的 UTM 来源统计，已排除 {summary.excludedVisits} 次内部测试访问。来源筛选仅影响本节。
          </p>
        </div>
        <form action="/admin#growth" className="flex max-w-full items-center gap-2 text-sm">
          <input type="hidden" name="window" value={currentWindow} />
          <select
            aria-label="运营来源"
            name="source"
            defaultValue={summary.selectedSource ?? ""}
            className="min-h-11 min-w-0 max-w-44 rounded-lg border border-paper-border bg-paper px-2 text-ink"
          >
            <option value="">全部来源</option>
            {summary.availableSources.map((source) => (
              <option key={source} value={source}>{source === "direct" ? "直接访问" : source}</option>
            ))}
          </select>
          <button className="min-h-11 shrink-0 rounded-lg border border-paper-border px-3 text-ink hover:bg-paper-muted" type="submit">
            筛选
          </button>
        </form>
      </div>

      <dl className="mt-5 grid gap-5 text-sm text-text-body sm:grid-cols-3">
        <div>
          <dt>到站后翻牌</dt>
          <dd className="mt-1 font-medium tabular-nums text-ink">
            {total.flippedSessions} / {total.visits} 会话 · {rate(total.flippedSessions, total.visits)}
          </dd>
        </div>
        <div>
          <dt>翻牌后看到 AI 正文</dt>
          <dd className="mt-1 font-medium tabular-nums text-ink">
            {quickResults} / {total.flips} 次快抽 · {rate(quickResults, total.flips)}
          </dd>
        </div>
        <div>
          <dt>看到 AI 正文后反馈</dt>
          <dd className="mt-1 font-medium tabular-nums text-ink">
            {total.feedbackSessions} / {total.resultSessions} 会话 · {rate(total.feedbackSessions, total.resultSessions)}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-xs leading-relaxed text-text-muted">
        同一会话只计一次，跨设备访问可能重复。下表按流程去重，访问和翻牌会话两列按会话去重。
      </p>
      <div className="mt-5 overflow-x-auto rounded-xl border border-paper-border/60" role="region" aria-label="来源及入口明细，可横向滚动" tabIndex={0}>
        {sourceRows.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-text-muted">暂无来源数据</p>
        ) : (
          <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
            <caption className="sr-only">按 UTM 来源及流程入口分别统计</caption>
            {[
              { title: "来源", rows: sourceRows },
              { title: "入口", rows: entries },
            ].map(({ title, rows }) => rows.length > 0 && (
              <tbody key={title}>
                <tr className="bg-paper-muted text-xs text-text-body">
                  <th scope="col" className="sticky left-0 bg-paper-muted px-3 py-3 text-left">{title}</th>
                  {["访问", "翻牌会话", "翻牌", "本地可见", "开始解读", "生成完成", "正文可见", "提交反馈", "生成图片", "下载", "系统分享"].map((label) => (
                    <th key={label} scope="col" className="px-3 py-3 font-medium">{label}</th>
                  ))}
                </tr>
                {rows.map(([key, counts]) => (
                  <tr key={key} className="border-t border-paper-border/50 text-text-body">
                    <th scope="row" className="sticky left-0 min-w-24 max-w-40 whitespace-normal break-all bg-paper-raised px-3 py-3 text-left font-medium text-ink">
                      {title === "入口" ? ENTRY_LABELS[key] : key === "direct" ? "直接访问" : key}
                    </th>
                    {[counts.visits, counts.flippedSessions, counts.flips, counts.localViews, counts.readingStarts,
                      counts.readingCompletions, counts.resultViews, counts.feedbackSubmissions, counts.images,
                      counts.downloads, counts.shares].map((value, index) => (
                      <td key={index} className="px-3 py-3">{value}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        )}
      </div>
      <p className="mt-4 text-sm leading-relaxed text-text-body">
        请求失败 {total.failed} 次 · 额度或频率受限 {total.quotaLimited} 次 · 安全拦截 {total.safetyIntercepted} 次。
        同一流程每类只记一次，重试成功后仍保留异常记录。
      </p>
      <p className="mt-2 text-xs leading-relaxed text-text-muted">
        入口仅统计发起对应流程的会话，一次访问可进入多个入口。系统分享只统计操作完成，分享回流请查看 share 来源的访问数。
      </p>
    </section>
  );
}

function KeyValueList({
  items,
  dictionary,
}: {
  items: Record<string, number>;
  dictionary?: Record<string, string>;
}) {
  const entries = Object.entries(items).sort((a, b) => b[1] - a[1]);

  if (entries.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-paper-border py-8">
        <p className="text-sm text-text-muted">暂无数据</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {entries.map(([key, value]) => (
        <div key={key} className="group flex items-center justify-between text-sm">
          <span className="font-medium text-text-body">
            {dictionary ? (dictionary[key] || key) : key}
          </span>
          <div className="mx-4 flex-1 border-b border-dashed border-paper-border/60 transition-colors group-hover:border-terracotta/30"></div>
          <span className="font-semibold text-ink">{value}</span>
        </div>
      ))}
    </div>
  );
}

function ForbiddenAdmin() {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-xl flex-col justify-center px-6 py-20">
      <section className="reading-card">
        <h1 className="font-serif text-3xl text-ink">无法访问管理后台</h1>
        <p className="mt-4 text-sm leading-relaxed text-text-body">
          当前账号没有 admin 权限。
        </p>
      </section>
    </div>
  );
}

function AdminSummaryView({
  summary,
  currentWindow,
}: {
  summary: AdminSummary;
  currentWindow: string;
}) {
  const formattedSince = new Date(summary.since).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });

  return (
    <div className="mx-auto max-w-6xl px-6 py-24 lg:px-16">
      {/* 极简网格背景装饰 */}
      <div className="fixed inset-0 -z-10 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:32px_32px]"></div>

      <header className="mb-12">
        <div className="flex items-center gap-3">
          <p className="font-sans text-[11px] font-bold uppercase tracking-[0.2em] text-terracotta/80">
            Observation Deck
          </p>
          <span className="h-px flex-1 bg-gradient-to-r from-terracotta/20 to-transparent"></span>
        </div>
        <h1 className="mt-4 font-serif text-5xl font-medium tracking-tight text-ink drop-shadow-sm">
          内测观测台
        </h1>
        <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
          <span className="chip-muted flex items-center gap-2 border border-paper-border/50 bg-paper/50 backdrop-blur-sm px-4 py-1.5 w-fit">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-terracotta opacity-75"></span>
              <span className="relative inline-flex h-2 w-2 rounded-full bg-terracotta"></span>
            </span>
            统计窗口自 {formattedSince} 开启
          </span>

          <div className="flex items-center gap-2 rounded-lg bg-paper-muted p-1 border border-paper-border/30 w-fit">
            <Link
              href="?window=1d"
              className={`inline-flex min-h-11 items-center rounded-md px-4 py-1.5 text-xs font-medium transition-colors ${currentWindow === '1d' ? 'bg-paper shadow-sm text-ink border border-paper-border/50' : 'text-text-muted hover:text-ink'}`}
            >
              今日
            </Link>
            <Link
              href="?window=7d"
              className={`inline-flex min-h-11 items-center rounded-md px-4 py-1.5 text-xs font-medium transition-colors ${currentWindow === '7d' ? 'bg-paper shadow-sm text-ink border border-paper-border/50' : 'text-text-muted hover:text-ink'}`}
            >
              近 7 日
            </Link>
            <Link
              href="?window=30d"
              className={`inline-flex min-h-11 items-center rounded-md px-4 py-1.5 text-xs font-medium transition-colors ${currentWindow === '30d' ? 'bg-paper shadow-sm text-ink border border-paper-border/50' : 'text-text-muted hover:text-ink'}`}
            >
              近 30 日
            </Link>
          </div>
        </div>
      </header>

      <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
        <SummaryCard
          label="Reading 请求"
          value={summary.readingRequests}
          icon={Activity}
          subtext={`登录: ${summary.registeredReadingRequests} | 游客: ${summary.guestReadingRequests}`}
        />
        <SummaryCard
          label="百科请求"
          value={summary.encyclopediaRequests}
          icon={Target}
          subtext={`登录: ${summary.registeredEncyclopediaRequests} | 游客: ${summary.guestEncyclopediaRequests}`}
        />
        <SummaryCard
          label="用户数"
          value={summary.activeUsers}
          icon={Users}
          subtext={`登录: ${summary.registeredUsers} | 游客: ${summary.guestUsers}`}
        />
        <SummaryCard label="估算成本" value={formatCny(summary.estimatedCostCny)} icon={CircleDollarSign} />
        <SummaryCard label="Token" value={`${summary.totalTokens} / ${summary.tokenLimit}`} icon={Cpu} />
      </section>

      <section className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="reading-card group relative overflow-hidden transition-all hover:shadow-md">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-paper-muted">
              <CheckCircle2 className="h-5 w-5 text-terracotta/80" />
            </div>
            <h2 className="font-serif text-2xl font-medium text-ink">请求成功 / 失败</h2>
          </div>
          
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-paper px-4 py-3 border border-paper-border/40">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-success"></span>
                <span>成功</span>
              </span>
              <span className="font-semibold text-success">{summary.successCount}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-paper px-4 py-3 border border-paper-border/40">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-error"></span>
                <span>失败</span>
              </span>
              <span className="font-semibold text-error">{summary.failureCount}</span>
            </div>
          </div>
          
          <div className="mt-6 border-t border-paper-border/60 pt-6">
            <p className="mb-3 text-xs leading-relaxed text-text-muted">
              Reading 与百科的幂等请求合计；不等同于用户完成的 reading 数。
            </p>
            <p className="mb-4 text-xs font-medium uppercase tracking-wider text-text-muted">失败状态分布</p>
            <KeyValueList items={summary.failureByCode} dictionary={ERROR_CODE_LABELS} />
          </div>
        </div>

        <div className="reading-card group relative overflow-hidden transition-all hover:shadow-md">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-paper-muted">
              <Activity className="h-5 w-5 text-terracotta/80" />
            </div>
            <h2 className="font-serif text-2xl font-medium text-ink">Two-stage</h2>
          </div>
          
          <div className="space-y-3 text-sm px-2">
            <div className="flex items-center justify-between border-b border-paper-border/40 pb-3 pt-1">
              <span className="text-text-body">Initial 成功</span>
              <span className="font-semibold text-ink">{summary.initialSuccess}</span>
            </div>
            <div className="flex items-center justify-between border-b border-paper-border/40 pb-3 pt-2">
              <span className="text-text-body">Final 成功</span>
              <span className="font-semibold text-ink">{summary.finalSuccess}</span>
            </div>
            <div className="flex items-center justify-between pt-3">
              <span className="font-medium text-text-strong">转化率</span>
              <span className="rounded-md bg-terracotta/10 px-2.5 py-1 text-sm font-bold text-text-accent">
                {(summary.twoStageCompletionRate * 100).toFixed(1)}%
              </span>
            </div>
          </div>
        </div>

        <div className="reading-card group relative overflow-hidden transition-all hover:shadow-md">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-paper-muted">
              <MessagesSquare className="h-5 w-5 text-terracotta/80" />
            </div>
            <div className="flex-1">
              <h2 className="font-serif text-2xl font-medium text-ink">用户反馈</h2>
            </div>
            <span className="chip-accent">{summary.feedbackCount} 条</span>
          </div>
          
          <div className="mt-2 border-t border-paper-border/60 pt-6">
            <p className="mb-4 text-xs font-medium uppercase tracking-wider text-text-muted">反馈标签统计</p>
            <KeyValueList items={summary.feedbackByLabel} dictionary={FEEDBACK_LABELS} />
          </div>
        </div>
      </section>

      <GrowthFunnelTable summary={summary} currentWindow={currentWindow} />
    </div>
  );
}

export default async function AdminPage(props: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const searchParams = await props.searchParams;
  const windowParam = typeof searchParams?.window === "string" ? searchParams.window : "1d";
  const days = windowParam === "7d" ? 7 : windowParam === "30d" ? 30 : 1;

  let summary: AdminSummary | null = null;
  let isForbidden = false;

  try {
    const source = typeof searchParams.source === "string" ? searchParams.source : undefined;
    summary = await getAdminSummary(days, source);
  } catch (error) {
    if (isReadingServiceError(error) && error.code === "unauthorized") {
      redirect("/login?next=/admin");
    }

    if (isReadingServiceError(error) && error.code === "forbidden") {
      isForbidden = true;
    } else {
      throw error;
    }
  }

  if (isForbidden) {
    return <ForbiddenAdmin />;
  }

  if (!summary) {
    throw new Error("Admin summary is unavailable.");
  }

  return <AdminSummaryView summary={summary} currentWindow={windowParam} />;
}
