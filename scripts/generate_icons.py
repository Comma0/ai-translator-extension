"""
生成 AI 翻译助手插件图标
需要 Pillow 库: pip install Pillow
"""
from PIL import Image, ImageDraw, ImageFont
import os

def create_icon(size, output_path):
    """创建一个带渐变背景和翻译文字的图标"""
    # 创建透明背景图片
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # 圆角矩形背景
    margin = max(1, size // 16)
    radius = size // 5

    # 绘制圆角矩形背景
    bg_color = (79, 110, 247, 255)  # 蓝色 #4f6ef7
    draw.rounded_rectangle(
        [margin, margin, size - margin, size - margin],
        radius=radius,
        fill=bg_color
    )

    # 绘制装饰圆弧（地球感）
    if size >= 32:
        arc_color = (255, 255, 255, 60)
        cx, cy = size // 2, size // 2
        r = size // 3
        # 横向弧线
        draw.ellipse([cx - r, cy - r // 3, cx + r, cy + r // 3], outline=arc_color, width=max(1, size // 64))
        # 纵向弧线
        draw.ellipse([cx - r // 3, cy - r, cx + r // 3, cy + r], outline=arc_color, width=max(1, size // 64))
        # 外圆
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=arc_color, width=max(1, size // 64))

    # 绘制文字 "译" 或 "A"
    text = "译"
    try:
        # 尝试使用系统中文字体
        font_paths = [
            "C:/Windows/Fonts/msyh.ttc",      # 微软雅黑
            "C:/Windows/Fonts/simhei.ttf",     # 黑体
            "C:/Windows/Fonts/simsun.ttc",     # 宋体
            "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        ]
        font = None
        for fp in font_paths:
            if os.path.exists(fp):
                font = ImageFont.truetype(fp, int(size * 0.45))
                break
        if font is None:
            font = ImageFont.load_default()
            text = "A"
    except Exception:
        font = ImageFont.load_default()
        text = "A"

    # 居中绘制文字
    bbox = draw.textbbox((0, 0), text, font=font)
    text_w = bbox[2] - bbox[0]
    text_h = bbox[3] - bbox[1]
    x = (size - text_w) // 2 - bbox[0]
    y = (size - text_h) // 2 - bbox[1]

    # 文字阴影
    shadow_offset = max(1, size // 64)
    draw.text((x + shadow_offset, y + shadow_offset), text, fill=(0, 0, 0, 80), font=font)
    # 文字
    draw.text((x, y), text, fill=(255, 255, 255, 255), font=font)

    img.save(output_path, 'PNG')
    print(f"已生成: {output_path} ({size}x{size})")


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    icons_dir = os.path.join(script_dir, '..', 'icons')
    os.makedirs(icons_dir, exist_ok=True)

    for size in [16, 48, 128]:
        output = os.path.join(icons_dir, f'icon{size}.png')
        create_icon(size, output)

    print("所有图标生成完成！")


if __name__ == '__main__':
    main()
