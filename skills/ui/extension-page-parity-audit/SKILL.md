---
name: extension-page-parity-audit
description: 逐页核对复刻的 Chrome/Edge 扩展 UI 与原版是否一致：真机双侧 dump 口径、静态 diff 抓不到的行内差异、applyI18n 抹掉追加子节点、display:contents+hidden 泄漏、测量前等布局稳定；含配置界面行为对齐（校验→测试→落盘）、多入口测速归属（两端口法）、表单唯一性校验、聚合行/自造条目识别、抽屉化改造、重置保留清单、jsdom 几何测法与宽度基准坑。
---

# 逐页行为与形态对账（extension page parity audit）

## 何时用

复刻类 UI 任务里，回答「这一页 / 这一个控件和原版一致吗」，
或「两个看起来一样的入口，做的是同一件事吗」。

## 核心原则

1. **代码是一切源头**：先读原版源码拿行号/字符偏移证据，再下结论。
2. **DOM 对得上 ≠ 行为对得上**：静态 diff 抓不到「同一 DOM、不同输入源」的缺陷。
3. **判定行为必须看真实请求**：状态区文案不足以证明「操作的是哪个对象」。
4. **原版配置里存在 ≠ 会出现在界面上**：可见性由**过滤链**决定，不只看默认配置。
5. **原版的「清空 / 恢复默认」类操作常按保留清单实现**，不是全删：
   先读保留清单，再决定复刻删哪些字段 —— 直接 `delete` 整个对象会删掉原版明确保留的东西。
6. **原版 React 的 `useState` / `useEffect` 要拆成显式函数**：
   复刻无状态机时，组件里每个 state 对应复刻的哪个字段、每个 effect 对应哪几个
   DOM 监听/事件，都要逐个对上。漏一个 effect = 少一个行为。

## 真机双侧 dump 口径

- 原版与复刻各起一个独立实例/独立 profile，各 dump 一次，逐项对比。
- **测量前必须等布局稳定**（字体加载 / 图片解码 / 动画结束 / 异步数据到位），
  否则坐标全漂。
- 只查 DOM 会漏掉一类缺陷：**合成器帧残留**（画面已变、DOM 未变）⇒ 必须截图复核。
- `display: contents` + `hidden` 属性**默认 false**（新建节点 hidden 初值需显式设 true）
  ⇒ 会让元素泄漏到别的路由/面板。
- **量字号/字重/颜色**用探针读 `getComputedStyle` + `getBoundingClientRect`，
  不要肉眼比截图 —— 肉眼只能看出「差很多」，看不出 `14px/500` 与 `16px/600` 的区别。
  逐字段列成表（原版 vs 复刻）才是可交付证据。
- **整块 DOM 快照**（`outerHTML` + 正则去掉 base64 与哈希类名）比逐元素探针
  更能看出「哪些元素在、哪些不在、层级是什么」。

## 「原版这个实体真的在界面上吗」的判定链

原版列表/服务/条目**出现在界面上**要同时满足多个条件，**只看配置表会误判**：

1. 默认配置里有该条目（如 `group`、`visible` 等字段）；
2. 但列表构造有**过滤链**：
   - `group` 只决定「能不能被列」，不决定「显不显示」；
   - 某些模式开关会把某组条目整体剔除；
   - 另有 `visible` / 权限 / 会员位等二次条件；
3. ⇒ **真机 dump 原版该分组**才是最终口径（组名 + 行名 + 行内控件）。

### 聚合行 / 自造条目的识别

复刻里常出现「一个 id 指向集合里另一个成员」的**自造聚合条目**
（例：所谓「免费服务」行，id 取的是当前首选免费引擎）：

- **症状**：同一行与下面某行**指向同一 id**；点「设为默认」会改变它指向谁；
  用户会问「这一行具体指向哪里」。
- **判据**：行 id 与其他行 id 重复 ⇒ 它不是独立实体，是自造的。
- **正确做法**：删掉该行；若原版确实有同名条目但被原版过滤链剔除 ⇒ 也不该列。

## 原版「某个服务/实体有哪些可配字段」的通用查法

原版服务/实体定义表（混淆后常见短名）里：

