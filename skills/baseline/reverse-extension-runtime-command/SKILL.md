---
name: reverse-extension-runtime-command
description: 在任意 Chrome/Edge 扩展的混淆 bundle 里复刻原版运行时命令（快捷键/触摸手势/菜单项/工具栏动作）的页面行为：按函数体/特征片段定位、解常量与 dataset 键映射、分清改配置与改 DOM 两套路径、确认命令归属上下文与 CSS 副作用，并做不依赖真实网络的端到端验证。
---

# 原版运行时命令的逆向复刻

**何时用**：要复刻原版某个**运行时命令/动作**（快捷键、触摸手势、菜单项、工具栏按钮）
在页面上的行为，而不仅是「有没有这个键」。

## 核心方法

### 1. 先取函数体，再解标识符 —— 不要凭名字猜

写一个按函数名取完整函数体的脚本（花括号配对；不要截断长函数）：

```sh
node -e "
const fs=require('fs');const s=fs.readFileSync('original-unpacked/content_main.js','utf8');
const m=/function NAME\(/.exec(s);let i=s.indexOf('{',m.index),d=0;
for(let j=i;j<s.length;j++){if(s[j]==='{')d++;else if(s[j]==='}'){d--;if(d===0){console.log(s.slice(i,j+1));break}}}"
```

⚠️ **同名不同实现**：混淆后一个名字可能对应多个函数。
用 `grep -c "function <名字>("` 确认唯一性；不唯一就改用**特征片段定位**（见 §2）。

⚠️ **函数名随基线漂移**：同一函数名在不同版本里可能指向完全不相干的实现，
甚至已不存在；旧版本名字/偏移只能当历史线索。

### 2. 特征片段定位法（比按名字可靠）

当按名字取到的函数明显不是目标，用**实现特征**反查所在函数：

```sh
node -e "
const fs=require('fs');
const s=fs.readFileSync('original-unpacked/content_main.js','utf8');
const i=s.indexOf('new URL(');           // 特征片段
const before=s.slice(Math.max(0,i-4000),i);
const names=[...before.matchAll(/function ([A-Za-z0-9_\$]+)\(/g)];
console.log(names[names.length-1]?.[1], '@', i);"
```

再回到 §1 用取到的名字取完整函数体。
⚠️ 每个特征片段必须对**该函数自己的实现**成立 ——
否则会「比对到不相干的函数却通过」。

### 3. 解常量：混淆的字符串常量常是拼出来的

```sh
node -e "
const fs=require('fs');
const s=fs.readFileSync('original-unpacked/content_main.js','utf8');
const i=s.indexOf('<特征片段>');
if (i < 0) throw new Error('特征未命中 —— 名字已漂移，先重新定位');
console.log(s.slice(i-400,i+200).replace(/\s+/g,' '));"
```

找 `${q}` / `${Ue}` 这类模板前缀的实际取值：

```sh
node -e "…for (const n of ['q','Ue']) { const m=new RegExp('\\\\b'+n+'\\\\s*=\\\\s*[\"\`]','g').exec(s); … }"
```

典型前缀形如 `q="<扩展前缀>"`、`Ue="<扩展前缀驼峰>"`（按目标扩展实际取）。

### 3b. ⚠️ dataset 键 ≠ 你以为的那一段

真实坑：原版 `` Lp = `${Ue}RootTranslationTheme` `` ⇒ 实际 dataset 键是
**`<前缀>RootTranslationTheme`**（模板前缀拼上），不是后半段。

浏览器把 dataset 键映射成属性名时拆 camelCase 加连字符：

| dataset 键 | 映射出的属性名 | CSS 能命中？ |
| :--- | :--- | :--- |
| `fooBarBaz` | `data-foo-bar-baz` | ✅ |
| `BarBaz` | `data-bar-baz`（若前缀丢了会少一段） | ❌ |

⇒ **一律用真实 DOM 验证映射**（jsdom 也准）：

```ts
const body = new JSDOM('<!doctype html><html><body></body></html>').window.document.body
body.dataset[KEY] = 'mask'
assert.equal(body.getAttribute('data-<期望属性名>'), 'mask')
```

### 4. 副作用面 —— 分清「改配置」与「改 DOM」

原版同一个命令常有两套路径，取决于**当前页面/翻译状态**：

| 状态 | 原版行为 | 复刻对应 |
| :--- | :--- | :--- |
| 未激活/初始态 | 改状态/配置项 ⇒ 持久化 ⇒ 触发后续处理 | 写配置 + 重新处理 |
| 已激活/已处理态 | **不动配置**，直接改根元素/页面属性或 class | 写 DOM 属性/class |

⇒ 只实现一条路径 = 行为只对一半。

