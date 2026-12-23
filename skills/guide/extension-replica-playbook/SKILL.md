---
name: extension-replica-playbook
description: 快速复刻任意 Chrome/Edge 浏览器扩展的总控入口：从获取原版 CRX/解包与版本锁定、解读 Manifest 与 MV3 架构、提取文案/默认配置/CSS/图标真相数据、按原版源码实现、到 UI 与行为双侧验证、用户路径实测、文档与发布纪律的完整路线；含阶段产物、硬约束与各专项技能的加载时机。
---

# Chrome/Edge 扩展复刻总控路线（extension replica playbook）

**何时用**：用户说「复刻/仿写/重做一个 Chrome 扩展 / Edge 扩展」、
「对齐某个扩展的某个页面/功能」、「把原版扩展的行为搬过来」，
或需要在一个复刻中的扩展仓库里系统地补缺口、做验证与发布。

**唯一判定标准**：除规格明确排除或有意变更并登记外，
**可观察行为、界面结构与文案、配置语义不得低于原版**。
本技能管「路线与路由」，每个阶段的细节按下方「技能路由」加载专项技能。

---

## 0. 六条硬约束（违反即返工）

1. **先读原版代码，再动手** —— 第一步永远是取原版当前基线、
   打开对应文件读懂**完整调用链/函数体**，再决定实现；禁止按「够用 / 最小实现」自拟。
   每条 UI 或行为决策都应能给出原版 `文件 + 字符偏移/行号 + 函数名`。
2. **基线唯一且版本锁定** —— 所有证据来自同一个明确的原版版本（如 `manifest.version`），
   版本不符直接报错；不要混用两个版本的函数名/偏移/文案（混淆名会随版本漂移）。
   历史基线只作追溯，不能当现行依据。
3. **证据分层** ——
   - **运行时数据**（扩展运行必需，如规则表/内置配置）：入库，构建与日常门禁只读它；
   - **对齐快照**（从原版导出的参照数据）：动态生成到不入库的缓存目录，对齐门禁才读；
   - **原版取证副本**（解包后的完整扩展）：不入库，放仓库外或 `.gitignore` 目录。
   日常构建/检查/测试不得依赖取证副本或对齐快照。
4. **判定完成 = 外观 + 交互 + 结果落地 + 真实用户路径**，
   不是「测试全绿」、不是「DOM 对得上」。至少做单元、集成（消息/存储链）、
   真浏览器用户场景三类验证。
5. **差异必须登记原因** —— 有意差异、原版 BUG 修复、未对齐项分开记账；
   登记前先自证原因（素材归属、权限、合规等），不靠猜。
6. **代码改动必须同步文档** —— 规格/设计/对齐台账/变更日志/交接记录与版本号多处一致；
   文档里的数字、行号、路径都要回代码复核。

> 不要搬运原扩展的混淆产物/源码文本与原运营方自身的品牌资产（自身 logo、品牌名、
> 扩展图标、会员文案）。实现是全新重写；第三方公开商标图形按归属另判。
> 细节见 `acquire-extension-baseline` 与 `diff-reason-evidence-audit`。

---

## 1. 复刻路线（九个阶段）

### 阶段 0 — 范围与验收（不要跳过）

- 产出一张**范围表**：原版每个页面/入口/功能 → 「复刻 / 不实现（依据）/ 有意改造（登记）」。
- 明确验收口径：哪些功能必须行为等价、哪些允许视觉/文案微调、目标浏览器（Chrome、Edge、两者）、
  MV3/MV2、最低浏览器版本。
- 排除项与改造项写进规格文档，**不要给排除项摆空壳控件**。
- 若面向公开仓库：确认原扩展许可与素材归属边界（见 `diff-reason-evidence-audit`）。

### 阶段 1 — 取得不可变基线

- 获取指定版本原版：商店包（CRX/ZIP）、已安装 profile 中的扩展目录、或用户提供副本。
- 解包、校验 `manifest.json` 的 `name` / `version` / `manifest_version`，
  存放在固定取证目录（不入库），后续一切取证经**统一解析器**读取（带版本断言）。
- 产出基线清单：文件数、入口文件、`_locales` 语言数、CSS/JS 体积、默认配置来源。
- 细节与脚本：**`acquire-extension-baseline`**。

### 阶段 2 — 解读 Manifest 与架构地图

读完 `manifest.json`，列出所有入口与实际作用域：

