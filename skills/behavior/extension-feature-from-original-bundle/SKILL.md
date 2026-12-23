---
name: extension-feature-from-original-bundle
description: 复刻或修正任意 Chrome/Edge 扩展的功能/界面时：先读规格划范围、用自动逐页对比工具取证、照原版调用链抄；含卡片/行顺序/文案/出厂值、节点重建导致初始化中断、数据分层与忽略目录冲突、用户可见路径 e2e、MV3 e2e 关键坑、配置浅合并丢数据、假控件门禁、断言载荷、探针自检与测量口径。
---

# 从原版 bundle 复刻一个功能/界面

## 何时用

复刻（或修正）一个已有参考实现的扩展界面/功能：设置页分区、卡片、行、控件、文案、消息链、渲染行为。
核心不是「写出来」，而是**证明与原版一致**。

## 第 0 步：先划范围，再排待办

用户会反复质疑「原版有的卡片」被你全列成 TODO：已经排除的功能不需要「补」。
正确顺序（缺一步就会被退回）：

1. 读项目的规格/范围文档（功能范围、排除项）；
2. 读设计文档与差异台账（已登记的有意差异 / 原版 BUG 修复）；
3. 产出**范围表**：原版每一项 → 「要补 / 不补 + 规格依据」；
4. 才开始写代码。

没有范围表就动手 = 自作主张。已排除项**绝不出空壳**（账户/会员、云同步、某类在线工具等，
按原版与规格确认）。

## 第 1 步：自动逐页对比（不要等人报差异）

人工截图报差异是最慢且最招骂的路径。
建/用一个对比工具，一次导出两侧全部页面结构，自动 diff：

```sh
node tools/audit-options-vs-original.mjs original > /tmp/o.json   # 原版
node tools/audit-options-vs-original.mjs ours     > /tmp/u.json   # 复刻
# 再按「卡片 → 行(标题/target/值)」diff
```

输出五类差异：**卡缺失/多出、卡顺序、行缺失/多出、行顺序、控件值**。
有了它，剩下的差异是工具列的，不用用户逐个截图。

### 探针选择器踩坑（原版 DOM；随版本复核）

| 想找 | 用错会怎样 | 正确写法 |
| :--- | :--- | :--- |
| 导航项 | `[data-nav-id]` 返回 `[]` | 原版实际 nav 类名，按 `textContent.trim()` 精确匹配点击（同名子串要区分） |
| 卡片边界 | 某卡类名抓不到 | `section.<section-class>` + 其直接 `h2` 或原版边界标记 |
| 行 | 只查复刻类名 ⇒ 「原版 0 行」假差异 | 原版与复刻类名可能不同，**两侧都查** |
| 切换分区 | `location.hash = '#x'` 无效 | 点击 nav item / 派发原版事件 |

其它：原版未登录可能停账户页 ⇒ 先点导航；`waitForSelector` 一律 `.catch(()=>{})`
+ 足够等待；用 `node --input-type=module -e` 遇 `${}` 容易坏 ⇒ 写脚本文件；
临时探针放 `tools/_*.mjs` 且在收尾前删除（否则 lint / format:check 失败）。

## 第 2 步：照原版抄，不发明

- 每个值都要有 `file:offset` 证据；拿不出证据的就是自作主张。
- 顺序 = 原版 DOM 里的文档顺序（如 `data-settings-target` 顺序），
  **不是**你读规格时觉得合理的顺序。
- 文案取原版 locale 真值（例：某主题的 `none` 可能是「默认样式」，不是「无」）。
- 出厂值取原版默认配置；键不在默认配置里就走原版组件的默认分支，别自己定。
- 原版**没有**的配置项不要摆（例：某设置页没有某下拉，归属只在另一页的场景分配）。
  项目自有诊断类行排在卡片**末尾**并注释标明「原版无」。

## 第 3 步：警惕「节点重建导致 init() 中断」

设置页/内容脚本可能由**两个 bundle 串行**：旧页 bundle（按 id 绑定并填值）→
外壳/新页 bundle（重建 DOM 卡片结构）。

