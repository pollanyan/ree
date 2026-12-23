---
name: glyph-icon-identification
description: 给定一个图标字形（尤其 PUA 码位）或用户参考图，如何确认它到底是哪个字形、避免渲染出 fallback 假形，并取到可嵌入的矢量路径（SVG）用于扩展图标 / UI 图形。
---

# 从「一个图标码位 / 一张参考图」确定字形并取矢量路径

适用于：用户给了 `󰁨` 这类 PUA 码位或贴了一张参考图，要还原成可嵌入的 SVG 路径
（扩展图标 / UI 图形）。

## 铁律：用户参考图是 ground truth

不要凭「这个码位我认识」直接画。先把参考图**逐像素解构**，再拿候选字形去比。

## 流程

### 1. 解构参考图（Python + PIL）

```python
from PIL import Image
im = Image.open(ref).convert('L')
px = im.load(); w, h = im.size
# 1a. 前景 bbox
xs = [x for y in range(h) for x in range(w) if px[x, y] > 110]
ys = [y for y in range(h) for x in range(w) if px[x, y] > 110]
crop = im.crop((min(xs), min(ys), max(xs)+1, max(ys)+1))
# 1b. 逐行亮区区间 —— 能直接读出「几根杆、几个尖、走向」
for y in range(crop.height):
    row = [x for x in range(crop.width) if crop.getpixel((x, y)) > 110]
    # 分段成区间打印
# 1c. 连通域 —— 分辨「几颗独立星」还是「一颗连体」
#     用 8 邻域 BFS，阈值 110/150 各跑一次看结构
```

产出：部件数、各部件 bbox、极值点、是否有杆及其粗细与走向。

### 2. 确认码位在哪个字体里（fontTools）

**扫描范围必须包含用户字体目录**：

```python
import glob, os
locs = ['/System/Library/Fonts', '/Library/Fonts',
        os.path.expanduser('~/Library/Fonts'), '/System/Library/Fonts/Supplemental']
for L in locs:
    for ext in ('ttf', 'otf', 'ttc'):
        files += glob.glob(os.path.join(L, '**', f'*.{ext}'), recursive=True)
for p in files:
    for fn in range(4):            # .ttc 有多个 font
        cm = TTFont(p, fontNumber=fn, lazy=True).getBestCmap()
        if cp in cm: print(p, fn, cm[cp])   # 名字往往直接说明是什么图标
```

- 只扫 `/System/Library/Fonts` 会漏掉 Nerd Font（用户常装在 `~/Library/Fonts`）。
- `LastResort.otf` 命中是**兜底假形**，不是真身。
- 官方图标字体（Material Symbols / Material Icons）也**可能没有**该码位。

### 3. 全库 IoU 扫（当不确定候选时）

拿候选字体的**全部**字形，逐个渲染成与参考图同尺寸的位图，算 IoU 排序：

```python
fnt = ImageFont.truetype(path, 64)
im = Image.new('L', (96, 96), 255)
ImageDraw.Draw(im).text((8, 0), chr(cp), font=fnt, fill=0)
g = im.crop(im.point(lambda v: 255 if v < 200 else 0).getbbox()).resize((rw, rh), Image.LANCZOS)
```

IoU 最高的不一定精确匹配，但能给出**同构候选**
（IoU 0.6~0.7 通常意味着结构对、比例不对）。

### 4. 抽真实矢量路径

```python
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
f = TTFont(path, fontNumber=0, lazy=True)
cm = f.getBestCmap(); gs = f.getGlyphSet()
pen = SVGPathPen(gs); gs[cm[cp]].draw(pen)
path_d = pen.getCommands()      # 直接就是 SVG 的 d 属性
```

抽完按子路径拆开，量每个子路径 bbox，再归一化到目标视框：

```python
k = TARGET_W / (x1 - x0)
dx = target_x0 - x0 * k
dy = target_y0 - y0 * k
# d 里的每个 x/y 都要乘 k 并加 dx/dy
```

### 5. 栅格化成 PNG（零外部依赖）

headless Edge / Chrome + canvas：

```js
const img = new Image()
img.src = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }))
const c = document.createElement('canvas'); c.width = c.height = size
c.getContext('2d').drawImage(img, 0, 0, size, size)
const dataUrl = c.toDataURL('image/png')
```

⚠️ **SVG 的 XML 注释里不能出现 `--`**（Markdown 表格分隔线）⇒ 解析静默失败、
`img.onerror` 触发但没有可见报错。表格分隔线改用 `| :- | :- |`。

### 6. 自检

用前景遮罩 ASCII 打印，确认结构与参考图一致：

```python
for y in range(0, size, 2):
    print(''.join('#' if px[x, y] > 200 else ' ' for x in range(0, size, 2)))
```

## 典型失败模式

| 现象 | 真因 | 处理 |
|---|---|---|
| 渲染出方框 / 豆腐块 | 该码位在所用字体里不存在 ⇒ fallback `.notdef` | 先验 cmap 再采信形状 |
| 扫官方字体找不到 | 真身在 Nerd Font / 用户字体 | 扩扫描范围到 `~/Library/Fonts` |
| 形状对但比例怪 | 候选只是同构 | 以参考图量出的 bbox 反推缩放 |
