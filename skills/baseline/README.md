# baseline · 基线与逆向

**定位**：锁定「跟谁对齐」——拿到指定版本原版、建立不可变副本与统一版本解析器，并从混淆 bundle 里还原真实运行时行为。

## 技能

| 技能 | 用途 | 典型触发 |
| :--- | :--- | :--- |
| [`acquire-extension-baseline`](../baseline/acquire-extension-baseline/SKILL.md) | 获取 CRX / 已安装副本，解包校验，建立不可变基线与统一版本解析器，做证据分层。 | 项目启动、升级基线、证据路径散落、版本对不上 |
| [`reverse-extension-runtime-command`](../baseline/reverse-extension-runtime-command/SKILL.md) | 从混淆 bundle 解出快捷键 / 手势 / 菜单等运行时命令的调用链与副作用。 | 某个快捷键 / 手势 / 右键菜单行为对不上，需要知道原版到底做了什么 |

## 阅读顺序

1. `acquire-extension-baseline`：先有可复算底稿。
2. `reverse-extension-runtime-command`：再深入单个运行时行为。

## 与相邻分类的关系

- 上游：`guide` 确定范围后进入本分类。
- 下游：拿到基线后，用 [`ui`](../ui/README.md) 对齐界面、用
  [`behavior`](../behavior/README.md) 对齐功能。
- 证据治理细节见 [`quality/evidence-integrity-audit`](../quality/evidence-integrity-audit/SKILL.md)。
