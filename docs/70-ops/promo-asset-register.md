# AetherTarot 宣传素材授权台账

首查于 2026-12-20，范围为本地工作区的首页快抽、完整线上解读、分享导出、公开链接预览。对应[宣传升级清单 09.1](../10-product/promo-upgrade-checklist.md)。本轮没有访问生产数据、联系权利人、上传或发布素材。

**可先做内部静音验收。含当前牌背、牌面或其衍生图的版本暂缓公开发布和付费投放。** 首页按钮已经显示三张牌背。即使视频裁掉了牌，贴出网址后渠道也可能抓取带牌图的预览。先核对实际用到的牌背、翻出的牌及预览所用的太阳与隐者，可以缩小首批补证范围。

| 候选画面 | 本轮如何取证 | 发布前的处理 |
| --- | --- | --- |
| 首页与本地快抽 | 用空白会话录屏，登记实际翻出的牌、方向和文案。不展示浏览器工具栏。 | 按 A1–A3、F1、I1、B1–B2、T1 补证。牌背没有凭据时，首页扇牌、洗牌和翻转过程一并剔除。 |
| 具体问题与解读 | 仅用虚构问题。记录实际运行模式，保留来源、反思边界和 AI 提示。 | 未获牌图许可时，可另选没有牌图的输入区和自有短文案区域。逐帧检查过渡动画、背景、弹窗与缩略图。演示数据不可充当真实服务实测。 |
| 分享、封面、链接和广告剪辑 | 每份导出图、封面、平台自动预览都单独留样。 | 检查 A4–A5。替代方案是有权使用的纯文字排版和自绘几何图形，移除未核的图像与字体。重新检查目标渠道实际抓取版本。 |

## 文件证据

在已经装好项目依赖、生成分享字体的工作区执行下列命令。脚本只读源文件，在内存重算 WebP，仅向 `scratch/sprint3/rights/` 写入按内容命名的 JSON。相同结果复用原文件，发现内容冲突时停止。缺少字体时保留缺口，核准后再走项目原有的字体构建流程。

```powershell
node apps/web/scripts/audit-promo-assets.mjs
```

首查快照为 `scratch/sprint3/rights/assets-167d99621eb74aea.json`。可用[审计脚本](../../apps/web/scripts/audit-promo-assets.mjs)复查。清单的 `group` 对应下表编号，按 `file` 和 `sha256` 定位实际版本，衍生图有 `source` 和 `assetId`，字块有 `inShareEmbed`。本地归档需随项目交付另存，不能依赖临时目录长期保留。

- 829 条文件记录包含 709 个 Web 公共目录文件，另有图标、源码、数据、知识页与本机包许可。未扫描凭据、私有原书或用户数据。静态清单不包含未来录屏、运行时模型回答、渠道转码件、录制机本地字库与剪辑工程。
- [牌组](../../data/decks/rider-waite-smith.json)的 78 个 ID 和牌背与[图像清单](../../data/decks/card-asset-manifest.json)逐一对应。79 个 PNG 的尺寸与 SHA-256 全部吻合。按[缩放脚本](../../scripts/generate-thumbnails.mjs)用 sharp 0.35.3 和 libwebp 1.6.0 重算，156 个 WebP 全部逐字节吻合。编码器变化时重新查差异。
- 文件一致性检查没有发现异常。权利人、合同主体、使用范围、条款版本与许可期限仍须独立核实。下表的“待核”表示没有足够凭据放行，“有条件”表示需落实所列条款，“排除”表示当前不选用。自然发布也可能用于商业宣传，栏目仅区分发布方式。

## 图像与组合素材