若重建阶段**丢弃**任何带 id 的节点，旧 bundle 的 `el('some-id')` 抛「缺少元素」
⇒ **整个 `init()` 中断**，症状看起来毫不相关：数字框全空、保存按钮无响应、
某些分区不渲染。

排查手法：

```js
// 在文档脚本前打点，看节点何时消失
await p.evaluateOnNewDocument(() => {
  window.__probe = []
  document.addEventListener('DOMContentLoaded', () => {
    window.__probe.push('DCL btn=' + !!document.getElementById('the-id'))
    setTimeout(() => window.__probe.push('t500 btn=' + !!document.getElementById('the-id')), 500)
  })
})
p.on('pageerror', (e) => console.log('ERR:', e.message)) // 看「缺少元素 #id」
```

`DCL=true / t500=false` ⇒ 问题在重建阶段，不在初始化时序。

修复范式（通用，别一处一补）：
1. 收集侧**归一化卡片键**（自定义标记归到它所属的原版卡）；
2. 未归组的行**原样留在容器里**，绝不 `remove()` 后不管；
3. 项目自有、原版没有的项，排在卡片**末尾**，不占原版行位，并注释标明「原版无」。

## 第 4 步：忽略目录与门禁的冲突（改脚本/测试前必查）

复刻项目的数据分三层时，脚本/测试读哪一层要先分清：

| 层 | 例子路径 | 是否入库 | 谁读 | 缺失时 |
| :--- | :--- | :--- | :--- | :--- |
| 运行时数据 | `data/<rules>.json`（或扩展运行必需内置数据） | ✅ 入库 | 构建脚本 → 产物、日常测试、日常门禁 | **硬失败** |
| 对齐快照 | `.cache/align/{baseline,original-config,original-languages,original-zh-cn}.json`（动态生成） | ❌ 不入库 | `check:align` / `test:align` / 配置/文案对账 | 对齐路径报错并提示先生成；日常 build/check 不受影响 |
| 取证副本 | 解包后的原版完整目录；解混淆模块树为可选 | ❌ `.gitignore` | 对齐路径 + 取证工具（统一解析器） | 对齐路径抛错并打印恢复路径；模块树缺失不影响门禁 |

规则：
- 日常构建/门禁**不许读** `.cache/align/` 或取证副本；对齐测试拆独立目录
  （`test:align`），不混入日常单测；
- 对齐测试缺快照/取证副本时**直接断言失败**，不静默 skip；
- 旧反例已作废：曾把原版默认配置副本入库当构建/对齐输入；数据分层后
  `data/README` 等说明合并进贡献文档，旧快照目录删除；
- 反例仍成立：运行时数据缺失时 `console.warn + return` 会静默产出残缺扩展，必须硬失败。

验证手法：临时 `mv .cache/align` 与 `mv original-copy` 到 `/tmp` 后跑
`npm run build && npm run check`（必须全绿）；恢复后再跑对齐门禁。

改文档时若某目录被整目录忽略：文档/列表只说目录名，不逐文件展开。

## 第 5 步：验证

1. 工具重跑 diff，五类差异逐条归零或定性（定性必须写进差异台账）。
2. 真实浏览器量数值：`getBoundingClientRect()` / `getComputedStyle()` / `innerText`
   （图片分析可能被禁用，别指望看图）。
3. 日常门禁 + lint + format:check + 构建；动到对齐基线/对齐测试再跑对齐门禁。
4. 版本 patch 递增，多处一致（package / manifest 源 / lockfile / 构建产物 manifest）。
5. 变更日志顶部记一条；差异与证据落差异台账。
6. 删除 `tools/_*.mjs`。

## 反例（别做）

- 只补用户指出的几处就收工 —— 下次还会被指出一堆。
- 用「规格这么写」挡掉与原版的行为差异 —— 以原版实际行为为准，规格为它服务。
- 为过测试改断言去迁就已经错的实现 —— 只有实现确实变了才改契约测试，并写明原版依据。
- 改归一化/比较器/阈值去「刷」达标数字。
- 删掉 UI 控件后忘了清它的 JS 引用（`el('id')` 抛错会连带停掉整个初始化）。

---

