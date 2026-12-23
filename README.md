# Chrome / Edge 扩展复刻技能集

> 一套可组合的 agent skills：从拿到一个陌生扩展，到完成基线锁定、逆向取证、UI 与行为复刻、真机验证和交付。

本仓库把真实浏览器扩展复刻项目中反复验证过的方法，整理成 **21 个可独立加载的技能**。
适用于 Chrome / Edge（Manifest V3 为主，MV2 思路兼容），不绑定任何具体扩展、框架或项目。

技能内容以中文编写，命令和路径使用通用占位符；换一个扩展时，只需要替换取证路径与项目命令，方法论不变。

---

## 为什么需要这套技能

复刻扩展最常见的失败不是「不会写代码」，而是下面六类：

| 失败模式 | 典型症状 | 对应技能 |
| :--- | :--- | :--- |
| 没读原版就动手 | 按「够用 / 最小实现」自拟，做完被指出一堆差异 | `extension-replica-playbook`、`extension-feature-from-original-bundle` |
| 只对配置清单，不对 UI 形态 | 配置项都在，但卡片、顺序、间距、控件类型全不一样 | `extension-ui-parity`、`compare-extension-ui-with-original` |
| 测试全绿但功能没接线 | 单测通过，真机点了没反应 | `verify-extension-ui-against-original`、`extension-user-flow-e2e-before-done` |
| 证据缺失静默降级 | 缺原版文件时 `catch { return null }`，产出残缺但不报错 | `evidence-integrity-audit` |
| 文档与代码脱节 | 文档说「未实现」，代码早已实现；数字、行号全过时 | `doc-drift-audit` |
| 宣称完成但没走用户路径 | 只跑单测或直接写存储，没模拟真实点击 / 输入 / 快捷键 | `extension-user-role-audit`、`extension-user-flow-e2e-before-done` |

---

## 30 秒安装

### 方式 A：`npx skills`（推荐）

`skills` CLI 会递归发现 `skills/**/SKILL.md`，把技能安装到项目的 `.agents/skills/`（或全局目录），并登记到 `skills-lock.json`，便于复现和更新。

```bash
# 1. 预览本仓库有哪些技能
npx skills@latest add ~/work/ree --list

# 2. 安装全部技能到 OpenCode（项目级，默认软链）
npx skills@latest add ~/work/ree --skill '*' -a opencode -y

# 只安装入口技能
npx skills@latest add ~/work/ree --skill extension-replica-playbook -a opencode -y

# 只安装入口 + 基线
npx skills@latest add ~/work/ree \
  --skill extension-replica-playbook \
  --skill acquire-extension-baseline \
  -a opencode -y

# 全局安装（所有项目可用）
npx skills@latest add ~/work/ree --skill '*' -g -a opencode -y

# 复制成可编辑文件，而不是软链
npx skills@latest add ~/work/ree --skill '*' -a opencode --copy -y
```

发布到 GitHub 后，把本地路径换成仓库简写即可：

```bash
npx skills@latest add <owner>/<repo> --skill '*' -a opencode -y
```

日常维护：

```bash
npx skills@latest list            # 查看已安装技能
npx skills@latest update          # 检查并更新已安装技能
npx skills@latest install         # 按 skills-lock.json 还原
npx skills@latest remove <name>   # 移除某个技能
```

> 不指定 `-a` 时会交互式选择 agent；`--skill '*'` 表示全部技能。
> 默认安装到当前项目；加 `-g` 安装到用户目录。
> 需要 Node.js >= 22.20。

### 方式 B：手动软链（OMP / TRAE / Claude Code）

如果所用 agent 不在 `npx skills` 的支持列表里，或希望直接引用本仓库：

```bash
# OMP
for f in ~/work/ree/skills/*/*/; do
  name="$(basename "$f")"
  ln -s "${f%/}" ~/.omp/agent/managed-skills/"$name"
done

# TRAE
for f in ~/work/ree/skills/*/*/; do
  name="$(basename "$f")"
  ln -s "${f%/}" ~/.trae-cn/skills/"$name"
done

# Claude Code（按你的实际技能目录调整）
for f in ~/work/ree/skills/*/*/; do
  name="$(basename "$f")"
  ln -s "${f%/}" ~/.claude/skills/"$name"
done
```

> ⚠️ 本仓库的 `doc-drift-audit`、`glyph-icon-identification` 可能与已有同名技能冲突。
> 若已安装旧版，建议二选一，或用 `npx skills` 的 `--rename` 改名安装。

---

## 推荐使用路线

拿到一个陌生扩展时，按下面顺序推进；每一步先加载对应技能，不要跳步。

