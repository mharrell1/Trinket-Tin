import os
from PIL import Image, ImageDraw
import numpy as np

def fix_overlay():
    project_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    empty_tin_path = '/Users/makaelaharrell/trinket-tin/empty tin.png'
    assets_dir = os.path.join(project_dir, 'assets')
    
    if not os.path.exists(empty_tin_path):
        print("Empty tin path not found")
        return

    tin_img = Image.open(empty_tin_path).convert('RGBA')
    w, h = tin_img.size

    # Create mask: 255 = keep tin rim/exterior, 0 = cutout transparent window
    mask = Image.new('L', (w, h), 255)
    draw = ImageDraw.Draw(mask)

    # Cut out Top Lid Cavity cleanly to metal rim
    draw.rounded_rectangle([218, 52, 762, 420], radius=44, fill=0)

    # Cut out Bottom Tub Cavity cleanly to metal rim
    draw.rounded_rectangle([218, 488, 762, 912], radius=44, fill=0)

    # Apply mask to alpha channel
    arr = np.array(tin_img)
    arr[:, :, 3] = np.minimum(arr[:, :, 3], np.array(mask))

    out_img = Image.fromarray(arr)
    out_img.save(os.path.join(assets_dir, 'tin_overlay.png'))
    print("Successfully generated clean tin_overlay.png with full corner-to-corner window cutouts!")

if __name__ == '__main__':
    fix_overlay()
