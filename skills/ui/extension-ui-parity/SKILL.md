---
name: extension-ui-parity
description: 对齐任意 Chrome/Edge 扩展原版 UI（设置页/popup）时用：确认当前基线、真机 dump 原版页面、源码定位函数与偏移、双向逐项 diff、按标记重建卡片、computed style 对比与常见复刻陷阱；适用于「照着原版做 UI」的复刻任务。
---

# 对齐原版 UI 结构与文案（extension UI parity）

**何时用**：用户反馈「和原版差异很大 / 请搞成一致 / 配置项对齐原版」；
或需要复刻原版设置页 / popup / 侧栏的某个分区与控件。

## 何时都适用的三条铁律

1. **不得自造配置字段** —— 新增任何配置键前，必须在**当前基线**的解包产物里
   grep 到证据（字段定义/读取/写入都算；两个都要有消费者）：
   ```sh
   grep -rn "<字段名>" original-unpacked/ --include='*.js' --include='*.json'
   # 或按函数/关键词走读：
   node tools/walk-original-source.mjs --grep=<字段名>
   ```
   - **文案键 ≠ 配置字段**：`t("...hoverTranslateEnableLabel")` 只是文案，
     不等于存在同名开关。
   - 原版若用**下拉选项值**（如 `"Off"`）表达「关」，就**不要**额外造一个
     boolean 开关字段。
   - 原版写读分离的要查两边：只在某个组件里被读，不代表存在独立配置键。
2. **证据必须来自当前基线版本** —— 在规格/基线文档里明确写下现行版本；
   历史版本（旧解包副本、旧文档里的旧偏移）只作追溯。
   所有取证走**统一解析器**（带版本断言，见 `acquire-extension-baseline`）。
   ⚠️ 混淆后**函数名与行号跨版本漂移**：旧版本函数名在新版本可能已不存在，
   必须用 `--grep`/特征片段/函数体重新定位，不能照抄旧偏移。
3. **总原则** —— 复刻原版，除非规格主动去除/变更并登记；
   **先走读源码，再测试比对**；页面**结构**和**文案**都要复刻
   （卡片数/顺序/条件行/分区归属/i18n 原文案），**不只是配置项清单**。
   用户说「差异还是很大」往往是因为只对了清单、没对结构。

## 「复刻过」≠ 达标

- 登记过「已对齐」不等于真对齐：D-* 差异记录往往只覆盖**功能取舍**，
  **形态（尺寸/圆角/描边/配色/间距/控件类型/图标形状）**一条都没登记。
- 形态只能靠**真机 computed style 逐项实测**发现；
  用户截图对比是最高优先级信号 —— 看到对比图就主动逐块比对，不等用户列清单。

## 双向 diff 铁律（复刻踩过的最贵的坑）

**报告任何「原版有、我们缺」之前，必须先核对自己的实现确认真的没有。**

- 反例：断言「某服务设置卡缺三块（颜色字号/字体/更多样式）」⇒ 错了，
  三块我们全都有，只是改了名。
- 反例：断言「popup 缺两个按钮」⇒ 错了，那两项打开的是原版官网在线工具
  （可能属于排除项或已登记差异）。
- 同类错误的另一方向：**locale 里有的 i18n 词条可能是原版未接线的死文案**
  ⇒ 只有**代码引用**才算功能存在。
- 两方向根因相同：**没有双向逐项 diff 就下结论**。

### 「缺口」的三查顺序（固定）

判定「原版有、我们缺」必须依次查：
1. **规格/范围里的排除项**；
2. **已登记的差异台账**（有意差异 D-* / 修复 F-*）；
3. **自己的实现**（确认真的没有）。
⇒ 才叫缺口。

### 差异记录只管功能取舍，不管视觉形态

**功能清单对齐 ≠ 完成**；形态差异靠真机 computed style 逐项实测比对。

---

## 步骤

1. **确认基线**：读规格/基线文档里的当前版本；确认原版副本版本匹配。
2. **真机取 ground truth**（比只读源码更快拿到最终形态）：
   - 把原版解包副本复制到临时目录（或直接从取证副本）用 headless Edge/Chrome
     `--load-extension` 加载，打开 `options.html` / `options_v2.html` / `popup.html`。
   - 注意：很多现代扩展页需要在扩展上下文里运行
     （`file://` 打开会报 `This script should only be loaded in a browser extension.`）
     ⇒ 必须通过 `chrome-extension://<id>/...` 打开，或走读源码坐标。
   - ⚠️ 原版有登录/会员态：未登录可能停在账户页或隐藏某些设置项，
     按需切到目标分区后再 dump。
   - `screencapture`/系统截图权限可能不可用 ⇒ 优先用
     `getComputedStyle` + `getBoundingClientRect` + `innerText` 作为主证据。
