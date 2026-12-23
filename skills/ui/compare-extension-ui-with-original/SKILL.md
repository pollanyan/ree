---
name: compare-extension-ui-with-original
description: 与任意原版 Chrome/Edge 扩展逐项对比 UI（设置页/popup）：先比 page→panel→section 三层骨架，再做控件/行级/浮层内部数值取证；覆盖行为对齐、CSS 特异性陷阱、动态内容与远端目录、i18n 换键、契约测试同步、真机并排与 CSSOM 反查。
---

# 与原版扩展逐项对比 UI（compare UI with original）

**何时用**：复刻原版设置页 / popup / 侧栏后需要证明「这一页/这个控件与原版一致」，
或排查「看起来差不多但用户还是说不像」的差异时。

## 铁律 0：方法先于行动

先对齐方法，再行动；**先对比源码，再实测；每个可操作元素都要点击进去看差异**。

合格 = 覆盖 `page → panel → section → 行 → 控件 → 浮层内每一项`，逐个量数值。
只看首层布局就交付 ⇒ 会被下一轮截图打回。

## 铁律 0.5：不要「指哪打哪」——每次都要扫同类

修一个界面元素时，先问「这个缺陷属于哪个模式」，然后把该模式在整个界面全扫一遍：

| 发现 | 必须连带检查 |
| :--- | :--- |
| 某按钮文字居中而非左对齐 | 所有「原版只写 `text-align:left` 的非 flex 按钮」 |
| 某控件高 1~2px | 同 selector 家族的所有实例（不是只看那一个） |
| 某浮层触发按钮缺图标 | 同一 footer/actions 里的所有按钮（逐个比子节点数） |
| 某段静态高度差 N | 同页其余段（一次量完整页） |
| 某行形态从 `.row` 改成原版类名 | 所有遍历 `.row` 的代码（搜索索引、e2e helper、显隐逻辑） |

横扫脚本比逐个截图快：`getComputedStyle` + `getClientRects` 一把 dump 成 JSON，两侧 diff。

## 铁律 0.6：UI 对齐 = 界面 + 行为

一个控件有三种可能的「假对齐」：

1. **UI 上有，但不渲染**（没接进渲染/更新链）；
2. **渲染了，但点了不写配置**（只改 DOM）；
3. **写了配置，但消费端不认**（字段名/结构与读取方不一致）。

合格 = 三样都通，并且要在**真实页面上验证消费端效果**（不只看 storage 里数字变了）。

### 复合状态陷阱：「一个 UI 值 ↔ 多个配置字段」

原版很多控件是三态/多态映射到复合配置，直接存单选值就是 BUG。必须找到原版的映射函数并照抄分支顺序：

```js
// 示例形态（用 --grep 找当前版本的映射函数，别照抄函数名）
readUI(config) =>
  config.translationArea === "body" ? "body"
  : config.generalRule.preTranslateLimiter?.["side.enableTranslate"] ? "main-side"
  : "main"
```

判据：UI 的值域 > 任一配置字段的值域 ⇒ 一定存在映射函数
⇒ grep 字段名 + `function`，读完整分支。

## 铁律 0.7：改 HTML 后必须验证文档树没被破坏

HTML 不是编译产物：一次 `python replace` 把新块插进 `<head>` 并吞掉若干闭合标签，
会导致整个 app-shell 变成某浮层的子节点，多个 panel 全部 0 高，
而构建/类型检查/门禁**全绿**。

**必做检查（改完 HTML 立刻跑）**：开闭标签计数与 HEAD 做**差值比较**，不比绝对值；
覆盖 `div/section/label/select/p/span/strong/small/details/summary/table/button` 等。

⚠️ 换行写 `>` 会骗过校验：多行 `<span ...\n>文本</span\n>` 会让正则找不到
`</span>`，而「两端都不平衡但差值相同」会掩盖不配对。
判据：`<tag ...>` 与其 `</tag>` 距离 > 600 字符 ⇒ 视为未闭合，逐个人工看。
多行 `<strong>`/`<small>` 时优先写成单行。

⚠️ 若工作区策略禁止 `git checkout -- <file>`：用
`git show HEAD:<path> > /tmp/base` 取基线，再写带 `assert count==1` 的脚本重新施加。

## 铁律 1：不要过度引入逆向工具链

用到的是**取证粒度**，不是工具链本身：
- 原版完整解包副本放本机取证目录（可读 bundle/CSS/locale）；
- 反混淆模块树**不入库、按需生成**（如 `wakaru` 等工具），缺失时也能工作：
  直接读 bundle，按函数体/特征片段定位；
- 工具链缺失不能成为门禁依赖。

## 取证优先级

1. **原版 CSS 源**（数值精确）：`original/styles/*.css`；
2. **原版组件源码**：`original/<bundle>.js`（用特征/偏移定位，不整份 read）；
3. **真机实测**：两侧各跑一次同一探针，打印 JSON 比对；
4. **文案**：原版 locale 文件；
5. **出厂值**：原版 `default_config.json` 或动态生成的默认配置快照。

