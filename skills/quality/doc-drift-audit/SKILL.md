---
name: doc-drift-audit
description: 审计复刻项目仓库文档与代码的漂移（过期声明、错数字、行号漂移、计划文档状态、证据版本漂移、运行时数据与对齐快照分层漂移），并给门禁加自动检查维度；改完代码同步文档时必读。
---

# 文档漂移审计

**何时用**：每轮改完代码要「同步文档」时；或怀疑文档比代码旧时。

## 为什么需要这个流程

文档漂移**不是**「忘了写」这一种，而是六类，**门禁默认抓不到**：

| 类别 | 症状 | 门禁能否抓 |
| :--- | :--- | :--- |
| A 过期声明 | 文档说「未实现 / 待补」，代码早已实现 | ❌ |
| B 错数字 | 测试数 / 覆盖率 / i18n 键数 / 规则数 / 产物文件数过时 | ❌（除个别数字） |
| C 行号漂移 | `src/x.ts:123` 指向的已不是那段代码 | ❌（只查文件是否存在时） |
| D 计划文档状态 | 顶部写「未开工 / 待批复」，实际早已落地 | ❌ |
| E 证据版本漂移 | 工具/注释引用的**原版副本是旧版本**，结论不可比 | ❌ |
| F 证据分层漂移 | 运行时数据与对齐快照混用：日常构建/门禁读对齐快照，或对齐检查误用运行时数据 | ❌ |

可自动化的维度：规则数 / 门禁步数 / 当前版本 / 文件引用 / 跨文档单测数 /
**行号未越界（D2）** / **文案键数与中英合计（F/G）**。

## 流程

### 1. 先按代码验证，再动文档

**每条**「文档说未实现」的声明都要回代码验证，不能凭字面：

```sh
# 声明里的功能名 → 在 src/ 找实现
grep -rn "<符号名>" src/ --include=*.ts
# 确认「真的被接线」，而不只是文件存在
grep -rn "<符号名>(" src/ --include=*.ts | grep -v "^src/<定义文件>"
```

同时查**原版**语义（不要只确认「有个文件」）：

```sh
# 先查完整安装副本（当前基线）
grep -rn "<原版符号>" original-unpacked/<bundle>.js -a
# 按函数名走读（带版本校验与偏移）
node tools/walk-original-source.mjs --fn=<函数名>
node tools/walk-original-source.mjs --grep=<关键词>
```

⚠️ 解包副本里的 `wakaru-unpack/` 模块树不随基线入库（`.gitignore` 屏蔽 `recovery-*`），
属于可选阅读材料：本机可按需生成（约几十秒、百 MB 级）：

```sh
tools/reverse/unpack.sh original-unpacked recovery-unpack
# 单个 bundle：tools/reverse/unpack-one.sh <bundle> original-unpacked recovery-unpack
```

目录不存在时**不是死路径，而是未生成**；源码可直接读未混淆前的 `<bundle>.js`。

### 1b. E 类：证据源必须是**当前基线**

历史实例：家目录里的原版副本是旧版本，而当时基线已升级；
采集器 / 走读 / 抓包 / A-B 对比**各自硬编码**那个路径 ⇒
同一轮工作里一半工具读新版本、一半读旧版本，**结论不可比却毫无报错**。

审计要点：
- **任何**指向原版文件的路径，都要确认它是当前基线：
  `grep -o '"version": *"[^"]*"' <副本>/manifest.json`
- 工具的默认路径**不许各写一份** ⇒ 统一入口 `tools/lib/original-plugin.mjs`
  （版本不符抛错、显式路径不回退）。
- ⚠️ **混淆函数名随版本漂移**：旧版本的函数名在新版本可能已不存在或含义改变。
  ⇒ 任何「按函数名去原版取实现」的对账，**必须用当前基线的名字**，
  且每个特征片段要对**该函数自己的实现**成立，否则会「比对到错误的函数却通过」。
  ⇒ 换基线时**先重新定位**（`walk-original-source.mjs --grep`），**不要机械替换版本号**。

### 2. 数字类：跑一次测量，别用旧记录

覆盖率**必须用 c8 口径**（node 原生因「同名模块只保留一个加载实例」系统性偏低）：

```sh
npx c8 --reporter=json-summary --reporter=text-summary \
  --include='src/**/*.ts' --exclude='tests/**' --exclude='tools/**' --exclude='scripts/**' \
  node --test $(find tests -name '*.test.ts' -not -path 'tests/e2e/*' -not -path 'tests/align/*')
```

其余数字一次性采集：

```sh
# 日常单测文件数（排除 e2e 与对齐测试）
find tests -name "*.test.ts" -not -path "tests/e2e/*" -not -path "tests/align/*" | wc -l
# 对齐测试文件数（npm run test:align）
find tests/align -name '*.test.ts' | wc -l
# 门禁步数（只数日常 check，不数 check:align）
node -e "const p=require('./package.json');console.log(p.scripts.check.split('&&').length)"
# 运行时规则/数据条数（构建读它）
node -e "console.log(JSON.parse(require('fs').readFileSync('data/<rules>.json','utf8')).length)"
# 同一数字在原版取证副本中的真值（对齐校验读它）
node -e "console.log(require('./original-unpacked/default_config.json').rules.length)"
find dist -type f | wc -l                                       # 产物文件数
```

