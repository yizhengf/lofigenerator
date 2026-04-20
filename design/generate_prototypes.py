from __future__ import annotations

from pathlib import Path
from typing import Iterable

from PIL import Image, ImageDraw, ImageFilter, ImageFont


ROOT = Path("/Users/andy/Documents/SaaS Builder/projects/lofi-video-studio/design/prototypes")
WIDTH = 1600
HEIGHT = 1040

FONT_PATHS = [
    "/System/Library/Fonts/Hiragino Sans GB.ttc",
    "/System/Library/Fonts/STHeiti Light.ttc",
    "/System/Library/Fonts/STHeiti Medium.ttc",
    "/Library/Fonts/Arial Unicode.ttf",
]


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for path in FONT_PATHS:
        try:
            return ImageFont.truetype(path, size=size, index=0)
        except OSError:
            continue
    return ImageFont.load_default()


def rounded(draw: ImageDraw.ImageDraw, box: tuple[int, int, int, int], radius: int, fill, outline=None, width: int = 1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def text(draw: ImageDraw.ImageDraw, xy: tuple[int, int], value: str, font, fill, anchor=None):
    draw.text(xy, value, font=font, fill=fill, anchor=anchor)


def shadow(base: Image.Image, box: tuple[int, int, int, int], radius: int, blur: int = 24, color=(34, 51, 84, 35)):
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    ld.rounded_rectangle(box, radius=radius, fill=color)
    layer = layer.filter(ImageFilter.GaussianBlur(blur))
    base.alpha_composite(layer)


def chip(draw: ImageDraw.ImageDraw, x: int, y: int, label: str, active: bool = False):
    font = load_font(22)
    bbox = draw.textbbox((0, 0), label, font=font)
    width = bbox[2] - bbox[0] + 44
    fill = (226, 238, 255, 255) if active else (255, 255, 255, 235)
    outline = (161, 197, 255, 255) if active else (223, 228, 237, 255)
    rounded(draw, (x, y, x + width, y + 56), 28, fill, outline, 2)
    text(draw, (x + width // 2, y + 28), label, font, (22, 34, 55, 255), anchor="mm")
    return width


def topbar(base: Image.Image, active: str):
    draw = ImageDraw.Draw(base)
    shadow(base, (36, 22, WIDTH - 36, 120), 34, blur=20, color=(36, 58, 92, 22))
    rounded(draw, (36, 22, WIDTH - 36, 120), 34, (255, 255, 255, 226), (220, 229, 239, 255), 2)
    rounded(draw, (52, 40, 116, 104), 24, (31, 59, 148, 255))
    text(draw, (84, 72), "LS", load_font(34), (255, 255, 255, 255), anchor="mm")
    text(draw, (132, 55), "LOFI VIDEO STUDIO", load_font(17), (104, 122, 151, 255))
    text(draw, (132, 82), "音频拼接与长片输出工作台", load_font(24), (19, 33, 54, 255))

    labels = [("新建任务", "create"), ("任务列表", "jobs"), ("YouTube", "youtube")]
    x = WIDTH - 36 - 140
    widths = []
    for label, key in reversed(labels):
        temp = Image.new("RGBA", (1, 1))
        td = ImageDraw.Draw(temp)
        bbox = td.textbbox((0, 0), label, font=load_font(22))
        w = bbox[2] - bbox[0] + 48
        widths.append((label, key, w))
    x = WIDTH - 52
    for label, key, w in widths:
        x -= w
        chip(draw, x, 40, label, active == key)
        x -= 14


def background() -> Image.Image:
    img = Image.new("RGBA", (WIDTH, HEIGHT), (244, 247, 252, 255))
    grad = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    gd.ellipse((-180, 120, 520, 820), fill=(120, 166, 255, 64))
    gd.ellipse((1040, 80, 1550, 610), fill=(135, 227, 210, 56))
    gd.ellipse((680, 620, 1320, 1180), fill=(181, 196, 255, 42))
    grad = grad.filter(ImageFilter.GaussianBlur(70))
    img.alpha_composite(grad)

    draw = ImageDraw.Draw(img)
    for x in range(0, WIDTH, 56):
        draw.line((x, 0, x, HEIGHT), fill=(255, 255, 255, 96), width=1)
    for y in range(0, HEIGHT, 56):
        draw.line((0, y, WIDTH, y), fill=(255, 255, 255, 96), width=1)
    return img


def section_title(draw: ImageDraw.ImageDraw, x: int, y: int, eyebrow: str, title_value: str, subtitle: str = ""):
    text(draw, (x, y), eyebrow, load_font(24), (70, 105, 255, 255))
    text(draw, (x, y + 44), title_value, load_font(74), (19, 33, 54, 255))
    if subtitle:
        text(draw, (x, y + 126), subtitle, load_font(26), (101, 117, 143, 255))


def card(base: Image.Image, box: tuple[int, int, int, int], radius: int = 32):
    shadow(base, box, radius, blur=26, color=(20, 35, 72, 28))
    draw = ImageDraw.Draw(base)
    rounded(draw, box, radius, (255, 255, 255, 238), (223, 230, 240, 255), 2)


def draw_progress(draw: ImageDraw.ImageDraw, x: int, y: int, width: int, progress: float, label: str):
    rounded(draw, (x, y, x + width, y + 22), 12, (231, 236, 244, 255))
    rounded(draw, (x, y, x + int(width * progress), y + 22), 12, (74, 123, 255, 255))
    text(draw, (x, y - 36), label, load_font(22), (101, 117, 143, 255))


def create_page() -> Image.Image:
    img = background()
    topbar(img, "create")
    draw = ImageDraw.Draw(img)
    section_title(draw, 42, 154, "新建任务", "Lofi 视频生成器", "")

    card(img, (42, 284, 1116, 946))
    card(img, (1142, 284, 1558, 946))
    text(draw, (84, 324), "创建任务", load_font(24), (70, 105, 255, 255))
    text(draw, (84, 364), "素材与输出设置", load_font(44), (19, 33, 54, 255))

    rounded(draw, (84, 408, 700, 658), 34, (248, 251, 255, 255), (227, 233, 243, 255), 2)
    text(draw, (116, 438), "主视觉预览", load_font(22), (106, 121, 145, 255))
    rounded(draw, (114, 474, 670, 622), 28, (38, 54, 89, 255))
    draw.ellipse((386, 504, 542, 660), fill=(95, 137, 255, 92))
    text(draw, (184, 558), "上传图片或短片", load_font(36), (255, 255, 255, 255))
    text(draw, (184, 602), "预览画面与输出比例", load_font(24), (205, 216, 236, 255))

    rounded(draw, (724, 408, 1074, 534), 28, (246, 249, 255, 255), (227, 233, 243, 255), 2)
    rounded(draw, (724, 552, 1074, 678), 28, (246, 249, 255, 255), (227, 233, 243, 255), 2)
    rounded(draw, (724, 696, 1074, 822), 28, (246, 249, 255, 255), (227, 233, 243, 255), 2)
    text(draw, (758, 442), "音频素材", load_font(22), (106, 121, 145, 255))
    text(draw, (758, 478), "3 段已上传", load_font(34), (19, 33, 54, 255))
    text(draw, (758, 592), "循环次数", load_font(22), (106, 121, 145, 255))
    text(draw, (758, 628), "4 次", load_font(34), (19, 33, 54, 255))
    text(draw, (758, 736), "输出比例", load_font(22), (106, 121, 145, 255))
    text(draw, (758, 772), "16:9", load_font(34), (19, 33, 54, 255))

    text(draw, (84, 708), "音频上传", load_font(22), (106, 121, 145, 255))
    rounded(draw, (84, 742, 670, 822), 26, (249, 251, 255, 255), (221, 229, 239, 255), 2)
    text(draw, (114, 776), "拖拽或点击上传音频文件", load_font(28), (40, 58, 90, 255))
    text(draw, (84, 848), "来源模式", load_font(22), (106, 121, 145, 255))
    chip(draw, 84, 882, "图片生成短片", True)
    chip(draw, 282, 882, "上传本地短片", False)

    text(draw, (1184, 324), "输出摘要", load_font(24), (70, 105, 255, 255))
    text(draw, (1184, 364), "预计时长与状态", load_font(40), (19, 33, 54, 255))
    rounded(draw, (1182, 414, 1518, 522), 28, (245, 249, 255, 255), (227, 233, 243, 255), 2)
    rounded(draw, (1182, 542, 1518, 650), 28, (245, 249, 255, 255), (227, 233, 243, 255), 2)
    rounded(draw, (1182, 670, 1518, 778), 28, (245, 249, 255, 255), (227, 233, 243, 255), 2)
    text(draw, (1214, 446), "预计总时长", load_font(22), (106, 121, 145, 255))
    text(draw, (1214, 484), "2 小时 20 分", load_font(32), (19, 33, 54, 255))
    text(draw, (1214, 574), "短片来源", load_font(22), (106, 121, 145, 255))
    text(draw, (1214, 612), "本地短片", load_font(32), (19, 33, 54, 255))
    text(draw, (1214, 702), "YouTube", load_font(22), (106, 121, 145, 255))
    text(draw, (1214, 740), "生成后可发布", load_font(32), (19, 33, 54, 255))
    rounded(draw, (1182, 820, 1518, 908), 32, (59, 114, 255, 255))
    text(draw, (1350, 864), "开始生成", load_font(34), (255, 255, 255, 255), anchor="mm")
    return img


def jobs_page() -> Image.Image:
    img = background()
    topbar(img, "jobs")
    draw = ImageDraw.Draw(img)
    section_title(draw, 42, 154, "任务列表", "集中管理视频任务", "")

    stat_boxes = [
        (42, 282, 410, 414, "全部任务", "12", (245, 249, 255, 255)),
        (434, 282, 802, 414, "进行中", "2", (232, 241, 255, 255)),
        (826, 282, 1194, 414, "已完成", "8", (236, 249, 243, 255)),
        (1218, 282, 1558, 414, "发布中", "2", (255, 245, 232, 255)),
    ]
    for x1, y1, x2, y2, label, value, fill in stat_boxes:
        card(img, (x1, y1, x2, y2), 28)
        rounded(draw, (x1, y1, x2, y2), 28, fill, (227, 233, 243, 255), 2)
        text(draw, (x1 + 30, y1 + 28), label, load_font(22), (106, 121, 145, 255))
        text(draw, (x1 + 30, y1 + 66), value, load_font(52), (19, 33, 54, 255))

    card(img, (42, 446, 1558, 958))
    text(draw, (84, 484), "任务总览", load_font(24), (70, 105, 255, 255))
    text(draw, (84, 524), "追踪当前输出进度", load_font(48), (19, 33, 54, 255))
    rounded(draw, (84, 590, 660, 670), 26, (249, 251, 255, 255), (221, 229, 239, 255), 2)
    text(draw, (116, 624), "搜索任务名称、阶段或模型", load_font(24), (146, 157, 174, 255))
    chip(draw, 702, 598, "全部", True)
    chip(draw, 808, 598, "进行中", False)
    chip(draw, 940, 598, "已完成", False)
    chip(draw, 1072, 598, "失败", False)

    rows = [
        ("深海图书馆 Lofi", "本地短片 · 16:9 · 2 小时 20 分", "长视频合成中", 0.78, "今天 14:23"),
        ("深夜窗边 Lofi", "本地短片 · 16:9 · 18 分", "已发布", 1.0, "今天 13:06"),
        ("图片模式测试", "图片生成 · 1:1 · 8 分", "已完成", 1.0, "今天 11:42"),
    ]
    y = 702
    for idx, (title_value, meta, stage, progress, updated) in enumerate(rows):
        rounded(draw, (84, y, 1518, y + 116), 28, (255, 255, 255, 245), (227, 233, 243, 255), 2)
        rounded(draw, (104, y + 18, 196, y + 98), 24, [(53, 92, 174), (48, 158, 212), (71, 187, 170)][idx], None, 1)
        text(draw, (224, y + 22), title_value, load_font(30), (19, 33, 54, 255))
        text(draw, (224, y + 58), meta, load_font(20), (101, 117, 143, 255))
        draw_progress(draw, 224, y + 84, 560, progress, stage)
        text(draw, (1128, y + 28), "最后更新", load_font(20), (101, 117, 143, 255))
        text(draw, (1128, y + 58), updated, load_font(26), (19, 33, 54, 255))
        chip(draw, 1292, y + 30, "查看详情", False)
        chip(draw, 1412, y + 30, "日志", False)
        y += 134
    return img


def youtube_page() -> Image.Image:
    img = background()
    topbar(img, "youtube")
    draw = ImageDraw.Draw(img)
    section_title(draw, 42, 154, "YouTube", "频道列表", "")

    card(img, (42, 284, 1558, 930))
    text(draw, (84, 324), "已绑定频道", load_font(24), (70, 105, 255, 255))
    rounded(draw, (1324, 304, 1518, 372), 34, (59, 114, 255, 255))
    text(draw, (1421, 338), "添加账号", load_font(28), (255, 255, 255, 255), anchor="mm")

    accounts = [
        ("Liminal Rooms", "easylofi-3496110107937157669@pages.plusgoogle.com", "已连接"),
        ("Pop World CityWalk", "已连接", "已连接"),
        ("EasyLofi", "已连接", "已连接"),
    ]
    y = 404
    fills = [(235, 247, 239, 255), (255, 247, 232, 255), (236, 243, 255, 255)]
    for idx, (title_value, sub, state) in enumerate(accounts):
        rounded(draw, (84, y, 1518, y + 134), 30, (255, 255, 255, 245), (227, 233, 243, 255), 2)
        rounded(draw, (114, y + 26, 194, y + 106), 24, fills[idx], None, 1)
        text(draw, (154, y + 66), ["连", "频", "号"][idx], load_font(30), (64, 116, 255, 255), anchor="mm")
        text(draw, (226, y + 34), title_value, load_font(34), (19, 33, 54, 255))
        text(draw, (226, y + 74), sub, load_font(22), (101, 117, 143, 255))
        chip(draw, 1202, y + 38, "重新连接", False)
        chip(draw, 1346, y + 38, "移除", False)
        text(draw, (226, y + 106), state, load_font(20), (62, 145, 103, 255))
        y += 154
    return img


def workspace_page() -> Image.Image:
    img = background()
    topbar(img, "create")
    draw = ImageDraw.Draw(img)
    section_title(draw, 42, 154, "工作台", "集中创作与发布", "")

    card(img, (42, 284, 382, 964))
    card(img, (406, 284, 1116, 964))
    card(img, (1140, 284, 1558, 964))

    text(draw, (78, 322), "输入区", load_font(24), (70, 105, 255, 255))
    text(draw, (78, 362), "一步完成素材配置", load_font(40), (19, 33, 54, 255))

    labels = [
        ("任务名称", "深海图书馆 Lofi"),
        ("音频素材", "3 段音频 · 4 次循环"),
        ("视频来源", "本地短片"),
        ("画面比例", "16:9"),
        ("发布频道", "Liminal Rooms"),
    ]
    y = 430
    for label, value in labels:
        text(draw, (78, y), label, load_font(20), (106, 121, 145, 255))
        rounded(draw, (78, y + 30, 346, y + 98), 22, (250, 251, 255, 255), (225, 232, 242, 255), 2)
        text(draw, (100, y + 54), value, load_font(24), (19, 33, 54, 255))
        y += 112

    rounded(draw, (78, 878, 346, 934), 28, (59, 114, 255, 255))
    text(draw, (212, 906), "开始生成", load_font(30), (255, 255, 255, 255), anchor="mm")

    text(draw, (442, 322), "主预览区", load_font(24), (70, 105, 255, 255))
    text(draw, (442, 362), "预览、进度、发布集中展示", load_font(40), (19, 33, 54, 255))
    rounded(draw, (442, 420, 1080, 770), 34, (27, 45, 78, 255))
    draw.ellipse((722, 480, 934, 692), fill=(90, 140, 255, 90))
    text(draw, (520, 694), "1280 × 720 画面预览", load_font(28), (231, 238, 250, 255))
    text(draw, (520, 732), "视频生成后直接在这里预览与发布", load_font(22), (192, 206, 230, 255))

    rounded(draw, (442, 806, 748, 936), 28, (246, 249, 255, 255), (227, 233, 243, 255), 2)
    rounded(draw, (774, 806, 1080, 936), 28, (246, 249, 255, 255), (227, 233, 243, 255), 2)
    text(draw, (470, 838), "输出时长", load_font(20), (106, 121, 145, 255))
    text(draw, (470, 874), "8 小时 05 分", load_font(34), (19, 33, 54, 255))
    text(draw, (802, 838), "YouTube", load_font(20), (106, 121, 145, 255))
    text(draw, (802, 874), "发布到 Liminal Rooms", load_font(34), (19, 33, 54, 255))

    text(draw, (1176, 322), "任务中心", load_font(24), (70, 105, 255, 255))
    text(draw, (1176, 362), "当前任务与日志", load_font(40), (19, 33, 54, 255))
    rows = [
        ("深海图书馆 Lofi", "长视频合成中", 0.82),
        ("深夜窗边 Lofi", "YouTube 处理中", 0.94),
        ("城市夜景 LoFi", "已发布", 1.0),
    ]
    y = 432
    for title_value, state, progress in rows:
        rounded(draw, (1176, y, 1524, y + 138), 28, (255, 255, 255, 248), (227, 233, 243, 255), 2)
        text(draw, (1206, y + 26), title_value, load_font(24), (19, 33, 54, 255))
        text(draw, (1206, y + 62), state, load_font(20), (101, 117, 143, 255))
        draw_progress(draw, 1206, y + 104, 246, progress, "进度")
        y += 158

    rounded(draw, (1176, 890, 1524, 934), 20, (245, 248, 255, 255), (227, 233, 243, 255), 2)
    text(draw, (1204, 912), "查看完整任务列表", load_font(22), (59, 114, 255, 255))
    return img


def command_center_page() -> Image.Image:
    img = background()
    topbar(img, "jobs")
    draw = ImageDraw.Draw(img)
    section_title(draw, 42, 154, "任务中心", "生成、发布、日志同屏管理", "")

    card(img, (42, 284, 990, 964))
    card(img, (1014, 284, 1558, 964))

    text(draw, (78, 322), "任务队列", load_font(24), (70, 105, 255, 255))
    text(draw, (78, 362), "按状态查看与处理", load_font(40), (19, 33, 54, 255))

    chip(draw, 78, 406, "全部", True)
    chip(draw, 182, 406, "进行中", False)
    chip(draw, 326, 406, "发布中", False)
    chip(draw, 470, 406, "失败", False)

    rows = [
        ("深海图书馆 Lofi", "本地短片 · 8 小时 05 分", "YouTube 处理中", 0.94),
        ("深夜窗边 Lofi", "本地短片 · 18 分", "已发布", 1.0),
        ("城市夜景 LoFi", "图片生成 · 12 分", "等待发布", 0.88),
        ("书房白噪音", "本地短片 · 55 分", "发布失败", 1.0),
    ]
    y = 486
    for idx, (title_value, meta, state, progress) in enumerate(rows):
        rounded(draw, (78, y, 954, y + 116), 26, (255, 255, 255, 246), (227, 233, 243, 255), 2)
        rounded(draw, (98, y + 18, 190, y + 98), 22, [(52, 88, 161), (53, 120, 214), (67, 148, 199), (43, 62, 96)][idx], None, 1)
        text(draw, (216, y + 20), title_value, load_font(28), (19, 33, 54, 255))
        text(draw, (216, y + 56), meta, load_font(20), (101, 117, 143, 255))
        draw_progress(draw, 216, y + 82, 320, progress, state)
        chip(draw, 690, y + 30, "详情", False)
        chip(draw, 790, y + 30, "日志", False)
        chip(draw, 872, y + 30, "发布", idx == 2)
        y += 132

    text(draw, (1050, 322), "右侧面板", load_font(24), (70, 105, 255, 255))
    text(draw, (1050, 362), "任务详情 / 发布 / 日志", load_font(40), (19, 33, 54, 255))
    rounded(draw, (1050, 418, 1522, 696), 32, (26, 44, 78, 255))
    draw.ellipse((1218, 476, 1382, 640), fill=(92, 148, 255, 92))
    text(draw, (1090, 614), "选中任务后在右侧直接操作", load_font(28), (233, 238, 247, 255))
    text(draw, (1090, 650), "预览视频、查看日志、重试发布", load_font(22), (198, 207, 226, 255))

    rounded(draw, (1050, 726, 1522, 824), 28, (247, 249, 255, 255), (227, 233, 243, 255), 2)
    text(draw, (1082, 756), "发布状态", load_font(20), (106, 121, 145, 255))
    text(draw, (1082, 790), "YouTube 处理中 · 自动轮询", load_font(30), (19, 33, 54, 255))

    rounded(draw, (1050, 846, 1522, 934), 28, (59, 114, 255, 255))
    text(draw, (1286, 890), "打开任务详情", load_font(30), (255, 255, 255, 255), anchor="mm")
    return img


def save_images(images: Iterable[tuple[str, Image.Image]]):
    ROOT.mkdir(parents=True, exist_ok=True)
    for name, image in images:
        path = ROOT / name
        image.convert("RGB").save(path, quality=95)
        print(path)


if __name__ == "__main__":
    save_images(
        [
            ("prototype-create-task.png", create_page()),
            ("prototype-jobs-board.png", jobs_page()),
            ("prototype-youtube-channels.png", youtube_page()),
            ("prototype-workspace-v2.png", workspace_page()),
            ("prototype-command-center-v2.png", command_center_page()),
        ]
    )