## 功能接线：单测全绿 ≠ 功能能用

复刻一个**行为**（不只是界面）时，最大的陷阱是「代码看着对、测试全绿、功能根本没跑」。
典型：错误提示子系统连续多轮各发现一个：失败路径不挂错误元素、弹窗通道只挂在被内部吞掉的
`catch` 里永远不触发、错误提示永不清除、测试配置跨用例污染。

### 判据：按「用户可见路径」建 e2e，不按代码模块

一个子系统有几条用户能看见的结果，就要有几条 e2e。例（错误提示的 5 条路径）：
① 失败 ⇒ 段落出现「重试 / 错误原因」；
② 连续失败达阈值 ⇒ 弹窗；
③ 点重试 + 网络恢复 ⇒ 真的译出内容（不能只断言「错误消失」）；
④ 同语言 ⇒ 弹提示；
⑤ 反向：语言不同 ⇒ 不弹（排除「无条件弹出」的假实现）。

只验 ① 就报完成 = 漏掉 ②③；只验 ④ 不验 ⑤ = 排除不了假实现。

### 每条 e2e 必做三件事

1. **正反成对**：断言该出现的出现，还断言不该出现的不出现；
2. **加严最后一跳**：重试类断言不能停在「状态被清」，要断言目标结果真的达成；
3. **每用例独立环境**：`setup()/teardown()` 独立起浏览器 + server，用 `try/finally`；
   共享实例 ⇒ `chrome.storage` 跨用例污染。

### MV3 内容脚本 e2e 的四个硬坑

| 坑 | 症状 | 解法 |
| :--- | :--- | :--- |
| 页面级 `setRequestInterception` | 拦不到扩展请求 | 请求由 SW 发出 ⇒ patch `worker.evaluate` 里的 `globalThis.fetch` |
| 发消息不带 `tabId` | 扩展状态有值但加载为 0、页面毫无动静 | background 从 `sender` 推断；消息发到 popup。**必须显式带 tabId** |
| 从 SW 内部 `chrome.runtime.sendMessage` | `Receiving end does not exist` | 开一个扩展页（如 `popup.html`）发消息 |
| 新起浏览器 `targets().find(SW)` | 返回 `undefined` | SW 懒启动 ⇒ 用 `browser.waitForTarget(...)` |

### 两个「测量骗人」的老坑

- **`getBoundingClientRect()` 读到中间态**：页面未完成布局时可差 32~50px。
  差异可疑时必须重测确认可复现，别拿单次读数改代码。
- **长序列逐页点击导航会中途失效**：原版点击后 DOM 被替换 ⇒ 后续 `querySelector`
  拿不到导航项 ⇒ 整串结果全 0。**每页单独起浏览器测**。

### 「偶发失败」不是可以跳过的理由

门禁 3 次里 1 次失败被当偶发跳过 ⇒ 绿灯每次都有 1/3 概率是运气。
修法实例：最后一条用例故意让操作失败，失败路径排了重试定时器；
用例结束 `after()` 就销毁 jsdom，遗留任务访问 `document` ⇒ `ReferenceError` ⇒ 整个文件失败。
解法：用例末尾补足收敛时间，让重试定时器在销毁前跑完。
**这是测试卫生问题，不是产品缺陷**（真机上 `document` 一直存在）。
判据：连跑 10 次单文件 + 连跑 3 次全量门禁都稳定才算修好。

### 配置存储的浅合并会静默丢用户数据

`setSettings(patch)` 顶层浅合并时，调用方只传片段会让 schema 为其余字段补默认值：

```
用户设 X = 42
→ patchConfig({ config: { toastErrorMinTimes: 5 } })   // 只传一个字段
→ X 变成默认值 2 ❌ 静默丢数据
```

**正确写法**：调用方展开现有值 `{ config: { ...current, 改动字段 } }`；
**更强的做法**：存储层对常被片段修改的对象做深合并兜底，将来谁写错也不丢数据。
防护测试覆盖：① 片段不冲掉其余字段 ② 传完整对象仍能覆盖。

### 报错位置 ≠ 故障位置（e2e 超时先怀疑隐式依赖）

