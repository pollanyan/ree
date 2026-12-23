# guide · 总控入口

**定位**：拿到一个陌生扩展时的第一站。先加载本分类，确定路线和阶段，再按需进入专项技能。

## 技能

| 技能 | 用途 | 典型触发 |
| :--- | :--- | :--- |
| [`extension-replica-playbook`](../guide/extension-replica-playbook/SKILL.md) | 总控路线图：九个阶段、六条硬约束、按触发路由到专项技能。 | 「复刻一个 Chrome/Edge 扩展」「补齐复刻缺口」「系统性验证与原版的差距」 |

## 使用方式

1. 先用 `extension-replica-playbook` 确定当前处于哪个阶段。
2. 进入 [`baseline`](../baseline/README.md) 锁定基线，再按路线依次加载
   [`ui`](../ui/README.md)、[`behavior`](../behavior/README.md)、
   [`quality`](../quality/README.md)、[`workflow`](../workflow/README.md)。
