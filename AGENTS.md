# 仓库维护约定

本仓库是 Chrome / Edge 扩展复刻技能集，供 `npx skills` 或其他 agent 技能目录直接消费。

## 目录规则

- 技能统一放在 `skills/<分类>/<技能名>/SKILL.md`。
- 分类固定为 `guide` / `baseline` / `ui` / `behavior` / `quality` / `workflow`，每个分类目录必须有 `README.md`。
- 技能目录名即技能名，不要改名；新增分类需同步根 `README.md`、`skills/README.md` 与校验脚本中的分类列表（若有）。
- 一个技能目录只放该技能自身所需文件，不放项目产物或取证副本。

## Frontmatter 规则

- `SKILL.md` 必须以 `---` 块开头，包含非空的 `name` 与 `description`。
- `name` 必须与所在目录名完全一致，全仓库唯一。
- `description` 用中文写明用途与触发场景，一句话概括。

## README 同步规则

新增、删除或改名技能时，三处必须同步：

1. 根 `README.md` 的技能地图；
2. `skills/README.md` 的总索引；
3. 对应分类的 `skills/<分类>/README.md`。

## 泛化规则

- 不写死具体扩展名、版本号、函数名、测试数量、差异编号或项目路径；需要举例时用通用占位符（如 `original-unpacked/`、`data/<rules>.json`、`docs/<spec-dir>/`）。
- 方法论可以具体，项目坐标必须泛化。

## 校验

```bash
npm run check   # frontmatter、目录名、重名、README 链接覆盖、相对链接可达
npm run list    # 按分类列出全部技能
```

提交前必须 `npm run check` 全绿。
