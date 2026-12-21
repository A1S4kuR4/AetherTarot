import Link from "next/link";
import { BRAND, BRAND_NAME } from "@/lib/brand";
import { publicPageMetadata } from "@/lib/site-metadata";
import { getPublicDisclosures } from "@/server/public-disclosures";

export const dynamic = "force-dynamic";
export const metadata = publicPageMetadata("/privacy");

const retentionItems = [
  ["登录、解读与百科运行记录", "通常保留 30 天"],
  ["反馈与运营归因记录", "通常保留 90 天"],
  ["登录用户保存的完整解读", "通常保留 365 天"],
  ["等待追问的服务端临时记录", "通常最多 7 天，完成后不可重复使用"],
  ["防止重复提交的请求记录", "通常保留至北京时间当日结束"],
  ["游客浏览器历史与手记", "保留在当前浏览器，直至你清除本站数据"],
  ["同一解读线程的摘要记忆", "通常保留 90 天"],
  ["已结算的模型用量与配额记录", "通常保留 7 天"],
] as const;

export default function PrivacyPage() {
  const { operator, aiDisclosure, privacyContact } = getPublicDisclosures();
  return (
    <div className="mx-auto w-full max-w-[760px] px-6 pb-20 pt-12 sm:px-8 sm:pt-16">
      <article className="font-sans text-text-body [overflow-wrap:anywhere]">
        <header className="border-b border-paper-border pb-8">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            使用与隐私说明
          </h1>
          <p className="mt-4 max-w-[68ch] text-sm leading-7 text-text-muted">
            2026 年 12 月 21 日更新。本说明适用于 {BRAND_NAME} 免费内测网站。
            请在登录、提交问题或反馈前阅读。如果你不同意这些处理方式，请不要提交相关内容。
          </p>
          {operator && <p className="mt-2 text-sm text-text-muted">运营主体　{operator}</p>}
        </header>

        <div className="space-y-12 py-10 [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-ink [&_p]:mt-4 [&_p]:leading-8">
          <section aria-labelledby="service-boundary">
            <h2 id="service-boundary">这是反思工具，不是确定性预言</h2>
            <p>
              {BRAND_NAME} 用塔罗象征帮助你整理问题、观察假设并形成可验证的行动线索。
              解读不保证未来结果，也不替代医疗、心理、法律、财务或其他专业服务。
              涉及人身安全、健康或重大现实决定时，请优先依据现实证据并寻求合格支持。
            </p>
            <p>
              「当下之镜」翻牌后的即时提示取自本地牌义，不会调用解读模型，也不会写入解读历史。
              选择继续解读后，系统才会提交问题和牌面。未填写问题时，会使用一条关于当下状态的通用提问。
              AI 生成的解读可能存在错误，请结合自己的处境判断。
            </p>
          </section>

          <section aria-labelledby="data-collected">
            <h2 id="data-collected">会处理哪些信息</h2>
            <ul className="mt-5 list-disc space-y-3 pl-5 leading-7 marker:text-terracotta">
              <li>
                <strong className="font-semibold text-ink">账号与安全信息：</strong>
                登录邮箱、密码哈希、登录会话，以及用于防刷和安全审计的加盐 IP 哈希。
                登录与用量记录不写入明文密码或明文 IP。
              </li>
              <li>
                <strong className="font-semibold text-ink">解读信息：</strong>
                你提交的问题、牌阵与抽牌结果、模型生成的解读、追问回答，以及你主动填写的手记。
                登录用户的完整解读会用于历史回看。游客历史与手记只保存在当前浏览器的独立游客空间，不会自动导入登录账号。
                两阶段解读等待追问期间，服务端会临时保存初读，方便你提交补充信息。安全拦截不会把被拦截的答案写入长期画像。
              </li>
              <li>
                <strong className="font-semibold text-ink">反馈信息：</strong>
                你选择的反馈标签、可选补充说明，以及是否同意把去标识化内容用于内部质量评估。
                该授权默认关闭，不影响提交普通反馈。
              </li>
              <li>
                <strong className="font-semibold text-ink">运营与用量信息：</strong>
                我们记录访问、翻牌、查看提示、开始或完成解读、失败类别、查看结果、提交反馈，以及生成、下载或分享图片等事件。
                这些记录包含随机访问或流程标识、入口、解读标识、访问路径、经筛选的推广参数与来源网站域名。
                运行记录还包括请求状态、耗时与模型用量。增长事件不记录完整网址、问题原文、追问回答、解读正文、图片或报错原文。
              </li>
            </ul>
          </section>

          <section aria-labelledby="processing-purpose">
            <h2 id="processing-purpose">为什么处理这些信息</h2>
            <p>
              这些信息仅用于提供登录与解读、保存用户主动选择的历史、执行每日额度与防刷、
              处理反馈、排查服务故障，以及统计内测来源和转化。我们不会把这些信息出售给第三方，
              也不会用它建立与本服务无关的长期用户画像。
            </p>
          </section>

          <section aria-labelledby="model-processing">
            <h2 id="model-processing">模型与服务提供方</h2>
            <p>
              生成解读或百科回答时，系统会按需向模型服务提供方发送问题、牌阵、抽牌结果、追问回答和必要的上下文。
              启用模型安全审查时，相关输入与生成内容也会交给审查服务处理。账号密码不会发送给模型。
              数据库和基础设施服务提供方会在托管、备份与安全防护所需的范围内处理数据。
              请不要在问题、追问、反馈或手记中填写真实姓名、证件号码、联系方式、账号密码，或不必要的健康和财务隐私。
            </p>
            {aiDisclosure && <p>{aiDisclosure}</p>}
          </section>

          <section aria-labelledby="sharing">
            <h2 id="sharing">保存和分享图片</h2>
            <p>
              分享图在当前浏览器生成。默认牌阵卡展示牌面、位置和主题，主题也可能透露你的处境。
              解读摘要卡还会展示解读摘要和你填写的问题。未提问的快抽会省略系统代填的问题。请在发送前核对预览，尤其是旧记录中的问题原文。
              图片带有 AI 生成提示，文件内另含服务名称和随机生成的导出编号。该编号不使用账号或解读标识。
            </p>
            <p>
              保存的图片由你在设备上管理。使用系统分享时，所选应用会收到图片并按其规则处理。已发送的副本无法通过本站撤回。
            </p>
          </section>

          <section aria-labelledby="retention-periods">
            <h2 id="retention-periods">保存多久</h2>
            <dl className="mt-6 divide-y divide-paper-border border-y border-paper-border">
              {retentionItems.map(([label, value]) => (
                <div key={label} className="grid gap-1 py-4 sm:grid-cols-[1fr_auto] sm:gap-8">
                  <dt className="font-medium text-ink">{label}</dt>
                  <dd className="text-sm text-text-muted">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="text-sm text-text-muted">
              提问页未提交的草稿按身份分区。游客草稿保存在当前浏览器，账号草稿只保存在当前标签页，切换账号时会清除。
              最近一次推广来源在浏览器中最多保留 30 天。账号历史同步失败时，已完成的解读会暂存在按账号隔离的浏览器队列中，成功同步后删除。
            </p>
            <p className="text-sm text-text-muted">
              尚未抽完的牌和未完成的实体牌录入只在当前页面保留。为恢复最近一次未完成的解读，当前标签页会按身份暂存已抽齐的牌阵、问题、初读、追问输入和请求标识。
              完成或重新开始时删除暂存内容，超过 24 小时后再次访问时清理。共用设备上请留意本机保存的内容。
            </p>
          </section>

          <section aria-labelledby="your-controls">
            <h2 id="your-controls">你的选择与请求</h2>
            <p>
              你可以不填写反馈备注、不授权内部质量回放，也可以在浏览器设置中清除 {BRAND.domain} 的网站数据，
              从而删除本机游客历史、手记、草稿和账号待同步队列。清除本站数据不会删除已同步的账号服务端历史。
            </p>
            <p>
              如需查询、更正或删除服务器中与你有关的内测数据，
              {privacyContact ? `请联系项目运营方（${privacyContact}）` : "请通过收到内测邀请的原渠道联系项目运营方"}，
              并提供登录邮箱或相关解读 ID 以便核验。游客数据仅以哈希标识关联，无法可靠核验归属时可能无法定位或单独删除。
            </p>
          </section>

          <section aria-labelledby="beta-change">
            <h2 id="beta-change">内测变更</h2>
            <p>
              本站目前为免费内测，每日使用次数有限。若数据类别、用途、共享范围或保留期发生实质变化，
              我们会更新本页面和日期；需要另行授权的处理不会沿用旧授权。
            </p>
          </section>
        </div>

        <footer className="border-t border-paper-border pt-8">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center text-sm font-medium text-terracotta-ink underline decoration-paper-border underline-offset-4 transition-colors hover:text-terracotta"
          >
            返回首页
          </Link>
        </footer>
      </article>
    </div>
  );
}