| 阶段 | 目标 | 先读 |
| :--- | :--- | :--- |
| 0. 范围 | 列出原版页面 / 入口 / 功能，明确复刻、排除、改造 | `extension-replica-playbook` |
| 1. 基线 | 获取指定版本原版，解包、校验、建立不可变副本 | `acquire-extension-baseline` |
| 2. 架构 | 读 manifest，盘点 SW / content / popup / options / 权限 / 存储 | `extension-replica-playbook`、`acquire-extension-baseline` |
| 3. 逆向 | 从混淆 bundle 解出运行时命令、常量、调用链与副作用 | `reverse-extension-runtime-command` |
| 4. UI 复刻 | 按原版结构、文案、形态实现设置页 / popup | `extension-ui-parity` |
| 5. UI 对比 | 逐层对比 page → panel → section → 行 → 控件 → 浮层 | `compare-extension-ui-with-original` |
| 6. 功能接线 | 复刻行为、消息链、配置写入与消费端 | `extension-feature-from-original-bundle` |
| 7. 真机验证 | 真实 action popup、真实点击、用户路径 e2e | `verify-extension-popup`、`extension-user-flow-e2e-before-done` |
| 8. 全量审计 | 按用户角色扫全界面，重采行为矩阵 | `extension-user-role-audit`、`extension-behavior-comparison-matrix` |
| 9. 交付 | 差异登记、证据完整性、文档同步、提交 | `diff-reason-evidence-audit`、`evidence-integrity-audit`、`doc-drift-audit`、`commit-replica-round` |

---

## 技能地图

### 入口

| 技能 | 用途 |
| :--- | :--- |
| [`extension-replica-playbook`](skills/guide/extension-replica-playbook/SKILL.md) | 总控路线图：九个阶段、六条硬约束、按触发路由到专项技能。 |

### 基线与逆向

| 技能 | 用途 |
| :--- | :--- |
| [`acquire-extension-baseline`](skills/baseline/acquire-extension-baseline/SKILL.md) | 获取 CRX / 已安装副本，解包校验，建立不可变基线与统一版本解析器，做证据分层。 |
| [`reverse-extension-runtime-command`](skills/baseline/reverse-extension-runtime-command/SKILL.md) | 从混淆 bundle 解出快捷键 / 手势 / 菜单等运行时命令的调用链与副作用。 |

### UI 对齐与验证

| 技能 | 用途 |
| :--- | :--- |
| [`extension-ui-parity`](skills/ui/extension-ui-parity/SKILL.md) | 照原版对齐设置页 / popup 的结构、文案、控件形态；真机 dump + 源码偏移取证。 |
| [`compare-extension-ui-with-original`](skills/ui/compare-extension-ui-with-original/SKILL.md) | 逐项对比 UI：三层骨架、行级数值、CSS 特异性、行为对齐、契约测试。 |
| [`verify-extension-ui-against-original`](skills/ui/verify-extension-ui-against-original/SKILL.md) | 静态 diff 抓不到的七类缺陷：DOM 重建、运行时属性、全局 CSS 污染、i18n 覆盖、帧残留等。 |
| [`extension-page-parity-audit`](skills/ui/extension-page-parity-audit/SKILL.md) | 逐页核对形态与行为：表单校验、测速归属、唯一性、抽屉、重置保留清单、jsdom 几何。 |
| [`verify-extension-popup`](skills/ui/verify-extension-popup/SKILL.md) | 真机打开并驱动 MV3 action popup：CDP 原生 WebSocket、真实鼠标事件、数值取证。 |
| [`debug-hidden-extension-ui-bugs`](skills/ui/debug-hidden-extension-ui-bugs/SKILL.md) | 排查隐形 UI bug：API 打桩真成败、错层探针、自绘下拉不同步、资产加载失败。 |
| [`glyph-icon-identification`](skills/ui/glyph-icon-identification/SKILL.md) | 从 PUA 码位或参考图确定字形，扫描字体并抽取可嵌入的 SVG 路径。 |

### 行为、用户路径与矩阵

| 技能 | 用途 |
| :--- | :--- |
| [`extension-feature-from-original-bundle`](skills/behavior/extension-feature-from-original-bundle/SKILL.md) | 复刻或修正功能 / 界面：范围表、自动 diff、照原版抄、e2e 陷阱、配置浅合并。 |
| [`extension-entry-reachability-audit`](skills/behavior/extension-entry-reachability-audit/SKILL.md) | 审计搜索 / 导航 / 深链条目在运行时是否真的点得到。 |
| [`extension-user-role-audit`](skills/behavior/extension-user-role-audit/SKILL.md) | 按用户角色全界面实测：竖排文字、筛选失效、空壳控件、网关 403。 |
| [`extension-user-flow-e2e-before-done`](skills/behavior/extension-user-flow-e2e-before-done/SKILL.md) | 宣称完成前的真实用户路径 e2e：设置点击 → 持久化 → 页面动作 → 拖选 / 悬停 / 快捷键。 |
| [`extension-behavior-comparison-matrix`](skills/behavior/extension-behavior-comparison-matrix/SKILL.md) | 重采「原版 vs 复刻」行为矩阵，核对同源与落盘数据，判定达标。 |

### 质量与交付

