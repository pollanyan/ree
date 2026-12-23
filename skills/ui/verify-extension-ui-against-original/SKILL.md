---
name: verify-extension-ui-against-original
description: 复刻任意 Chrome/Edge 扩展设置页/popup 时验证 UI 是否真与原版一致：覆盖静态逐行对账抓不到的七类缺陷（DOM 重建丢状态、选择器指向运行时属性、全局 CSS hover 污染、双 bundle i18n 覆盖顺序、浮层定位抄错组件、合成器帧残留、缓存副作用），含验证矩阵、像素 diff 陷阱与交付门禁顺序。
---

# 验证扩展 UI 复刻的覆盖度（verify UI against original）

复刻原版设置页/扩展页时，**静态逐行 diff 全绿 ≠ 用户看不到问题**。
以下七类缺陷必须单独验证。每类都给「症状 → 检测 → 修法」。
（这是从真实复刻项目中提炼的通用缺陷模式；按当前扩展重新取证，不要照抄具体路径/名字。）

## 1. DOM 重建丢失状态（最常漏）

- **症状**：代码逻辑正确、单测全绿、真机点了没反应或状态不恢复。
- **根因**：命令式重建 vs 原版 React/框架重渲染的等价性缺口。
  模块顶层 `const x = el('id')` 抓到的是**已脱钩的旧节点**，
  之后 `x.disabled = true` / `setAttribute` 全打在孤儿上。
- **检测**（真机）：
  ```js
  const n = document.querySelector('#target')
  n.__mark = 'ORIG'
  /* 触发操作/重建 */
  const after = document.querySelector('#target')
  console.log(after === n, after?.__mark)   // false / undefined ⇒ 被重建了
  ```
- **修法（两条都要）**：
  1. 构建时就按**当前状态**设初值；
  2. 重建后用事件触发重同步（`document.dispatchEvent(new CustomEvent('xxx'))`）。

## 2. 选择器指向「运行时才有的属性」⇒ 静默失效

- **症状**：代码读起来完全正确，真机毫无反应（灰不掉、禁不了、联动不触发），无报错。
- **实例模式**：`syncXxxRows()` 用 `[data-v2-card-group="mouse_hover.*"]` 找卡片，
  而目标页是原版静态 `section[data-settings-target]`，HTML 根本没有
  `data-v2-card-group` ⇒ 循环全部 `continue`，禁用/联动一次都没生效。
- **检查法**（改任何 `querySelectorAll` 循环前）：
  ```sh
  grep -c 'data-v2-card-group' public/options.html   # 0 ⇒ 这个循环是死码
  ```
  优先用原版自己的标识属性（如 `[data-settings-target="..."]`），
  而不是自己外壳运行时生成的自造属性。
- **自检**：`querySelector` 返回 null 时不要 `continue` 了事 —— 至少
  `console.warn` 一次，否则整段逻辑静默蒸发。

## 3. 全局 CSS 污染（弹框/浮层整片变色）

- **症状**：截图里某区域是单一实心色，颜色恰等于某个 CSS token。
- **三步定位（按顺序）**：
  1. 量截图像素（PIL `Counter`）：主色 >80% 且精确等于某变量值 ⇒
     某规则直接设了不透明色（半透明叠加会得到中间值）；
  2. 量 computed：`getComputedStyle(el).backgroundColor` 对照正常值；
  3. 量 hover：`elementFromPoint(x,y)` 先 `mouse.move` 过去再看 ——
     跳过这步会误判「不复现」。
- **实例模式**：确认框遮罩是 `<button>`，全局 `button:hover:not(:disabled)`
  设了 `background: var(--surface-3); border-color: var(--brand)`，
  而某页 `--surface-3` 等于 hover 色 ⇒ 指针落在遮罩上整片实心灰。
- **修法优先级**：① 给全局规则加作用域（如区分 popup 与设置页的 body class）；
  ② 给受害元素补高特异性兜底。**发现一个全局污染，立刻追「它还命中谁」**。

## 4. 双 bundle 的 i18n 覆盖顺序（动态文案被重置）

- **症状**：动态算好的文案（插值、符号、摘要）在真机上变成**未代入参数的原文**
  （`{key}`、「Ctrl」而不是「⌃」等）。
- **根因**：外壳与现代页各自内联一份 i18n；外壳的 `applyI18n()` 晚于
  动态同步执行，把带 `data-i18n` 的节点重置回模板原文。
- **修法**：在外壳文案重建完成后补派发一次同步事件，并让格式化函数**幂等**
  （重复执行不产生 `⌃⌃`）。
- **命名占位符铁律**：文案源必须保留原版的 `{key}` / `{service}` 等**命名占位符**，
  代码里手动 `.replace('{key}', value)`；`t()` 的 `{1}..{9}` 只用于项目自有文案。
  把 `{key}` 改成 `{1}` 会让文案对账门禁变红或运行时替换错位。

