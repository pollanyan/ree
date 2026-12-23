# workflow · 提交与中断恢复

**定位**：一轮工作收尾与跨会话续接：把多轮改动整理成可审计的提交，或从本地日志还原中断前的进度。

## 技能

| 技能 | 用途 | 典型触发 |
| :--- | :--- | :--- |
| [`commit-replica-round`](../workflow/commit-replica-round/SKILL.md) | 提交一轮工作：多轮合并、unit 级拆分、提交后树完整性核验。 | 本轮改动完成，准备提交 |
| [`recover-interrupted-agent-session`](../workflow/recover-interrupted-agent-session/SKILL.md) | 从 agent 本地会话日志还原中断前的断点与待办。 | 会话中断 / 上下文丢失 / 不知道干到哪了 |

## 推荐阅读顺序

1. 会话异常中断时先 `recover-interrupted-agent-session`。
2. 一轮完整工作收尾时 `commit-replica-round`。

## 与相邻分类的关系

- 提交前应已完成 [`behavior/extension-user-flow-e2e-before-done`](../behavior/extension-user-flow-e2e-before-done/SKILL.md)
  与 [`quality/doc-drift-audit`](../quality/doc-drift-audit/SKILL.md)。