## 术语陷阱：同名的两个「侧边栏/侧栏/弹窗」

不同上下文里同一个词可能指不同东西（如网页自身 `<aside>` vs 浏览器侧边栏扩展）。
先把领域术语列表写清并标注「原版 / 本项目 / 排除项」，再对齐。

## 第一步永远是骨架

三层骨架：`div.<page-root-panel>.<page>-page` → `section.<section-class>` → 行。
判据：section 宽度应与原版一致；偏小几十 px ⇒ 被塞进了 legacy 容器。

### 页根类名决定 modern 层怎么处理

某些页（import/export、services、ai、terms 等）的 legacy 外壳必须设成
`display: contents`（类如 `.settings-v2-contents`），否则整页塌成 1 段。
- `display:contents` 元素**不参与 `>` 选择器** ⇒ 写后代选择器；
- 内联 `style.display='contents'` 会被同特异性类压过 ⇒ 用 `!important` 类。

## 行级判据：按行标题**去重**后与原版同页集合逐条对照

| 区域 | 类 | 关键度量（对照原版，不盲目抄） |
| :--- | :--- | :--- |
| 通用偏好行 | `.settings-v2-general-row` | `gap:24; min-height:40` |
| 场景卡 | `.settings-v2-scene-card` > `.settings-v2-switch-row` | 卡 `padding:16; radius:16` |
| 表单行 | `.settings-v2-form-row` | `gap:20; min-height:41` |
| 关于行 | `.settings-v2-about-row` | `gap:20; min-height:41` |
| 目录行 | `article.settings-v2-catalog-row` | `min-height:65; gap:24`，无 padding 无 border |

## 远端目录 / 远端数据（fetch + 缓存）

原版常把目录/列表做成**运行时 fetch + 本地缓存**，不是本地数据。取证必做：

| 项 | 查什么 |
| :--- | :--- |
| URL 来源 | bundle 里的 URL 常量/拼接函数；实际请求参数与版本号 |
| 响应形状 | 顶层数组还是对象；字段单复数（如 `i18n` vs `i18ns`）；排序字段（`priority`） |
| 缓存 key | storage 键名；缓存对象结构（如 `{version, source, items, updatedAt}`），任一字段不符即弃 |
| 编排流程 | 先读缓存立即渲染 → 并发刷新 → 失败但有缓存不打搅用户 |
| 语言回退 | `i18n?.[lang]?.name || name || id` |
| 假 200 陷阱 | 网关/静态站可能返回 200 但内容是 HTML 404 页 ⇒ 必须校验 `response.ok` + JSON 结构 |

⚠️ 必须实采两个 URL 确认形状，不能照另一个目录的形状猜。
⚠️ 单复数、大小写、数组/对象嵌套是最常见的猜错点。

## CSS 陷阱（都实测踩过）

1. 通用规则的 `min-height` 覆盖 `height`；
2. 专用类名与通用类同特异性 ⇒ 靠书写顺序决胜（覆盖块追加到文件末尾）；
3. 条件渲染 ≠ `hidden`：`display:flex` 的子项即使 `hidden` 仍占 `gap`
   ⇒ `.父容器 > [hidden] { display: none !important }`；
4. 中间包装层吃掉 `gap` ⇒ 用 `display:contents` 反向破包装；
5. legacy 规则特异性压过新规则（`.card-body h3 {...}` ⇒ `!important` 归零）；
6. 原版写 4px、实测 2px ⇒ **以实测为准**，注释写原因；
7. `text-align` 在 flex 容器里失效：全局
   `button { display:inline-flex; justify-content:center }` ⇒ 补
   `justify-content:flex-start`，**不要删**原版的 `text-align:left`；
8. `strong`/`small` 字号必须显式写（全局 `common.css` 的 `strong{13px/17}` 在后面会压过），
   并加 `display:block`；
9. `createSelectReplacement`（搬走原生 select）vs `createSettingsSelect`（只同步）：
   用错 ⇒ select 从文档消失 ⇒ `el()` 抛错 ⇒ 整页 init 中断。

## 分组生成 vs HTML 手写：混用必炸

分组函数两个分支只搬控件、不删源行 ⇒ 留空壳卡（如 732×34 空壳）。
不删的后果：modernize 建出的 `.card` 留空壳 ⇒ 要么统一重建，要么统一保留，不要混用。

## 删除节点 = 中断 init

`el(id)` 找不到元素就抛错并中断整个 `init()` —— 整页绑定全不执行。

固定步骤：
1. `el<T>('x')` 改为 `document.getElementById('x') as T | null`；
2. 每个使用点加守卫（含 `?.textContent`）；
3. 事件绑定改 `?.addEventListener`；
4. 跑全量单测。

⚠️ 保留 id 但隐藏时：把控件放进 `<div hidden>` 载体即可，`getElementById` 仍找得到。
但不要给这个载体加 `data-section` —— 「导航项与 DOM section 数量一致」测试会把它算成
第二个 section。

