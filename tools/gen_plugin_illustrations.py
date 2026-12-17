#!/usr/bin/env python3
"""Draw the example illustration (cover) of every plugin of the platform.

The pictures are schematic drawings, not screenshots: what the plugin does, on
a dark scene, in its own accent colour. They are written next to the plugin
(`js/modules/<placement>/<id>/assets/cover.webp`, declared by `plugin.json#images`)
and are what the admin's Plugins tab and Marketplace show.

    python tools/gen_plugin_illustrations.py            # every plugin
    python tools/gen_plugin_illustrations.py graphs     # one or several ids

Deterministic: the same script draws the same bytes (fixed random seeds).
Needs Pillow with WebP. Fonts: Calibri / Arial when present, else Pillow's default.
"""
from __future__ import annotations

import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
W, H = 960, 540          # logical size of a cover
S = 2                    # supersampling
BG_TOP, BG_BOT = (11, 16, 33), (22, 30, 60)
INK, MUTED = (236, 240, 252), (150, 162, 196)

_FONTS = {}


def font(size: int, bold: bool = False):
    key = (size, bold)
    if key not in _FONTS:
        for name in (("calibrib.ttf", "arialbd.ttf") if bold else ("calibri.ttf", "arial.ttf")):
            try:
                _FONTS[key] = ImageFont.truetype(name, size * S)
                break
            except OSError:
                continue
        else:
            _FONTS[key] = ImageFont.load_default()
    return _FONTS[key]


def hexrgb(h: str):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