实例：e2e 偶发报 `TimeoutError: Waiting for selector '#pane-custom.active'`，
把超时从 30s 抬到 60s 仍挂 ⇒ 证明**不是慢，是永远不会发生**。
两层真因都不是超时：

1. **用例间隐式依赖**：该用例依赖上一条先建好某个对象；上一条慢/挂 ⇒ 连锁挂，
   报错却是「等 pane 超时」（误导）。
2. **导航激活竞态**：`openExtensionPage` 点完导航项就返回，不等分区可见；
   后续点击打在隐藏面板上 ⇒ 不触发 tab 切换 ⇒ 目标永远不会 active。

做法：
- 超时抬高后仍稳定挂 ⇒ 立即转向「哪些前置条件没满足」，不要再加时间；
- 页面就绪 helper 必须**等到目标分区可见**才返回；
- 每条 e2e **自己准备自己需要的数据**，不依赖前一条（宁可重复创建）。

### 「不摆假控件」要写成门禁，不能靠纸面审计

实例：某卡里两个开关已按要求 `disabled` 并标注「未实现」，
但同一张卡第三个按钮漏了 —— 无绑定、未禁用、点了没反应。

修法不是再人工数一遍，而是加静态门禁：
> HTML 里每个带 id 的可点击控件（`<button>` / `<input type=checkbox|radio>`）必须满足其一：
> ① 在主脚本被引用 ② 有 `disabled` ③ 有 `hidden` ④ 白名单（事件委托/模板除外）
> ⑤ id 由前缀模板拼出。

实测一次抓出 4 个：真缺口 + 前缀模板 + hidden 载体 ——
**规则要同时容纳后几类，否则门禁会被误报淹没**。
再加一条：**同一子系统的所有入口必须一起禁用**，测试显式列举 id 断言全部 disabled。

### 审计要落到文档，否则每轮从零重跑

同一批检查（「哪些卡缺了」「哪些控件没绑定」「哪些通知没实现」）只留在对话里，
下次继续干会再跑一遍。做法：在差异台账里开「逐页复审计结论」条目，
用表格固定「原版有 / 复刻缺 / 定性（排除 / 用户裁决 / 真缺口）」，下次从表尾继续。

**对比工具的已知伪差**：自动对比输出里的「多卡」可能是解析伪影
（复刻平铺渲染 vs 原版懒加载）⇒ **只看「缺卡」**，别被「多卡」带着查不存在的问题。

### 「还剩什么没复刻」要变成一条命令，不是一轮审计

判断「原版有、复刻缺」时，两种错误方法：

| 方法 | 为什么错 |
| :--- | :--- |
| 按可见文案比对 | 文案会拼接/截断/换行/i18n 改写。原版 label+description 两段，复刻只有 label ⇒ 必误报 |
| 按 locale key 比对 | 大量文案 key 不是设置项（700 个 key vs 真实 40 项），全是噪音 |

**正确方法**：按稳定标识（如 `data-settings-target`）比对。
- 复刻：HTML/代码里的标记（动态生成卡也有标记）；
- 原版：真机 DOM 解析得到的 target。

固化成命令（如 `npm run audit:targets`），输出三段：
`原版 target 数 / 复刻 target 数 / 原版有而复刻缺（分「已排除」与「未定性」）`。
**未定性必须为 0** 才算复刻完整。
两张表要列出来让人审：`EXCLUDED`（排除项）/ `RENAMED`（能力等价但命名不同，
最易误判成缺口）。新增排除项必须同时改规格 + 排除表 + 差异台账。

### 断言要能区分「谁发的」，否则抓不到回归

写回归测试时必须实测「改回旧实现 ⇒ 测试失败」。
实例：给「标题语言检测走完整投票链」写的测试第一版断言
`sent.includes('detect:language')` —— 实现改回旧启发式后**依然通过**，
因为正文段落也发同一请求。改成断言**具体载荷**（`detectedTexts.includes(标题文本)`）才对。
另一教训：修标题检测时想当然无条件跑检测，被既有测试抓住 ——
用户显式语言/网址强制优先，检测只在 auto 时兜底；同一个页面不能有两种源语言。

