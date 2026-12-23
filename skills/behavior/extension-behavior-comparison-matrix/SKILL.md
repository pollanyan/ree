---
name: extension-behavior-comparison-matrix
description: 在任意 Chrome/Edge 扩展复刻项目重采「原版 vs 复刻」行为对比矩阵并判定达标：浏览器选择与镜像下载、统一版本解析器、正确的采集命令与环境变量开关、采集结果落盘核对、达标口径与报告只读最后一节。
---

# 行为对比矩阵重采（原版 vs 复刻）

**何时用**：项目有「原版扩展 vs 复刻扩展」在同一批测试页/场景上的对比采集器，
需要重新采样并判定达标，或验证某轮改动没有行为回归。

## 前置

- **`npm run build` 已跑**，`dist/` 与源码同源（两侧产物与采集数据必须同源）。
- **浏览器用能加载未打包扩展的版本**：
  - 品牌版 Chrome 高版本（如 ≥137）禁止 `--load-extension`，只能用
    **Chrome for Testing 固定版本**或 Edge；
  - Chrome for Testing 若官方源慢，可用国内镜像（如 `cdn.npmmirror.com/binaries/chrome-for-testing/...`
    的 mac-arm64 / linux64 zip）；版本列表见
    `https://googlechromelabs.github.io/chrome-for-testing/known-good-versions-with-downloads.json`；
  - 下载后解包，记录实际可执行文件路径，并用环境变量（如 `CHROME_PATH`）传给采集器。
- **原版副本经统一解析器**（如 `tools/lib/original-plugin.mjs`，版本不符直接抛错），
  确认仓库内/本机取证路径指向**当前基线版本**；
  历史版本副本已删除或归档时，文档里的旧路径只是历史记录，不要引用。

## 命令（按项目采集器的真实接口改写）

```sh
export CHROME_PATH="<Chrome for Testing 可执行文件路径>"
export FORCE=1 NO_SANDBOX=1 COLLECT_RESTART_AFTER_CONFIG=1
for p in P1 P2 P3 P4; do
  node tests/comparison/run.ts --browser=chrome --page=$p --snapshot --no-report
done
node tests/comparison/run.ts --browser=chrome --snapshot --report
```

- 如果采集器默认路径已指向当前基线，**不要**设 `ORIGINAL_PLUGIN_PATH` 覆盖；
  设错反而会报错。
- 采集器若有「按页 + 按场景」参数，先读它的参数解析代码确认必填组合。

## 必踩的坑

1. **`--snapshot` 必须同时给 `--page`**（若采集器这样设计）；
   只给 `--snapshot` 会抛错（如「`--snapshot` 需要同时指定 `--page=...`」）。
   只能按页循环，不能一次跑全部组合。
2. **`COLLECT_RESTART_AFTER_CONFIG=1` 一类开关不能省**（若采集器需要）：
   原版侧靠「重启实例」应用配置；缺了会报「未找到扩展的 service worker」，
   该组静默失败（exit 0、结果文件不更新）。
3. **判定看落盘数据，不看 grep 出来的日志**：采集器输出里成功/失败行分散，
   grep 容易漏掉整页；用 `capturedAt` 逐文件核对两侧是否都是本次采的。
4. **⚠️ 确认「原版侧」是哪个版本**：采集结果 JSON 里可能**不记录原版版本**，
   只有 `capturedAt` ⇒ 历史上发生过「整轮矩阵实际是在跟旧版本对拍」的事故。
   每次重采前先确认采集器的原版路径：

   ```sh
   node -e "import('./tests/comparison/collect.ts').then(m=>console.log(m.ORIGINAL_PATH))"
   # 必须输出当前基线副本路径
   ```

## 判定

- 达标只看核心行为指标（如 **漏译 / 多译 / 落点**），
  阈值按项目规格（如每项 2%）；不要为过线改阈值 / 归一化 / 比较器。
- **措辞 / 回声是非判定项**，只记录（专有名词/URL 的回声不算缺陷）。
- 段落数括号 `原 N / 我 M` 不等不必然失败
  （仅单语/仅译文模式段落数天然少）。
- 同源校验：两侧 `capturedAt` 同日、间隔与采集器耗时一致；
  测试页快照文件（如 `snapshots/P*.html`）未变。
- ⚠️ 报告通常是**追加多节**的（`## <日期> · <浏览器>`）。
  **只看最后一节** —— 更早的节是历史轮次，别把跨节数字相加。

## 核对是否真重采

```sh
node -e "
const fs=require('fs');const dir='tests/comparison/results/snapshot/chrome/';
for(const p of ['P1','P2','P3','P4'])for(const c of ['C1','C2','C3','C4'])for(const s of ['original','ours']){
  const d=JSON.parse(fs.readFileSync(dir+p+'-'+c+'.'+s+'.json','utf8'));
  console.log(p+'-'+c, s, d.capturedAt);
}"
```

应看到**全部文件**都是本次日期。出现旧日期 = 该组失败被跳过，需单独重跑
（如 `--page=Px --combo=Cy`）。

## 耗时

单侧采集通常几十秒/组；全部组合 × 两侧可能 30+ 分钟。
跑之前先确认 `dist/` 是最新的，避免跑完发现基线不对要重来。
