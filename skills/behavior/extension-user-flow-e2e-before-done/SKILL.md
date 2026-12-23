---
name: extension-user-flow-e2e-before-done
description: 在宣称复刻/修复完成前，必须自己用真实浏览器按真实用户路径端到端实测任意 Chrome/Edge 扩展（设置页真实点击开关/下拉 → 刷新持久化 → 页面真实鼠标拖选/悬停/快捷键 → 真实 action popup 点击动作），并对照原版记录差异；禁止只跑单测或用直接 storage/config 消息绕过 UI 的 e2e 冒充用户路径。
---

# 先自己实测：用户行为端到端测试

## 何时必须使用

只要改了用户可触达的功能（设置页控件、popup 动作、页面注入、快捷键/手势、交互流程），
**在回复“已完成 / 已修复”之前必须执行本流程**。未实测就宣称完成 = 违规。

## 强制步骤

1. **构建**：`npm run build`（用户加载的是 `dist/`，不是源码）。
2. **跑全量门禁**：日常单测 + 日常检查（lint / format / typecheck / manifest / i18n / 文档事实等）。
3. **跑用户行为 E2E**（真浏览器、真扩展、真实 UI 操作）：

   ```bash
   # 按项目约定；示例：
   E2E=1 NO_SANDBOX=1 node --test --test-concurrency=1 tests/e2e/user-flow.test.ts
   ```

   用例必须按**真实用户路径**覆盖本项目改动，而不是只测内部函数。通用模式：

   - 设置页真实鼠标点击开关/下拉 → 验证存储落盘 → 刷新设置页仍保持；
   - 两个设置先后开启**不互相覆盖**（保存前快照不能整包回写旧对象）；
   - 页面动作：worker 调 `chrome.action.openPopup()` 打开**真实 action popup** →
     真实鼠标点击主按钮 → 页面出现预期结果；
   - 选择类交互：真实鼠标拖选文字 → 点击浮层按钮 → 结果出现；
   - 悬停/快捷键类交互：真实鼠标移到目标 + 真实键盘按键 → 出现结果；
     再按一次验证还原/切换；
   - 每条路径都要断言**最后一跳**（并非只断言状态文案）。
4. **对照原版记录差异**：不能只说“已对齐/已跑通”。必须按
   「已对齐 / 有意差异 / 仍存非有意差异」列出并写入项目的差异台账，
   附原版文件 + 偏移/函数证据。
5. **同步文档/教训/技能**：CHANGELOG、规格/设计/交接的版本与测试数字；
   如发现新教训，更新项目记忆与相关技能。

## 已踩过的坑（必须防回归）

- **开关 DOM 存在 ≠ 会保存**：控件出现只绑了显示同步，没绑保存处理 ⇒ 点了不落盘。
  新增/修改开关必须确认 `change` 触发保存，并用真实点击测试。
- **陈旧快照整包回写互相覆盖**：两个保存函数各自展开旧的完整配置对象发送，
  连续修改两个分组会把前一个字段覆盖回旧值。修复口径：
  保存前乐观写回本地快照，成功后用 `config:set` 返回的 `value` 刷新，失败回滚。
- **直接发 `config:set` / 写 storage 不算用户路径**：会绕过设置页绑定 bug；
  内部集成测试全绿但用户点了没反应的情况真实发生过。
  用户行为测试必须单独存在（独立文件 / 独立用例组）。
- **真实 action popup 的点击方式**：`chrome.action.openPopup()` 后通过
  `Target.getTargets` 找到 `popup.html`，CDP `Target.attachToTarget({flatten:true})` +
  `Input.dispatchMouseEvent` 真实鼠标点击；不要在普通 tab 打开 popup.html
  再假设 `chrome.tabs.query({active:true})` 是目标页面。
- **真实拖选**：用 `Range.getClientRects()` 取文字坐标 → `page.mouse.move/down/move/up`；
  不要用 JS `window.getSelection().addRange` + 手工 `mouseup` 代替真实拖选。
  真实用户路径测试里至少保留一次真实拖选。
- **真实悬停/按键触发**：真实鼠标移到目标 → `page.keyboard.down/up` → 等结果出现；
  再按一次验证还原。
- **扩展 reload 后旧页面不更新**：真浏览器诊断时扩展重新加载后必须刷新页面；
  e2e 每次用全新 browser profile，避免历史配置干扰。
- **浏览器可执行路径**：默认 Edge 最稳（品牌版 Chrome 高版本可能拒绝 `--load-extension`）；
  可用 `BROWSER=chrome`、`EDGE_PATH` / `CHROME_PATH` 覆盖。
  某浏览器 direct spawn 失败就换 Edge / Chrome for Testing。
- **原版基线**：经统一解析器读取当前基线副本（版本不符抛错），
  走读用统一的 walk 工具 / 按特征片段定位。旧版本临时副本可能已不存在，别再引用；
  对照行为时先查对应函数与 offset，不要凭印象声明对齐。

## 完成前自查清单

- [ ] `npm run build` 成功，`dist/` 已更新
- [ ] 日常单测全绿
- [ ] 日常门禁全绿（动了对齐基线 / 对齐测试再跑对齐门禁）
- [ ] 用户路径 e2e 通过（真实设置页点击 / action popup / 拖选 / 悬停+快捷键）
- [ ] 原有相关功能 e2e 通过
- [ ] 用户可见开关刷新后保持、互不覆盖
- [ ] 差异台账写明实测结果与原版差异（已对齐 / 有意差异 / 仍存非有意差异）
- [ ] CHANGELOG / 规格 / 设计 / 交接 / 索引 的版本与测试数字同步
- [ ] 新教训已写入项目记忆与技能
