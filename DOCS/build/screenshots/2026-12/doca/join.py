import sys
from PIL import Image
tmp, out_en, out_fr = sys.argv[1:4]
for lang, out in (('en', out_en), ('fr', out_fr)):
    a = Image.open(f'{tmp}/err-pub-{lang}.png').convert('RGB'); b = Image.open(f'{tmp}/err-adm-{lang}.png').convert('RGB')
    g = 16
    im = Image.new('RGB', (a.width + b.width + g, max(a.height, b.height)), (247, 248, 252))
    im.paste(a, (0, 0)); im.paste(b, (a.width + g, 0))
    import os; os.makedirs(os.path.dirname(out), exist_ok=True)
    im.save(out); print(out, im.size)