⚠️ 复刻若没有原版完整状态机，要用可观察的页面状态判定分支
（如「页面上是否已有处理结果」）。
⚠️ **语义别搞反**：如某蒙层主题配置为 `mask` 时，**第一次按键是「关掉」**
（写 `none`）—— 因为 class 规则本身已经在模糊了，根属性 `none` 正是压掉它的「关」开关。

### 5. 命令的**归属上下文**

页面级命令通常挂在 content 暴露给 background 的 API 表里，background 只做转发
（页面上下文才有 DOM）。先用 grep 找到命令名附近的绑定对象：

```sh
node -e "const s=require('fs').readFileSync('original-unpacked/background.js','utf8');const i=s.indexOf('<commandName>');console.log(s.slice(i-200,i+200))"
```

⚠️ 键名可能还在但绑定对象随版本已改；先跑上面的命令看实际上下文。
⇒ 命令必须转发给 content 执行；不要在 background 直接改页面 DOM（改不到）。

### 6. CSS 侧要一起看

根属性/class 驱动的规则在注入样式文件（`styles/inject.css` 等）里。
**若复刻从未写过该属性**，那套 CSS 就是**死规则**（规则在、效果不出）——
这是「看起来实现了其实没生效」的典型形态，必须单独验证 computed style。

⚠️ **验证 CSS 时两个坑**：
1. 规则带 `transition: filter 0.3s` ⇒ 刚改属性时 computed filter 是**插值中**的
   `blur(0px)`（等价值）⇒ **必须等过渡结束再读**；
2. 兜底规则（如 `[data-…="none"] .…-inner`，特异性 30）只作用于**带该类**的元素，
   而主规则（`[data-…="mask"] .…-inner`，特异性 20）作用于**不带**该类的元素
   ⇒ 探针元素必须按原版的**类名分层**造，不能随手加类。

## 端到端验证（不依赖真实网络）

**单测 + computed style 探针都不够** —— 还要证明「消息链路真的通」。
加载 `dist/` 到 Chrome for Testing / Edge，用**本地 mock server** 当后端，
走「扩展页 → background → content」完整链路。

### 关键手法

| 要点 | 做法 | 不做会怎样 |
| :--- | :--- | :--- |
| **重定向后端** | 若内置免费服务 API 地址不可改，就用**自定义 provider**：`provider:create`（`apiUrl` + 协议 + `models` + `model`）→ `credential:set` → `config:set { translationService }` | 请求打到真实外网 ⇒ 网络不通 ⇒ 看起来像命令没生效 |
| **mock 要符合协议** | 若主路径走批次协议（如 `[[pN]]` 标记），响应必须严格匹配条数/分隔符 | 条数对不上 ⇒ 整批丢弃 ⇒ 假失败 |
| **取用户消息位置** | 待处理内容可能在 `messages[last]`（`messages[0]` 是 system 提示词） | 拆错 ⇒ 内容错 |
| **页面用 http://** | content script **不注入 `data:` URL** ⇒ 起本地 `createServer` | 页面里根本没有 content 脚本 |
| **页面要有目标根元素** | 原版只处理某个区域（如 `<main>`）⇒ 若测试页没该元素，整页不处理 | 看起来像命令没生效 |
| **轮询等结果** | 批处理有攒批/网络往返 ⇒ 固定 sleep 会漏判 | 误判「没处理」 |
| **两条分支各用一个标签页** | 同一标签页无法同时处于「未激活」与「已激活」⇒ 开 A/B 两页分别验 | 后一次 toggle 走错分支 ⇒ 假失败 |
| **改配置用消息** | 用 `config:set` 一类消息，不要直接 `storage.local.set`（绕过 schema 校验与同步路径） | 改了不生效 |

### 断言要点

- 初始分支 ⇒ 断言持久配置已改，**且**页面根属性**没**被写
  （能抓住「两条路径写串了」）；
- 已激活分支 ⇒ 断言 `document.body` 的根属性值正确；
- 顺带抓 **service worker 的 console**（background 的错误日志在那里，不在页面 console）；
- 消息返回值检查（`res.ok === true` 之类）—— 不检查就分不清「消息没被处理」和「效果没出」。

## 坑

1. **旧账本/旧文档可能把排除项定性错** —— 原版函数里没有任何会员/权限判定时，
   按原版做，不按旧规格猜。
2. **原版可能根本没调用某个属性写入** —— 只在 CSS 里出现 ⇒ 该路径在原版里是
   「备用/防御性」；补齐无害，但要如实记录这是新增能力。
3. **改用户可感知行为的命令要单独一轮** —— 不与其它改动混在一起；
   改完必须跑行为对比矩阵（见 `extension-behavior-comparison-matrix`）。
4. **原版「只写不读」的字段不删** —— 它的使用点可能在别的命令里 ⇒ 保留并注明待接线。
5. **路径/函数名漂移** —— 所有脚本以统一基线解析器 + 当前版本特征定位；
   找不到就抛错，不静默回退旧版本。
