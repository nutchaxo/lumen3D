import sys
from PIL import Image, ImageDraw, ImageFont
tmp, out_en, out_fr = sys.argv[1:4]
labels = {'fr': 'Français  (fr)', 'en': 'English  (en)', 'es': 'Español  (es)', 'nl': 'Nederlands  (nl)'}
order = [['fr', 'en'], ['es', 'nl']]
W, H, G, T = 775, 452, 16, 44
font = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 24)
im = Image.new('RGB', (2 * W + 3 * G, 2 * (H + T) + 3 * G + 4), (247, 248, 252))
d = ImageDraw.Draw(im)
for r, row in enumerate(order):
    for c, lang in enumerate(row):
        x = G + c * (W + G); y = G + r * (H + T + G - 8)
        tw = d.textlength(labels[lang], font=font)
        d.text((x + (W - tw) / 2, y), labels[lang], fill=(40, 44, 60), font=font)
        pic = Image.open(f'{tmp}/home-{lang}.png').convert('RGB').resize((W, H), Image.LANCZOS)
        im.paste(pic, (x, y + T))
        d.rectangle([x - 1, y + T - 1, x + W, y + T + H], outline=(190, 196, 215), width=2)
for o in (out_en, out_fr):
    import os; os.makedirs(os.path.dirname(o), exist_ok=True); im.save(o); print(o, im.size)