## 5. 浮层定位：必须抄原版算法，且分清哪个组件

同一产品常有多套抽屉/浮层：
- 如 `.settings-v2-style-drawer` 是窄屏（`max-width:600px`）**底部**降级形态；
  桌面端走 `.settings-v2-translation-style-drawer`（`top:0/right:0/100dvh/width:609/radius:0`）。
- 先确认它被哪个调用点用（`matchMedia` 分支会给同一组件两套形态），再抄整段逻辑。
- **特异性陷阱**：ID 选择器（`#p-theme-all-details`，1-1-0）压过 class（0-3-0）
  ⇒ 必须直接改那条 ID 规则。
- 宽度基准：量 `.settings-v2-drawer-panel` 而不是全屏 dialog（详见
  `extension-page-parity-audit` 的宽度基准节）。

## 6. 合成器帧残留（「页面闪一下」）—— 用 CPU Profiler 找真因

```js
const client = await page.createCDPSession()
await client.send('Profiler.enable')
await client.send('Profiler.setSamplingInterval', { interval: 100 })
await client.send('Profiler.start')
/* 触发操作，等 2-3s */
const { profile } = await client.send('Profiler.stop')
```

外加 `PerformanceObserver('longtask')`。

**判读铁律**：扩展自己的 JS self time 很小却出现 100ms+ 长任务 ⇒
**一定是 native**（canvas `getImageData` / layout / paint / font loading）。
先看 `url === '(native)'` 的项。

**无效尝试**：`rAF+rAF`、`rAF+setTimeout(34)`、`requestIdleCallback`
都只是**推迟**长任务；用户会说「只是稍微好一点」。

## 7. 缓存/守卫的副作用

- **进程级缓存**（字体检测、样式表缓存等）**必须**导出 reset 函数给单测。
- 「浮层关闭就不重建」这类守卫会破坏单测（单测里浮层是 `hidden`）；
  先看 profile，成本小就别加。

---

## 验证矩阵（缺一不可）

| 维度 | 手段 | 抓什么 |
| :--- | :--- | :--- |
| 静态 | 逐行 DOM 对账脚本 | 标题/说明/控件值/顺序/显隐 |
| 交互 | 真实点击每个开关/单选 | 配置保存、联动触发 |
| 视觉形态 | 截图 + 像素统计 | 定位、翻转、铺满、整片单色 |
| **悬停态** | `mouse.move` 到元素上再量 computed | 全局 hover 规则污染 |
| 非行控件 | 点开每个下拉/popover/抽屉 | 选项数、选中态、内部控件 |
| 重建态 | `__mark` 探针 | 节点被替换后状态丢失 |
| **状态机** | 逐操作读 storage + 刷新 | 写入字段、记忆值、禁用联动 |
| 性能 | CDP Profiler + longtask | 100ms+ 长任务、native 热点 |

**只看静态 = 漏测。跳过悬停态 = 漏 hover 污染；跳过状态机 = 漏禁用/联动失效。**

## 像素 diff 的两个坑

1. **必须排除侧栏**（如 `x < 220`）：侧栏差异几乎全是排除项导航项 +
   品牌名与版本号，会把「本页无差异」淹没成两万像素。只统计内容区。
2. **截图文件可能没刷新**：确认 `stat -f %Sm` 时间戳；探针脚本改了但没跑到截图步骤时，
   会拿旧图比对出「完全相同的差异数」—— 这是探针 bug，不是页面。

## 用户反馈处理铁律

用户说「还是没修好」并给截图时：**截图是 ground truth**。先量截图像素，
再回头找为什么自己的探针没测到（通常漏了 hover / 漏了某条路由 /
探针自己先关掉了对话框）。

## 交付前门禁顺序（通用）

1. 改源版本多处：`package.json` / manifest 源 / lockfile；
2. **重新构建**（否则 `dist/manifest.json` 仍是旧号）；
3. 跑日常检查（lint/format/typecheck/test/audit/文档事实）；
   动了文案/对齐基线/对齐测试/取证脚本 ⇒ 再跑对齐门禁；
4. 核对版本多处一致；
5. 删掉本轮所有临时探针（否则 `format:check` / lint 失败）；
6. 交接文档顶部版本号同步（文档事实检查会查）。

## 坑

- 探针自己会有 bug：循环点击不按 Esc 关干净 ⇒ popup/浮层数量累积虚报。
  **先怀疑探针**。
- 逐行对账要过滤隐藏行：`display:none` 面板里 `querySelector` 仍取得到；
  `display:contents` 容器高度也是 0。
- 原版路由 hash 可能与复刻不同（原版可能无某 hash），别拿错误 hash 取证。
- 自绘下拉展开列表可能 `hidden=false` 但 `offsetHeight===0`（零高布局）⇒
  用 `!el.hidden` 判定，不要用 `offsetHeight > 0`。
