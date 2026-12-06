from math import ceil
from pathlib import Path

from PIL import Image, ImageDraw


OUT = Path(__file__).parent
SIZES = (180, 192, 512)
SCALE = 4


def bezier(p0, p1, p2, p3, steps=80):
    points = []
    for i in range(steps + 1):
        t = i / steps
        u = 1 - t
        points.append((
            u**3 * p0[0] + 3 * u**2 * t * p1[0] + 3 * u * t**2 * p2[0] + t**3 * p3[0],
            u**3 * p0[1] + 3 * u**2 * t * p1[1] + 3 * u * t**2 * p2[1] + t**3 * p3[1],
        ))
    return points


def render(size, maskable=False):
    px = size * SCALE
    factor = size / 128 * (0.70 if maskable else 1)
    center = 64 * px / 128

    def point(x, y):
        return (center + (x - 64) * factor * SCALE, center + (y - 64) * factor * SCALE)

    bg = Image.new("RGB", (px, px), "#102A43")
    mask = Image.new("L", (px, px), 0)
    draw = ImageDraw.Draw(mask)
    route = [(32, 32), (53, 95)] + bezier((53, 95), (55, 101), (61, 101), (64, 95))[1:] + [(95, 30)]
    draw.line([point(*p) for p in route], fill=255, width=ceil(12 * factor * SCALE), joint="curve")
    r = 6 * factor * SCALE
    for x, y in (route[0], route[-1]):
        cx, cy = point(x, y)
        draw.ellipse((cx-r, cy-r, cx+r, cy+r), fill=255)

    gradient = Image.new("RGB", (px, px))
    grad = gradient.load()
    stops = [(0.0, (40, 86, 200)), (0.62, (37, 143, 145)), (1.0, (183, 239, 73))]
    for y in range(px):
        for x in range(px):
            t = (x + y) / (2 * (px - 1))
            a, b = next((stops[i], stops[i + 1]) for i in range(len(stops)-1) if stops[i][0] <= t <= stops[i+1][0])
            q = (t-a[0])/(b[0]-a[0])
            grad[x, y] = tuple(round(a[1][i] + (b[1][i]-a[1][i])*q) for i in range(3))
    bg.paste(gradient, mask=mask)

    detail = Image.new("L", (px, px), 0)
    d = ImageDraw.Draw(detail)
    route2 = [(63, 82), (79, 43)]
    d.line([point(*p) for p in route2], fill=255, width=ceil(8 * factor * SCALE))
    r = 4 * factor * SCALE
    for x, y in route2:
        cx, cy = point(x, y)
        d.ellipse((cx-r, cy-r, cx+r, cy+r), fill=255)
    bg.paste(Image.new("RGB", (px, px), "#B7EF49"), mask=detail)
    return bg.resize((size, size), Image.Resampling.LANCZOS)


for size in SIZES:
    render(size).save(OUT / f"icon-{size}.png", optimize=True)
    if size != 180:
        render(size, maskable=True).save(OUT / f"icon-{size}-maskable.png", optimize=True)
