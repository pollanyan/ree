---
name: commit-replica-round
description: 在任意复刻/逆向项目里提交一轮工作（含多轮改动合并、unit 级拆分、提交后树完整性核验、被门禁刷新的生成文件还原）；使用 eval 的 commit 命名空间或等效的精细提交工具。
---

# 提交一轮工作

**何时用**：用户说「提交」/「commit」时；或一轮工作做完要落库时。

## 仓库约定（示例，按项目实际调整）

- **一个逻辑修复一条提交**（`git log` 惯例：`fix(ui): 「某页」对账（差异编号）`）。
- **但版本号是硬约束**：`package.json` / `public/manifest.json` / `package-lock.json`
  的 `"version"` 若在**一个 hunk** 里跨了多版（如 `0.0.427 → 0.0.430`），
  就**拆不开** ⇒ 多轮修复合成一条提交。
- **中间提交必须门禁能过**：某功能依赖另一个提交才补齐的 i18n 键时，
  拆开后 i18n 检查直接失败 ⇒ 此时合并是**正确**的，不是偷懒。
- 提交信息格式：`feat(scope): 概要（vX.Y.Z · 条目编号）`，body 每行一个 `- ` 要点。

## 流程（用 eval 的 `commit` 命名空间，**不要** `git add` / `git commit -a`）

```js
const d = await commit.draft()
await d.show()                     // 看整体：Selected / Review / Unrecorded
await d.show("src/foo.ts")        // 看某文件的 hunk 与 unit id
```

### 1. 处理 Unrecorded

`d.show()` 底部的 **Unrecorded** 是被其它程序/手写改动过的文件
（新建文件、被 formatter 重写的文件）⇒ **默认不预选**，必须显式取：

```js
await d.take("src/ui/options/ai-assistant-prompt.ts")   // 整个文件
```

⚠️ 若该文件里**混着别人/更早轮次**的改动，`take(path)` 会**拒绝**并提示
「would add lines that are not yours」⇒ 按提示用 unit id 精确取：

```js
await d.take("src/foo.ts", { units: ["1a", "2a"] })
```

### 2. unit id 怎么读

`d.show(path)` 里每个 hunk 下形如：

```text
@@ -3,1 +3,1 @@  hunk 1
  1a · pre-existing
    -  "version": "0.0.427",
  1b ✓ Main
    +  "version": "0.0.430",
```

- **同 hunk 内两个 actor ⇒ 后缀 `a` / `b`**（`a` = 第一个 actor，`b` = 第二个）。
  想只取「后写入的那一半」要写 `1b`，**不是** `1`。
- `·` = 未选中 / 别人的；`✓` = 已选中；`?` = Review（需人工判断）。

### 3. 提交

```js
await d.commit("feat(scope): ……（vX.Y.Z · 条目1~条目3）", [
  "- 条目1：……",
  "- 条目2：……",
])
```

## 关键坑

1. **`d.commit()` 可能提交出**不完整**的树** —— 实测：第一次提交后
   某关键新文件只有 **2 行**（应为 586），因为它当时被标成 Unrecorded
   且只取到了 Main 写的 29 行。
   ⇒ **提交后必须核验树完整性**：
   ```sh
   git show HEAD:src/ui/options/ai-assistant-prompt.ts | wc -l
   git status --porcelain=v1        # 必须为空
   ```
   有遗漏就 `d.take(...)` 补齐后 **`d.commit(同 subject, { amend: true })`**。
2. `take(path, { grep: null })` **抛错**（`grep must be removed or a string`）
   ⇒ 省略该参数。
3. `take(path)` 不带 units 时，若会引入 pre-existing 行会被拒 ⇒ 按错误提示改用 units。
4. **`amend: true` 只在本次会话内造出来的提交上自由用**；
   否则只有用户明确要求才用。
5. **门禁会刷新生成报告的时间戳**（如自动生成的 `docs/.../REPORT.md`），
   提交前按项目规约**还原**，别混进无关 diff
   （用 `edit` 改回原时间戳，**不要** `git checkout --` / `git restore`）。
6. 提交后**再跑一次门禁**确认提交态是绿的：
   日常 `check` + `npm run build`（版本四处一致）。
   改到对齐测试 / 对齐快照脚本 / 取证脚本 / 数据同步脚本 ⇒ 再跑对齐门禁。
   日常 `check` 故意不含需要取证副本或对齐快照的检查。

## 收尾清单

- [ ] `git status --porcelain=v1` 为空
- [ ] `git show HEAD:<关键新文件> | wc -l` 与工作区一致（树完整）
- [ ] 日常门禁全绿（提交态）；动了对齐路径再跑对齐门禁
- [ ] 版本多处一致（`package.json` / `public/manifest.json` /
      `dist/manifest.json` / `package-lock.json`）
- [ ] 生成报告的时间戳已还原
- [ ] 未提交取证副本/对齐快照/采集结果（被 `.gitignore` 忽略）；
      运行时数据文件（如 `data/<rules>.json`）是唯一入库的运行时数据，不要误删
