# behavior · 功能、用户路径与行为矩阵

**定位**：保证复刻不只是「长得像」，而是功能真的按原版跑通，并能用真实用户路径和行为矩阵证明。

## 技能

| 技能 | 用途 | 典型触发 |
| :--- | :--- | :--- |
| [`extension-feature-from-original-bundle`](../behavior/extension-feature-from-original-bundle/SKILL.md) | 复刻或修正功能 / 界面：范围表、自动 diff、照原版抄、e2e 陷阱、配置浅合并。 | 实现某个具体功能 / 修某个功能差异 |
| [`extension-entry-reachability-audit`](../behavior/extension-entry-reachability-audit/SKILL.md) | 审计搜索 / 导航 / 深链条目在运行时是否真的点得到。 | 搜索能搜到但点不动、导航入口是空壳 |
| [`extension-user-role-audit`](../behavior/extension-user-role-audit/SKILL.md) | 按用户角色全界面实测：竖排文字、筛选失效、空壳控件、网关 403。 | 交付前全界面巡检、模拟真实用户角色 |
| [`extension-user-flow-e2e-before-done`](../behavior/extension-user-flow-e2e-before-done/SKILL.md) | 宣称完成前的真实用户路径 e2e：设置点击 → 持久化 → 页面动作 → 拖选 / 悬停 / 快捷键。 | 准备说「做完了」之前 |
| [`extension-behavior-comparison-matrix`](../behavior/extension-behavior-comparison-matrix/SKILL.md) | 重采「原版 vs 复刻」行为矩阵，核对同源与落盘数据，判定达标。 | 需要用可复算的对照数据判定功能是否达标 |

## 推荐阅读顺序

1. `extension-feature-from-original-bundle`：单项功能实现 / 修复的主流程。
2. `extension-entry-reachability-audit` + `extension-user-role-audit`：入口与角色维度排查。
3. `extension-user-flow-e2e-before-done`：宣称完成前的必过项。
4. `extension-behavior-comparison-matrix`：整体达标判定。

## 与相邻分类的关系

- 上游：行为差异通常先由 [`ui`](../ui/README.md) 的逐页对比或真机检查暴露。
- 测试细节见 [`quality/replica-unit-tests-jsdom`](../quality/replica-unit-tests-jsdom/SKILL.md)。