## 服务/实体列表与配置表单（常见形态）

- 原版列表可能按 `group` 分类后再由 `available`/开关过滤；`group` 只决定分组，
  不决定是否显示。
- 免费/内置引擎可能不在自定义 provider 目录里 ⇒ 其「配置」按钮走特殊路径，
  不要让它落到目录表单的首项。
- 测速/测试类提示通常带服务名与示例译文：复刻保留插值。
- 服务下拉分组数与原版一致（如免费 / 大模型两个 `<optgroup>` 或原版 4 组）。
- 「配置」入口打开抽屉还是内联表单、是否可 resize，按原版调用点参数，不统一套。

## i18n：改文案必须同时改键（按项目键方案）

- 若键 = `前缀 + sha1(中文) 前 8 位`：**改中文必须换键，旧键要删**；
- 同步脚本自检「0 死键 / 0 残留」；
- 常见坑：`--write` 不会从新文案推出新键（先手动加源）；删文案要同步删源键；
  引用扫描只扫白名单文件（漏扫会误报残留或漏报死键）；
- 文案占位符（`{key}` vs `{1}`）与原版一致，见 `verify-extension-ui-against-original` §4。

## 契约测试同步

改布局/删控件后 grep `tests/`，按**真实变化**更新（注释写明原版依据）：

| 旧断言 | 正确处置 |
| :--- | :--- |
| 旧类名/旧说明元素存在 | 改成原版新结构类名 |
| 点「保存」按钮保存 | 原版该页无保存按钮 ⇒ 触发控件 `change` / 即时保存 |
| `querySelectorAll('.card .row')` | 补 modern 类名（form-row / switch-row） |
| 某数据是独立 storage key | 实际在整包 settings 里 ⇒ 用 `config:get` 读回 |

⚠️ **e2e 分区陷阱**：同一页可能属于不同导航分区（如主题在 general、术语库在 terms）；
`activateSection('#p-theme')` 会切走当前分区 ⇒ 后续点击 0×0 落空。
**必须先显式切到目标分区**。

⚠️ **`waitForFunction(async () => …)` 不可靠**：某些 Puppeteer 版本对 async 谓词
处理不稳定 ⇒ 改用「轮询 DOM + 事后 `evaluate` 断言」。

## 收尾清单

1. 日常门禁（lint/format/typecheck/单测/清单校验/i18n/UI 静态检查/文档事实）；
   涉及原版对齐再跑对齐门禁；
2. e2e（按项目的真浏览器命令/环境变量）；
3. 版本 patch ×多处（`package.json` / manifest 源 / lockfile / 构建产物 manifest）；
4. 变更日志**顶部**条目；
5. 差异台账登记（先 grep 确认编号未占用）；
6. 交接文档顶部状态更新版本与门禁数字；
7. 格式化 + lint；删除临时探针 `tools/_*.mjs`；
8. 构建后用真机并排贴数值；
9. 把本轮新教训写回技能。

## 真机并排要点

```js
const b = await puppeteer.launch({
  executablePath: EDGE_OR_CHROME,
  headless: 'new',
  args: [`--load-extension=${DIR}`, `--disable-extensions-except=${DIR}`, '--no-sandbox'],
})
await new Promise((r) => setTimeout(r, 9000))   // 扩展页/异步数据加载要等够；不要靠过短固定等待
// 原版未登录可能停在 #account，先点导航到目标页
```

- 包名是 **`puppeteer-core`**，不是 `puppeteer`；
- 原版副本需可写临时目录时（状态/缓存），先 `cp -R original /tmp/orig-copy`；
  报「target 超时」先重建临时副本。

### 探针坑

1. `display:contents` 子树必须递归拍平；
2. `querySelectorAll('section')` 会命中隐藏页 ⇒ 必须判 `height > 3`（或沿祖先链判可见）；
3. 按文案找按钮会点到外层容器 ⇒ 用 `getElementById` 或稳定属性；
4. 量文字位置用 `Range.getClientRects()[0].left`，不是 `offsetLeft`；
5. **深度限制会截掉深层节点**：目录行在较深层级，`d>5` 会全漏
   ⇒ 先确认探针深度够；
6. **面板高 0 时先看祖先链** —— 出现语义无关父节点 ⇒ HTML 结构被破坏；
7. 原版页根类名各不相同（有的页没有 panel 类）⇒ 选择器按页分别写。

### 用 CSSOM 反查谁在赢（最有效一招）

```js
for (const sh of document.styleSheets) {
  let rs
  try { rs = sh.cssRules } catch { continue }
  const w = (rules) => {
    for (const x of rules) {
      if (x.type === 1) {
        try { if (el.matches(x.selectorText)) hits.push(x.selectorText + ' => ' + x.style.padding) } catch {}
      } else if (x.cssRules) w(x.cssRules)
    }
  }
  w(rs)
}
```
