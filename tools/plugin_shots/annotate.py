"""Annotation helpers for plugin pictures: numbered callouts, arrows, boxes and labels
drawn over a real capture. One look for every plugin: an amber accent, a dark label."""
from PIL import Image, ImageDraw, ImageFont

ACCENT = (255, 176, 32)
INK = (22, 22, 28)
WHITE = (255, 255, 255)
SS = 2  # supersampling


def font(size, bold=False):
    return ImageFont.truetype(r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf", size * SS)


class Canvas:
    def __init__(self, img, width=1280):
        """Resizes the capture to `width` px; every coordinate passed afterwards is in the
        capture's own pixels, labels keep their size in final pixels (so they stay legible)."""
        self.k = width / img.width if img.width > width else 1.0
        if self.k != 1.0:
            img = img.resize((width, round(img.height * self.k)), Image.LANCZOS)
        self.base = img.convert("RGBA")
        self.w, self.h = self.base.size
        self.layer = Image.new("RGBA", (self.w * SS, self.h * SS), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.layer)

    def _p(self, xy):
        return (xy[0] * self.k * SS, xy[1] * self.k * SS)

    def arrow(self, a, b, width=3, color=ACCENT):
        import math
        (x1, y1), (x2, y2) = self._p(a), self._p(b)
        self.d.line([(x1, y1), (x2, y2)], fill=color, width=width * SS)
        ang = math.atan2(y2 - y1, x2 - x1)
        L, W = 16 * SS, 7 * SS
        pts = [(x2, y2), (x2 - L * math.cos(ang) + W * math.sin(ang), y2 - L * math.sin(ang) - W * math.cos(ang)),
               (x2 - L * math.cos(ang) - W * math.sin(ang), y2 - L * math.sin(ang) + W * math.cos(ang))]
        self.d.polygon(pts, fill=color)

    def box(self, rect, width=3, color=ACCENT, radius=8):
        x1, y1, x2, y2 = [v * self.k * SS for v in rect]
        self.d.rounded_rectangle([x1, y1, x2, y2], radius=radius * SS, outline=color, width=width * SS)

    def ring(self, c, r, width=3, color=ACCENT):
        x, y = self._p(c)
        r = r * self.k
        self.d.ellipse([x - r * SS, y - r * SS, x + r * SS, y + r * SS], outline=color, width=width * SS)

    def badge(self, c, n, r=13):
        x, y = self._p(c)
        self.d.ellipse([x - r * SS, y - r * SS, x + r * SS, y + r * SS], fill=ACCENT, outline=INK, width=2 * SS)
        f = font(15, True)
        tw = self.d.textlength(str(n), font=f)
        self.d.text((x - tw / 2, y - 9 * SS), str(n), font=f, fill=INK)

    def label(self, xy, text, size=15, anchor="lt", badge=None):
        """A dark rounded label (optionally with a numbered badge at its left); xy is its
        corner according to `anchor` (l/r, t/b). Returns its rectangle in picture pixels."""
        f = font(size, True)
        bb = self.d.textbbox((0, 0), text, font=f)
        tw, th = bb[2] - bb[0], bb[3] - bb[1]
        pad = 9 * SS
        lead = (30 * SS) if badge is not None else 0
        x, y = self._p(xy)
        W, H = tw + 2 * pad + lead, max(th + 2 * pad, 30 * SS)
        if anchor[0] == "r":
            x -= W
        if anchor[1] == "b":
            y -= H
        self.d.rounded_rectangle([x, y, x + W, y + H], radius=8 * SS, fill=INK + (238,), outline=ACCENT + (255,), width=2 * SS)
        if badge is not None:
            self.badge(((x + 6 * SS + 13 * SS) / SS / self.k, (y + H / 2) / SS / self.k), badge)
        self.d.text((x + pad + lead - bb[0], y + (H - th) / 2 - bb[1]), text, font=f, fill=WHITE)
        return (x / SS / self.k, y / SS / self.k, (x + W) / SS / self.k, (y + H) / SS / self.k)

    def callout(self, n, target, text, label_xy, anchor="lt", size=15, ring=True):
        """A numbered label placed at `label_xy`, with an arrow to `target` (a ring marks it)."""
        r = self.label(label_xy, text, size=size, anchor=anchor, badge=n)
        cx, cy = (r[0] + r[2]) / 2, (r[1] + r[3]) / 2
        tx, ty = target
        # leave the label by the side that faces the target
        if abs(tx - cx) / max(r[2] - r[0], 1) > abs(ty - cy) / max(r[3] - r[1], 1):
            start = (r[2] if tx > cx else r[0], cy)
        else:
            start = (cx, r[3] if ty > cy else r[1])
        self.arrow(start, target)
        if ring:
            self.ring(target, 9, width=2)

    def render(self):
        layer = self.layer.resize((self.w, self.h), Image.LANCZOS)
        return Image.alpha_composite(self.base, layer).convert("RGB")


def save_webp(img, path, width=1280, quality=82, max_kib=500):
    if img.width > width:
        img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    q = quality
    while True:
        img.save(path, "WEBP", quality=q, method=6)
        import os
        if os.path.getsize(path) <= max_kib * 1024 or q <= 40:
            return os.path.getsize(path)
        q -= 8
