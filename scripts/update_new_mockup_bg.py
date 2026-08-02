import os
from PIL import Image, ImageDraw
import numpy as np
import json

def process_new_mockup():
    project_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    attached_img_path = '/Users/makaelaharrell/.gemini/antigravity-ide/brain/fae37307-99b1-425a-a40d-574151ec3a5e/media__1785545124244.png'
    assets_dir = os.path.join(project_dir, 'assets')
    
    if not os.path.exists(attached_img_path):
        print("Attached media image not found.")
        return

    # Load 1024x723 image
    img = Image.open(attached_img_path).convert('RGBA')
    w, h = img.size
    print(f"New mockup image size: {w}x{h}")

    # Save as assets/mockup_bg.png
    bg_out_path = os.path.join(assets_dir, 'mockup_bg.png')
    img.save(bg_out_path)

    # Create tin overlay mask (1024x723)
    # Mask: 255 = keep full image, 0 = cutout window for background pattern fill
    mask = Image.new('L', (w, h), 255)
    draw = ImageDraw.Draw(mask)

    # Top Lid window cutout: x1=360, y1=168, x2=654, y2=360, radius=20
    draw.rounded_rectangle([360, 168, 654, 360], radius=20, fill=0)

    # Bottom Tub window cutout: x1=360, y1=384, x2=654, y2=620, radius=20
    draw.rounded_rectangle([360, 384, 654, 620], radius=20, fill=0)

    # Apply mask to alpha channel
    arr = np.array(img)
    arr[:, :, 3] = np.minimum(arr[:, :, 3], np.array(mask))
    
    overlay_img = Image.fromarray(arr)
    overlay_out_path = os.path.join(assets_dir, 'tin_overlay.png')
    overlay_img.save(overlay_out_path)
    print(f"Saved 1024x723 tin_overlay.png with window cutouts.")

    # Update assets.json metadata
    metadata_path = os.path.join(assets_dir, 'assets.json')
    if os.path.exists(metadata_path):
        with open(metadata_path, 'r') as f:
            data = json.load(f)

        data['tinOverlay'] = 'assets/tin_overlay.png'
        data['mockupBg'] = 'assets/mockup_bg.png'
        data['topLidWindow'] = {'x': 360, 'y': 168, 'w': 294, 'h': 192, 'rx': 20}
        data['bottomTubWindow'] = {'x': 360, 'y': 384, 'w': 294, 'h': 236, 'rx': 20}

        with open(metadata_path, 'w') as f:
            json.dump(data, f, indent=2)
        print("Updated assets.json metadata for 1024x723 resolution.")

if __name__ == '__main__':
    process_new_mockup()
