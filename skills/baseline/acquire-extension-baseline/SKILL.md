---
name: acquire-extension-baseline
description: 复刻任意 Chrome/Edge 扩展的第一步：获取指定版本的原版扩展（CRX/ZIP、已安装 profile 目录、用户提供）、解包并校验版本，建立不可变基线副本与统一版本解析器，做证据分层（运行时数据/对齐快照/取证副本）与素材归属边界；含快速盘点 Manifest 与 bundle 的探测命令。
---

# 获取并锁定扩展基线（acquire baseline）

**何时用**：开始复刻一个新扩展；升级对齐基线到新版本；或需要重新导出
默认配置/文案/CSS/图标等「真相数据」时。

**产物**：
1. 一份**不可变**的原版解包副本（仓库外或 `.gitignore` 目录，带版本标识）；
2. 一个**唯一解析器**（所有工具/脚本都经它取原版路径，版本不符直接抛错）；
3. 一份基线清单（入口、文件数、体积、语言数、默认配置来源、远端接口）；
4. 明确的数据分层与归属边界，决定哪些进仓库、哪些按需生成、哪些不搬。

---

## 1. 获取原版安装副本

优先级：**用户提供 ≥ 商店包 ≥ 已安装 profile 拷贝**。不论哪种，都必须验证：

```sh
# 解包目录下必须有 manifest.json，且版本与目标一致
node -e "
const m=require('./original/manifest.json');
console.log({name:m.name, version:m.version, manifest_version:m.manifest_version});
"
# 建议同时记录：来源、获取时间、文件数、总大小、关键文件 sha256
find original -type f | wc -l
du -sh original
shasum -a 256 original/manifest.json
```

### 途径 A：商店 CRX / 用户给的 ZIP

- **Chrome 网上应用店**扩展 ID 是 URL 里的 32 位串。可用商店更新接口拉取指定版本范围的最新 CRX：
  ```sh
  # 示例：先确认拿到的 manifest.version 就是你要的版本；不自动追新
  curl -L -o /tmp/ext.crx \
    'https://clients2.google.com/service/update2/crx?response=redirect&prodversion=131.0&acceptformat=crx2,crx3&x=id%3D<EXT_ID>%26uc'
  ```
- **Edge 加载项**或无法直接下载的扩展：最稳妥是在一个**全新临时 profile** 的
  Edge/Chrome 里安装它，再从 profile 的扩展目录拷贝（见途径 B）；
  或让用户导出 CRX/ZIP。
- 解包 CRX：CRX 是「头 + ZIP」，去掉 `Cr24` 头后按 ZIP 解；可用现成 crx 解包工具，
  也可在二进制里找到首个 `PK\x03\x04` 后用标准 zip 解压。解压后先确认
  `manifest.json` 在顶层（有时多套一层目录，要展平并记录原始结构）。

### 途径 B：已安装的 Chromium 系浏览器 profile

```sh
# macOS 常见位置（Chrome / Edge；Linux/Windows 类似，按平台调整）
ls "$HOME/Library/Application Support/Google/Chrome/Default/Extensions/<EXT_ID>/"
ls "$HOME/Library/Application Support/Microsoft Edge/Default/Extensions/<EXT_ID>/"
# 版本目录可能是 "<version>_0" 形式
```
挑**目标版本**目录完整拷出且只读保留。建议包一层目录名带版本，如
`original-v<version>-unpacked/` 或 `recovery-v<version>-unpack/original-<short>/`。

> 不要只拷贝 `manifest.json` 或零散文件；CSS、`_locales`、`default_config`
> 与懒加载资源都可能被引用。**完整目录**才是可取证基线。

### 可选：反混淆模块树

若目标 bundle 是单行混淆代码，可用解包/反混淆工具（如 `wakaru` 等）按需生成模块树，
放在取证目录旁且不入库。**不生成也能工作**：直接用原文件 + 字符偏移定位函数体；
模块树只是提高阅读效率，不是门禁依赖。

---

## 2. 建立统一解析器（版本护栏）

所有脚本/探测不要各自硬编码原版路径。建一个 `original-plugin` 解析模块（或等效环境变量约定）：

- 默认路径指向本机取证副本；可用环境变量覆盖（如 `ORIGINAL_EXT_PATH`）；
- **显式指定但不存在 / 版本不符 ⇒ 直接抛错**，不静默回退到别的版本；
- 版本核对读取 `manifest.json` 的 `version`（必要时加 `manifest_version`、name 校验）；
- 暴露：原版根目录、manifest、某 bundle 文件路径、locale 文件路径等；
- 工具输出里记录它实际解析到的版本/路径，避免「一半工具读 A 版本、一半读 B 版本」。

**升级基线时**：不要机械把旧版本号替换成新版本号——混淆函数名/偏移会漂移，
必须重新定位函数（`--grep` / 特征片段 / 读取完整调用链）。

---

## 3. 证据分层（决定什么入库）

| 层 | 例子 | 是否入库 | 谁读 | 缺失时 |
| :--- | :--- | :--- | :--- | :--- |
| **运行时数据** | 扩展运行必需的内置规则表、默认数据、内置图标 | ✅ 入库，随扩展分发 | 构建脚本复制到产物、日常测试/门禁 | **硬失败**（否则静默产出残缺扩展） |
| **对齐快照** | 原版基线 JSON、原版 locale 文本、默认配置归一化、字体/语言表 | ❌ 不入库，按需生成到忽略的缓存目录（如 `.cache/align/`） | 仅对齐检查/对齐测试 | 对齐路径报错并提示如何生成（如 `npm run sync:align`）；日常构建/门禁不读 |
| **取证副本** | 解包后的原版完整扩展 | ❌ 不入库，放仓库外或被 `.gitignore` 忽略 | 对齐路径 + 取证/同步工具 | 对齐路径报错并打印恢复路径 |

