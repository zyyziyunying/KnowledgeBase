"""Pack outputs from build_living.py --free, keeping the same pivot in all directions."""
from pathlib import Path
from shutil import copyfile
import sys

from PIL import Image

src = Path(sys.argv[1])
dest = Path(__file__).resolve().parents[1] / 'knowledge/game/scene-design/assets/free'
dest.mkdir(parents=True,exist_ok=True)
copyfile(src/'parts.js',dest/'parts.js')
Image.open(src/'empty.png').save(dest/'empty.webp',quality=94)
for key in ['table','bare','sofa','shelf','front','lamp','plant']:
    strip = Image.new('RGBA',(2560,640))
    for turn in range(4):
        frame = Image.open(src/f'{key}-{turn}.png').convert('RGBA')
        x0,y0,x1,y1 = frame.getbbox()
        assert frame.size == (640,640) and min(x0,y0)>0 and max(x1,y1)<640
        strip.paste(frame,(turn*640,0))
    strip.save(dest/f'{key}.webp',quality=94)