| 键 | 含义 | 影响 |
| :--- | :--- | :--- |
| `allProps` | 该实体的**全部**可配字段 | 字段区内容 |
| `providers` | 可选的提供商 | 「选择提供商」fieldset |
| `explicitProps` | 必填字段 | 字段区上半部 |
| `optionalProps` | 可选字段 | 字段区下半部（折叠） |

判定某类实体能配什么 ⇒ 看 `allProps`。字段对象常见形态：
`{name, labelKey, descriptionKey, type:"boolean", default:!0, optional:!0}`。

⚠️ **字段取值可能随模式分叉**：

```js
m = mode === "dual"
  ? n.dualEnableX ?? n.enableX
  : n.translationEnableX ?? n.enableX
```

⇒ 原版每个模式各存一份；复刻只存一个字段是**有意简化**，
必须登记为未对齐项，而不是当 bug 修掉。

### 写入路径也分叉（别只改读取侧）

原版写入时**同时写**「基础键」与「当前模式专属键」，另一模式专属键保留：

```js
const key = modeToKey(mode)            // 模式 → 键名
let o = { services: { [t]: { [n]: r, [key]: r } } }
```

⚠️ 压成一个布尔会丢数据（模式 A 关 → 模式 B 开 → 切回 A，原版仍为关）。
⚠️ **「缺失」≠ `false`** —— 当成 `false` 会覆盖出厂默认（如出厂 `dualEnableX: false`）。

## 「恢复为默认设置」的保留清单语义（易错）

原版的「恢复默认」常常**不是**「删光该服务/实体的用户配置」，而是按**保留清单**清覆盖 ——
且**不同路径的清单可能不一致**：

| 路径 | 保留清单（示例形态） |
| :--- | :--- |
| 抽屉里实际走的那条 | `["type","name","extends","group","apiUrl","APIKEY"]` |
| 另一条（如 reload 后） | `["type","name","extends","apiUrl","APIKEY"]`（可能少 `group`） |

⇒ **APIKEY（密钥）与 `apiUrl` 被显式保留**，清掉的是模型目录 / 显示名 / 通用设置等。
某些分组走保留清单；非该分组 ⇒ 整个服务对象置 `{}`。
点击常先弹确认框。

复刻时：**按保留清单清**，不能直接 `delete` 整个覆盖对象（会连带删密钥）。

## 同页多入口的「测的是谁」

复刻里常有**同一动作的多个入口**（弹窗内按钮 / 列表行按钮 / 批量按钮）。
底层可能一致（同一消息、同一 handler），但**输入可能不一致** ⇒ 最常见的隐藏缺陷。

### 判定法：两端口法

要证明「点 A 行的按钮，操作的到底是 A 还是 B」：

1. 起两个本地 HTTP 端口当假 provider（如 8802 / 8803），各自返回合法响应；
2. 真浏览器 + 真扩展里，编辑 A（把地址改成 8803）**但不保存**；
3. 点 B 的按钮；
4. 看**请求命中哪个端口** ⇒ 命中 B 的端口 = 正确；命中 A 的端口 = 串味。

⚠️ 比看状态区文案可靠得多 —— 状态区只说成功/失败，看不出测的是谁。

### 典型成因：共享表单 DOM

复刻常用**一张全局唯一的表单**（多个 Tab/行共用），多个列表行共用它
⇒ 「读当前表单」就会串味。

判据要写成「**正在编辑的就是这个对象**」（如 `editingId === entityId`），
**不能**写成「集合里有这个 id」（如 `providers.some(p => p.id === id)`）。

### 修法分工

| 入口 | 该用什么 | 理由 |
| :--- | :--- | :--- |
| 弹窗内 | 表单当前值（override） | 弹窗里改的值**还没落盘** |
| 列表行 / 批量 | 已落盘值（**不带** override） | 行所属的实体就是那一个 |

### 原版依据怎么找

原版 bundle 是混淆的 ⇒ 按 **i18n key** 反查比按函数名可靠：