3. **源码定位偏移**：直接读 bundle（混淆文件无有意义行号，用字符偏移），
   - 分区定位：`grep -n 'data-settings-target' <bundle>.js`
   - 导航项/组件：`node tools/walk-original-source.mjs --grep=<route或文案key>`
   - 记住旧版本函数名可能已不存在，只当历史线索。
4. **取原版文案**：从 locale JSON（如 `_locales/zh-CN.json` 或扩展自己的 locale 文件）
   取真值，与自己的 i18n 源逐条比对（脚本见下）。
5. **实施**：控件节点只**移动**不重建（保住 id 绑定）；
   用 `data-*-marker` 标记分组，modern shell 按标记重建卡片。
6. **验证**：日常门禁 + UI 冒烟 + 真浏览器逐项 computed style 对照；
   动了文案/对齐基线再跑对齐门禁（配置对账、文案对账、对齐测试）。

---

## 原版 CSS 的两个来源（popup / options 都一样）

原版常同时把 CSS 放在：
- 解包目录的 `styles/*.css`；
- **bundle 内嵌的同名字符串模板**：`<bundle>.js` 里形如
  `"base.css": \`...\`` / `"popup.css": \`...\``。

提取内嵌版（做计算样式对比时最方便，一次拿全）：

```python
import re
s = open('original-unpacked/popup.js', encoding='utf-8', errors='replace').read()
for m in re.finditer(r'"([\w.-]+\.css)":\s*`', s):
    name = m.group(1); start = m.end(); end = s.index('`', start)
    open(f'/tmp/origcss-{name}', 'w', encoding='utf-8').write(s[start:end])
```

⚠️ 页面 HTML 只链其中一部分 CSS（如 popup 可能不链 pico/无关样式）
⇒ 对比时按实际 `<link>`/`<style>` 清单来，不要把无关 CSS 算进去。

## computed style 逐项对比工装（形态对齐主力）

只读 CSS 源码会漏掉「继承 / em 基准 / 特异性覆盖 / 实际渲染尺寸」，
只有**渲染**才暴露。做法：

1. 用**原版真实 CSS**（上面提取的内嵌版）+ **原版页面关键 DOM 片段**塞进一个空白页；
2. 用同一套属性探针读自己 `dist/` 的页面；
3. 逐项打印差异表。

探针至少取：`fontSize / fontWeight / lineHeight / color / backgroundColor /
borderRadius / height / minHeight / padding / marginTop / gap / display /
alignItems / justifyContent / border / borderWidth / flexShrink` +
`getBoundingClientRect()`。

### 对比表最常见的五类真凶

| 现象 | 真凶 | 修法 |
| :--- | :--- | :--- |
| 中文/文字整体偏细 | 自己加的全局 `-webkit-font-smoothing: antialiased`，原版 CSS 没有 | 删掉（用像素笔画数验证，不只凭目测） |
| 尺寸差一点点 | 原版用 `em`（相对自身 font-size），自己写死 px | 照抄 `em` + 继承正确 font-size |
| 高度被撑开 | 通用 `input/select { min-height: 36px }` 覆盖 | 该选择器上**一并覆盖 `min-height`** |
| 边框/圆角不对 | 特异度：`.popup input[type=checkbox][role=switch]` (0,2,1) 胜过 `.popup .x` (0,2,0) | 加属性选择器提特异度 |
| 暗色偏蓝 | 原版暗色是中性灰，自己用了全局蓝色变量 | 作用域内覆写背景变量 |

---

## 原版页面常见结构事实（**每次都要按当前版本复核**）

> 以下是复刻常见形态，不能当本扩展的事实；取证方式与结论都要重跑。

- **顶部品牌区**：有的原版 popup 没有任何品牌名/logo/标语，
  只有登录态链接/会员徽标/简洁模式开关 ⇒ 多出来的品牌行属于自选，不是复刻项。
- **服务与大框**：常见 `div.translation-service-container` 内多个
  `div.min-select-container` 行，行高 44px、背景色变量、首尾圆角 10px 等。
- **footer 三栏 grid**：`grid-template-columns: minmax(0,1fr) minmax(0,2.4fr) minmax(0,1fr)`；
  左（设置齿轮 + 文案）/ 中（隐私/版本）/ 右（更多功能）。
- **模式切换双 SVG** 24×24，亮/暗色随主题变；文案随状态变化。
- **不能翻译的原因分类**（本地文件/扩展页/受限页/扩展禁用/站点禁用/需刷新）
  ⇒ 各给各提示并禁用主按钮；判定函数通常检查协议、PDF、商店页等。
- **内容脚本就绪态决定按钮可用性**：`isContentReady` 为假时主按钮禁用、
  功能按钮组 disabled ⇒ 复刻的 popup 初始态不能全可点。

## 批量取原版分区清单 + 文案（脚本模板）

```python
import re, json
s = open('original-unpacked/options_v2.js', encoding='utf-8', errors='replace').read()
d = json.load(open('original-unpacked/_locales/zh-CN/messages.json', encoding='utf-8'))
start = s.index('function <当前基线分区渲染函数>(')  # 先用 walk --grep 定位
fend = s.find('\nfunction ', start)
block = s[start:fend]
for m in re.finditer(r'"data-settings-target":\s*"([^"]+)"', block):
    print(m.group(1))
