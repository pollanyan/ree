---
name: extension-user-role-audit
description: 按用户角色对任意 Chrome/Edge 扩展做全界面实测审计（设置页 / popup / 真实页面动作）：用真实 action popup + CDP 真实点击，数值取证找出「竖排文字 / 空壳控件 / 点了没反应 / 筛选失效 / 网关 403」等原版没有的明显差别。
---

# 按用户角色实测审计浏览器扩展

目的：**发现界面异常与不符合常规的地方，不是跑门禁**。
门禁全绿 ≠ UI 正常（实测过：两千多个单测全绿，但某个筛选功能在视觉上完全失效）。

脚本必须放在**仓库内**（如 `tools/_*.mjs`），否则解析不到 `puppeteer-core`；**用完删除**。
品牌版 Chrome 高版本拒绝 `--load-extension`，用 Edge 或固定版本 Chrome for Testing。

## 1. 启动 + 找扩展 id

```js
const EXT = resolve('dist')   // 必须先 npm run build
const b = await puppeteer.launch({
  executablePath: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  headless: false,                       // 要真实 action popup 就 headless:false
  protocolTimeout: 60000,                // 默认 30s 不够，长操作会 ProtocolError
  args: ['--no-sandbox', '--window-size=1360,940',
         `--user-data-dir=/tmp/x-${Date.now()}`, // 每轮全新 profile
         `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
})
const t0 = await b.waitForTarget((x) => x.url().startsWith('chrome-extension://'), { timeout: 25000 })
const id = new URL(t0.url()).host
```

## 2. 打开**真实 action popup**（原生外壳，不是普通网页 tab）

```js
const swT = await b.waitForTarget((x) => x.type() === 'service_worker' && x.url().includes(id))
const worker = await swT.worker()
await worker.evaluate(() => chrome.action.openPopup())
await new Promise((r) => setTimeout(r, 2500))
```

**必须先开一个真实网页并 `bringToFront()`**（必要时先 `page.goto('https://example.com')` 或本地 HTTP 测试页），
否则 popup 判定「当前页」可能拿到空、主按钮全禁用。

⚠️ 用 `page.goto('chrome-extension://<id>/popup.html')` 当标签页打开**不等价**：
此时 popup 自己是 active tab，会显示「无权限 / 不可用」一类状态。
只能用于测不依赖当前页的逻辑。

## 3. CDP 原生 WebSocket attach（关键）

Puppeteer 的 `createCDPSession()` 会吃掉 `sessionId` ⇒ `Runtime.evaluate wasn't found`。
改用 `b.wsEndpoint()` 裸 WebSocket：

```js
const ws = new WebSocket(b.wsEndpoint())
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let seq = 0; const pending = new Map()
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } }
const raw = (method, params = {}, sid) => new Promise((res, rej) => {
  const i = ++seq
  pending.set(i, (m) => (m.error ? rej(new Error(method + ' ' + JSON.stringify(m.error))) : res(m.result)))
  ws.send(JSON.stringify({ id: i, method, params, ...(sid ? { sessionId: sid } : {}) }))
})
const { targetInfos } = await raw('Target.getTargets')
const ti = targetInfos.find((x) => x.url.includes('popup.html'))
const { sessionId } = await raw('Target.attachToTarget', { targetId: ti.targetId, flatten: true })
const evalIn = async (e) => (await raw('Runtime.evaluate', { expression: e, returnByValue: true }, sessionId)).result.value
```

**真实鼠标点击**（`el.click()` 会绕过某些行为，`Input.dispatchMouseEvent` 才是用户路径）：

```js
const r = JSON.parse(await evalIn(`(()=>{const e=document.querySelector('${sel}');const b=e.getBoundingClientRect();return JSON.stringify([b.x+b.width/2,b.y+b.height/2])})()`))
await raw('Input.dispatchMouseEvent', { type: 'mousePressed',  x: r[0], y: r[1], button: 'left', clickCount: 1 }, sessionId)
await raw('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r[0], y: r[1], button: 'left', clickCount: 1 }, sessionId)
```

## 4. 高频缺陷的检测式

### ① 文字变竖条（`.width < 30 && .height >= 40`）