| Manifest 键 | 运行时形态 | 复刻关注点 |
| :--- | :--- | :--- |
| `background.service_worker` / `background.scripts` | Service Worker（易被挂起重启）/ 背景页 | 消息路由、网络请求、存储读写、权限、定时器、状态保持 |
| `content_scripts` | 注入页面隔离世界（或 `world:"MAIN"`） | `matches`/`exclude_matches`、`run_at`、`all_frames`、注入 CSS |
| `action.default_popup` | 浏览器工具栏弹窗（不是普通 page target） | 当前页判定、按钮状态、与 background/content 的消息 |
| `options_page` / `options_ui` | 扩展内设置页（普通标签页） | 分区结构、控件、保存/校验、i18n |
| `side_panel` / `devtools_page` / `chrome_url_overrides` | 侧栏 / 开发者页 / 新标签等 | 入口是否在范围 |
| `commands` | 快捷键命令 | keybinding 默认值、命令归属上下文 |
| `permissions` / `host_permissions` / `optional_permissions` | 权限模型 | 复刻是否需要同权限、缺失时的降级 |
| `declarative_net_request` | DNR 静态/动态规则 | 网络改写逻辑（如请求头/拦截） |
| `web_accessible_resources` | 页面可访问的扩展资源 | 懒加载资源路径、图标、样式 |
| `_locales` + `default_locale` | i18n 文案包 | key 体系、死 key、占位符规则 |

再盘点代码层：

- 哪些是打包产物（单行 minified、esbuild/webpack/vite 指纹）、哪些可读；
- CSS 通常**同时**存在于 `styles/*.css` 与 JS 内嵌模板字符串中（提取内嵌版用于计算样式对比）；
- 是否存在「旧版页 + 新版页」并存、外壳/页面双 bundle 串行执行；
- 是否依赖远端目录/配置（fetch + 缓存键/结构）、登录态、会员态、站点级规则；
- 是否使用 `chrome.storage.local/sync/session`、`localStorage`、IndexedDB；
- 网络层：请求由 SW 发还是页面/content 发（影响 e2e 拦截方式与 Origin 行为）。

工具：任意有 JS 引擎即可（`node`/`python`），对 bundle 用**字符串偏移**定位，
不要靠行号（混淆后可能一行几十万字符）。

### 阶段 3 — 提取「真相数据」

按原版而不是猜测导出：

1. **文案**：`_locales/<lang>/messages.json` / 自定义 locale JSON；
   区分「代码在用的 key」与「残留死文案」（locale 有、代码零引用）。
2. **文案占位符**：保留原版命名占位符（如 `{key}`、`{service}`、`{count}`），
   不要改写成位置占位符导致动态替换失效或对拍变红。
3. **出厂/默认配置**：`default_config.json`、schema 默认值、内置服务/规则表；
   注意某些配置项只由代码默认分支给出，不在默认配置文件里。
4. **CSS**：磁盘 CSS + bundle 内嵌 CSS 字符串。
5. **图标/图片/字体**：分类记录路径、尺寸、是否 data URI；确认归属后再决定能否复用。
6. **站点/域名规则**：匹配模式、选择器、阈值、inject CSS 等（通常是扩展运行时数据的一部分）。
7. **远端接口**：URL、响应形状、缓存 key 与失效规则、语言回退字段、假 200 陷阱。

**数据分层落地**：
- 扩展运行时必需的规则/默认数据 → 仓库内 `data/`（或你的运行时目录），由构建脚本复制/打包；
- 对齐用快照（baseline、locale 全量、默认配置归一化等）→ 对齐脚本按需生成到
  `.cache/align/` 之类的忽略目录，**不入库**；
- 对齐测试放独立目录/独立脚本，缺快照/取证副本时硬失败，不在日常单测里 skip。

### 阶段 4 — 搭建复刻工程骨架

推荐分层（可按技术栈调整）：

- `src/shared/`：跨上下文 schema（zod 等）、消息协议、常量、平台/工具；
- `src/background/`：Service Worker 入口、消息路由、网络服务、存储、调度；
- `src/content/`：内容脚本入口、扫描/渲染/交互；
- `src/ui/popup/`、`src/ui/options/`：页面入口与组件；
- `src/styles/`：注入样式与页面样式；
- `public/`：manifest、HTML、静态资源、`_locales`；
- 构建：每个运行时上下文各自单文件 bundle（content script / SW 不能留运行时 import）；
- 类型门禁按上下文拆 tsconfig（DOM 与 WebWorker lib 不混用）。

复刻工程的纪律：