### 2b. F 类：运行时数据 vs 对齐快照（分层）

| 路径 | 归属 | 谁读 | 缺失时 |
| :--- | :--- | :--- | :--- |
| `data/<rules>.json` 等 | **运行时数据**（扩展本身的一部分） | 构建脚本、日常测试、日常门禁 | 硬失败（构建/门禁红） |
| `.cache/align/*.json`（动态生成、不入库） | **对齐快照**（不是运行时数据） | 对齐门禁 / 对齐测试 / 配置文案对账 | 只影响对齐路径，提示先生成（如 `npm run sync:align`）；日常不受影响 |
| `original-unpacked/`（或 `recovery-*/`） | 本机取证副本（不入库） | 对齐路径 + 取证工具 | 只影响对齐路径 |

审计要点：
- 文档若说「构建需要 `recovery-*` / `.cache/align/` / 已入库的旧快照目录」⇒ 分层漂移，必须改。
- 文档若说「日常 check 含对齐检查项」⇒ 门禁拆分漂移，那些只在 `check:align` 里。
- 对齐目录（如 `tests/align/`）里的用例**不得**被日常 `npm test` 加载；
  其余测试**不得**读 `.cache/align/` 或 `recovery-*`。
- **独立场景验证**（改数据分层 / 门禁 / 测试 glob 后必跑）：

  ```sh
  tmp=$(mktemp -d); mv .cache/align "$tmp/align"; mv recovery-vX.Y.Z-unpack "$tmp/recovery"
  npm run build && npm run check      # 必须全绿
  mv "$tmp/align" .cache/align; mv "$tmp/recovery" recovery-vX.Y.Z-unpack; rm -rf "$tmp"
  npm run check:align                 # 恢复后对齐路径仍须通过
  ```

### 3. 行号引用：改完代码必然漂移

改文件后，文档里指向它的**行号全部要重算**。判据 = 该符号当前所在行：

```sh
grep -n "export function <符号名>" src/<file>.ts
```

### 4. 顺手给门禁加维度

发现一类门禁抓不到的问题 ⇒ **把它变成门禁的一维**，别只改文档。

给文档事实审计脚本加维度的一般做法：
- 新建缓存（同一文件只读一次）；
- 在逐行循环里加正则匹配 `路径:行号`；
- 报出新维度错误；
- **加完必须受控实验验证**：临时注入一个越界引用 ⇒ 确认会报警 ⇒ 还原 ⇒ 确认恢复通过；
- **注意假阳性**：文档里的 `src/….ts` 是**示意写法**（含 `…` 或 `...`），
  必须跳过，否则门禁会误报。

E 类的加法（写成**单测**更合适，因为要真的调解析器）：
日常测试钉死基线版本号 / 解析器规则 / 代码层不出现旧副本路径字面量；
对齐测试在需要本机取证副本时跑，缺了直接失败不 skip。

## 关键坑

1. **「历史沿革」不是失实**。带「历史 / 旧基线 / 旧版本号 / 已删除 / 原写 / 此前写」
   的段落**故意记旧值** —— 不要「修正」它们。
2. **过程文档里的差异条目是历史记录**，不是「当前状态声明」。
   只有被别的文档当现状引用时才报。
3. **同一文档内自相矛盾是强信号**：某表说「未实现」而另一节已记录该修复 ⇒
   表是漏改的那个。
4. **改代码注释里的数字也要改**（如「6 个 section」实为 8 个）—— 它是文档的一种。
5. **版本多处一致**：`package.json` / `public/manifest.json` / `dist/manifest.json` /
   `package-lock.json`。只 build 不改源文件 = 版本不变。
6. `audit:doc-facts` **不检查**覆盖率（c8 需实跑）⇒ 只能靠人工同步纪律兜住；
   i18n 键数可纳入 F/G 维。
7. **删死代码前先确认它真的没人调**：
   `grep -rn "<脚本名>" package.json scripts/ tools/ tests/ docs/`。
   反例：某个无人调用的生成脚本，一旦被跑会用少量键**覆盖**掉现有全部语言文件
   —— 留着比删掉更危险。
8. **换基线时不要把旧版函数名机械替换成新版本号**：
   名字/偏移要么用走读工具重新定位，要么明确标「旧版本历史取证」。

## 收尾清单

- [ ] 差异台账登记本轮（含「改了什么 / 证据 / 验证」）
- [ ] CHANGELOG 顶部补版本记录
- [ ] 设计/规格改行为的章节同步（**不许规格与代码脱节**）
- [ ] 交接文档顶部「当前状态」块更新
- [ ] 日常门禁全绿 + 重新构建 + 版本多处一致
- [ ] 动了对齐测试 / 对齐快照相关脚本 / 取证脚本 ⇒ 再跑对齐门禁
- [ ] 动了数据分层 / 门禁 / 测试 glob ⇒ 跑「独立场景验证」
- [ ] 删掉临时脚本