### 造假的引擎响应 ⇒ 假失败，别急着改产品代码

e2e 里 patch 请求返回固定 JSON，用例挂了，差点改产品代码。
直连诊断脚本（不 patch）一看功能本来就正常 ——
真因是假响应结构与真实服务不一致（解析不到 ⇒ 假失败）。
**判据**：mock 响应失败时先用真实服务跑一次；真实能过 ⇒ 是 mock 的问题。
「造假的输入」与「造假的输出」是两回事：patch 成 500 制造失败场景合理；
伪造一个**成功响应**易因结构不符而假失败。

### 错误文案：保存类统一，校验/查询类保留原因

把原始错误消息直接显示给用户是 UX 缺陷（会看到 `Cannot read properties of undefined`），
但**不能一刀切**：原版全仓可能只有少数几处带错误插值（导入部分失败、删除快照失败等），
这些用户需要知道原因才能补救。按类别区分：

| 类别 | 显示 |
| :--- | :--- |
| 保存（`config:set` / `credential:set` / `provider:delete`） | 固定「保存未完成，请重试。」类文案 |
| 读取（`config:get` / 设置读取） | 原版对应固定文案 |
| **查询 / 校验**（拉列表、测连通性、创建时 ID 重复） | **保留原因** |

门禁要按「最近的 `send({type})`」分类，不能一刀切禁 `error.message`。
批量改断言前分清：契约测试（断言旧文案）该更新；**校验断言**（「ID 不能为空」「ID 重复」
「清理缓存成功」）绝不能改。

### 查缺口前先确认「原版到底有没有这功能」

**不要用 locale JSON 判断原版有没有某功能。**
实测大量 key（20%+）在全部 bundle 里零出现 —— 是历史版本删功能留下的死文案。
本会话因此白查两条：「导出含凭据」「导入未知字段」—— locale 有、代码已删。

判据：
```
locale 有 + 代码有 ⇒ 在用
locale 有 + 代码零 ⇒ 文案残留，不是缺口（但先排除「换了新 key / 代码拼 key」）
```
二者都无才是真残留。可固化成命令 `audit:key <key>`。

### 测段高必须有正确的测量方法

**错误 1：不固定视口**。默认 800px 宽 ⇒ 内容列变窄 ⇒ 长描述换行成 2 行
⇒ header 高度凭空造出 18px 差。**必须先 `await page.setViewport({ width: 1400, height: 1000 })`。**

**错误 2：切页后把旧页的段也算进去**。
某些页用 `panel.hidden = true` 切页，但 CSS 有 `display: contents !important`
⇒ 压过 `[hidden]` 的 `display:none` ⇒ 旧 panel 的 section 仍参与布局。
判定可见性必须**沿祖先链**检查：

```js
const visible = (el) => {
  let n = el
  while (n && n !== document.documentElement) {
    if (n.hidden) return false
    const cs = getComputedStyle(n)
    if (cs.display === 'none' || cs.visibility === 'hidden') return false
    n = n.parentElement
  }
  return el.getBoundingClientRect().height > 0
}
```

**错误 3：用错导航 id**。真实 id 不一定是你猜的那个；
先跑一次 `[...document.querySelectorAll('.<nav-item>')].map(n => n.dataset.sectionTarget)`
拿清单，不要猜。

### 完整测量脚本骨架

```js
await page.setViewport({ width: 1400, height: 1000 }) // ← 必须
await page.goto(url)
await sleep(3500)
for (const id of navIds) {
  // ← 真实 id，不猜
  await page.evaluate(
    (s) => document.querySelector(`<nav selector>${s}`).click(),
    id,
  )
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await sleep(400)
  const rows = await page.evaluate(visibleSectionMeasure) // ← 沿祖先链判可见
}
```

**段类型不止一种 class**：某些页用不同 block class（selection/hover 等），
只查一种会得到 0 段。

### 用「target → class」全量对照找类名误用

把每个页面的 `[data-settings-target]` 及其 class 全量导出，逐个与原版组件定义核对。
原版组件常用短变量名，按 target 反查：搜 `target:"services.webpage"` 附近的
`className`，再 grep 组件定义函数体。**原版组件的 `className` 就是真值。**
建立已知映射表（target → 原版组件/类），避免重复核对；发现误用就按「扫同类」原则全扫。