```python
import json
d = json.load(open('original-unpacked/_locales/zh-CN/messages.json', encoding='utf-8'))
def walk(o, p=''):
    if isinstance(o, dict):
        for k, v in o.items():
            yield from walk(v, p + '.' + k if p else k)
    else:
        yield p, o
for k, v in walk(d):
    s = str(v)
    if any(t in s for t in ['测速', '测试', '延迟', '可用']) and len(s) < 40:
        print(k, '=', s)
```

再在 bundle 里正则搜该 key，拿到**字符偏移**，向外取 ±1500 字符读上下文。
注意注释里记的行号常是**字符偏移**不是行号。

原版测速/测试类函数几乎都长这样（先断言实体项、再按 id 取状态）：

```js
function testFn(e, t, n, ...) {
  if (!n) throw new Error("serviceItem is undefined");
  let s = e.config.rawUserConfig?.translationServices?.[n.id] || {};
}
```

⇒ **只认该实体项自己的 config**，绝不读共享表单。

## 保存/提交类操作的行为对齐

原版常**没有保存按钮**（字段 `onChange` 即时保存）。若复刻自己加了保存按钮，契约要写清：

```
点「保存」
  ① 校验参数（不改动任何持久状态 ⇒ 失败即停）
  ② 测试/验证（用表单当前值；新建态可能尚未落盘）
     └ 失败 ⇒ 报错、不落盘、不关弹窗
  ③ 测通了才落盘 ⇒ 关闭弹窗
```

- 校验口径取原版**必填字段表**（如 `apiKey` / `model` 均 `required: true`）。
- 「编辑态留空 = 沿用已保存的值」是原版语义，别当成漏填报错。
- **测试先于落盘** ⇒ 后台要能用「表单当前值临时构造一个 provider」来测。
  判据必须是「是否目录提供商」，**不能**是「是否填了 apiUrl」
  （目录提供商也允许改地址，会被误判）。
- ⚠️ 原版很多开关是**即时保存** ⇒ 复刻若做成统一保存，
  某个值**写入时要读另一个值**（如按模式写不同键）时，
  **内存态必须在该控件 `change` 里立刻跟上**，不能等保存按钮落盘。

## 表单唯一性校验（ID / 显示名称）

原版常**没有**唯一性概念 ⇒ 这类约束多半来自产品裁决，口径要自己定清并写进规格。

### 参与范围

- 只对**用户可改名**的集合做校验；
- 只对**列表里实际出现**的对象做校验（未配置/无凭据的目录项不在列表里 ⇒ 无需区分）；
- 用户**改不了名字**的固定项（免费引擎、内置 AI 服务）通常**不参与**
  ⇒ 否则会把用户能用的名字锁死。

### 跨集合互斥

两类对象（自定义 + 内置目录）常**并排在同一张表**里 ⇒ 唯一性要**跨集合**比较。

### 编辑态排除自己（最常见的坑）

⚠️ 编辑态的 id / 名字就是它自己 ⇒ 查重时**必须排除自己**，否则「编辑并保存」
会被误判成「重名」⇒ 保存直接失败。

```ts
// ✕ 编辑保存会被自己拦下
if (providers.some((p) => p.providerId === id)) return err
// ✓ 排除自己
if (providers.some((p) => p.providerId === id && p.providerId !== editingId)) return err
```

### 前后端双保险

后端通常已有唯一性校验（返回 `duplicate_provider` 之类）⇒ 前端补预检，
让用户当场看到冲突，不必等往返。⚠️ 前端预检不能替代后端校验。

### 派生字段的联动

「填了 A 就自动填 B」这类联动判据要用「**B 为空 或 B 仍等于上一个 A**」：
- B 空 ⇒ 填成新 A；
- 自动填过一次后 A 又变了 ⇒ B 仍等于旧 A ⇒ 跟着更新；
- 用户手动填了 B（≠ 旧 A）⇒ 不覆盖。
⇒ 只需记住「上一个 A」，不必加额外标记位。

## 抽屉化改造（把居中弹窗改回原版抽屉）

原版的服务/实体配置常见形态是**右侧抽屉**：

```text
dialog.settings-v2-drawer
├─ .settings-v2-drawer-mask                    ← 点击关闭
└─ .settings-v2-drawer-content-wrapper
   └─ .settings-v2-drawer-panel
      ├─ .settings-v2-drawer-resize-handle
      ├─ header.settings-v2-drawer-header       ← h2 标题 + 关闭按钮
      └─ .settings-v2-drawer-body               ← 正文
```

