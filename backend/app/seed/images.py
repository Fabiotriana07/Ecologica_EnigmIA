"""Fotos de demostración dibujadas con Pillow (nada se descarga de internet).

Cada tipo de aparato tiene una silueta simple sobre un fondo suave, para que las tarjetas
se vean bien en desarrollo.
"""

import random
from collections.abc import Callable
from io import BytesIO

from PIL import Image, ImageDraw, ImageFilter

W, H = 1600, 1200

BACKGROUNDS = [
    ((246, 243, 236), (226, 233, 226)),
    ((244, 241, 235), (222, 230, 238)),
    ((247, 241, 232), (238, 224, 205)),
    ((240, 244, 241), (214, 228, 220)),
    ((245, 242, 239), (230, 226, 220)),
]

WHITE = (248, 248, 246)
STEEL = (196, 200, 204)
DARK = (38, 40, 44)
MID = (112, 116, 120)
ACCENT = (31, 92, 70)

Draw = ImageDraw.ImageDraw
Box = tuple[int, int, int, int]


def _background(rng: random.Random) -> Image.Image:
    top, bottom = rng.choice(BACKGROUNDS)
    img = Image.new("RGB", (W, H), top)
    draw = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        color = tuple(int(top[i] * (1 - t) + bottom[i] * t) for i in range(3))
        draw.line([(0, y), (W, y)], fill=color)
    return img


def _shadow(img: Image.Image, box: Box) -> None:
    x0, _, x1, y1 = box
    layer = Image.new("L", (W, H), 0)
    ImageDraw.Draw(layer).ellipse([x0 - 40, y1 - 30, x1 + 40, y1 + 50], fill=90)
    layer = layer.filter(ImageFilter.GaussianBlur(28))
    img.paste((60, 60, 60), mask=layer)


def _rr(
    d: Draw,
    box: Box,
    r: int,
    fill: tuple[int, int, int],
    outline: tuple[int, int, int] | None = None,
    width: int = 0,
) -> None:
    d.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=width)