| 编号、来源及凭据 | 权利人、版本与期限 | 自然发布 | 付费投放 | 署名、缺口与替代 |
| --- | --- | --- | --- | --- |
| A1 · [78 面 PNG](../../apps/web/public/cardsV2) | 2026-04-25 的 `image-model-medieval-europe` 批次。服务、生成账号主体、权利归属、许可版本和期限待核。 | 待核 | 待核 | 有[正面提示词](./medieval-europe-card-image-prompts.md)和视觉审核。清单注明权杖四做过居中裁切。按下文收集生成及改编证据，署名按原条款。 |
| A2 · [牌背](../../apps/web/public/cardsV2/back.png) | 同批同风格，单列 `card-back`。生成原始记录、权利人、期限待核。 | 待核 | 待核 | [首页](../../apps/web/src/components/home/IntroCover.tsx)与[快抽](../../apps/web/src/components/home/QuickDrawOverlay.tsx)都使用。没有单独凭据时换有来源记录的原创几何纹样，并重录。 |
| A3 · [翻牌图](../../apps/web/public/cardsV2/reveal) 78 张、[百科缩略图](../../apps/web/public/cardsV2/thumbs) 78 张 | 分别为 384×653 与 120×204 的裁切压缩版本。沿用 A1 对应原图的权利人、范围、署名和期限。 | 待核 | 待核 | 另核裁切、缩放、逆位旋转、视频合成及平台转码。Next 优化图和失败时回退的 PNG 都跟随原图。 |
| A4 · [公开页预览图](../../apps/web/public/preview.jpg) 1200×630 | 本项目 Sprint 2 用代码排版、本地 Chromium 渲染。组合使用权、实际渲染字体与 A1–A3 期限待核。 | 待核 | 待核 | 太阳、隐者各一张翻牌 WebP，加两张牌背、B1–B2、F1–F2。用于[首页、百科、隐私页](../../apps/web/src/lib/site-metadata.ts)。合成步骤见本地 `scratch/sprint3/rights/og-build-source.txt`，仅供查阅。 |
| A5 · [分享卡片](../../apps/web/src/components/share/ReadingShareCard.tsx)与[PNG 导出](../../apps/web/src/components/share/share-image.ts) | 动态生成，需逐份核对牌图、字体、问题和回答。权利范围与期限按所用素材交集。 | 待核 | 待核 | 仅选虚构问题，核对分享选项，保留 AI 明示和[PNG 内标识](../../apps/web/src/components/share/share-png.ts)。截图或视频转换可能丢失 PNG 元数据，另查成片标识。 |
| X1 · [旧牌组](../../apps/web/public/cards) 79 张 | 有[程序化 SVG 生成器](../../scripts/generate-card-assets.mjs)线索，现存文件对应关系、创作者和许可待核。 | 排除 | 排除 | [当前运行时使用 cardsV2](../10-product/ux-risk-status.md)。旧生成器还会重写清单，勿用于核验或直接替换。 |
| X2 · [两张旧封面](../../apps/web/public/home) | `journey_cover.png`、`ritual_cover.png` 的作者、许可和期限待核。 | 排除 | 排除 | 本轮页面未找到引用，勿从公共目录挑作封面。 |
| X3 · 公共目录 file、globe、next、vercel、window 五个 SVG | 模板或品牌资源，来源、商标许可与期限未核。 | 排除 | 排除 | 不带入角标、片头、合作标识或平台素材包。 |

**A1–A3 的补证顺序**　将原始输出或任务编号关联到每张图的 SHA-256。保存生成日期、服务及模型、当时账号主体及方案、适用条款版本、输入参考图的合法来源、修改记录和委托归属。核对公开宣传、剪辑、付费投放、媒体平台授权、地域、期限、署名和 AI 披露。视觉审核中的 `approved` 仅说明画面通过检查。Rider–Waite–Smith 牌组名称、题材年代和无水印均不足以证明现有文件已获许可。无法补证时，优先换为团队可证明归属的自制图或明确覆盖对应渠道的委托作品。

## 字体、图标与品牌

