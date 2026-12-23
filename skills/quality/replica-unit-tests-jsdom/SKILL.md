---
name: replica-unit-tests-jsdom
description: 给任意 Chrome/Edge 扩展的复刻模块补 jsdom 单测：先回原版取证再写断言、区分「测试期望写错」与「源码是 bug」、用可控定时器代替 sleep、避开 jsdom 语义差异，并用 c8 口径衡量覆盖率。
---

# 给复刻模块补 jsdom 单测

**何时用**：某个新复刻的模块（`src/ui/options/*` 之类）行覆盖偏低、被登记为待补；
或补测过程中需要判定「是测试写错了，还是源码有 bug」。

**前置**：`reverse-extension-runtime-command` 讲的是「怎么从混淆 bundle 解出标识符与调用链」；
本技能讲**其后一步**：拿到调用链与语义之后，怎么变成可信的断言。

## 流程

### 1. 先取证，再写断言

对每个要测的分支，回原版 bundle 找到对应函数，**读完整**再写测试。
只看到碎片就下断言 ⇒ 大概率写出「自己以为的语义」而不是原版语义。

```sh
node -e "
const s=require('fs').readFileSync('original-unpacked/<bundle>.js','utf8')
const i=s.indexOf('function <当前基线函数名>(')   // 名字随版本漂移：先按特征片段确认
if (i < 0) throw new Error('函数名已漂移，先重新定位')
console.log(JSON.stringify(s.slice(i,i+300)))
"
```

把证据（函数名 + 偏移 + 关键表达式）写进测试文件头注释。

### 2. 分清「测试期望错」还是「源码是 bug」

失败时**先假设测试写错**，再怀疑源码。判定办法：

| 症状 | 结论 |
| :--- | :--- |
| 原版源码写得清清楚楚，行为不一致 | **源码是 bug** ⇒ 改源码 + 在差异台账登记 |
| 原版语义与你的期望不同 | **测试写错** ⇒ 改测试，源码不动 |
| 行为只在 jsdom 下与 Chrome 不同 | **jsdom 的锅** ⇒ 改测试（补浏览器语义），源码不动 |

> 实例 1：某复刻模块编辑行挂原生 `blur` ⇒ 原生 `blur` **不冒泡** ⇒
> 挂在行上永远收不到失焦 ⇒「失焦自动提交」是死代码。
> 原版组件框架用的是 `onBlur`（映射到原生 `focusout`，**会冒泡**）⇒
> 这是**真 bug**，改源码。
> 同一轮里「行数是 14 不是 5」「`editable=false` 不禁用控件」都是**测试写错** ⇒ 只改测试。

### 3. 用可控定时器，不要 sleep

被测模块有「延后一拍再提交」（原版 `setTimeout 0`）时：

- ❌ `await new Promise(r => setTimeout(r, 0))` —— 真实时钟延时，每次白等；
  且 `setTimeout(0)` 在 `setImmediate` 之后 ⇒ **`setImmediate` 版的 flush 跑不到它**（实测）。
- ✅ 用可复用的可控定时器 helper（如 `installFakeTimers()`）：把
  `globalThis.setTimeout` / `clearTimeout` 换成**可手动推进的队列**，
  `flush()` 跑完已排队定时器 + 微任务 ⇒ **零真实延时**。

```ts
beforeEach(() => { timers = installFakeTimers() })
afterEach(() => { timers.restore() })
async function settle() { await timers.flush(); await flushMicrotasks(); await timers.flush() }
```

### 4. jsdom 已知坑

| 坑 | 现象 | 处置 |
| :--- | :--- | :--- |
| 原生 `blur` **不冒泡** | 挂在行/容器上的 `blur` 收不到子元素的失焦 | 源码侧改用 `focusout`（与 React `onBlur` 一致）；测试侧用 `input.focus(); input.blur()` 而不是手工 dispatch `focusout` |
| `stepUp(-1)` 是**空操作** | jsdom `_stepUpdate()` 里 `isUp` 为真时「值变小 ⇒ return」 | 测试里覆写 `HTMLInputElement.prototype.stepUp` 补浏览器语义（Chrome：`stepUp(1)` ⇒ 9、`stepUp(-1)` ⇒ 8）；**不改被测源码** |
| `<input type=number>` 拒绝非数字 | 浏览器直接把 value 变空串（Chrome 同此） | 断言「空串」，不要断言「原样保留」 |
| `document.activeElement` 判焦点 | 手工 dispatch `focusout` **不改变** activeElement | 失焦路径必须真的 `.blur()`，否则「焦点仍在行内 ⇒ 不提交」的分支配空 |
| `getBoundingClientRect()` 恒为 0 | jsdom 无布局引擎 | 需要几何时桩掉 rect，且桩值要跟随被改的样式 |
| `localStorage` 抛错 | `new JSDOM(html)` 没有 origin | `new JSDOM(html, { url: 'https://example.com/' })` |

### 5. 覆盖率口径

用 **c8**（node 原生覆盖率对同名模块只保留一个加载实例，数字不可比）：

```sh
npx c8 --reporter=text --include='src/ui/options/xxx.ts' --all --src=src \
  node --test tests/ui/xxx.test.ts
```

目标 ≥95%；低于 95% 的文件清单登记在项目过程文档（如 `CLAUDE.md` 的低覆盖待补表）。
