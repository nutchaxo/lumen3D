import sys
from PIL import Image
D = r'C:/Users/Nutchaxo/AppData/Local/Temp/claude/ce78ef91bcda473d/718bebc3-16ee-473c-81a1-4598b1beba42/scratchpad/docs/shots/docb/out'
REPO = 'D:/Coding/WebPlatform/DOCS/documentation'
for lang, folder in (('en', 'img-en'), ('fr', 'img')):
    a = Image.open(f'{D}/zp-left-{lang}.png').convert('RGB')
    b = Image.open(f'{D}/zp-right-{lang}.png').convert('RGB')
    gap = 16
    h = max(a.height, b.height)
    bg = a.getpixel((2, 2))
    m = Image.new('RGB', (a.width + gap + b.width, h), bg)
    m.paste(a, (0, (h - a.height) // 2)); m.paste(b, (a.width + gap, (h - b.height) // 2))
    m.save(f'{REPO}/{folder}/ch13a/z-project.png', optimize=True)
    print(lang, m.size)