要点：
1. **`.is-open` 由框架状态驱动** ⇒ 复刻无状态机时要**手动加/移除**该类
   （打开时加、close 事件里移除），否则面板停在 `translateX(100%)` 滑不进来。
2. **样式单一来源**：改造前先搜仓库是否已有原版抽屉复刻；
   ⚠️ 在另一个 CSS 文件里重写一套 ⇒ 重复块 + 级联顺序覆盖 ⇒ 改了没反应。
3. **遮罩点击关闭**：原版 mask 的 `onClick` ⇒ 复刻要绑。
4. **`[hidden]` 兜底要覆盖 `<a>`**：UA 的 `[hidden] { display: none }` 会被
   `display:flex` 的容器覆盖；只补 `button[hidden]` 不够 ⇒ `<a hidden>` 仍显示。
5. **抽屉标题 ≠ 实体名**：常见抽屉标题是固定文案（如「配置」），
   实体名在正文 `<h3>`，描述在其下方。
6. ⚠️ **不是每个抽屉都有 resize handle**：原版 `resizable` 是**逐个调用点传参**的
   ⇒ 别给所有抽屉都加把手。

### 宽度基准：量 panel，不是量 dialog（高频坑）

原版宽度函数读的是 **`.settings-v2-drawer-panel`** 的 ref 的 `getBoundingClientRect().width`
⇒ 面板宽度才是抽屉宽度。

⚠️ dialog 是 `position:fixed; inset:0` 的**全屏层** ⇒ 量它会得到 `100vw`
⇒ 拖拽起点偏几百 px ⇒ 拖一下直接撞上界。

⇒ 宽度基准必须是 `.settings-v2-drawer-panel`，并补一条单测锁住
（让 dialog 与 panel 的桩宽度故意不同，误量 dialog 就会失败）。

### resize 的其余口径（以实际原版为准的通用表）

| 方面 | 规则 |
| :--- | :--- |
| 宽度来源 | `localStorage["<原版宽度存储键>"]`（键名照抄，不加前缀） |
| 钳制 | `[480, 视口宽 - 48]` 一类上下界 |
| CSS 变量 | `--settings-v2-drawer-width` 写在抽屉行内 style |
| 拖拽 | `startWidth + (clientX - startX) * (isRtl ? 1 : -1)` |
| 键盘 | `←/→` ±24（RTL 反向）、`Home` ⇒ 下界、`End` ⇒ 视口宽-48 |
| 修饰键 | 带 `alt/ctrl/meta` ⇒ 忽略 |
| 窄屏 | `matchMedia("(max-width: 600px)")` 命中 ⇒ 不启用（CSS `display:none`） |
| `aria-valuenow` | 未调过宽度时该属性不存在（不是 0） |

## jsdom 测拖拽 / 几何：三个必踩的坑

jsdom **没有布局引擎** ⇒ `getBoundingClientRect()` 恒返回 0 ⇒ 几何逻辑测不了。
要测拖拽/缩放/面板宽度这类行为：

1. **桩掉 rect，而且桩要「跟随」被改的值**：
   真实浏览器里改了宽度 ⇒ rect 跟着变；桩若返回常量，第二次交互就会拿到旧宽度。
   ```ts
   panel.getBoundingClientRect = () => {
     const w = Number(drawer.style.getPropertyValue('--settings-v2-drawer-width').replace('px', ''))
     const width = Number.isFinite(w) && w > 0 ? w : fallbackWidth
     return { width, height: 1000, top: 0, left: 0, right: width, bottom: 1000 } as DOMRect
   }
   ```
2. **`localStorage` 需要 `{ url: 'https://example.com/' }`**：
   `new JSDOM(html)` 的 origin 是 opaque ⇒ `window.localStorage` 抛错
   ⇒ `before` 钩子直接失败，整组用例被 cancel（表现为 test did not finish，不是断言失败）。
