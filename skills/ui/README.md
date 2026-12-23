# ui · 界面复刻与验证

**定位**：让设置页、popup、样式、图标等可见界面在原版的基础上做到「形态 + 数值 + 交互」一致，并用真机验证。

## 技能

| 技能 | 用途 | 典型触发 |
| :--- | :--- | :--- |
| [`extension-ui-parity`](../ui/extension-ui-parity/SKILL.md) | 照原版对齐设置页 / popup 的结构、文案、控件形态；真机 dump + 源码偏移取证。 | 复刻某张设置页 / 某个面板 / 重写 UI 结构 |
| [`compare-extension-ui-with-original`](../ui/compare-extension-ui-with-original/SKILL.md) | 逐项对比 UI：三层骨架、行级数值、CSS 特异性、行为对齐、契约测试。 | 不确定 UI 差在哪、需要系统化 diff |
| [`verify-extension-ui-against-original`](../ui/verify-extension-ui-against-original/SKILL.md) | 静态 diff 抓不到的七类缺陷：DOM 重建、运行时属性、全局 CSS 污染、i18n 覆盖、帧残留等。 | 静态比对全绿但仍觉得不对、改完 UI 需要收尾验证 |
| [`extension-page-parity-audit`](../ui/extension-page-parity-audit/SKILL.md) | 逐页核对形态与行为：表单校验、测速归属、唯一性、抽屉、重置保留清单、jsdom 几何。 | 设置页逐页验收、表单 / 抽屉 / 校验行为存疑 |
| [`verify-extension-popup`](../ui/verify-extension-popup/SKILL.md) | 真机打开并驱动 MV3 action popup：CDP 原生 WebSocket、真实鼠标事件、数值取证。 | 需要验证 toolbar popup / 原生外壳，而不是网页 DOM |
| [`debug-hidden-extension-ui-bugs`](../ui/debug-hidden-extension-ui-bugs/SKILL.md) | 排查隐形 UI bug：API 打桩真成败、错层探针、自绘下拉不同步、资产加载失败。 | 控件看似正确但点了没反应 / 显示不对 |
| [`glyph-icon-identification`](../ui/glyph-icon-identification/SKILL.md) | 从 PUA 码位或参考图确定字形，扫描字体并抽取可嵌入的 SVG 路径。 | 原版界面用了图标字体 / 私有码位 / 需要重绘图标 |

## 推荐阅读顺序

1. `extension-ui-parity`（结构对齐）→ `compare-extension-ui-with-original`（系统 diff）。
2. `verify-extension-ui-against-original` + `extension-page-parity-audit`（收口与逐页验收）。
3. 涉及 action popup 时加 `verify-extension-popup`；遇到诡异控件行为加 `debug-hidden-extension-ui-bugs`。

## 与相邻分类的关系

- 上游：需要先有 [`baseline`](../baseline/README.md) 的原版副本与文案/样式真相。
- 下游：界面接线后的完整用户路径由 [`behavior`](../behavior/README.md) 覆盖。
