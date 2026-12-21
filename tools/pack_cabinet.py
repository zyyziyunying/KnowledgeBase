"""Pack the transparent Cycles renders with Pillow. Run after build_cabinet.py."""
import shutil
import sys
from pathlib import Path

from PIL import Image

src = Path(sys.argv[1])
game = Path(__file__).resolve().parents[1] / 'knowledge/game'
dest = game / 'scene-art/assets/cabinet'
dest.mkdir(exist_ok=True, parents=True)
for file in ('mesh.js', 'cabinet.blend'):
    shutil.copyfile(src / file, dest / file)
size = 448
for view in (-30, 0, 30, 60):
    for slot in (0, 1):
        sheet = Image.new('RGBA', (size * 3, size * 3))
        for row, door in enumerate((0, 50, 100)):
            for col, drawer in enumerate((0, 14, 28)):
                frame = Image.open(src/f'{view}_{slot}_{door}_{drawer}.png').convert('RGBA')
                x0, y0, x1, y1 = frame.getbbox()
                assert frame.size == (size, size) and min(x0,y0)>0 and max(x1,y1)<size
                sheet.paste(frame, (size * col, size * row))
        sheet.save(dest/f'view{view}-{slot}.webp',quality=94,method=6)

def on_paper(frame):
    bg = Image.new('RGB',frame.size,'#f1ede1')
    bg.paste(frame,mask=frame.getchannel('A'))
    return bg

preview = Image.new('RGB',(720,405),'#f1ede1')
preview.paste(on_paper(Image.open(src/'30_0_100_28.png')).resize((492,492)),(135,-34))
preview.save(game/'previews/cabinet.webp',quality=94)