### 设置页没提到的字段不一定是缺口

反方向审计（content/background 读了但 UI 没提）会列出大量字段 —— **绝大多数不是缺口**：

| 类别 | 例 | 判断 |
| :--- | :--- | :--- |
| 规则字段（站点级） | `articleSelector` / `bodySelector` / 阈值 | 在规则页填，不在全局设置 |
| 内部配置 | `enableDeferredRender` / `checkSelfUpdate` | 原版 options 里也只是被函数读取，不是 UI 控件 |
| 出厂隐藏 | 某开关 `{enabled:false}` | 零行为 |

判据：不要只看「复刻 UI 没提」，要看原版 options 里有没有对应控件：
```sh
rg -c '<field>' original-unpacked/<options-bundle>.js   # 1 次 = 只被读取，不是控件
rg -o "<field>[^,}]{0,80}" original-unpacked/<options-bundle>.js
```
原版里是 `function xxx(e){return e.field…}` 形式 ⇒ 内部配置，不需要 UI。

### 探针报「没有反应」时，先怀疑探针

实例：自写探针报「16 秒 0 个译文 wrapper」，但既有 e2e 同场景 6/6 通过；
重写探针后 2 秒出 10 个 wrapper。
常见原因：触发消息返回 `{ok:true, data:{...}}`，必须**检查这个返回值**，
否则消息可能根本没被处理（如扩展页未加载完就 evaluate、或 tabId 取错）。

**可靠骨架**（与既有 e2e 一致）：

```js
const tabId = await worker.evaluate(async () => {
  const tabs = await chrome.tabs.query({})
  return tabs.find((t) => (t.url || '').includes('article.html'))?.id
})
const popup = await browser.newPage()
await popup.goto(`chrome-extension://${extId}/popup.html`, { waitUntil: 'domcontentloaded' })
const res = await popup.evaluate(
  async (id) =>
    chrome.runtime.sendMessage({
      type: 'translate:page',
      payload: { to: 'zh-CN', from: 'en', tabId: id },
    }),
  tabId,
)
await popup.close()
console.assert(res?.ok === true, 'trigger 必须返回 ok:true')
```

**判据**：`res.ok !== true` ⇒ 探针问题，不是产品问题。
若 `res.ok === true` 但仍无结果，再查渲染/消息路由。

## 先验探针，再查问题

自己的探针会骗你多次：采集太早（渐进渲染有平台期）、视口默认 800 导致换行、
选择器只查部分段类型、没检查动作返回值。

### 铁律：探针报异常时，第一步是验探针

顺序固定，不许跳：
1. **有没有现成测试覆盖同一场景？先跑它。**
   测试通过 ⇒ 产品没问题，是你的探针的问题。
2. **探针检查返回值 / 前置条件了吗？**
   - 动作消息必须 `res.ok === true`；
   - 页面必须已注入扩展标记（如 `document.documentElement.dataset.<ext>Ready !== undefined`）；
   - tabId 必须取对（`chrome.tabs.query` 里按 url 找）。
3. **测量类探针固定环境了吗？** 视口、轮询到稳定（不要纯固定 sleep）、选择器完整。
4. 以上都确认无误，**才**开始怀疑产品。

### 结构性/静态问题用 grep 和读码，不用探针

### 第 5 次被探针骗：关闭临时扩展页后必须等被测页重新 active

发动作消息用的 popup 页是额外打开的 tab；`popup.close()` 后 background 查
「active tab」需要一点时间切回来 —— 不等这 300ms，background 找错页面。
```js
const res = await popup.evaluate(/* ... */)
await popup.close()
await new Promise((r) => setTimeout(r, 300)) // ← 缺这一行就是 0 个结果
```
加上后 1 秒出结果。

### 通用规则

写探针前，先读一遍已有的同类 e2e，把它的等待/前置条件全部照抄；
不要自己从零拼 —— 多数探针事故是漏了 e2e 里已有的某一步。