| 编号与证据 | 权利人、版本与期限 | 自然发布 | 付费投放 | 署名、缺口与替代 |
| --- | --- | --- | --- | --- |
| F1 · [网页字体栈](../../apps/web/src/app/globals.css)、OG 回退字体 | 按录制设备实际渲染的字体厂商、版本与系统授权逐项确认，期限待核。 | 待核 | 待核 | 在浏览器的渲染字体面板分别记录中、英、数字及粗斜体，存截图与系统版本。CSS 候选名称无法证明实际使用。 |
| F2 · [分享专用字体](../../apps/web/public/fonts/README.md)与 OG 中文 | Adobe 2017–2022，Source Han Serif CN VF 2.001，OFL 1.1。封装包 `@chinese-fonts/syst` 3.0.0，KonghaYao 江夏尧 2024，MIT。两许可均未列固定到期日，须持续遵守条款。 | 位图有条件 | 位图有条件 | 仅指字体渲染结果。字库分发、回退字体和合成内容分开核对，详见下文。 |
| F3 · 后期字幕、封面排版 | 尚未选定。优先使用来自官方发行包的未改版思源宋体，按选定版本留证。 | 待选 | 待选 | 另存获取地址、原字库摘要和许可，优先交付已渲染画面，工程移交不附未经确认的本地字体。 |
| I1 · [LegacyIcon](../../apps/web/src/components/ui/LegacyIcon.tsx) 44 个候选符号，另有后台 8 个导入项 | `lucide-react` 1.7.0，Lucide Icons and Contributors 2026，ISC。部分源自 Feather，Cole Bemis 2013 至今，MIT。无固定到期日。 | 有条件 | 有条件 | 保留[两份版权与许可通知](https://lucide.dev/license)。源文件、软件副本或图标素材包交付时随附完整通知。录屏可在发布说明列出 Lucide 与 Feather 及许可页，避免单独提取图标作商标。后台不出镜。 |
| B1 · [灵语塔罗、AetherTarot、域名和简介](../../apps/web/src/lib/brand.ts) | 项目内品牌定义。运营主体、商标和域名使用凭据及期限待核。 | 待核 | 待核 | 核对实际运营主体与有权使用的名称、地域、媒介。无凭据不写注册商标、资质或第三方背书。 |
| B2 · [站点图标](../../apps/web/src/app/favicon.ico)、预览图星纹、首页内联罗盘 | 图标和星纹为 Sprint 2 本地 SVG 路径及 16、32、48、64 像素图标，首页另有代码绘制的装饰。项目创作归属及期限待确认。 | 待核 | 待核 | 归档同 A4。保留原始路径、设计变更与团队授权。确认后按品牌手册使用。 |

**实际字体与使用方式**

- 网页 CSS 包含 Noto Serif SC、Source Han Serif SC、Fraunces、Songti SC、Inter、PingFang SC、Microsoft YaHei、Noto Sans SC、Berkeley Mono、SFMono-Regular、JetBrains Mono 和系统通用字体。OG 另指定 SimSun、Georgia、Times New Roman、Consolas 等候选项。[微软字体 FAQ](https://learn.microsoft.com/en-us/typography/fonts/font-faq)区分 Windows 随附字体渲染的截图、视频与字体文件再分发。须先确认设备、字体来源和软件授权，不能用这份说明覆盖其他厂商的字体。
- 383 个本地 WOFF2 均与装包源文件相同，[导出 CSS](../../apps/web/scripts/build-share-font-embed.js)内嵌的 78 个字块也逐一匹配。[复制脚本](../../apps/web/scripts/copy-share-font.js)仅把 CSS 家族名改为 AetherSerif。首查用 fontTools 核对 383 个 `name` 表，均保留原家族名与版权，未读到 13、14 号许可字段。普通 CSS 头部有字体声明和链接，内嵌 CSS 未见完整许可。当前字体目录未找到随附的完整 OFL 与 MIT 通知。
- [Adobe 2.001R 原始许可](https://github.com/adobe-fonts/source-han-serif/blob/2.001R/LICENSE.txt)保留名称 Source。按 [OFL 条款](https://openfontlicense.org/open-font-license-official-text/)及 [FAQ 第 1、2 节](https://openfontlicense.org/ofl-faq/)，单纯渲染为商业画面一般无需在画面上署字体作者。网页交付 WOFF2 或内嵌 CSS 须另核分发条件，补足版权和许可，确认切片是否构成修改、保留名是否可用。CSS 别名不足以单独证明满足要求。必要时采用官方完整发行版或合规重命名的分片。
- 本次本机许可分别在 `node_modules/@chinese-fonts/syst/LICENSE` 和 `apps/web/node_modules/lucide-react/LICENSE`，摘要已写入快照。包 MIT 只对应封装层。软件分发通知实际随附情况仍需由发布负责人核实。

## 文本、声音和其他出镜资源

| 编号与来源 | 权利人、版本与期限 | 自然发布 | 付费投放 | 署名、缺口与替代 |
| --- | --- | --- | --- | --- |
| T1 · [本地快抽](../../apps/web/src/lib/quickAnalysis.ts)、[五组文案](../../apps/web/src/lib/quick-analysis)、牌组和[牌阵](../../data/spreads) | 项目内 AI 辅助编写的即时解读和既有数据，按快照版本核实编写者、工具条款、归属与期限。 | 待核 | 待核 | 78 张正逆位共 156 组是本地文案。保留界面实际标识，核对最终出现的短句，勿包装成现场模型回答或真实评价。 |
| T2 · [知识来源注册表](../../knowledge/AGENTS.md)和[知识页](../../knowledge/wiki) | 78W、YAT、CTB、MAN、SFB 五部来源的作者、译者、出版社、具体版本与授权期限未逐本核实。 | 原书排除 | 原书排除 | 97 个知识页的头部来源数组出现 78W、YAT、CTB。按[知识加载逻辑](../../apps/web/src/server/reading/knowledge/loader.ts)核对具体出镜段落。避免书页、封面、长引文、译文和知识库界面，改用经审阅的自有表达。 |
| T3 · 实际生成的在线解读 | [部署说明](./production-deployment.md)列出 DeepSeek 开放平台方案，实际供应商、账号、生成时间和适用合同待核。 | 待核 | 待核 | 若使用该平台，核对[开放平台协议](https://cdn.deepseek.com/policies/zh-CN/deepseek-open-platform-terms-of-service.html)（2026-04-29 生效，第 3、4、5、8 节）及[用户协议](https://cdn.deepseek.com/policies/zh-CN/deepseek-terms-of-use.html)。保留生成标识、审查输入和输出，勿展示模型商标或暗示联合出品。 |
| S1 · 音乐、环境声、音效 | 当前方案静音。在所查应用源码和仓库跟踪素材中未发现配套音源。 | 排除 | 排除 | 录制关闭系统声、通知和麦克风。交付前查音轨和平台自动配乐。若加音乐，逐曲核词曲、录音、表演、同步配乐、剪辑、跨平台与广告范围，登记作者、曲号、许可、地域、期限及署名。 |
| S2 · 真人、配音或合成音色 | 本轮未选用，暂无肖像、声音授权或音色许可。 | 排除 | 排除 | 增用时留人物同意、录音与表演者授权、模型和套餐条款、克隆许可、修改与广告范围、期限和标识。 |
| S3 · 实拍、图库、模板、新生成画面及其他第三方标识 | 本轮未选用。作者、提供方、合同及期限待逐件登记。 | 排除 | 排除 | 屏幕只保留产品区域，避开第三方应用、商标、账号和通知。新增素材先存原文件、授权版本、人物或场地许可及生成记录，再进入镜头表。 |

## 本次竖屏试录用到的字

[采集记录](../../scratch/sprint3/take-02/take.json)来自 Windows 11 本机 Chromium 的实际渲染字体。系统字体目录的[名称表、版本和摘要](../../scratch/sprint3/rights/rendered-fonts.json)只记录元数据，没有复制或嵌入字库。该结论仅适用于本条静音画面，分享导出及 OG 仍按 F2 和各自的回退字核对。

| 取景 | 实际字体与版本 | 核对结果 |
| --- | --- | --- |
| 首页、快抽标题与正文 | Noto Serif SC 常规及半粗，系统对应文件 `NotoSerifSC-VF.ttf` 2.02，名称表带 non-release | 文件标注 OFL，官方 [Noto CJK Serif 许可](https://github.com/notofonts/noto-cjk/blob/main/Serif/LICENSE) 为 OFL 1.1。系统文件与正式发行包的对应关系待核，换到真机重新取证。 |
| 首页与快抽界面、正逆位等文字 | Microsoft YaHei 6.31、NSimSun 5.24，系统文件分别为 `msyh.ttc`、`simsun.ttc` | 对照 [Windows 字体清单](https://learn.microsoft.com/en-us/typography/fonts/windows_11_font_list)和[微软视频文字条款](https://learn.microsoft.com/en-us/typography/fonts/font-faq)。对合法随系统提供的字体，视频只保留栅格化文字且不嵌入字库时有条件可用。本机软件授权与实际文件来源仍需归档，不能推及字库再分发。 |

## 发布复核记录

按最终镜头、封面、预览和每个剪辑版本补一行。对外版本只用证据完整且范围匹配的项目。遇到换图、换字、换渠道、加配乐或转付费，重新核相应行。凭据保存在受控空间，表内仅写归档编号或访问受限的路径，不放账号密钥、真实问题、证件或合同原件。

| 版本、镜号与时间码 | 文件摘要、台账编号及实际内容 | 权利人、许可版本或合同号、证据位置 | 平台、地域、起止时间及修改权 | 自然发布 / 付费投放 | 署名、标识及替代 | 复核人与日期 |
| --- | --- | --- | --- | --- | --- | --- |
| 内部 take-02，00–21.30 秒 | [逐镜表](./sprint3-rehearsal.md)，视频 SHA-256 前缀 `e498086345f5` | A1–A3、B1–B2、T1 待凭据，F1 与 I1 见上文 | 仅保存于本机，渠道、地域、期限和修改范围未确认 | 未放行 / 未放行 | 无配乐、声音、外部肖像。保留本地提示和反思边界 | 2026-12-20 技术复查，权属待签核 |
| 待最终镜头表 | 待逐镜关联 | 待录入 | 待核 | 未放行 / 未放行 | 待检查实际输出 | 待签核 |