for m in re.finditer(r't_1?\("([^"]+)"\)', block):
    k = m.group(1); v = d.get(k)
    if isinstance(v, str) and len(v) < 70:
        print(f"  {k} = {v}")
```

⚠️ 函数名是版本相关占位符：先 `--grep=settings-target` 找当前函数名再填。

## 常见原版自绘骨架（对照用）

- 很多 modern options 整页**零原生 `<select>`**（`querySelectorAll('select').length === 0`），
  全部是自绘 `button.settings-v2-select-trigger`；
- 原版 CSS 可能没有 `.settings-v2-field` / `options-lang-select-trigger` 这类包装层
  ⇒ 控件是行的直接子节点。

### 自绘下拉结构（照抄这个形态）

```js
// 常见结构
class: `settings-v2-select${variant === "compact" ? " is-compact" : ""}`
|> button.settings-v2-select-trigger[aria-haspopup=listbox][aria-expanded]
    > span（选中值，ellipsis）
    > img.settings-v2-select-arrow   // 16×16 之类
```

- **compact**（行内）：min-height 32 / padding 5px 8px / 透明底 / 无描边 /
  圆角 6 / fs 14 / fw 500；
- **默认**（如主题下拉）：min-height 40 / padding 8px 12px / 1px 描边 / 圆角 8。
- 以实际 computed style 为准，不要只照抄数值。

## 右键菜单（通用形态）

```js
// 典型：按平台/旧 API 选 contexts，再按开关过滤
const contexts = isLegacyApi ? ["action"] : ["browser_action", "page_action"];
const items = [
  { id: "toggleTranslatePage", contexts: ["page", "frame", "selection", ...contexts] },
  { id: "openOptionsPage", contexts },
  // ...其他项（排除项不建）
];
chrome.contextMenus.create(item)
```

- 常见开关：`if (!settings.isShowContextMenu) return false;` ⇒ 开关关时**全部**项隐藏；
- 点击 openOptionsPage 通常调 `chrome.runtime.openOptionsPage()`；
- 复刻前先确认本扩展的菜单项清单与排除项，别把原版全量照搬。

---

## 图标 / 视觉设计：没有图片读取权限时的核对法

当无法直接看图或只有参考图时，用可复算的像素/几何手段：

### ① ASCII 光栅化（把图形「读」出来）

在 headless 浏览器把 SVG 画到 `<canvas>`，按亮度阈值映射字符：
- 64px 整图看清构图；16px / 32px 槽位必须单独渲染（细节在小尺寸会糊）；
- 多个候选并排打印对比；
- 深底时先看主色，亮像素才是图形，别把整屏当字形。

### ② SVG → PNG 光栅化（零外部依赖）

headless 浏览器 + `<canvas>`：`new Image()` 加载 SVG data URL → `drawImage` →
`toDataURL('image/png')` 写文件。

⚠️ 两个坑：
- **SVG 的 XML 注释里不能出现 `--`**（Markdown 表格分隔线 `|---|---|` 会让整个
  SVG 解析失败，且 `img.onerror` 静默失败）⇒ 注释表格用 `| :- | :- |`；
- data URL 用 `data:image/svg+xml;charset=utf-8,` + `encodeURIComponent(svg)`；
  含非 ASCII 注释时 base64 形式也会失败。

### ③ 图标改动的连带面

图标常同时存在于多份来源（如 `public/icons/*.svg`、页面内联 SVG、代码内
`createElementNS` 生成器）⇒ 改一处必须同步其余，并加单测锁住关键坐标/路径。

---

## 复刻常见坑（每条都是实战真 bug，泛化版）

- **搬错分组**：把多个 section 的所有行搬进同一张卡 ⇒ 组标题与行分离、行重复/顺序乱
  ⇒ 按标记分组重建卡片。
- **插入锚点被移走**：循环里 `row.remove()` 后那行已脱离 DOM ⇒
  `insertBefore(card, row)` 抛 `NotFoundError` ⇒ 锚点用不会被移走的兄弟节点。
- **外壳挂载顺序**：外壳同步执行时子树还没进 document ⇒ `getElementById` 落空
  ⇒ `init()` 中断（「缺少元素 #xxx」）⇒ 先 `replaceChildren(shell)` 再重组。
- **`<details>` 在 flex 容器里折叠失效**（Chromium 行为）⇒ 折叠内容仍可见
  ⇒ 补 `details:not([open]) > *:not(summary) { display: none }`。
- **`:has()` 用了旧类名**：modernize 会替换节点 ⇒ 用新类名，不是 legacy `.row`。
- **状态容器带了说明类名**（如 `.hint`）⇒ 组件把它当说明文字取 ⇒ 多出空说明块
  （空白标题行）。
- **i18n 键规则**（按项目而定）：若键由内容哈希生成（如 `ui_<hash8>`），
  改文案要同步换键并删旧键；新增前 grep 确认没被占用；
  占位符语法（`{1}` vs `{name}`）按原版，不要混用。
- **原版门控的功能语义**：原版用 `availability[...]` 控制「某些场景/卡片不出现」，
  不实现的功能其场景不出现 ⇒ 别摆空壳；也不要照抄原版总开关导致自己可用项被滤掉。
- **删旧编辑器要同时删保存时的回写**：否则另一页保存会覆盖用户在新页的编辑。
- **规则值列是下拉还是文本框**：原版是下拉（如语言码全集去掉 auto），
  自造自由文本会产生永远匹配不上的死规则。
- **`display` 规则盖掉 UA `[hidden]`**：`button { display: inline-flex }` 等
  ⇒ 用 `hidden` 属性隐藏的元素仍显示 ⇒ 给隐藏载体补 `[hidden] { display: none }`
  （注意 `<a hidden>`、`<svg>` 无 hidden 属性等变体）。
- **隐藏载体被一起删掉**：把原生 `<select>` 换成自绘触发器的中间载体若留在
  待删行里，`row.remove()` 连带删除 ⇒ `getElementById` 返回 null
  ⇒ 载体必须移进触发器容器。
- **异步填充选项**：下拉选项来自异步消息/请求 ⇒ 创建时快照为空
  ⇒ 监听原生 select 变化或数据到来后再同步。
- **测试桩返回 `undefined` 而不是 Promise**：`chrome.contextMenus.update` 等 API
  在单测桩里可能不返回 Promise ⇒ 用 `Promise.resolve(api(...)).catch(...)`。
- **同一行被处理两遍**：modernize + 重组各跑一次 ⇒ 行上的自定义标记
  （`data-v2-number` 等）必须随行搬运，否则第二遍读不到导致形态静默退化。
- **SVG 元素没有 `hidden` 属性**（只有 HTMLElement 有）⇒ 用 `style.display` 切换。
- **popup 的当前 tab 解析只跑一次**（init 时）⇒ 测试「不同页面 URL ⇒ 不同分支」
  要每个 URL 独立页面/测试文件/进程，同进程重复 `import` 入口不会重跑顶层代码。
- **原版 CSS 没写的属性 ≠ 可以随便写**：如原版 `.footer-link-text` 没写
  `font-weight`（=400），用户却说「原版加粗、我们不加粗」⇒ 真因可能是
  `-webkit-font-smoothing`，不是 font-weight ⇒ 遇到粗细差异先量**像素笔画**再下结论。
- **隐藏页的字号/高度差异**：旧页用 `display: contents !important` 时，
  `[hidden]` 的 `display:none` 会被压过 ⇒ 旧页内容继续参与布局，切页后量到旧页元素。

---

## 证据位置速查模板

把当前项目对应的真实路径填到这里（每次换基线/目录时更新）：

- 设置页/选项页 bundle：`original-unpacked/<options bundle>.js`
- popup 源码：`original-unpacked/<popup bundle>.js`
- background/SW 源码：`original-unpacked/<background bundle>.js`
- content script 源码：`original-unpacked/<content bundle>.js`
- 原版 CSS：`original-unpacked/styles/<name>.css` + bundle 内嵌 CSS 字符串
- 原文案：`original-unpacked/_locales/<lang>/messages.json` 或 `locales/<lang>.json`
- 默认配置：`original-unpacked/default_config.json` / 代码默认值
- 本项目 compute style 对比工装：`tools/compare-*.mjs`
- 反混淆模块树（可选、不入库）：`recovery-.../wakaru-unpack/`，
  缺失时按需用解包脚本生成