class Scene:
    """A cover being drawn, in logical (960 x 540) coordinates."""

    def __init__(self, accent: str):
        self.accent = hexrgb(accent)
        self.im = Image.new("RGB", (W * S, H * S))
        px = ImageDraw.Draw(self.im)
        for y in range(H * S):
            t = y / (H * S)
            px.line([(0, y), (W * S, y)], fill=tuple(int(BG_TOP[i] + (BG_BOT[i] - BG_TOP[i]) * t) for i in range(3)))
        self.glow(760, 90, 330, 230, self.accent, 70, 120)
        self.glow(120, 520, 300, 160, self.accent, 40, 110)
        self.d = ImageDraw.Draw(self.im, "RGBA")
        self.rnd = random.Random(7)

    # -- primitives -----------------------------------------------------------------
    def _p(self, pts):
        return [(x * S, y * S) for x, y in pts]

    def refresh(self):
        self.d = ImageDraw.Draw(self.im, "RGBA")

    def glow(self, cx, cy, rx, ry, color, alpha=255, blur=20):
        """A soft elliptical light."""
        mask = Image.new("L", self.im.size, 0)
        ImageDraw.Draw(mask).ellipse(self._p([(cx - rx, cy - ry), (cx + rx, cy + ry)]), fill=alpha)
        mask = mask.filter(ImageFilter.GaussianBlur(blur * S))
        self.im.paste(Image.new("RGB", self.im.size, color), mask=mask)
        self.refresh()

    def soft(self, draw_fn, blur=6):
        """Draw `draw_fn(ImageDraw)` on a layer, blur it and add it (additive light)."""
        layer = Image.new("RGB", self.im.size, (0, 0, 0))
        draw_fn(ImageDraw.Draw(layer, "RGBA"))
        layer = layer.filter(ImageFilter.GaussianBlur(blur * S))
        self.im = ImageChops.add(self.im, layer)
        self.refresh()

    def rrect(self, box, r=12, fill=None, outline=None, width=1):
        (x0, y0), (x1, y1) = box
        self.d.rounded_rectangle(self._p([(x0, y0), (x1, y1)]), radius=r * S, fill=fill, outline=outline, width=width * S)

    def ell(self, cx, cy, rx, ry=None, fill=None, outline=None, width=1):
        ry = rx if ry is None else ry
        self.d.ellipse(self._p([(cx - rx, cy - ry), (cx + rx, cy + ry)]), fill=fill, outline=outline, width=width * S)

    def line(self, pts, fill=INK, width=2):
        self.d.line(self._p(pts), fill=fill, width=int(width * S), joint="curve")

    def poly(self, pts, fill=None, outline=None):
        self.d.polygon(self._p(pts), fill=fill, outline=outline)

    def text(self, xy, s, size=20, fill=INK, bold=False, anchor="la"):
        self.d.text((xy[0] * S, xy[1] * S), s, font=font(size, bold), fill=fill, anchor=anchor)

    def arrow(self, a, b, fill=INK, width=2, head=9):
        self.line([a, b], fill, width)
        ang = math.atan2(b[1] - a[1], b[0] - a[0])
        for da in (2.55, -2.55):
            self.line([b, (b[0] + head * math.cos(ang + da), b[1] + head * math.sin(ang + da))], fill, width)

    def dashed(self, a, b, fill=MUTED, width=2, dash=8, gap=6):
        L = math.dist(a, b)
        n = int(L // (dash + gap)) + 1
        for i in range(n):
            t0, t1 = i * (dash + gap) / L, min(1, (i * (dash + gap) + dash) / L)
            self.line([(a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0), (a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1)], fill, width)

    # -- composite widgets ----------------------------------------------------------
    def window(self, box, title=""):
        (x0, y0), (x1, y1) = box
        self.rrect(box, 14, fill=(14, 20, 40, 235), outline=(255, 255, 255, 40))
        self.rrect(((x0, y0), (x1, y0 + 30)), 14, fill=(255, 255, 255, 16))
        for i, c in enumerate(((255, 95, 86), (255, 189, 46), (39, 201, 63))):
            self.ell(x0 + 18 + i * 17, y0 + 15, 5, fill=c + (230,))
        if title:
            self.text((x0 + 88, y0 + 7), title, 15, MUTED)
        return (x0 + 10, y0 + 38), (x1 - 10, y1 - 10)

    def slider(self, x, y, w, t, label="", color=None):
        color = color or self.accent
        self.rrect(((x, y - 3), (x + w, y + 3)), 3, fill=(255, 255, 255, 45))
        self.rrect(((x, y - 3), (x + w * t, y + 3)), 3, fill=color + (255,))
        self.ell(x + w * t, y, 9, fill=(255, 255, 255, 255), outline=color + (255,), width=2)
        if label:
            self.text((x, y - 24), label, 15, MUTED)

    def chip(self, x, y, s, color=None, size=15):
        color = color or self.accent
        w = len(s) * size * 0.56 + 22
        self.rrect(((x, y), (x + w, y + size + 14)), 11, fill=color + (60,), outline=color + (200,))
        self.text((x + 11, y + 6), s, size, INK)
        return w

    def button(self, x, y, w, s, color=None, h=34):
        color = color or self.accent
        self.rrect(((x, y), (x + w, y + h)), 9, fill=color + (255,))
        self.text((x + w / 2, y + h / 2), s, 16, (255, 255, 255), True, "mm")

    def cube(self, cx, cy, s, color=None, alpha=200, faces=False, rot=0.0):
        """An isometric wireframe cube, edge `s`; returns its 8 projected corners."""
        color = color or INK
        ca, sa = math.cos(rot), math.sin(rot)
        v = []
        for x in (-1, 1):
            for y in (-1, 1):
                for z in (-1, 1):
                    xr, yr = x * ca - y * sa, x * sa + y * ca
                    v.append((cx + (xr - yr) * 0.866 * s / 2, cy + (xr + yr) * 0.5 * s / 2 - z * s / 2))
        edges = [(0, 1), (2, 3), (4, 5), (6, 7), (0, 2), (1, 3), (4, 6), (5, 7), (0, 4), (1, 5), (2, 6), (3, 7)]
        if faces:
            for quad in ((0, 1, 3, 2), (4, 5, 7, 6), (0, 1, 5, 4), (2, 3, 7, 6), (0, 2, 6, 4), (1, 3, 7, 5)):
                self.poly([v[i] for i in quad], fill=color + (22,))
        for a, b in edges:
            self.line([v[a], v[b]], color + (alpha,), 2)
        return v

    def specimen(self, cx, cy, sc=1.0, hue=None, texture=True, angle=0.0, glow_alpha=255):
        """A bean-shaped embryo in light, with a few bright cells."""
        hue = hue or self.accent
        pts = []
        for i in range(60):
            t = i / 59 * math.pi * 1.35 - 0.2
            r = 118 * sc
            pts.append((cx + math.cos(t) * r * 0.9, cy + math.sin(t) * r * 0.55))

        def draw(d):
            for k, (x, y) in enumerate(pts):
                rad = (34 + 20 * math.sin(k / 59 * math.pi)) * sc
                d.ellipse(self._p([(x - rad, y - rad), (x + rad, y + rad)]), fill=hue + (50,))
        self.soft(draw, 9)
        if texture:
            rnd = random.Random(11)
            for (x, y) in pts[::2]:
                for _ in range(3):
                    px, py = x + rnd.uniform(-26, 26) * sc, y + rnd.uniform(-22, 22) * sc
                    self.ell(px, py, rnd.uniform(1.5, 3.6) * sc, fill=(255, 255, 255, int(rnd.uniform(90, 220))))
        return pts

    def caption(self, title, sub):
        self.rrect(((0, H - 96), (W, H)), 0, fill=(6, 9, 20, 150))
        self.rrect(((40, H - 74), (46, H - 28)), 3, fill=self.accent + (255,))
        self.text((62, H - 78), title, 36, INK, True)
        self.text((62, H - 36), sub, 19, MUTED)

    def save(self, path: Path):
        out = self.im.resize((W, H), Image.LANCZOS)
        path.parent.mkdir(parents=True, exist_ok=True)
        out.save(path, "WEBP", quality=84, method=6)


# ── The scenes: one function per plugin id ─────────────────────────────────────────

def _noise_cells(sc, box, n, color, seed, rmin=2, rmax=5, a=200):
    rnd = random.Random(seed)
    (x0, y0), (x1, y1) = box
    for _ in range(n):
        sc.ell(rnd.uniform(x0, x1), rnd.uniform(y0, y1), rnd.uniform(rmin, rmax), fill=color + (rnd.randint(a // 2, a),))


def gaussian_filter(sc):
    for i, (x0, blur) in enumerate(((60, False), (500, True))):
        inner = sc.window(((x0, 40), (x0 + 400, 400)), "Before" if not blur else "After")
        sc.rrect(((x0 + 10, 78), (x0 + 390, 390)), 6, fill=(0, 0, 0, 255))
        rnd = random.Random(3)
        if blur:
            sc.soft(lambda d: [d.ellipse(sc._p([(px - 20, py - 20), (px + 20, py + 20)]), fill=(70, 200, 170, 55))
                               for px, py in [(x0 + 120, 190), (x0 + 250, 250), (x0 + 200, 330), (x0 + 310, 160), (x0 + 140, 290)]], 10)
        else:
            for px, py in [(x0 + 120, 190), (x0 + 250, 250), (x0 + 200, 330), (x0 + 310, 160), (x0 + 140, 290)]:
                for _ in range(60):
                    sc.ell(px + rnd.gauss(0, 20), py + rnd.gauss(0, 20), rnd.uniform(1, 2.6), fill=(110, 230, 200, rnd.randint(80, 230)))
            for _ in range(500):
                sc.ell(rnd.uniform(x0 + 14, x0 + 386), rnd.uniform(82, 386), 1.2, fill=(200, 255, 240, rnd.randint(30, 110)))
    sc.arrow((462, 220), (498, 220), INK, 3, 11)
    sc.slider(330, 428, 300, 0.45, "")
    sc.text((650, 418), "σ = 2.4 px", 20, INK, True)


def histogram(sc):
    sc.window(((70, 40), (890, 400)), "Channel 1")
    rnd = random.Random(5)
    base = 330
    for i in range(64):
        x = 100 + i * 11.4
        v = 250 * math.exp(-((i - 10) / 9) ** 2) + 120 * math.exp(-((i - 38) / 8) ** 2) + 18 * rnd.random()
        sc.rrect(((x, base - v), (x + 8, base)), 2, fill=sc.accent + (200 if 18 <= i <= 54 else 70,))
    sc.line([(100 + 18 * 11.4, 100), (100 + 18 * 11.4, base)], (255, 255, 255, 220), 2)
    sc.line([(100 + 54 * 11.4, 100), (100 + 54 * 11.4, base)], (255, 255, 255, 220), 2)
    sc.text((100 + 18 * 11.4 - 8, 78), "min", 15, INK)
    sc.text((100 + 54 * 11.4 - 12, 78), "max", 15, INK)
    sc.slider(110, 372, 330, 0.28, "")
    sc.slider(500, 372, 330, 0.8, "")
    sc.text((110, 350), "gamma 1.0", 14, MUTED)


def fluorescence(sc):
    sc.rrect(((90, 40), (870, 400)), 14, fill=(0, 0, 0, 255), outline=(255, 255, 255, 30))
    sc.specimen(450, 210, 1.5, (60, 230, 120))
    sc.soft(lambda d: [d.ellipse(sc._p([(x - 34, y - 34), (x + 34, y + 34)]), fill=(240, 60, 200, 60)) for x, y in ((380, 150), (520, 280), (610, 190))], 10)
    sc.text((110, 54), "additive emission", 16, (120, 255, 170))


def natural_fluorescence(sc):
    sc.rrect(((90, 40), (870, 400)), 14, fill=(0, 0, 0, 255), outline=(255, 255, 255, 30))
    sc.glow(450, 220, 250, 130, (30, 70, 40), 160, 20)
    sc.soft(lambda d: [d.ellipse(sc._p([(x - 70, y - 60), (x + 70, y + 60)]), fill=c + (70,)) for x, y, c in
                       ((360, 210, (255, 120, 60)), (470, 200, (60, 220, 255)), (560, 240, (170, 255, 90)))], 12)
    sc.ell(470, 210, 62, 54, fill=(4, 6, 12, 170))                # a dense structure hides what is behind
    sc.ell(470, 210, 62, 54, outline=(255, 255, 255, 60), width=2)
    sc.text((110, 54), "emission + absorption", 16, (255, 190, 130))


def structure_dvr(sc):
    sc.rrect(((90, 40), (870, 400)), 14, fill=(8, 10, 20, 255), outline=(255, 255, 255, 30))
    for k in range(40, 0, -1):                                       # a shaded, occluding shell
        r = 8 + k * 3.6
        shade = int(40 + 200 * (1 - k / 40))
        sc.ell(450 - (40 - k) * 0.8, 215 - (40 - k) * 0.9, r, r * 0.82, fill=(shade // 2, shade, min(255, shade + 40), 90))
    sc.ell(405, 175, 26, 18, fill=(255, 255, 255, 70))
    sc.dashed((450, 215), (620, 215), MUTED)
    sc.text((628, 202), "depth", 16, MUTED)


def advanced_studio(sc):
    sc.window(((50, 36), (640, 404)), "Image 1 — Z Project")
    sc.rrect(((60, 74), (630, 394)), 6, fill=(0, 0, 0, 255))
    sc.specimen(340, 235, 1.1, (90, 190, 255), angle=0)
    sc.rrect(((250, 170), (420, 270)), 2, outline=(255, 235, 60, 255), width=2)
    sc.window(((660, 36), (910, 404)), "Results")
    for i, (a, b) in enumerate((("Area", "1204"), ("Mean", "87.2"), ("StdDev", "21.5"), ("Min", "12"), ("Max", "251"))):
        y = 90 + i * 38
        sc.line([(672, y + 30), (898, y + 30)], (255, 255, 255, 25), 1)
        sc.text((676, y + 4), a, 17, MUTED)
        sc.text((890, y + 4), b, 17, INK, True, "ra")
    for i, ic in enumerate(("▭", "◯", "⌖", "✎", "⌕")):
        sc.rrect(((60 + i * 38, 384), (92 + i * 38, 400)), 4, fill=(255, 255, 255, 18))


def calibrated_grid(sc):
    sc.rrect(((90, 40), (870, 400)), 14, fill=(30, 22, 18, 255), outline=(255, 255, 255, 30))
    sc.specimen(480, 215, 1.4, (255, 190, 120))
    for gx in range(120, 870, 60):
        sc.line([(gx, 50), (gx, 390)], (255, 255, 255, 50), 1)
    for gy in range(70, 400, 60):
        sc.line([(100, gy), (860, gy)], (255, 255, 255, 50), 1)
    sc.line([(120, 372), (240, 372)], INK, 3)
    sc.text((180, 346), "500 µm", 16, INK, True, "ma")
    sc.chip(700, 56, "grid: fine", sc.accent)


def chunk_debug(sc):
    sc.rrect(((90, 40), (870, 400)), 14, fill=(8, 12, 24, 255), outline=(255, 255, 255, 30))
    rnd = random.Random(2)
    for i in range(9):
        for j in range(5):
            x, y = 130 + i * 80, 66 + j * 66
            on = rnd.random() < 0.62
            sc.rrect(((x, y), (x + 74, y + 60)), 4, fill=sc.accent + (60 if on else 8,), outline=sc.accent + (190 if on else 60,))
    sc.rrect(((470, 150), (700, 250)), 10, fill=(12, 16, 32, 245), outline=sc.accent + (255,), width=2)
    sc.text((486, 162), "brick 14.3.2  · lod 1", 17, INK, True)
    sc.text((486, 190), "pack_07.bin  · 384 KB", 16, MUTED)
    sc.text((486, 214), "offset 1 482 304", 16, MUTED)


def decompose_channels(sc):
    for i, (c, name) in enumerate((((255, 90, 90), "Ch 1"), ((90, 235, 120), "Ch 2"), ((100, 150, 255), "Ch 3"))):
        x = 50 + i * 290
        sc.window(((x, 40), (x + 270, 400)), name)
        sc.rrect(((x + 10, 78), (x + 260, 390)), 6, fill=(0, 0, 0, 255))
        sc.specimen(x + 135, 235, 0.72, c)


def display_adjust(sc):
    sc.window(((50, 36), (600, 404)), "Photograph")
    sc.rrect(((60, 74), (590, 394)), 6, fill=(36, 26, 20, 255))
    sc.specimen(325, 235, 1.2, (255, 170, 110))
    sc.window(((620, 36), (910, 404)), "Adjust")
    for i, (lab, t) in enumerate((("Brightness", 0.58), ("Contrast", 0.66), ("Gamma", 0.45), ("White balance", 0.52), ("Flatten", 0.3))):
        sc.slider(646, 112 + i * 56, 236, t, lab)


def download_center(sc):
    sc.window(((70, 36), (890, 404)), "download/")
    rows = (("embryo_E85_composite.tif", "1.2 GB", "TIFF"), ("embryo_E85_web.zip", "86 MB", "ZIP"), ("MIP_channel1.png", "2.4 MB", "PNG"), ("measurements.csv", "6 KB", "CSV"))
    for i, (n, s, k) in enumerate(rows):
        y = 84 + i * 64
        sc.rrect(((86, y), (874, y + 54)), 10, fill=(255, 255, 255, 14))
        sc.rrect(((100, y + 10), (134, y + 44)), 6, fill=sc.accent + (200,))
        sc.text((117, y + 27), k, 11, (255, 255, 255), True, "mm")
        sc.text((150, y + 8), n, 19, INK, True)
        sc.text((150, y + 31), s, 15, MUTED)
        sc.arrow((842, y + 14), (842, y + 38), sc.accent + (255,), 3, 8)
        sc.line([(832, y + 42), (852, y + 42)], sc.accent + (255,), 3)


def figure_panel(sc):
    sc.window(((70, 36), (890, 404)), "Figure")
    for i in range(2):
        for j in range(2):
            x, y = 90 + i * 390, 76 + j * 160
            sc.rrect(((x, y), (x + 370, y + 150)), 6, fill=(34, 26, 20, 255))
            sc.specimen(x + 185, y + 78, 0.55 + 0.05 * j, [(255, 170, 110), (130, 200, 255)][i])
            sc.text((x + 8, y + 6), "ABCD"[i * 2 + j], 18, INK, True)
    sc.line([(700, 392), (860, 392)], INK, 3)
    sc.text((780, 366), "1 mm", 15, INK, True, "ma")


def graphs(sc):
    sc.window(((70, 36), (890, 404)), "Graph")
    sc.line([(120, 370), (120, 90)], MUTED, 2)
    sc.line([(120, 370), (860, 370)], MUTED, 2)
    pts_a = [(120 + i * 30, 330 - 160 * math.sin(i / 7) ** 2 - i * 2.2) for i in range(25)]
    pts_b = [(120 + i * 30, 340 - 110 * math.sin(i / 9 + 0.8) ** 2 - i) for i in range(25)]
    for pts, col in ((pts_a, sc.accent), (pts_b, (255, 120, 150))):
        sc.line(pts, col + (255,), 4)
        for p in pts[::3]:
            sc.ell(p[0], p[1], 5, fill=col + (255,))
    sc.chip(640, 56, "X: time · Y: mean intensity", sc.accent, 14)


def measure_distance(sc):
    sc.rrect(((90, 40), (870, 400)), 14, fill=(8, 12, 24, 255), outline=(255, 255, 255, 30))
    sc.specimen(470, 220, 1.5, sc.accent)
    a, b = (355, 285), (590, 150)
    sc.line([a, b], (255, 255, 255, 255), 3)
    for p in (a, b):
        sc.ell(p[0], p[1], 9, fill=(255, 220, 60, 255), outline=(20, 20, 20, 255), width=2)
    sc.rrect(((418, 190), (528, 226)), 8, fill=(255, 220, 60, 255))
    sc.text((473, 208), "182.4 µm", 18, (20, 20, 20), True, "mm")


def orientation_2d(sc):
    sc.rrect(((90, 40), (870, 400)), 14, fill=(34, 26, 20, 255), outline=(255, 255, 255, 30))
    sc.specimen(420, 225, 1.35, (255, 175, 110))
    sc.d.arc(sc._p([(640, 120), (800, 280)]), -50, 215, fill=sc.accent + (255,), width=4 * S)
    sc.arrow((720, 100), (720, 62), sc.accent + (255,), 4, 12)
    sc.text((732, 62), "anterior", 18, INK, True)
    sc.chip(640, 320, "rotate 35°  ·  mirror", sc.accent, 15)


def orientation_axes(sc):
    sc.rrect(((90, 40), (870, 400)), 14, fill=(8, 12, 24, 255), outline=(255, 255, 255, 30))
    cx, cy = 480, 235
    for (dx, dy, col, lab) in ((150, 20, (255, 90, 90), "R1"), (-150, -20, (140, 50, 50), "R2"),
                                (-70, 100, (90, 235, 120), "G1"), (70, -100, (40, 120, 70), "G2"),
                                (0, -140, (100, 150, 255), "B1"), (0, 140, (50, 70, 140), "B2")):
        sc.arrow((cx, cy), (cx + dx, cy + dy), col + (255,), 5, 14)
        sc.ell(cx + dx * 1.12, cy + dy * 1.12, 17, fill=col + (255,))
        sc.text((cx + dx * 1.12, cy + dy * 1.12), lab, 14, (255, 255, 255), True, "mm")
    sc.ell(cx, cy, 8, fill=INK)


def presentation_mode(sc):
    sc.rrect(((90, 40), (870, 400)), 14, fill=(0, 0, 0, 255), outline=(255, 255, 255, 40), width=2)
    sc.specimen(480, 220, 1.7, sc.accent)
    sc.rrect(((790, 54), (856, 84)), 8, fill=(255, 255, 255, 30), outline=(255, 255, 255, 90))
    sc.text((823, 69), "Esc", 15, INK, True, "mm")
    for dx, dy in ((100, 50), (860, 50), (100, 390), (860, 390)):
        sx, sy = (1 if dx < 480 else -1), (1 if dy < 200 else -1)
        sc.line([(dx, dy + 24 * sy), (dx, dy), (dx + 24 * sx, dy)], sc.accent + (255,), 3)


def screenshot_sandboxed(sc):
    sc.rrect(((90, 40), (870, 400)), 18, fill=(10, 14, 28, 255), outline=sc.accent + (255,), width=3)
    sc.dashed((106, 56), (854, 56), sc.accent + (200,), 3, 12, 8)
    sc.text((116, 66), "sandbox  ·  null origin", 16, sc.accent + (255,), True)
    sc.rrect(((380, 150), (580, 260)), 16, fill=(255, 255, 255, 235))
    sc.ell(480, 205, 34, fill=(30, 36, 60, 255))
    sc.ell(480, 205, 20, fill=sc.accent + (255,))
    sc.rrect(((420, 136), (460, 156)), 5, fill=(255, 255, 255, 235))
    sc.chip(400, 290, "toolbar.addButton", sc.accent, 14)
    sc.chip(398, 330, "viewer.getCanvasBlob", sc.accent, 14)


def screenshot(sc):
    sc.rrect(((90, 40), (870, 400)), 14, fill=(8, 12, 24, 255), outline=(255, 255, 255, 30))
    sc.specimen(380, 220, 1.3, sc.accent)
    sc.rrect(((600, 110), (820, 280)), 10, fill=(255, 255, 255, 28), outline=(255, 255, 255, 140), width=2)
    sc.specimen(710, 200, 0.46, sc.accent)
    sc.text((710, 296), "view.png", 20, INK, True, "ma")
    sc.arrow((540, 200), (590, 200), INK, 3, 11)


def slice_inspector(sc):
    sc.rrect(((50, 40), (480, 400)), 14, fill=(8, 12, 24, 255), outline=(255, 255, 255, 30))
    sc.cube(265, 220, 190, INK, 180, True, 0.3)
    sc.poly([(180, 220), (330, 190), (370, 250), (220, 290)], fill=sc.accent + (120,), outline=sc.accent + (255,))
    sc.rrect(((510, 40), (910, 400)), 14, fill=(0, 0, 0, 255), outline=(255, 255, 255, 30))
    sc.specimen(710, 220, 1.1, sc.accent)
    sc.line([(520, 360), (640, 360)], INK, 3)
    sc.text((580, 336), "1 mm", 15, INK, True, "ma")
    sc.chip(530, 56, "oblique cut", sc.accent)


def split_view(sc):
    for i, x in enumerate((60, 490)):
        sc.rrect(((x, 40), (x + 410, 400)), 14, fill=(34, 26, 20, 255), outline=(255, 255, 255, 30))
        sc.specimen(x + 205, 225, 1.0 + 0.08 * i, [(255, 175, 110), (130, 200, 255)][i])
    sc.rrect(((452, 196), (498, 244)), 12, fill=sc.accent + (255,))
    sc.arrow((462, 212), (488, 212), (255, 255, 255), 3, 8)
    sc.arrow((488, 228), (462, 228), (255, 255, 255), 3, 8)
    sc.chip(76, 56, "linked pan + zoom", sc.accent)


def toggle_axes(sc):
    for i, shown in enumerate((True, False)):
        x = 60 + i * 430
        sc.rrect(((x, 40), (x + 410, 400)), 14, fill=(8, 12, 24, 255), outline=(255, 255, 255, 30))
        sc.cube(x + 205, 230, 170, INK, 130, False, 0.4)
        if shown:
            for (dx, dy, col) in ((120, 22, (255, 90, 90)), (-60, 90, (90, 235, 120)), (0, -130, (100, 150, 255))):
                sc.arrow((x + 205, 230), (x + 205 + dx, 230 + dy), col + (255,), 4, 12)
        sc.chip(x + 14, 54, "axes on" if shown else "axes off", sc.accent)


def toggle_grid(sc):
    for i, mode in enumerate(("none", "normal", "fine")):
        x = 40 + i * 295
        sc.rrect(((x, 60), (x + 280, 380)), 14, fill=(8, 12, 24, 255), outline=(255, 255, 255, 30))
        sc.cube(x + 140, 220, 130, INK, 150, False, 0.4)
        n = (0, 4, 9)[i]
        for k in range(1, n):
            t = k / n
            sc.line([(x + 30, 310 - 100 * t), (x + 250, 310 - 100 * t)], sc.accent + (120,), 1)
            sc.line([(x + 30 + 220 * t, 215), (x + 30 + 220 * t, 310)], sc.accent + (120,), 1)
        sc.chip(x + 14, 72, mode, sc.accent)
    sc.arrow((330, 400), (360, 400), INK, 2, 8)
    sc.arrow((625, 400), (655, 400), INK, 2, 8)


def toggle_volume(sc):
    for i, shown in enumerate((True, False)):
        x = 60 + i * 430
        sc.rrect(((x, 40), (x + 410, 400)), 14, fill=(8, 12, 24, 255), outline=(255, 255, 255, 30))
        if shown:
            sc.specimen(x + 205, 215, 1.0, sc.accent)
        sc.poly([(x + 60, 240), (x + 205, 210), (x + 350, 240), (x + 205, 290)], fill=(255, 255, 255, 40), outline=(255, 255, 255, 160))
        sc.poly([(x + 205, 110), (x + 205, 290), (x + 350, 240), (x + 350, 90)], fill=sc.accent + (30,), outline=sc.accent + (180,))
        sc.chip(x + 14, 54, "volume on" if shown else "volume hidden · slices kept", sc.accent)


def _tracks(sc, n, seed, box, steps=40):
    rnd = random.Random(seed)
    (x0, y0), (x1, y1) = box
    tracks = []
    for _ in range(n):
        x, y = rnd.uniform(x0, x1), rnd.uniform(y0, y1)
        a = rnd.uniform(0, 6.28)
        pts = []
        for _ in range(steps):
            a += rnd.uniform(-0.35, 0.35)
            x, y = x + math.cos(a) * 3.4, y + math.sin(a) * 2.4
            pts.append((x, y))
        tracks.append(pts)
    return tracks


def tracking_charts(sc):
    sc.window(((70, 36), (890, 404)), "Population per region")
    sc.line([(120, 370), (120, 90)], MUTED, 2)
    sc.line([(120, 370), (860, 370)], MUTED, 2)
    for k, col in enumerate(((255, 120, 90), (90, 220, 255), (170, 255, 110), (240, 170, 255))):
        pts = [(120 + i * 25, 345 - (40 + k * 18) - 100 * math.sin(i / (6 + k) + k) ** 2 - i * (1.2 + k * 0.3)) for i in range(30)]
        sc.line(pts, col + (255,), 4)
    sc.chip(640, 56, "cells · velocity · neighbours", sc.accent, 14)


def tracking_inspector(sc):
    sc.rrect(((60, 40), (600, 400)), 14, fill=(8, 12, 24, 255), outline=(255, 255, 255, 30))
    for k, pts in enumerate(_tracks(sc, 14, 4, ((150, 100), (520, 340)), 30)):
        sc.line(pts, sc.accent + (80,), 2)
    sel = _tracks(sc, 1, 9, ((300, 200), (330, 230)), 45)[0]
    sc.line(sel, (255, 220, 60, 255), 4)
    sc.ell(sel[-1][0], sel[-1][1], 9, fill=(255, 220, 60, 255), outline=(20, 20, 20, 255), width=2)
    sc.window(((620, 40), (910, 400)), "Cell 1042")
    for i, (a, b) in enumerate((("Region", "Heart"), ("Life span", "38 frames"), ("Path", "412 µm"), ("Speed", "6.1 µm/min"), ("Neighbours", "9"))):
        sc.text((636, 90 + i * 46), a, 16, MUTED)
        sc.text((896, 90 + i * 46), b, 17, INK, True, "ra")


def tracking_measure(sc):
    sc.rrect(((90, 40), (870, 400)), 14, fill=(8, 12, 24, 255), outline=(255, 255, 255, 30))
    for pts in _tracks(sc, 8, 6, ((150, 90), (800, 340)), 30):
        sc.line(pts, sc.accent + (50,), 2)
    a, b = (330, 270), (640, 150)
    sc.dashed(a, b, (255, 255, 255, 255), 3)
    for p in (a, b):
        sc.ell(p[0], p[1], 13, fill=(255, 120, 150, 255), outline=(20, 20, 20, 255), width=2)
    sc.rrect(((440, 186), (540, 222)), 8, fill=(255, 255, 255, 255))
    sc.text((490, 204), "74.8 µm", 18, (20, 20, 20), True, "mm")
    sc.chip(110, 56, "follows the two cells over time", sc.accent, 14)


def tracking_surface(sc):
    sc.rrect(((90, 40), (870, 400)), 14, fill=(8, 12, 24, 255), outline=(255, 255, 255, 30))
    for k in range(9, 0, -1):
        sc.ell(480, 220, 30 + k * 24, 20 + k * 15, outline=sc.accent + (40 + k * 14,), width=1)
    for k in range(-5, 6):
        sc.d.arc(sc._p([(480 + k * 12 - 130, 80), (480 + k * 12 + 130, 360)]), 0, 360, fill=sc.accent + (60,), width=S)
    _noise_cells(sc, ((380, 150), (580, 290)), 36, (255, 220, 60), 3, 3, 6, 255)
    sc.chip(110, 56, "model.glb · colour by cell density", sc.accent, 14)


def tracking_trails(sc):
    sc.rrect(((90, 40), (870, 400)), 14, fill=(0, 0, 0, 255), outline=(255, 255, 255, 30))
    cols = ((255, 120, 90), (90, 220, 255), (170, 255, 110), (240, 170, 255))
    for k, pts in enumerate(_tracks(sc, 22, 8, ((160, 90), (780, 340)), 36)):
        col = cols[k % 4]
        for i in range(len(pts) - 1):
            sc.line([pts[i], pts[i + 1]], col + (int(30 + 225 * i / len(pts)),), 3)
        sc.ell(pts[-1][0], pts[-1][1], 5, fill=INK)


def zstack_browser(sc):
    sc.rrect(((60, 40), (560, 400)), 14, fill=(8, 12, 24, 255), outline=(255, 255, 255, 30))
    for k in range(9):
        y = 330 - k * 24
        a = 255 if k == 4 else 70
        sc.poly([(130 + k * 6, y), (440 + k * 6, y - 22), (480 + k * 6, y - 6), (170 + k * 6, y + 16)],
                fill=(sc.accent + (130 if k == 4 else 30,)), outline=(255, 255, 255, a))
    sc.rrect(((590, 60), (890, 380)), 14, fill=(0, 0, 0, 255), outline=(255, 255, 255, 30))
    sc.specimen(740, 225, 0.95, sc.accent)
    sc.rrect(((900, 70), (912, 370)), 6, fill=(255, 255, 255, 40))
    sc.rrect(((896, 190), (916, 250)), 6, fill=sc.accent + (255,))
    sc.chip(604, 76, "slice 48 / 112", sc.accent)


# id → (accent colour, scene, title, one-line subtitle)
SCENES = {
    "gaussian-filter": ("#34d399", gaussian_filter, "Gaussian filter", "Smooth a channel in-plane, with one slider"),
    "histogram": ("#60a5fa", histogram, "Histogram", "Intensity distribution, min / max and gamma per channel"),
    "fluorescence": ("#4ade80", fluorescence, "Fluorescence", "Additive emission, like a fluorescence microscope"),
    "natural-fluorescence": ("#fb923c", natural_fluorescence, "Natural fluorescence", "Each fluorophore glows, dense structures hide what is behind"),
    "structure-dvr": ("#38bdf8", structure_dvr, "Structure (DVR)", "Direct volume rendering with depth and occlusion"),
    "advanced-studio": ("#f472b6", advanced_studio, "Advanced Studio", "ImageJ-style measurements, filters and macros in the browser"),
    "calibrated-grid": ("#fbbf24", calibrated_grid, "Calibrated grid", "A physical grid over a photograph, in µm or mm"),
    "chunk-debug": ("#a78bfa", chunk_debug, "Chunk debug", "See the bricks the viewer streams, and where they come from"),
    "decompose-channels": ("#f87171", decompose_channels, "Decompose channels", "Every channel in its own panel, side by side"),
    "display-adjust": ("#fb923c", display_adjust, "Display adjust", "Brightness, contrast, gamma and white balance of a photograph"),
    "download-center": ("#2dd4bf", download_center, "Download center", "The dataset's files and generated exports in one place"),
    "figure-panel": ("#f59e0b", figure_panel, "Figure panel", "Several photographs in one figure, at one physical scale"),
    "graphs": ("#818cf8", graphs, "Graphs", "Plot what is on screen: pick X and Y, get the curve"),
    "measure-distance": ("#facc15", measure_distance, "Measure distance", "Two points on the volume, a calibrated distance in µm"),
    "orientation-2d": ("#fb923c", orientation_2d, "Orientation 2D", "Rotate and mirror a photograph so anterior points up"),
    "orientation-axes": ("#f87171", orientation_axes, "Orientation axes", "Calibrate the three axes, and jump to standard views"),
    "presentation-mode": ("#c084fc", presentation_mode, "Presentation mode", "Fullscreen, no chrome, for talks and demos"),
    "screenshot-sandboxed": ("#22d3ee", screenshot_sandboxed, "Screenshot (sandboxed)", "The reference plugin that runs isolated in a sandbox"),
    "screenshot": ("#38bdf8", screenshot, "Screenshot", "Save the current 3D view as a PNG"),
    "slice-inspector": ("#a3e635", slice_inspector, "Slice inspector", "Cut the volume along any plane and read the section"),
    "split-view": ("#fb7185", split_view, "Split view", "Two photographs side by side, panned and zoomed together"),
    "toggle-axes": ("#94a3b8", toggle_axes, "Toggle axes", "Show or hide the 3D coordinate axes"),
    "toggle-grid": ("#94a3b8", toggle_grid, "Toggle grid", "None, normal or fine reference grid"),
    "toggle-volume": ("#94a3b8", toggle_volume, "Toggle volume", "Hide the volume, keep the slice planes"),
    "tracking-charts": ("#fb923c", tracking_charts, "Tracking charts", "Cell counts, speed and neighbours per region over time"),
    "tracking-inspector": ("#facc15", tracking_inspector, "Tracking inspector", "Click a cell: its track, region, speed and neighbours"),
    "tracking-measure": ("#f472b6", tracking_measure, "Tracking measure", "The distance between two cells, at a frame or over time"),
    "tracking-surface": ("#38bdf8", tracking_surface, "Tracking surface", "The specimen's surface, with the cells inside it"),
    "tracking-trails": ("#4ade80", tracking_trails, "Tracking trails", "The path of every tracked cell over the volume"),
    "zstack-browser": ("#a78bfa", zstack_browser, "Z-stack browser", "Walk through the stack slice by slice, or slab by slab"),
}


def plugin_dir(pid: str) -> Path:
    for p in (ROOT / "js" / "modules").glob(f"*/{pid}"):
        if (p / "plugin.json").is_file():
            return p
    raise SystemExit(f"no plugin folder for {pid!r}")


def draw(pid: str) -> Path:
    accent, fn, title, sub = SCENES[pid]
    sc = Scene(accent)
    fn(sc)
    sc.caption(title, sub)
    out = plugin_dir(pid) / "assets" / "cover.webp"
    sc.save(out)
    return out


def main(argv):
    ids = argv or list(SCENES)
    for pid in ids:
        if pid not in SCENES:
            raise SystemExit(f"unknown plugin id {pid!r}")
        out = draw(pid)
        print(f"{pid:24} {out.stat().st_size // 1024:4d} KB  {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main(sys.argv[1:])
