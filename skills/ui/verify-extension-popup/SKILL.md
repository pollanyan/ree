---
name: verify-extension-popup
description: 用真实 Chrome for Testing/Edge 验证 MV3 扩展的 action popup（原生外壳，不是网页 DOM）与设置页：启动带扩展的浏览器、用 CDP 原生 WebSocket 打开并驱动 chrome.action.openPopup() 的 target、量 DOM 数值取证、真实鼠标事件与常见坑。
---

# 真机验证 MV3 扩展的 action popup 与设置页

扩展的 **action popup 不是普通 page target**：`puppeteer.launch()` 的
`browser.pages()` 看不见它。必须让扩展自己 `chrome.action.openPopup()`，
再通过 CDP 的 `Target.getTargets` 找到它、`Target.attachToTarget(flatten)` 拿
sessionId，之后所有 `Runtime.evaluate` / `Input.dispatchMouseEvent` 都要**带这个 sessionId**。

## 1. 启动（macOS 示例）

```js
const b = await puppeteer.launch({
  // 品牌版 Chrome 高版本可能拒绝 --load-extension；用 Edge 或固定版本 Chrome for Testing
  executablePath: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  headless: true, // 要真实原生外壳/窗口时用 headless:false
  protocolTimeout: 60000, // 默认 30s 对长操作不够
  args: [
    '--no-sandbox',
    `--user-data-dir=/tmp/x-${Date.now()}`, // 每轮全新 profile，避免旧配置干扰
    `--disable-extensions-except=${resolve('dist')}`,
    `--load-extension=${resolve('dist')}`,
  ],
})
```

`dist/` 必须先 `npm run build`。
> 品牌版 Chrome（尤其 ≥136/137）会拒绝未打包扩展；用 Edge 或固定版本
> Chrome for Testing。记录你实际用的浏览器版本。

## 2. 找扩展 id + service worker

```js
const t = await b.waitForTarget((x) => x.url().startsWith('chrome-extension://'), { timeout: 20000 })
const id = new URL(t.url()).host
const sw = await b.waitForTarget((x) => x.type() === 'service_worker' && x.url().includes(id))
```

## 3. 先开一个真实网页，再打开 popup

popup 判定「当前页」常用 `chrome.tabs.query({ active: true, currentWindow: true })`。
**必须先有一个普通网页标签**并 `bringToFront()`，否则 popup 自己成了 active tab
（或拿到扩展页），主按钮会全禁用 / 显示「无权限翻译当前页」。

```js
const page = await b.newPage()
await page.goto('https://example.com/') // 或本地 http server 上的测试页
await page.bringToFront()
await (await sw.worker()).evaluate(() => chrome.action.openPopup())
await new Promise((r) => setTimeout(r, 2500))
```

⚠️ 用 `page.goto('chrome-extension://<id>/popup.html')` 当普通标签页打开**不等价**：
此时 popup 自己是 active tab，只能用于测不依赖当前页的逻辑。

## 4. 用**原生 WebSocket CDP** 操作 popup（关键）

Puppeteer 的 `createCDPSession()` 包装会吃掉 `sessionId` 参数 ⇒
`Runtime.evaluate wasn't found`。用 `b.wsEndpoint()` 直接连：

```js
const ws = new WebSocket(b.wsEndpoint())
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let seq = 0
const pending = new Map()
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
}
const raw = (method, params = {}, sessionId) =>
  new Promise((res, rej) => {
    const id2 = ++seq
    pending.set(id2, (m) =>
      m.error ? rej(new Error(method + ' ' + JSON.stringify(m.error))) : res(m.result),
    )
    ws.send(JSON.stringify({ id: id2, method, params, ...(sessionId ? { sessionId } : {}) }))
  })

const { targetInfos } = await raw('Target.getTargets')
const ti = targetInfos.find((x) => x.url.includes('popup.html'))
const { sessionId } = await raw('Target.attachToTarget', { targetId: ti.targetId, flatten: true })
const evalIn = async (expression) =>
  (await raw('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value
```

**真实鼠标点击**（`el.click()` 会绕过某些行为；`Input.dispatchMouseEvent` 才是用户路径）：

```js
const r = JSON.parse(await evalIn(
  `(()=>{const e=document.querySelector('${sel}');const b=e.getBoundingClientRect();return JSON.stringify([b.x+b.width/2,b.y+b.height/2])})()`,
))
await raw('Input.dispatchMouseEvent', { type: 'mousePressed', x: r[0], y: r[1], button: 'left', clickCount: 1 }, sessionId)
await raw('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r[0], y: r[1], button: 'left', clickCount: 1 }, sessionId)
```

## 5. 取证要点（图片读不了时全靠数值）

- **几何**：`getBoundingClientRect()` 取 `[x,y,w,h]`；`innerWidth/innerHeight` 取 popup 尺寸。
- **状态**：`el.disabled` / `el.checked` / `textContent` / `dataset.state`。
- **hover**：`raw('Input.dispatchMouseEvent', { type:'mouseMoved', x, y }, sessionId)`，
  取「行中心」坐标，别用 `(0,0)`（会落在 body 外）。
- **点击**：`mousePressed` + `mouseReleased`（`button:'left', clickCount:1`）。
- **隐藏态**：`[...root.children].find((c) => c.style.position === 'absolute').hidden`。
- **功能是否真的生效**：在**内容页面侧**数注入的 DOM 标记/文案变化
  （如 `document.querySelectorAll('[data-<ext>-marker]').length`）或检查 storage 是否写入；
  不要只看 popup 内的状态文案。
- **设置页**可直接 `chrome-extension://<id>/<options>.html` 打开测量；
  动作用真实点击，量 computed style/rect。

## 6. 常见坑

| 症状 | 原因 |
| :--- | :--- |
| `Runtime.evaluate wasn't found` | 用了 Puppeteer 的 `createCDPSession().send` 传 sessionId |
| `#service` 尺寸 1×1 | 原生 `<select>` 被自绘下拉替身隐藏，量替身元素 |
| 主按钮全禁用、状态显示「无权限」 | 没有真实网页标签，popup 自己成了 active tab |
| popup 里 hover 弹出别的行的文案 | 气泡定位层 `bottom:100%` 盖住上一行；查原版是否 `clickOnly` |
| 禁用 `<select>` 点了没反应 | 它吞掉事件，需 `pointer-events: none` |
| `ProtocolError ... timed out` | `evaluate` 里等待页面 Promise / 点到会发网络请求或触发下载的按钮 |
| SW 被挂起重启后 `worker.evaluate` 抛错 | 重新 `waitForTarget` 拿新 worker |
| 在 SW 内部发 `runtime.sendMessage` 报无接收端 | 从扩展页（popup/options）发，SW 无需给自己发消息 |

探测脚本必须放在**仓库内**（否则解析不到 `puppeteer-core`），
命名 `tools/_*.mjs`，用完删除。
