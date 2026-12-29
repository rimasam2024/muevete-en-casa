# Genera los iconos: python tools/icono.py  (necesita Pillow)
from PIL import Image, ImageDraw

S = 1024
img = Image.new('RGB', (S, S), '#173f46')
d = ImageDraw.Draw(img)


def line(*points, width=74, color='#fff'):
    d.line(points, fill=color, width=width, joint='curve')
    for x, y in (points[0], points[-1]):
        d.ellipse((x - width / 2, y - width / 2, x + width / 2, y + width / 2), fill=color)


# Figura sentada en una silla y un sol: lo mismo que se ve en los ejercicios.
d.ellipse((650, 170, 830, 350), fill='#f2b441')
chair = '#6f9095'
line((300, 350), (300, 650), (620, 650), width=40, color=chair)
line((320, 650), (320, 850), width=40, color=chair)
line((600, 650), (600, 850), width=40, color=chair)
line((400, 590), (415, 370))
d.ellipse((348, 170, 498, 320), fill='#fff')
line((400, 590), (660, 605), (690, 840), (780, 840))
line((410, 400), (460, 510), (580, 575), width=52)

for size in (180, 192, 512):
    img.resize((size, size), Image.LANCZOS).save(f'icons/icon-{size}.png')