跨**多个宽度**扫全部分区，单一宽度会漏（某宽度有、另一宽度无）：

```js
for (const w of [820, 876, 960, 1024, 1180, 1280, 1440, 1600]) {
  await page.setViewport({ width: w, height: 950 })
  // 逐分区点导航后：
  for (const el of document.querySelectorAll('strong,small,span,label,p,h2,h3,button')) {
    const cs = getComputedStyle(el); if (cs.display === 'none') continue
    const t = (el.textContent || '').trim(); if (t.length < 2) continue
    const r = el.getBoundingClientRect()
    if (r.width < 30 && r.height >= 40) report(el, t)   // ← 竖排
  }
}
```

根因固定两类：`flex: 1 1 0%` 的 basis=0 被兄弟控件挤成 0 宽；
或 `[hidden]` 被更晚的 `display` 规则盖掉。
**新增带 `display` 的类必须同时补 `[hidden]` 规则。**

### ② 筛选 / 显隐「没起作用」

`el.hidden = true` 但 `getComputedStyle(el).display === 'grid'` ⇒
UA 的 `[hidden]{display:none}` 被同特异性更晚的规则盖掉。
断言要看 **`display`**，不能只看 `.hidden` 布尔值。

### ③ 空壳控件（能点但什么都不发生）

```js
const before = await snap()          // dialog open 态 / innerHTML.length / 行数
await page.evaluate((s) => document.querySelector(s).click(), s)
await new Promise((r) => setTimeout(r, 900))
const after = await snap()
// before/after 全等 ⇒ 死控件
```

判定「开发中 / 暂不可用」徽标是否该留：
**grep 该配置字段在运行时有无消费者**，不是只看 UI 有没有绑定。
子系统整体不可用时应只渲染一行说明、**不摆控件**（照抄原版的不可用文案）。

### ④ 请求被网关 403

扩展 `fetch` 带 `Origin: chrome-extension://<id>`，不少 WAF 直接拒。
**迷惑点**：`GET /models` 由 service worker 发出不带 Origin ⇒ 200；
`POST /chat/completions` 带 ⇒ 403。
表现为「能拉模型列表但测速必失败」。
用本地 stub（`http.createServer`）复现最快：

```js
if (req.headers.origin?.startsWith('chrome-extension://')) { res.statusCode = 403; return res.end() }
```

修法通常是 `declarativeNetRequest` 动态规则 `remove` `origin` / `referer`，
**`urlFilter` 必须用含端口的 `url.host`**。

## 5. 常见坑

| 症状 | 原因 |
|---|---|
| `ProtocolError: Runtime.callFunctionOn timed out` | `page.evaluate` 里 `await` 页面 Promise，或点到了会发网络请求/触发下载的按钮 |
| `Cannot read properties of undefined (reading 'sendMessage')` | 在 SW 里给自己发消息、或在隔离世界的页面上下文取 `chrome.runtime` |
| `evaluate` 一直卡住 | 按钮触发了下载或真实网络请求；拆出来单独测或改用 stub |
| 切模式/改配置后读到旧状态 | 状态可能是轮询刷新，等够再读；脚本时序差会造成假缺陷 |
| 找不到导航项 | 不同实现的 nav class 不同；先 dump 实际 selector 再点 |
| 分区量到全 0 | `display:none` 的分区（未激活）；先点导航再量 |

## 6. 与原版并排跑

用统一解析器拿到原版解包副本（见 `acquire-extension-baseline`），
**按当前基线实际入口**（如 modern 选项页与原版旧页可能是不同 HTML）同法启动、同法 dump、逐项并排。

重点比对：导航项数量（先查规格/范围的排除清单，别把排除项当缺陷）、
「开发中」徽标数、每个分区的 `inputs` / `buttons` / 文案。

## 7. 收尾

- 删除 `tools/_*.mjs`（lint 会报 `no-empty` / `no-unused-vars`）
- 删控件后**同步改契约测试**，否则默认门禁绿、e2e 红
- 日常门禁 + lint + format:check + e2e
- 版本多处一致（package / manifest 源 / lockfile / 构建产物 manifest）+ 重新构建
- CHANGELOG / 差异台账 / 设计规格 / 交接文档同步