- 配置 schema 是单一事实来源；读取原版配置/旧版本数据要能迁移或明确拒绝；
- 消息协议集中定义，不要裸字符串散落；
- 写存储要避免浅合并丢字段（见 `extension-feature-from-original-bundle`）；
- 不实现的功能不摆空壳控件，并加静态门禁防止假控件回流。

### 阶段 5 — 逐页 / 逐功能实现

顺序建议：**核心链路先能跑通**（消息 → 请求 → 页面渲染），再逐页对齐 UI 与分支。

- 每个功能先定位原版函数（`--grep`/特征片段/`walk` 工具），读完整函数体与调用方；
- 记录证据：`文件:offset` + 函数名 + 关键表达式，写进代码注释与差异台账；
- 界面对齐按 `extension-ui-parity` → `compare-extension-ui-with-original` →
  `verify-extension-ui-against-original` → `extension-page-parity-audit`；
- 复刻某个模块/页面流程按 `extension-feature-from-original-bundle`；
- 运行时命令/快捷键/手势/菜单按 `reverse-extension-runtime-command`；
- 搜索/导航/深链条目按 `extension-entry-reachability-audit`。

### 阶段 6 — 测试金字塔

| 层 | 测什么 | 要求 |
| :--- | :--- | :--- |
| 单元（jsdom/Node） | 纯函数、渲染器、schema、消息解析 | 无真实延时；用可控定时器；高覆盖；断言要能区分载荷/来源 |
| 集成 | 消息链、存储持久化、配置写入与消费端 | 走真实消息协议，不只测内部函数 |
| 真浏览器 e2e | 加载 `dist/` 的真实扩展、真实 action popup/设置页、真实页面交互 | 每条用例独立浏览器 profile / 数据；正反成对；断言最终结果 |
| 用户路径 | 按真实用户点击/输入/快捷键/鼠标拖选 | 禁用直接 `config:set` 冒充用户路径；见 `extension-user-flow-e2e-before-done` |
| 双侧对比 | 原版 vs 复刻同场景 | 同版本、同构建、同数据；看漏/多/落点阈值，见 `extension-behavior-comparison-matrix` |
| UI 审计 | computed style / 几何 / 截图 / 交互 / 状态机 | 真机实测，见 `verify-extension-ui-against-original`、`extension-user-role-audit` |

**e2e 稳定化底线**：连跑多次仍稳定才算通过；失败先验探针，再怀疑产品。

### 阶段 7 — 验证与缺口收口

- 跑日常门禁（lint / format / typecheck / unit / manifest / i18n / UI 静态检查 / 文档事实）；
- 跑对齐门禁（需要取证副本/快照的配置对账、文案对账、对齐测试、对比矩阵）；
- 真机并排复核每个页面与浮层；
- 「原版有、我们缺」用**稳定标识**（如 `data-*-target`）产出一张缺口报告，
  未定性项必须为 0；
- 文档漂移用 `doc-drift-audit`，证据完整性用 `evidence-integrity-audit`。

### 阶段 8 — 发布与交接

- 版本号只递增 patch（或项目约定），多处一致：
  `package.json`、manifest 源文件、构建产物 manifest、lockfile；
- 构建产物必须重跑构建生成，别只改源文件；
- 变更日志顶部记录；有意差异/修复登记；规格/设计/交接/索引同步；
- 清理临时探针脚本（它们常会破坏 lint/format 门禁）；
- 提交纪律见 `commit-replica-round`。

---

## 2. 技能路由（按触发加载）

| 你在做什么 | 加载技能 |
| :--- | :--- |
| 刚开始，不知道该做什么 | 本技能（`extension-replica-playbook`） |
| 获取原版、解包、版本锁定、证据目录分层 | `acquire-extension-baseline` |
| 要从 bundle 解出运行时命令/常量/副作用 | `reverse-extension-runtime-command` |
| 对齐设置页/popup 结构与文案 | `extension-ui-parity` |
| 逐项对比 UI、排查 CSS/契约测试 | `compare-extension-ui-with-original` |
| 静态 diff 抓不到的 UI 缺陷（重建/状态/悬停/帧残留） | `verify-extension-ui-against-original` |
| 逐页核对形态与行为、表单/抽屉/重置/唯一性 | `extension-page-parity-audit` |
| 实现/修正一个功能或界面 | `extension-feature-from-original-bundle` |
| 搜索/导航/深链条目点不到 | `extension-entry-reachability-audit` |
| 真机打开并驱动 action popup | `verify-extension-popup` |
| 隐藏 UI bug、自绘控件、打桩真成败 | `debug-hidden-extension-ui-bugs` |
| 按用户角色全界面实测 | `extension-user-role-audit` |
| 宣称完成前的用户路径实测 | `extension-user-flow-e2e-before-done` |
| 重采原版 vs 复刻对比矩阵 | `extension-behavior-comparison-matrix` |
| 给复刻模块补 jsdom 单测 | `replica-unit-tests-jsdom` |
| 登记/修改有意差异、素材归属 | `diff-reason-evidence-audit` |
| 证据缺失降级、死引用、假数字 | `evidence-integrity-audit` |
| 文档与代码漂移、给门禁加维度 | `doc-drift-audit` |
| 从码位/参考图还原图标 | `glyph-icon-identification` |
| 提交一轮工作 | `commit-replica-round` |
| 上一轮会话中断要续接 | `recover-interrupted-agent-session` |

