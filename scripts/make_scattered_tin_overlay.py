import os
from PIL import Image, ImageDraw
import numpy as np
import json

def process_scattered_tin():
    project_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    mockup_path = os.path.join(project_dir, 'Trinket Tin Base Page Mockup.png')
    assets_dir = os.path.join(project_dir, 'assets')
    
    if not os.path.exists(mockup_path):
        print("Base mockup image not found.")
        return

    # Load 2000x1414 mockup
    img = Image.open(mockup_path).convert('RGBA')
    w, h = img.size
    print(f"Mockup size: {w}x{h}")

    # Crop the central tin region (x: 650..1310, y: 310..1250) -> width=660, height=940
    tin_crop = img.crop((650, 310, 1310, 1250))
    tin_w, tin_h = tin_crop.size

    # Create mask: 255 = keep metal tin rim & hinge, 0 = cutout transparent window for background pattern fill
    mask = Image.new('L', (tin_w, tin_h), 255)
    draw = ImageDraw.Draw(mask)

    # Top Lid window cutout (relative to x=650, y=310):
    # x1 = 705 - 650 = 55, y1 = 331 - 310 = 21, x2 = 1294 - 650 = 644, y2 = 721 - 310 = 411
    draw.rounded_rectangle([55, 21, 644, 411], radius=38, fill=0)

    # Bottom Tub window cutout (relative to x=650, y=310):
    # x1 = 706 - 650 = 56, y1 = 752 - 310 = 442, x2 = 1293 - 650 = 643, y2 = 1216 - 310 = 906
    draw.rounded_rectangle([56, 442, 643, 906], radius=38, fill=0)

    # Also make outer background transparent (pixels outside tin rim)
    arr = np.array(tin_crop)
    diff_white = np.max(np.abs(arr[:, :, :3].astype(int) - 255), axis=2)
    outer_white_mask = diff_white < 20
    
    alpha = arr[:, :, 3].copy()
    alpha[outer_white_mask] = 0
    alpha[np.array(mask) == 0] = 0
    
    arr[:, :, 3] = alpha
    tin_overlay_img = Image.fromarray(arr)
    
    out_overlay_path = os.path.join(assets_dir, 'tin_overlay.png')
    tin_overlay_img.save(out_overlay_path)
    print(f"Saved precision scattered tin overlay: {tin_overlay_img.width}x{tin_overlay_img.height}")

    # Also save full scattered page background image for canvas container
    img.save(os.path.join(assets_dir, 'mockup_bg.png'))
    print("Saved full scattered page mockup background to assets/mockup_bg.png.")

    # Update assets.json window cutouts matching 660x940 overlay
    metadata_path = os.path.join(assets_dir, 'assets.json')
    if os.path.exists(metadata_path):
        with open(metadata_path, 'r') as f:
            data = json.load(f)
        
        data['tinOverlay'] = 'assets/tin_overlay.png'
        data['mockupBg'] = 'assets/mockup_bg.png'
        data['topLidWindow'] = {'x': 55, 'y': 21, 'w': 589, 'h': 390, 'rx': 38}
        data['bottomTubWindow'] = {'x': 56, 'y': 442, 'w': 587, 'h': 464, 'rx': 38}

        with open(metadata_path, 'w') as f:
            json.dump(data, f, indent=2)
        print("Updated assets.json metadata.")

if __name__ == '__main__':
    process_scattered_tin()