3. **别让模块依赖裸浏览器全局**：裸 `getComputedStyle` / `matchMedia` /
   `globalThis.localStorage` 在 jsdom / Node 里是 `undefined` ⇒ 改成从元素所属窗口取：
   ```ts
   const view = element.ownerDocument?.defaultView
   view?.getComputedStyle(element).direction
   view?.matchMedia?.('(max-width: 600px)').matches
   view?.localStorage
   ```
   ⚠️ `matchMedia` 取不到时按**不窄屏**处理（桌面端），别按窄屏。
4. **共享 DOM 会串状态**：一个 `describe` 里共用同一份 DOM 与 `localStorage`
   ⇒ 每个用例 `mount()` 都要清干净（style 属性 / class / localStorage / attribute）。

## 陷阱清单

| 陷阱 | 症状 | 修法 |
| :--- | :--- | :--- |
| 校验函数返回对象被当布尔值 | `!(对象)` 恒 false ⇒ 失败仍继续 | 判 `!validation.ok` |
| 读数据用不存在的属性 | 永远取到空值 ⇒ 必然失败 | 对照 DOM 生成代码确认属性挂在哪 |
| 表格行数据在 `input` 上而不在 `tr.dataset` | 取不到 | 与保存路径同源取值 |
| 保存路径清空状态区 | 测速提示消失 ⇒ 用户以为没测 | 保存路径别清最后一条反馈 |
| `applyI18n()` 重写节点 | 追加的子节点被抹掉 | 改 HTML 后校验文档树平衡 |
| `hidden` 属性默认 false | 元素泄漏到别的面板 | 显式控制 |
| **`a[hidden]` 没有兜底** | `<a>` 隐藏了却仍显示 | 补 `a[hidden] { display: none }` |
| 查重没排除自己 | 编辑保存报「重名」 | 比较时排除 `editingId` |
| 跨用例复用同一 id | 新增唯一性约束后旧用例失败 | 用例改独立 id；别改产品去迁就 |
| jsdom 无 `<dialog>.showModal` | 确认框组件退回 `window.confirm` ⇒ 单测里静默返回 undefined | 单测 `before` 里 stub `window.confirm` |
| i18n 键不是哈希/未同步 | 门禁报未引用或界面显示 key | 按项目 i18n 管线生成并运行同步脚本 |
| CSS 按注释块定位 | 同一段 CSS 被写进文件两次 | 按**规则块起始**定位；删完 grep 计数 |
| 「恢复默认」直接删整个对象 | 连密钥一起删了 | 按原版**保留清单**清 |
| 宽度基准量了 dialog | 拖一下撞上界（dialog 是 `inset:0`） | 量 `.settings-v2-drawer-panel` + 单测锁住 |
| jsdom `localStorage` 抛错 | 整组用例被 cancel | `new JSDOM(html, { url: 'https://example.com/' })` |
| 模块用裸浏览器全局 | jsdom/Node 里 TypeError | 走 `ownerDocument.defaultView` |
| 共享 DOM 不清状态 | 用例互相污染 | `mount()` 清 style/class/storage |

## 新测试的有效性自检

新增断言必须**能抓住**它要防的 bug：回退修复 ⇒ 该测试必须失败；恢复 ⇒ 通过。
⚠️ 只跑通过的单测等于没测；回退脚本的匹配字符串要按格式化后的实际文本写。

## 真机探针会抓到、单测抓不到的东西

- 拖拽的实际像素位移（单测里 rect 是桩的）；
- 拖拽后**真的落盘**了；
- 布局 / 动画 / 合成器层表现；
- 全局 CSS 污染、hover 态、跨页面路由。

⚠️ **真机探针是发现真 bug 的主要手段**：探针写完一定要跑，别只写不跑。

## 收尾

- 门禁全绿**不等于**复刻完成 ⇒ 必须真机跑一遍目标场景 + 截图。
- 既有测试钉的是旧契约：行为变更后旧断言会失败 ⇒ 区分「测试期望写错」与
  「源码是 bug」，注释写清旧断言作废原因 + 原版证据。
- 代码改了同步文档：差异台账 / 规格设计 / 变更日志 / 交接文档；
  数字类（测试数、覆盖、i18n 键数）全部按实测刷新。
- 版本多处一致，改版本后必须重新构建；提交前清理临时探针与生成报告噪声。
