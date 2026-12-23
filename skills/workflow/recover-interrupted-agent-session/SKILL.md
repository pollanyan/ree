---
name: recover-interrupted-agent-session
description: 当上一轮 agent 会话（如 omp）因网络/模型续期失败中断时，用本流程从 ~/.omp（或对应 agent 的本地会话记录）里还原「上次干到哪里了」，并与 git 工作区交叉核对。
---

# 还原中断的上一轮会话

上一轮会话被网络 / 模型续期失败打断时，**对话没有落在仓库里**
（提交了的部分在 git，没提交的只在会话记录里）。
本流程从 agent 本地记录还原断点，比问用户「上次到哪了」可靠。

## 1. 找会话文件

会话按工作目录分片，目录名 = cwd 把 `/` 换成 `-`：

```sh
ls -lat ~/.omp/agent/sessions/-<path-with-dashes>/
```

每个 `.jsonl` = 一轮会话；旁边的同名目录是该会话的附件。
**排除当前会话**（最新的那个通常就是本轮）。

> 若你用的不是 omp：对应 agent 可能把会话存在别处
> （如其他 CLI 的 `~/.<agent>/sessions` 或项目内的 `.session`），
> 先找本地会话存储再套同一套解析方法。

## 2. 解析 JSONL

每行一个 JSON 记录，字段结构（**注意不是 `input`**）：

- `message.role`：`assistant` / `user` / `toolResult`
- `message.content`：块数组
  - `{"type":"text","text":"..."}` —— 助手的叙述
  - `{"type":"toolCall","name":"...","arguments":{...}}` ——
    **工具调用参数在 `arguments`，不是 `input`**
  - `{"type":"toolResult","toolName":"...","content":[{"type":"text","text":"..."}]}`
- `timestamp`：ISO 时间

用 Python 逐行 `json.loads` 后按 `timestamp` 排序，只看**末尾**若干条即可。

## 3. 三个必查的落点

### a) 最后一个助手叙述 ⇒ 它在做什么

`role == "assistant"` 且含 `text` 块的最后一条。大量会话里这条是
「I have complete evidence. Let me check the blast radius before editing.」
—— 说明**证据已备齐、正在准备动手**，代码多半还没改。

### b) 未回答的 `ask` 表单 ⇒ 需要用户裁决的点

```py
for c in o['message']['content']:
    if c.get('type') == 'toolCall' and c.get('name') == 'ask':
        print(c['arguments']['html'])
```

用户答复是 `role == "toolResult"` 且 `toolName == "ask"` 的那条，
`content[0]['text']` 形如 `User answers:\n{...}`。
**若答复是「没看懂 / 还是没看懂」** ⇒ 表单写得不够具体，
下一轮要**先补证据再问**，不要重复同一个表单。

### c) 会话内的 todo 列表

助手文本块里含 `Remaining items (...)` / `- [X]` / `- [ ]` 的那段，
直接给出待办清单与阶段划分。

## 4. 交叉核对仓库实况

会话记录只说明「意图」，仓库才说明「落地到哪」：

```sh
git log --oneline -5            # 已提交到哪
git status --short              # 未提交的改动 / throwaway 文件
grep '"version"' package.json public/manifest.json dist/manifest.json
node -e "const l=require('./package-lock.json');console.log(l.version,l.packages[''].version)"
```

## 5. 恢复工作

- **不要**重做已提交的轮次（`git log` 有记录）；
- **不要**把会话里的「计划」当「已做」（`git diff` 才是事实）；
- 会话遗留的未跟踪脚本（如 `probe-*.mjs`、`tools/_*.mjs`）往往是上一轮的临时探针
  —— 任务收尾时按规约删除，否则 `npm run lint` / `format:check` 会红。

## 附带：崩溃日志

```sh
ls -lat ~/.omp/logs/ | head
tail -60 ~/.omp/logs/omp.<date>.<pid>.log
```

能看到「续期请求失败 / fetch failed / connect timeout」——确认是**网络中断**
而非用户主动结束。
