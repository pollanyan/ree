# 技能总索引

全部 21 个技能按 6 个分类组织，入口统一为 `skills/<分类>/<技能名>/SKILL.md`。

| 分类 | 技能数 | 定位 | 分类页 |
| :--- | :---: | :--- | :--- |
| `guide` | 1 | 总控路线图与入口 | [guide/README.md](guide/README.md) |
| `baseline` | 2 | 获取原版、锁定基线、逆向运行时命令 | [baseline/README.md](baseline/README.md) |
| `ui` | 7 | 设置页 / popup / 样式 / 图标 / 真机 UI 验证 | [ui/README.md](ui/README.md) |
| `behavior` | 5 | 功能复刻、可达性、用户路径、行为矩阵 | [behavior/README.md](behavior/README.md) |
| `quality` | 4 | 单测、差异取证、证据完整性、文档漂移 | [quality/README.md](quality/README.md) |
| `workflow` | 2 | 提交与中断恢复 | [workflow/README.md](workflow/README.md) |

---

## `guide`（1）

| 技能 | 用途 |
| :--- | :--- |
| [`extension-replica-playbook`](guide/extension-replica-playbook/SKILL.md) | 总控路线图：九个阶段、六条硬约束、按触发路由到专项技能。 |

## `baseline`（2）

| 技能 | 用途 |
| :--- | :--- |
| [`acquire-extension-baseline`](baseline/acquire-extension-baseline/SKILL.md) | 获取 CRX / 已安装副本，解包校验，建立不可变基线与统一版本解析器，做证据分层。 |
| [`reverse-extension-runtime-command`](baseline/reverse-extension-runtime-command/SKILL.md) | 从混淆 bundle 解出快捷键 / 手势 / 菜单等运行时命令的调用链与副作用。 |

## `ui`（7）

| 技能 | 用途 |
| :--- | :--- |
| [`extension-ui-parity`](ui/extension-ui-parity/SKILL.md) | 照原版对齐设置页 / popup 的结构、文案、控件形态；真机 dump + 源码偏移取证。 |
| [`compare-extension-ui-with-original`](ui/compare-extension-ui-with-original/SKILL.md) | 逐项对比 UI：三层骨架、行级数值、CSS 特异性、行为对齐、契约测试。 |
| [`verify-extension-ui-against-original`](ui/verify-extension-ui-against-original/SKILL.md) | 静态 diff 抓不到的七类缺陷：DOM 重建、运行时属性、全局 CSS 污染、i18n 覆盖、帧残留等。 |
| [`extension-page-parity-audit`](ui/extension-page-parity-audit/SKILL.md) | 逐页核对形态与行为：表单校验、测速归属、唯一性、抽屉、重置保留清单、jsdom 几何。 |
| [`verify-extension-popup`](ui/verify-extension-popup/SKILL.md) | 真机打开并驱动 MV3 action popup：CDP 原生 WebSocket、真实鼠标事件、数值取证。 |
| [`debug-hidden-extension-ui-bugs`](ui/debug-hidden-extension-ui-bugs/SKILL.md) | 排查隐形 UI bug：API 打桩真成败、错层探针、自绘下拉不同步、资产加载失败。 |
| [`glyph-icon-identification`](ui/glyph-icon-identification/SKILL.md) | 从 PUA 码位或参考图确定字形，扫描字体并抽取可嵌入的 SVG 路径。 |

## `behavior`（5）

| 技能 | 用途 |
| :--- | :--- |
| [`extension-feature-from-original-bundle`](behavior/extension-feature-from-original-bundle/SKILL.md) | 复刻或修正功能 / 界面：范围表、自动 diff、照原版抄、e2e 陷阱、配置浅合并。 |
| [`extension-entry-reachability-audit`](behavior/extension-entry-reachability-audit/SKILL.md) | 审计搜索 / 导航 / 深链条目在运行时是否真的点得到。 |
| [`extension-user-role-audit`](behavior/extension-user-role-audit/SKILL.md) | 按用户角色全界面实测：竖排文字、筛选失效、空壳控件、网关 403。 |
| [`extension-user-flow-e2e-before-done`](behavior/extension-user-flow-e2e-before-done/SKILL.md) | 宣称完成前的真实用户路径 e2e：设置点击 → 持久化 → 页面动作 → 拖选 / 悬停 / 快捷键。 |
| [`extension-behavior-comparison-matrix`](behavior/extension-behavior-comparison-matrix/SKILL.md) | 重采「原版 vs 复刻」行为矩阵，核对同源与落盘数据，判定达标。 |

## `quality`（4）

| 技能 | 用途 |
| :--- | :--- |
| [`replica-unit-tests-jsdom`](quality/replica-unit-tests-jsdom/SKILL.md) | 给复刻模块补 jsdom 单测：先取证、可控定时器、jsdom 语义差异、c8 覆盖率。 |
| [`diff-reason-evidence-audit`](quality/diff-reason-evidence-audit/SKILL.md) | 登记差异前先自证原因：素材归属 vs 传输方式、bundle 资源表提取与验真。 |
| [`evidence-integrity-audit`](quality/evidence-integrity-audit/SKILL.md) | 证据缺失硬失败、死引用、冗余副本、脚本口径失真、运行时数据与快照分层。 |
| [`doc-drift-audit`](quality/doc-drift-audit/SKILL.md) | 六类文档漂移审计，并给门禁增加自动检查维度。 |

## `workflow`（2）

| 技能 | 用途 |
| :--- | :--- |
| [`commit-replica-round`](workflow/commit-replica-round/SKILL.md) | 提交一轮工作：多轮合并、unit 级拆分、提交后树完整性核验。 |
| [`recover-interrupted-agent-session`](workflow/recover-interrupted-agent-session/SKILL.md) | 从 agent 本地会话日志还原中断前的断点与待办。 |
