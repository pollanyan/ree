# quality · 单测、取证与文档质量

**定位**：让复刻结果可证明、证据可复算、文档不漂移。适用于实现过程中和交付前。

## 技能

| 技能 | 用途 | 典型触发 |
| :--- | :--- | :--- |
| [`replica-unit-tests-jsdom`](../quality/replica-unit-tests-jsdom/SKILL.md) | 给复刻模块补 jsdom 单测：先取证、可控定时器、jsdom 语义差异、c8 覆盖率。 | 补单测、覆盖率不够、jsdom 下行为与浏览器不一致 |
| [`diff-reason-evidence-audit`](../quality/diff-reason-evidence-audit/SKILL.md) | 登记差异前先自证原因：素材归属 vs 传输方式、bundle 资源表提取与验真。 | 准备把某个差异记为「有意差异 / 原版 bug / 未对齐」之前 |
| [`evidence-integrity-audit`](../quality/evidence-integrity-audit/SKILL.md) | 证据缺失硬失败、死引用、冗余副本、脚本口径失真、运行时数据与快照分层。 | 门禁静默降级、证据路径失效、怀疑数据分层混乱 |
| [`doc-drift-audit`](../quality/doc-drift-audit/SKILL.md) | 六类文档漂移审计，并给门禁增加自动检查维度。 | 改完代码同步文档时、怀疑文档比代码旧时 |

## 推荐阅读顺序

1. 实现阶段：`replica-unit-tests-jsdom`。
2. 登记差异前：`diff-reason-evidence-audit`。
3. 建设门禁 / 清理证据：`evidence-integrity-audit`。
4. 每轮交付：`doc-drift-audit`。

## 与相邻分类的关系

- 行为验证流程见 [`behavior`](../behavior/README.md)。
- 证据分层的第一手来源在 [`baseline/acquire-extension-baseline`](../baseline/acquire-extension-baseline/SKILL.md)。
