import os
import glob
from PIL import Image, ImageDraw
import numpy as np
import json

def remove_black_bg(img, threshold=40):
    """
    Converts dark/black background pixels (RGB values all < threshold) to 100% transparent.
    Smoothing edges around near-black borders.
    """
    img = img.convert('RGBA')
    arr = np.array(img)
    
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
    
    # Identify black / near-black background pixels
    is_black = (r < threshold) & (g < threshold) & (b < threshold)
    
    # Set alpha to 0 for black pixels
    arr[:, :, 3][is_black] = 0
    
    # Edge anti-aliasing for transition pixels
    near_black = (r < threshold + 25) & (g < threshold + 25) & (b < threshold + 25) & ~is_black
    fade_factor = np.maximum(0, (np.maximum(r[near_black], np.maximum(g[near_black], b[near_black])) - threshold) / 25.0)
    arr[:, :, 3][near_black] = (arr[:, :, 3][near_black] * fade_factor).astype(np.uint8)

    return Image.fromarray(arr)

def process_all_assets():
    project_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    assets_dir = os.path.join(project_dir, 'assets')
    trinkets_dir = os.path.join(assets_dir, 'trinkets')
    bg_assets_dir = os.path.join(assets_dir, 'backgrounds')

    os.makedirs(trinkets_dir, exist_ok=True)
    os.makedirs(bg_assets_dir, exist_ok=True)

    # 1. Clean Black Backgrounds from ALL Trinket & Sticker Images
    print("--- Cleaning Black Backgrounds from Trinkets & Stickers ---")
    trinket_files = glob.glob(os.path.join(trinkets_dir, '*.png'))
    for t_path in trinket_files:
        img = Image.open(t_path)
        cleaned = remove_black_bg(img, threshold=35)
        cleaned.save(t_path)
        print(f"Cleaned black BG from: {os.path.basename(t_path)}")

    # 2. Process Original Images in trinket-tin/backgrounds
    print("\n--- Processing Original Background Images ---")
    orig_bg_dir = '/Users/makaelaharrell/trinket-tin/backgrounds'
    orig_files = sorted(glob.glob(os.path.join(orig_bg_dir, '*')))
    
    bg_metadata = []
    idx = 1

    for fpath in orig_files:
        if not os.path.isfile(fpath) or fpath.endswith('.DS_Store'):
            continue

        try:
            bimg = Image.open(fpath).convert('RGB')
            fname = os.path.basename(fpath)
            
            # Save full original image to assets/backgrounds/
            out_filename = f"orig_bg_{idx:02d}.jpg"
            out_path = os.path.join(bg_assets_dir, out_filename)
            bimg.save(out_path, quality=92)
            
            bg_metadata.append({
                'id': f'bg_{idx}',
                'name': fname.replace('.jpg', '').replace('.png', '').replace('.webp', '').replace('.avif', '').replace('.jpeg', '').title(),
                'src': f'assets/backgrounds/{out_filename}'
            })
            print(f"Saved original background {idx}: {fname} -> {out_filename}")
            idx += 1
        except Exception as e:
            print(f"Error processing background {fpath}: {e}")

    # 3. Create Expanded Precision Window Cutout for Tin Overlay (Filling to edges, leaving a sliver of silver tin)
    print("\n--- Generating Expanded Edge-to-Edge Tin Overlay ---")
    attached_img_path = '/Users/makaelaharrell/.gemini/antigravity-ide/brain/fae37307-99b1-425a-a40d-574151ec3a5e/media__1785545124244.png'
    mockup_img = Image.open(attached_img_path).convert('RGBA')
    w, h = mockup_img.size

    mask = Image.new('L', (w, h), 255)
    draw = ImageDraw.Draw(mask)

    # Expanded Top Lid Window Cutout (fills to outer metal edge, leaving sliver)
    # x1=338, y1=153, x2=676, y2=373, radius=42
    draw.rounded_rectangle([338, 153, 676, 373], radius=42, fill=0)

    # Expanded Bottom Tub Window Cutout (fills to outer metal edge, leaving sliver)
    # x1=338, y1=377, x2=676, y2=636, radius=42
    draw.rounded_rectangle([338, 377, 676, 636], radius=42, fill=0)

    arr = np.array(mockup_img)
    arr[:, :, 3] = np.minimum(arr[:, :, 3], np.array(mask))
    
    expanded_overlay = Image.fromarray(arr)
    expanded_overlay.save(os.path.join(assets_dir, 'tin_overlay.png'))
    print("Saved expanded tin_overlay.png with thin silver edge slivers!")

    # 4. Update assets.json metadata
    metadata_path = os.path.join(assets_dir, 'assets.json')
    with open(metadata_path, 'r') as f:
        data = json.load(f)

    data['backgrounds'] = [b['src'] for b in bg_metadata]
    data['tinOverlay'] = 'assets/tin_overlay.png'
    data['mockupBg'] = 'assets/mockup_bg.png'
    data['topLidWindow'] = {'x': 338, 'y': 153, 'w': 338, 'h': 220, 'rx': 42}
    data['bottomTubWindow'] = {'x': 338, 'y': 377, 'w': 338, 'h': 259, 'rx': 42}

    with open(metadata_path, 'w') as f:
        json.dump(data, f, indent=2)

    print(f"\nUpdated assets.json with {len(bg_metadata)} original background covers and expanded window dimensions!")

if __name__ == '__main__':
    process_all_assets()
