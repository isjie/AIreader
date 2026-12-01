#!/usr/bin/env python3
"""AIreader 应用图标生成器（Win11 / Fluent 2 视觉语言）。

设计原则（与 src/assets/styles/ui.css 的设计令牌保持一致）：
  * squircle 容器：圆角率约 22%，对应 Windows 11 应用磁贴的圆角几何。
  * 强调色：#0067C0，即 ui.css 里的 --accent-rgb: 0, 103, 192。
  * 图形：一本打开的书（阅读）+ 一枚四角星光（AI），扁平几何、无拟物阴影。
  * 小尺寸可辨识：16px 下只保留「蓝底 + 白书 + 星光」三个大块。

生成物：
  public/assets/icon.png            主图标 / Linux 窗口 / 托盘（256）
  public/favicon.png                网页 favicon（256）
  assets/icons/256x256.png          electron-builder Linux
  assets/icons/512x512.png          electron-builder Linux（修正原 592 异常尺寸）
  assets/icons/icon.ico             Windows 安装包 / 文件关联（多尺寸）
  assets/icons/icon.icns            macOS
  assets/appx/*                     MSIX / Store 磁贴
  docs/screenshots/logo-preview.png 设计预览（200%）

用法：python scripts/generate_logo.py
依赖：Pillow
"""

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
S = 1024  # 超采样画布，再降采样到目标尺寸，保证边缘平滑

# Fluent 强调色梯度：亮蓝 → 基准蓝 → 深蓝（左上到右下）
GRADIENT = [(0.00, (59, 156, 255)), (0.55, (0, 103, 192)), (1.00, (0, 74, 140))]
WHITE = (255, 255, 255, 255)
PAGE_SHADE = (226, 240, 255, 255)
SPINE = (0, 62, 122, 255)


def sample_gradient(t: float):
    """沿三段色标线性插值。"""
    for i in range(len(GRADIENT) - 1):
        t0, c0 = GRADIENT[i]
        t1, c1 = GRADIENT[i + 1]
        if t <= t1:
            k = (t - t0) / (t1 - t0)
            return tuple(round(c0[j] + (c1[j] - c0[j]) * k) for j in range(3))
    return GRADIENT[-1][1]


def squircle_mask(size: int, radius_ratio: float = 0.22) -> Image.Image:
    """Windows 11 风格的圆角方形遮罩（比经典 rounded rect 更饱满）。"""
    mask = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle(
        [0, 0, size - 1, size - 1],
        radius=round(size * radius_ratio),
        fill=255,
    )
    return mask


def sparkle(draw: ImageDraw.ImageDraw, cx: int, cy: int, r: int, fill=WHITE,
            ink: float = 0.17):
    """四角星光：四尖 + 四凹，Fluent 的 AI 语义符号。"""
    inner = round(r * ink)
    points = [
        (cx, cy - r),
        (cx + inner, cy - inner),
        (cx + r, cy),
        (cx + inner, cy + inner),
        (cx, cy + r),
        (cx - inner, cy + inner),
        (cx - r, cy),
        (cx - inner, cy - inner),
    ]
    draw.polygon(points, fill=fill)


def make_master() -> Image.Image:
    """绘制 1024x1024 主图。"""
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))

    # 对角渐变背景，裁进 squircle
    grad = Image.new("RGBA", (S, S))
    px = grad.load()
    for y in range(S):
        for x in range(S):
            t = (x + y) / (2 * (S - 1))
            r, g, b = sample_gradient(t)
            px[x, y] = (r, g, b, 255)
    img.paste(grad, (0, 0), squircle_mask(S))

    d = ImageDraw.Draw(img)

    # 打开的书：左右两页 + 书脊。几何简化，保证缩到 16px 仍可辨识。
    top_y, bot_y, spine_x = 392, 742, 512
    left_outer, right_outer = 236, 788
    d.polygon(
        [(spine_x, top_y), (left_outer + 36, top_y - 14),
         (left_outer, bot_y - 12), (spine_x, bot_y)],
        fill=WHITE,
    )
    d.polygon(
        [(spine_x, top_y), (right_outer - 36, top_y - 14),
         (right_outer, bot_y - 12), (spine_x, bot_y)],
        fill=PAGE_SHADE,
    )
    # 书脊：一条细窄的深色带，让两页在深色底上分离
    d.polygon(
        [(spine_x - 8, top_y + 6), (spine_x + 8, top_y + 6),
         (spine_x + 8, bot_y - 8), (spine_x - 8, bot_y - 8)],
        fill=SPINE,
    )

    # AI 星光：主星悬浮在书页上方，小星偏右上呼应
    sparkle(d, 512, 268, 118)
    sparkle(d, 700, 196, 46)

    return img


def save_png(master: Image.Image, path: Path, size: int):
    path.parent.mkdir(parents=True, exist_ok=True)
    master.resize((size, size), Image.LANCZOS).save(path, optimize=True)


def main():
    master = make_master()

    # 主图标 / favicon / builder 资源
    for rel, size in [
        ("public/assets/icon.png", 256),
        ("public/favicon.png", 256),
        ("assets/icons/256x256.png", 256),
        ("assets/icons/512x512.png", 512),
    ]:
        save_png(master, ROOT / rel, size)

    # Windows 多尺寸 ICO
    ico_sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    ico = master.resize((256, 256), Image.LANCZOS)
    ico.save(ROOT / "assets/icons/icon.ico", sizes=ico_sizes)

    # macOS ICNS
    icns_sizes = [16, 32, 64, 128, 256, 512]
    master.resize((512, 512), Image.LANCZOS).save(
        ROOT / "assets/icons/icon.icns", sizes=icns_sizes
    )

    # MSIX 包图标（appx/icon.ico 与 icons/icon.ico 同源，保持品牌一致）
    ico.save(ROOT / "assets/appx/icon.ico", sizes=ico_sizes)

    # MSIX / Store 磁贴：正方形直接缩放，宽磁贴居中留白
    appx = ROOT / "assets/appx"
    appx.mkdir(parents=True, exist_ok=True)
    for name, size in [
        ("StoreLogo.png", 100),
        ("Square44x44Logo.png", 88),
        ("Square44x44Logo.targetsize-44_altform-unplated.png", 44),
        ("Square44x44Logo.targetsize-256_altform-unplated.png", 256),
        ("Square150x150Logo.png", 150),
    ]:
        save_png(master, appx / name, size)

    wide = Image.new("RGBA", (310, 150), (0, 0, 0, 0))
    tile = master.resize((150, 150), Image.LANCZOS)
    wide.paste(tile, ((310 - 150) // 2, 0), tile)
    wide.save(appx / "Wide310x150Logo.png", optimize=True)

    # 设计预览（放大 200%，便于审阅细节）
    save_png(master, ROOT / "docs/screenshots/logo-preview.png", 512)

    print("Logo generated:")
    for rel in [
        "public/assets/icon.png", "public/favicon.png", "assets/icons/256x256.png",
        "assets/icons/512x512.png", "assets/icons/icon.ico", "assets/icons/icon.icns",
        "assets/appx/StoreLogo.png", "docs/screenshots/logo-preview.png",
    ]:
        print("  ", rel)


if __name__ == "__main__":
    main()