规则：
- 日常 `build` / `test` / 日常门禁**不得读**对齐快照或取证副本；
- 对齐用例放独立目录（如 `tests/align/`），由单独脚本（如 `sync + test:align`）运行，
  不混入日常单测；缺快照/副本时**直接失败**，不静默 skip（对比 golden 缺失除外，见 `evidence-integrity-audit`）；
- 数据同步脚本支持「只同步运行时数据」「只生成对齐快照」「只校验运行时不漂移」等模式，
  默认输出两者或按需，且**默认路径不要求快照已存在**；
- 校验法：临时移走取证副本与缓存快照后 `build + check` 仍全绿；恢复后对齐门禁通过。

---

## 4. 快速盘点原版（基线清单）

```sh
# ① manifest 全貌：入口/权限/命令/资源
node -e "console.log(JSON.stringify(require('./original/manifest.json'),null,2))"

# ② 入口文件与体积排序（找主 bundle、内嵌 CSS/数据）
find original -maxdepth 2 -type f \( -name '*.js' -o -name '*.css' -o -name '*.json' -o -name '*.html' \) \
  -exec du -h {} + | sort -h | tail -30

# ③ 语言包与 key 量
find original/_locales -name 'messages.json' | wc -l
node -e "const m=require('./original/_locales/en/messages.json');console.log(Object.keys(m).length)"

# ④ 关键 API 面（按需扩大关键字）
rg -a -o 'chrome\.(runtime|storage|tabs|scripting|action|commands|contextMenus|declarativeNetRequest)\.[A-Za-z0-9_.]+' original | sort | uniq -c | sort -nr | head -40

# ⑤ 默认配置候选 & 远端地址
find original -iname '*config*' -o -iname '*default*' -o -iname '*rules*' | head -30
rg -a -o 'https?://[^"\\ )]+' original --glob '*.js' | head -40
```

把结果写成基线清单（建议落盘到对齐缓存或项目过程文档）：
- 扩展名 / 版本 / 来源 / 获取时间 / sha256；
- 入口：SW/背景页、content scripts、popup、options、side panel、devtools；
- 页面来源：legacy options 还是 modern 选项页、是否双 bundle 串行；
- 默认配置与 locale 路径、远端目录 URL 与缓存 key；
- 第三方库指纹（React/Vue/自研组件）；
- 图标/字体/图片资产（尤其内联 data URI 表）。

### 内嵌 CSS 字符串提取（供计算样式对比）

很多扩展把 CSS 放在 `<bundle>.js` 的模板字符串里（与 `styles/*.css` 内容等价）。
按 `"name.css": \`...\`` 匹配并用代码取反引号范围，导出到 `/tmp` 或工具缓存使用。

---

## 5. 素材归属与禁区（决定哪些「不搬」）

在复刻前先定边界（细节与取证法见 `diff-reason-evidence-audit`）：

- **原插件运营方自身资产**：品牌名、自身 logo、扩展图标、会员/订阅文案、
  自身官网专属素材 ⇒ **不搬运**，需自绘/自写替代；
- **第三方服务方的公开商标图形**（如某个被集成服务的官方 logo）：
  归属第三方而非原扩展 ⇒ 可用时注明来源与归属；
- **原版代码实现**：不搬运混淆源码/构建产物，读到的是行为与结构，复刻代码全新编写；
- **运输方式不决定归属**：CDN、内联 base64、本地文件只是分发方式，不是合规判据；
  「原版里出现过」也不自动等于禁区。

---

## 6. 常见坑

| 坑 | 症状 | 处置 |
| :--- | :--- | :--- |
| 路径硬编码在不同脚本 | 一半工具读旧版、一半读新版，结论不可比 | 单一解析器 + 版本断言 |
| 只拷贝了 `manifest.json`/单个 JS | 缺 CSS/语言包导致取证缺失 | 完整目录、只读保存 |
| 拿商店「最新」当目标基线 | 版本漂移；函数名/偏移对不上 | 先定版本再取证；升级时重定位 |
| 解包目录多一层 | 脚本找不到 `manifest.json` | 展平记录；解析器容错但不猜版本 |
| 把取证副本或对齐快照提交入库 | 仓库膨胀、发布边界混淆 | `.gitignore`；运行时数据与快照分层 |
| 缺证据时 `catch { return null }` | 门禁假绿、功能残缺不报错 | 缺失抛错 + 恢复提示 |
| 混淆函数名按旧版本记忆 | 取到完全不相干的实现 | 换版本必须按特征/完整调用链重新定位 |
| 把原扩展的 logo/图标直接搬进 dist | 合规问题 | 自绘替换，单测锁资源路径 |

---

## 7. 收尾检查

- [ ] `original/manifest.json` 版本 = 目标基线版本
- [ ] 基线副本在仓库外或被忽略、不可变
- [ ] 统一解析器存在且版本不符会抛错
- [ ] 运行时数据 / 对齐快照 / 取证副本分层明确
- [ ] 基线清单已产出（入口、默认值、locale、CSS、远端接口、资产）
- [ ] 已决定哪些资产不搬及替代方案
