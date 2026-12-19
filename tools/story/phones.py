"""What his phone shows in each room: the hour, and a few messages waiting.   python3 phones.py <PICS folder> <font.ttf>"""
import sys
from PIL import Image, ImageDraw, ImageFont
out, font = sys.argv[1:3]; W, H = 556, 1160
for room, hour, top, low in (('wake', '6:58', (64, 78, 128), (196, 128, 112)), ('work', '10:30', (40, 130, 96), (14, 56, 44)), ('cafe', '5:15', (206, 120, 62), (92, 48, 34)), ('dinner', '8:40', (70, 84, 140), (34, 36, 66)), ('sleep', '11:30', (40, 54, 104), (14, 18, 40))):
    im = Image.new('RGB', (W, H)); d = ImageDraw.Draw(im, 'RGBA')
    for y in range(H): t = y / H; d.line([(0, y), (W, y)], tuple(round(a + (b - a) * t) for a, b in zip(top, low)))
    d.text((W / 2, 250), hour, (255, 255, 255, 245), ImageFont.truetype(font, 190), anchor='mm')
    for k in range(3): y = 560 + k * 172; d.rounded_rectangle((32, y, W - 32, y + 148), 40, (255, 255, 255, 205)); d.rounded_rectangle((62, y + 38, 134, y + 110), 20, (24, 150, 98, 255)); d.rounded_rectangle((164, y + 44, 400 - k * 40, y + 62), 9, (40, 46, 44, 230)); d.rounded_rectangle((164, y + 86, 470 - k * 30, y + 102), 8, (40, 46, 44, 120))
    im.save(f'{out}/phone-{room}.png')
