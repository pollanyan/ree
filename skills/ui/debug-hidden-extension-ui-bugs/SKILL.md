---
name: debug-hidden-extension-ui-bugs
description: 排查 Chrome/Edge 扩展的隐形 UI bug 与「界面与参考实现差异巨大」类问题：CDP attach 真实 action popup、给 API 打桩判定真实 resolve/reject、警惕静默 catch 与错层探针、自绘下拉显示值不同步；以及复刻类需求的取证纪律（先读原版源码拿证据、禁止自拟实现、完成须覆盖外观+交互+结果落地）。
---

# 排查扩展里的隐形 UI bug / 复刻差异

四类反复出现、且「看起来修好了其实没修好」的问题，以及一套拿到硬证据的做法。

## 铁律 0：复刻类需求，先读原版源码再动手

要求「复刻为第一原则」时，**禁止**按「够用 / 最小实现」自拟。
每条 UI 决策都要能给出原版源码证据（当前基线版本 + 文件 + 偏移/函数名）。

反面案例：
- 搜索被写成「页名列表 + includes」，而原版是设置项级索引 + 加权 + 排序截断 + 无障碍弹层；
- 工具栏图标连续三轮「修好」其实没修到根因（见下）。

**判定「复刻完成」的口径是三类全测，不只看外观：**
1. **外观**（尺寸/圆角/文案/图标）；
2. **交互**（键盘/焦点/aria/开关态）；
3. **结果落地**（点了之后跳到哪、滚到哪、高亮什么、焦点在哪）—— 最常被漏掉的一类。

案例：搜索弹层外观与按键全部对齐后，仍漏掉整套跳转链 —— hash/路由格式、
设置 hash 并派发事件、展开祖先 `<details>`、`scrollIntoView({block:'center'})`、
`focus({preventScroll:true})`、加高亮类并设定时移除等。

## 铁律：验证「调用生效了」，不是「调用发生了」

带 `.catch(() => {})` 的外部 API 调用，打桩只能证明调用了；
必须捕获**真实 resolve/reject**：

```js
const orig = chrome.action.setIcon.bind(chrome.action)
chrome.action.setIcon = (d) => {
  const r = orig(d)
  Promise.resolve(r).then(
    () => calls.push({ path: d.path?.['32'], ok: true }),
    (e) => calls.push({ path: d.path?.['32'], ok: false, err: String(e).slice(0, 80) }),
  )
  return r
}
```

真实案例：`setIcon` 的尺寸表写了某个不存在的图标路径，整次调用抛
`Failed to set icon 'icons/64.png': Failed to fetch`。调用发生了、参数正确、
打桩有记录 —— **每次都在 reject**，图标永远停在徽标版。

> `chrome.action.setIcon` 传尺寸表是**全有或全无**：任一档 fetch 失败即整次失败。
> 反向验证资产完整性：断言路径表里每个文件 `existsSync`。

## 错层探针：先确认你查的 DOM 在运行时存在

静态 HTML 可能是 legacy 手写 DOM，而运行时外壳脚本把侧栏整个替换成 modern 结构。
查 legacy 选择器会得到「找不到元素」，**误判成功能缺失**。

- 先 `console.log(p.url())` 和 `document.body.className`，确认落在哪一层；
- 原版/复刻是 React/Vue 时：必须 `waitForSelector('<modern selector>', {timeout: 60000})`；
  固定 `setTimeout(6000)` 会在挂载前 evaluate，抛 `Cannot read properties of null`。

## 用 CDP attach 真实 action popup（原生外壳，非网页 DOM）

Puppeteer 的 `createCDPSession()` 吞掉 `sessionId`，改用裸 WebSocket 连
`b.wsEndpoint()`：

1. 启动带 `--disable-extensions-except=<dist> --load-extension=<dist>`
   与全新 `--user-data-dir`；
2. 从首个 `chrome-extension://` target 取 id，等 `service_worker` target；
3. 先开一个真实网页并 `bringToFront()`，从 worker 调 `chrome.action.openPopup()` ——
   **必须这样开**；当普通 tab 打开时 `chrome.tabs.query({active:true})` 返回它自己，
   按钮全失效；
4. `Target.getTargets` → `popup.html` → `Target.attachToTarget({flatten:true})` →
   `Runtime.evaluate` / `Input.dispatchMouseEvent`（mousePressed + mouseReleased）；
5. 读取目标控件的 `dataset.state` / `disabled` / 文案 / rect。

已知坑：SW 会被驱逐重启，`worker.evaluate` 抛错时重新 `waitForTarget`；
content script 在 isolated world，page world 打桩 `IntersectionObserver`
观察不到页面侧注入逻辑。

## 自绘下拉显示值不跟随配置

- 根因：`select.value = x` 只写隐藏的原生 `<select>`，程序化赋值不触发 `change`，
  自绘组件不更新。
- 修法：赋值后同步调 `handle.setValue(x)`。
- 验证断言**可见文案**，不是 `.value`。

## 不要用整屏截图做像素判定

窗口尺寸/滚动条位移让整帧 diff 无意义（实测 318px 行差全来自布局）。
优先用 API 真实 resolve/reject、文件存在性、目标元素的
`getBoundingClientRect` / `getComputedStyle` / 属性值。

## 两边差异巨大时的工作流

1. 读参考实现源码（组件结构 + 匹配算法 + 文案真值 + CSS），记下证据坐标。
2. 两边跑**同一套探针**，同口径取数（文案、尺寸、aria、结果条数、键盘行为、
   跳转后的 DOM 状态）。
3. 列对照表，逐行标明参考实现在哪、复刻在哪、是否相等。
4. 结论落在「根因是什么」上，而不是「有差异」。
5. 改完再跑同一套探针，逐项复测；有残差要说明来源
   （如 2px 高度差来自既有字号差异）。

## 快捷排障清单

- 点不动：节点是否被重建/替换？是否落在隐藏层？是否 `pointer-events` 被挡？
- 没反应但无报错：`.catch(() => {})` 是否吞了 rejection？消息是否发给了错误 frame/tab？
- 显示旧值：程序化赋值是否没触发 change？渲染是否只跑一次未订阅状态变化？
- 资产加载失败：尺寸表/动态 `getURL` 路径是否存在？大小写/目录对不对？
- 只看按钮文案不够：要检查最终页面/storage/URL 是否真的变化。