---

## 3. 通用起步清单（拿到一个陌生扩展的前 30 分钟）

1. **锁版本**：记录扩展名、版本、来源（商店/CRX/已装目录）、获取时间、文件数。
2. **看 manifest**：入口页/内容脚本/SW/权限/命令/选项页/侧栏/语言/debug 开关。
3. **列文件**：按体积排序，找主 bundle 与内嵌 CSS/资源；搜 `chrome.storage`、
   `chrome.runtime.onMessage`、`fetch(`、`http`、`innerHTML`、`createElement`。
4. **找默认值**：默认配置 JSON、storage 默认 key、常量表。
5. **找 UI 真相**：打开 options/popup 对应的 HTML，或用真浏览器加载原版 dump DOM。
6. **列页面与功能清单**：按用户视角写「页面/入口 → 功能 → 证据 → 要不要做」。
7. **建基线目录与 resolver**：之后所有工具/脚本走同一个解析器，带版本断言。
8. **设范围与验证口径**：先确定哪些不做、怎样算完成。

---

## 4. 常用技术提示（跨技能速查）

- **真浏览器**：macOS 上 Edge 可加载未打包扩展（`--load-extension`）；
  品牌版 Chrome / Chrome for Testing 的高版本可能拒绝 `--load-extension` ⇒ 用
  Chrome for Testing 固定旧版本或 Edge。每个用例用全新 `--user-data-dir`。
- **Service Worker**：`browser.waitForTarget(... service_worker ...)` 等它出现；
  每次使用前注意它可能被挂起重启；`chrome.runtime.onMessage` 在 SW 里没有页面 `console`
  （要读 SW console/log）。
- **消息归属**：background 从 `sender` 推断 tab；从一个扩展页/内容脚本发消息到 background，
  涉及当前 tab 的动作要显式带 `tabId`，别依赖 popup 自己的 tab。
- **CDP**：Puppeteer `createCDPSession` 包装可能吞掉 `sessionId` ⇒
  操作原生 action popup 时用 `browser.wsEndpoint()` 裸 WebSocket 发
  `Target.attachToTarget({flatten:true})`。
- **页面上下文**：content script 在隔离世界，页面 world 的桩/变量不可见；
  `data:` URL 不注入 content script ⇒ 用本地 HTTP server 测页面。
- **测量**：固定视口；等布局/字体/动画稳定；`getComputedStyle` + `getBoundingClientRect`；
  可见性沿祖先链判 `hidden`/`display`；width/height 为 0 的可能是未激活面板。
- **混淆源码**：证据一律记 offset；函数名跨版本会漂移，换版本先重新定位。
- **临时探针**：放在仓库内 `tools/_*.mjs`（便于解析依赖），用完删除，否则
  lint/format 门禁会红。

---

## 5. 完成前自查

- [ ] 范围表与实际实现一致；没有空壳控件；排除项没有误做
- [ ] 每个行为/界面决策有原版证据（当前基线版本、文件+偏移/函数）
- [ ] 日常构建、检查、测试不依赖取证副本或对齐快照（可临时移走验证）
- [ ] 单测 / 集成 / 真浏览器用户路径 / 双侧对比 / UI 实测全部通过
- [ ] 真实用户能走通的每个入口都点过（包括浮层、下拉、抽屉、popup、快捷键）
- [ ] 版本号多处一致且已重新构建
- [ ] 变更日志、规格/设计、差异台账、交接文档同步；数字/行号/路径回代码核过
- [ ] 临时脚本已删除；未把取证资产/生成快照提交入库
