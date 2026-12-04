import sys, os
from PIL import Image, ImageDraw, ImageFont
tmp = sys.argv[1]
T = {'en': ['Home, menu open', 'Explorer', 'Viewer', 'Viewer, menu open'], 'fr': ['Accueil, menu ouvert', 'Explorateur', 'Viewer', 'Viewer, menu ouvert']}
OUT = {'en': 'D:/Coding/WebPlatform/DOCS/documentation/img-en/ch16/mobile.png', 'fr': 'D:/Coding/WebPlatform/DOCS/documentation/img/ch16/mobile.png'}
font = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 22)
W, H, G, TT = 380, 823, 12, 40
for lang in ('en', 'fr'):
    im = Image.new('RGB', (4 * W + 5 * G, H + TT + 2 * G), (247, 248, 252)); d = ImageDraw.Draw(im)
    for i, (k, t) in enumerate(zip(['home', 'expl', 'view', 'menu'], T[lang])):
        x = G + i * (W + G)
        tw = d.textlength(t, font=font); d.text((x + (W - tw) / 2, G), t, fill=(40, 44, 60), font=font)
        pic = Image.open(f'{tmp}/m-{k}-{lang}.png').convert('RGB').resize((W, H), Image.LANCZOS)
        im.paste(pic, (x, G + TT)); d.rectangle([x - 1, G + TT - 1, x + W, G + TT + H], outline=(190, 196, 215), width=2)
    im.save(OUT[lang]); print(OUT[lang], im.size)