def _tv(d: Draw, cx: int, cy: int, s: float) -> Box:
    w, h = int(900 * s), int(520 * s)
    box = (cx - w // 2, cy - h // 2 - 60, cx + w // 2, cy + h // 2 - 60)
    _rr(d, box, 18, DARK)
    inner = (box[0] + 18, box[1] + 18, box[2] - 18, box[3] - 18)
    _rr(d, inner, 8, (54, 72, 92))
    d.polygon(
        [(inner[0], inner[1]), (inner[0] + w // 3, inner[1]), (inner[0], inner[3])],
        fill=(66, 88, 110),
    )
    d.rectangle([cx - 20, box[3], cx + 20, box[3] + 90], fill=MID)
    _rr(d, (cx - 200, box[3] + 85, cx + 200, box[3] + 110), 10, MID)
    return (box[0], box[1], box[2], box[3] + 110)


def _washer(d: Draw, cx: int, cy: int, s: float) -> Box:
    w, h = int(560 * s), int(680 * s)
    box = (cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2)
    _rr(d, box, 26, WHITE, outline=STEEL, width=6)
    d.line([(box[0], box[1] + 120), (box[2], box[1] + 120)], fill=STEEL, width=6)
    for i in range(3):
        d.ellipse([box[0] + 40 + i * 70, box[1] + 45, box[0] + 80 + i * 70, box[1] + 85], fill=MID)
    r = int(w * 0.34)
    door_c = (cx, box[1] + 120 + (h - 120) // 2)
    d.ellipse([door_c[0] - r, door_c[1] - r, door_c[0] + r, door_c[1] + r], fill=STEEL)
    r2 = int(r * 0.78)
    d.ellipse([door_c[0] - r2, door_c[1] - r2, door_c[0] + r2, door_c[1] + r2], fill=(72, 96, 118))
    return box


def _fridge(d: Draw, cx: int, cy: int, s: float) -> Box:
    w, h = int(500 * s), int(900 * s)
    box = (cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2)
    _rr(d, box, 24, (226, 229, 232), outline=STEEL, width=6)
    split = box[1] + int(h * 0.36)
    d.line([(box[0], split), (box[2], split)], fill=STEEL, width=8)
    for y0, y1 in ((box[1] + 60, split - 60), (split + 60, split + 260)):
        _rr(d, (box[2] - 70, y0, box[2] - 50, y1), 8, MID)
    return box


def _microwave(d: Draw, cx: int, cy: int, s: float) -> Box:
    w, h = int(820 * s), int(480 * s)
    box = (cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2)
    _rr(d, box, 22, WHITE, outline=STEEL, width=6)
    _rr(d, (box[0] + 40, box[1] + 40, box[2] - 220, box[3] - 40), 14, DARK)
    for row in range(4):
        for col in range(3):
            x = box[2] - 180 + col * 50
            y = box[1] + 70 + row * 60
            _rr(d, (x, y, x + 34, y + 34), 6, STEEL)
    return box


def _stove(d: Draw, cx: int, cy: int, s: float) -> Box:
    w, h = int(640 * s), int(720 * s)
    box = (cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2)
    _rr(d, box, 18, WHITE, outline=STEEL, width=6)
    _rr(d, (box[0], box[1], box[2], box[1] + 70), 12, DARK)
    for i in range(4):
        x = box[0] + 70 + i * (w - 140) // 3
        d.ellipse([x - 26, box[1] + 90, x + 26, box[1] + 142], fill=MID)
    _rr(d, (box[0] + 50, box[1] + 190, box[2] - 50, box[3] - 60), 16, (60, 64, 70))
    _rr(d, (box[0] + 90, box[1] + 230, box[2] - 90, box[3] - 120), 10, (90, 70, 52))
    return box


def _air(d: Draw, cx: int, cy: int, s: float) -> Box:
    w, h = int(980 * s), int(300 * s)
    box = (cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2)
    _rr(d, box, 60, WHITE, outline=STEEL, width=6)
    for i in range(4):
        y = box[3] - 110 + i * 22
        d.line([(box[0] + 80, y), (box[2] - 80, y)], fill=STEEL, width=8)
    d.ellipse([box[2] - 130, box[1] + 50, box[2] - 100, box[1] + 80], fill=ACCENT)
    return box


def _fan(d: Draw, cx: int, cy: int, s: float) -> Box:
    r = int(300 * s)
    head = (cx, cy - 120)
    d.ellipse([head[0] - r, head[1] - r, head[0] + r, head[1] + r], outline=MID, width=14)
    for dx, dy in ((0, -1), (0.87, 0.5), (-0.87, 0.5)):
        x, y = head[0] + dx * r * 0.5, head[1] + dy * r * 0.5
        d.ellipse([x - 90, y - 90, x + 90, y + 90], fill=(120, 160, 190))
    d.ellipse([head[0] - 40, head[1] - 40, head[0] + 40, head[1] + 40], fill=DARK)
    d.rectangle([cx - 14, head[1] + r, cx + 14, cy + 330], fill=MID)
    _rr(d, (cx - 160, cy + 320, cx + 160, cy + 350), 12, MID)
    return (head[0] - r, head[1] - r, head[0] + r, cy + 350)


def _speaker(d: Draw, cx: int, cy: int, s: float) -> Box:
    w, h = int(380 * s), int(700 * s)
    box = (cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2)
    _rr(d, box, 24, DARK)
    for y, r in ((box[1] + 170, 90), (box[3] - 210, 140)):
        d.ellipse([cx - r, y - r, cx + r, y + r], fill=(70, 72, 78))
        d.ellipse([cx - r // 3, y - r // 3, cx + r // 3, y + r // 3], fill=(30, 30, 34))
    return box


def _laptop(d: Draw, cx: int, cy: int, s: float) -> Box:
    w, h = int(760 * s), int(480 * s)
    screen = (cx - w // 2, cy - h // 2 - 60, cx + w // 2, cy + h // 2 - 60)
    _rr(d, screen, 18, (60, 62, 68))
    _rr(d, (screen[0] + 24, screen[1] + 24, screen[2] - 24, screen[3] - 24), 6, (70, 110, 140))
    base = [
        (screen[0] - 80, screen[3] + 40),
        (screen[2] + 80, screen[3] + 40),
        (screen[2], screen[3]),
        (screen[0], screen[3]),
    ]
    d.polygon(base, fill=STEEL)
    return (screen[0] - 80, screen[1], screen[2] + 80, screen[3] + 40)


def _printer(d: Draw, cx: int, cy: int, s: float) -> Box:
    w, h = int(760 * s), int(420 * s)
    box = (cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2)
    d.rectangle(
        [cx - 220, box[1] - 120, cx + 220, box[1] + 20],
        fill=(250, 250, 250),
        outline=STEEL,
        width=4,
    )
    _rr(d, box, 28, (70, 72, 78))
    _rr(d, (box[0] + 80, box[3] - 120, box[2] - 80, box[3] - 70), 8, (40, 40, 44))
    return (box[0], box[1] - 120, box[2], box[3])


def _phone(d: Draw, cx: int, cy: int, s: float) -> Box:
    w, h = int(380 * s), int(760 * s)
    box = (cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2)
    _rr(d, box, 56, DARK)
    _rr(d, (box[0] + 18, box[1] + 18, box[2] - 18, box[3] - 18), 42, (84, 120, 150))
    _rr(d, (cx - 60, box[1] + 36, cx + 60, box[1] + 60), 12, DARK)
    return box


def _console(d: Draw, cx: int, cy: int, s: float) -> Box:
    w, h = int(700 * s), int(220 * s)
    box = (cx - w // 2, cy - h // 2 - 120, cx + w // 2, cy + h // 2 - 120)
    _rr(d, box, 30, (232, 232, 230), outline=STEEL, width=6)
    pad = (cx - 230, cy + 60, cx + 230, cy + 260)
    _rr(d, pad, 90, DARK)
    d.ellipse([pad[0] + 60, pad[1] + 60, pad[0] + 130, pad[1] + 130], fill=MID)
    d.ellipse([pad[2] - 130, pad[1] + 60, pad[2] - 60, pad[1] + 130], fill=ACCENT)
    return (box[0], box[1], box[2], pad[3])


def _vacuum(d: Draw, cx: int, cy: int, s: float) -> Box:
    r = int(260 * s)
    body = (cx - r, cy - r + 60, cx + r, cy + r + 60)
    d.ellipse(body, fill=(70, 72, 78))
    d.ellipse([cx - r + 40, cy - r + 100, cx + r - 40, cy + r + 20], fill=(90, 130, 110))
    d.ellipse([cx - 50, cy - 10, cx + 50, cy + 90], fill=DARK)
    return body


def _parts(d: Draw, cx: int, cy: int, s: float) -> Box:
    w, h = int(820 * s), int(520 * s)
    box = (cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2)
    _rr(d, box, 16, (34, 102, 72))
    for i in range(6):
        x = box[0] + 80 + i * 110
        d.rectangle([x, box[1] + 90, x + 60, box[1] + 170], fill=DARK)
        d.line([(x + 30, box[1] + 170), (x + 30, box[3] - 80)], fill=(200, 170, 90), width=6)
    d.ellipse([box[2] - 200, box[3] - 200, box[2] - 80, box[3] - 80], fill=(180, 150, 70))
    return box


DRAWERS: dict[str, Callable[[Draw, int, int, float], Box]] = {
    "tv": _tv,
    "monitor": _tv,
    "projector": _microwave,
    "washing-machine": _washer,
    "wind": _washer,
    "refrigerator": _fridge,
    "snowflake": _fridge,
    "microwave": _microwave,
    "flame": _stove,
    "chef-hat": _stove,
    "coffee": _speaker,
    "air-vent": _air,
    "fan": _fan,
    "heater": _speaker,
    "speaker": _speaker,
    "laptop": _laptop,
    "printer": _printer,
    "smartphone": _phone,
    "tablet": _phone,
    "gamepad-2": _console,
    "brush-cleaning": _vacuum,
    "wrench": _parts,
}


def render_photo(icon: str, seed: int, variant: int) -> bytes:
    rng = random.Random(seed * 31 + variant)
    img = _background(rng)
    draw = ImageDraw.Draw(img)
    scale = 1.0 if variant == 0 else rng.uniform(1.15, 1.35)
    cx = W // 2 + (0 if variant == 0 else rng.randint(-160, 160))
    cy = H // 2 + (20 if variant == 0 else rng.randint(-20, 80))
    drawer = DRAWERS.get(icon, _microwave)
    # Primero calculamos la caja en una capa de prueba para poner la sombra debajo.
    probe = ImageDraw.Draw(Image.new("RGB", (W, H)))
    box = drawer(probe, cx, cy, scale)
    _shadow(img, box)
    drawer(draw, cx, cy, scale)
    out = BytesIO()
    img.save(out, format="JPEG", quality=88)
    return out.getvalue()


# --- Banners de demostración (1920 × 640) -----------------------------------------------------

BANNER_W, BANNER_H = 1920, 640

BANNER_THEMES: dict[
    str, tuple[tuple[int, int, int], tuple[int, int, int], list[tuple[str, int, int, float]]]
] = {
    # tema → (color izquierdo, color derecho, [(aparato, x, y, escala)])
    "offers": (
        (122, 36, 24),
        (196, 82, 38),
        [("washing-machine", 1230, 330, 0.6), ("tv", 1640, 300, 0.5)],
    ),
    "fridges": ((16, 58, 44), (38, 110, 82), [("refrigerator", 1480, 330, 0.52)]),
    "payments": (
        (20, 40, 84),
        (44, 92, 150),
        [("laptop", 1330, 330, 0.62), ("smartphone", 1730, 350, 0.42)],
    ),
}


def render_banner(theme: str) -> bytes:
    """Fondo en degradado con aparatos a la derecha; la izquierda queda libre para el texto."""
    left, right, items = BANNER_THEMES[theme]
    img = Image.new("RGB", (BANNER_W, BANNER_H), left)
    draw = ImageDraw.Draw(img)
    for x in range(BANNER_W):
        t = x / BANNER_W
        color = tuple(int(left[i] * (1 - t) + right[i] * t) for i in range(3))
        draw.line([(x, 0), (x, BANNER_H)], fill=color)
    # Halo suave detrás de los aparatos
    glow = Image.new("L", (BANNER_W, BANNER_H), 0)
    ImageDraw.Draw(glow).ellipse([1050, -260, 2050, 900], fill=55)
    img.paste((255, 255, 255), mask=glow.filter(ImageFilter.GaussianBlur(140)))

    draw = ImageDraw.Draw(img)
    for icon, cx, cy, scale in items:
        drawer = DRAWERS.get(icon, _microwave)
        probe = ImageDraw.Draw(Image.new("RGB", (BANNER_W, BANNER_H)))
        x0, _, x1, y1 = drawer(probe, cx, cy, scale)
        shadow = Image.new("L", (BANNER_W, BANNER_H), 0)
        ImageDraw.Draw(shadow).ellipse([x0 - 30, y1 - 20, x1 + 30, y1 + 30], fill=110)
        img.paste((0, 0, 0), mask=shadow.filter(ImageFilter.GaussianBlur(18)))
        drawer(draw, cx, cy, scale)
    out = BytesIO()
    img.save(out, format="JPEG", quality=88)
    return out.getvalue()