| 技能 | 用途 |
| :--- | :--- |
| [`replica-unit-tests-jsdom`](skills/quality/replica-unit-tests-jsdom/SKILL.md) | 给复刻模块补 jsdom 单测：先取证、可控定时器、jsdom 语义差异、c8 覆盖率。 |
| [`diff-reason-evidence-audit`](skills/quality/diff-reason-evidence-audit/SKILL.md) | 登记差异前先自证原因：素材归属 vs 传输方式、bundle 资源表提取与验真。 |
| [`evidence-integrity-audit`](skills/quality/evidence-integrity-audit/SKILL.md) | 证据缺失硬失败、死引用、冗余副本、脚本口径失真、运行时数据与快照分层。 |
| [`doc-drift-audit`](skills/quality/doc-drift-audit/SKILL.md) | 六类文档漂移审计，并给门禁增加自动检查维度。 |
| [`commit-replica-round`](skills/workflow/commit-replica-round/SKILL.md) | 提交一轮工作：多轮合并、unit 级拆分、提交后树完整性核验。 |
| [`recover-interrupted-agent-session`](skills/workflow/recover-interrupted-agent-session/SKILL.md) | 从 agent 本地会话日志还原中断前的断点与待办。 |

---

## 六条硬约束

1. **先读原版代码，再动手。** 每条 UI 或行为决策都要能给出原版 `文件 + 偏移/行号 + 函数名`。
2. **基线唯一且版本锁定。** 所有证据来自同一个明确版本；版本不符直接报错，不混用旧副本。
3. **证据分层。** 运行时数据入库；对齐快照动态生成、不入库；取证副本放仓库外或被忽略。
4. **完成 = 外观 + 交互 + 结果落地 + 真实用户路径。** 不看门禁打勾，看用户能不能走通。
5. **差异必须登记原因。** 有意差异、原版 BUG 修复、未对齐项分开记账，登记前先自证。
6. **代码改动必须同步文档。** 规格、设计、差异台账、变更日志、交接记录与版本号多处一致。

---

## 仓库结构

```text
.
├── README.md                 # 本文件：安装、路线、索引
├── AGENTS.md                 # 仓库维护约定
├── package.json              # 校验与列表脚本
├── LICENSE                   # MIT
├── scripts/
│   ├── check-skills.mjs      # frontmatter / 目录名 / README 覆盖校验
│   └── list-skills.mjs       # 列出分类与技能
└── skills/
    ├── README.md             # 全量技能索引
    ├── guide/                # 总控入口
    ├── baseline/             # 基线获取与逆向
    ├── ui/                   # UI 对齐、对比、验证
    ├── behavior/             # 功能、用户路径、行为矩阵
    ├── quality/              # 单测、证据、文档
    └── workflow/             # 提交与恢复
```

每个技能都是独立目录，入口固定为 `skills/<分类>/<技能名>/SKILL.md`。
技能名与目录名一致，frontmatter 至少包含 `name` 和 `description`。

---

## 维护与校验

```bash
npm run check   # 校验 frontmatter、目录名、重复名、README 链接覆盖
npm run list    # 按分类列出全部技能
```

新增或改名技能时：

1. 放到 `skills/<分类>/<技能名>/SKILL.md`；
2. 在根 `README.md`、`skills/README.md`、对应分类 `README.md` 三处补链接；
3. 跑 `npm run check`，确保 0 错误。

---

## FAQ

**`npx skills` 找不到技能？**
先跑 `npx skills@latest add ~/work/ree --list`。确认路径是仓库根目录（包含 `skills/`），Node.js >= 22.20，并把 `npx skills` 更新到最新版。

**只想装一个技能？**
用 `--skill <技能名>`，例如：
```bash
npx skills@latest add ~/work/ree --skill verify-extension-popup -a opencode -y
```

**项目级和全局有什么区别？**
默认安装到当前项目的 `.agents/skills/`，随项目共享；加 `-g` 安装到用户目录，所有项目可用。

**和已有技能同名怎么办？**
`doc-drift-audit`、`glyph-icon-identification` 可能与你已安装的版本冲突。可以：
- 只在一个范围安装（项目级或全局二选一）；
- 先移除旧版；
- 用 `--rename` 改名安装：
  ```bash
  npx skills@latest add ~/work/ree --skill doc-drift-audit --rename ree-doc-drift-audit -a opencode -y
  ```

**Windows 没有软链权限？**
加 `--copy`，让 `npx skills` 复制文件而不是创建软链。

**如何更新？**
```bash
npx skills@latest update          # 检查并更新已安装技能
npx skills@latest install         # 按 skills-lock.json 还原环境
```

**为什么不把技能写得更短？**
这些技能记录的是复刻过程中真实踩过的坑。短版本容易在下一轮重复犯错；长版本按阶段拆分，按需加载即可。

---

## 来源与许可

本仓库的技能来自真实 Chrome / Edge 扩展复刻项目的经验沉淀，并做了去项目化处理：
不包含具体项目的路径、版本号、测试计数或差异编号。原始的项目专用技能仍保留在
`~/work/translator-agent-skills/`，与本仓库互不影响。

以 [MIT](LICENSE) 许可发布。
