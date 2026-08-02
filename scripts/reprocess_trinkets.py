"""
Reprocess all trinket/sticker assets with proper background removal.
- Uses rembg (AI) for source files from trinket-tin/trinkets & stickers (non-transparent JPEGs)
- Uses white-background flood-fill removal for mockup crops (preserves ALL black details)
- NEVER removes black pixels globally (which was the bug)
"""
import os, sys, json
from PIL import Image, ImageFilter
import numpy as np

try:
    from rembg import remove as rembg_remove
    HAS_REMBG = True
    print("rembg available - will use AI removal for JPEG sources")
except ImportError:
    HAS_REMBG = False
    print("rembg not available - using flood-fill white removal")


ASSETS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets')
TRINKETS_DIR = os.path.join(ASSETS_DIR, 'trinkets')
TIN_ROOT = '/Users/makaelaharrell/trinket-tin'
MOCKUP_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'Trinket Tin Base Page Mockup.png')

# Fallback mockup paths
MOCKUP_FALLBACKS = [
    '/Users/makaelaharrell/.gemini/antigravity-ide/brain/fae37307-99b1-425a-a40d-574151ec3a5e/media__1785545124244.png',
    MOCKUP_PATH,
]


def remove_white_bg(img, tolerance=30, feather=8):
    """
    Remove white/near-white BACKGROUND using edge flood fill from image corners.
    Preserves ALL interior pixels including black details.
    Does NOT touch pixels that are surrounded by non-white pixels.
    """
    img = img.convert('RGBA')
    arr = np.array(img, dtype=np.float32)
    h, w = arr.shape[:2]

    # Build a "near-white" mask (pixels that COULD be background)
    rgb = arr[:, :, :3]
    whiteness = np.min(rgb, axis=2)  # min channel - how white is this pixel
    near_white = whiteness > (255 - tolerance)

    # Flood fill from all 4 corners to find CONNECTED background region
    # Use BFS from edges
    from collections import deque
    visited = np.zeros((h, w), dtype=bool)
    bg_mask = np.zeros((h, w), dtype=bool)

    queue = deque()
    # Seed from all border pixels that are near-white
    for x in range(w):
        for y in [0, h-1]:
            if near_white[y, x] and not visited[y, x]:
                queue.append((y, x))
                visited[y, x] = True
    for y in range(h):
        for x in [0, w-1]:
            if near_white[y, x] and not visited[y, x]:
                queue.append((y, x))
                visited[y, x] = True

    # BFS to flood fill background
    while queue:
        cy, cx = queue.popleft()
        bg_mask[cy, cx] = True
        for dy, dx in [(-1,0),(1,0),(0,-1),(0,1)]:
            ny, nx = cy+dy, cx+dx
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and near_white[ny, nx]:
                visited[ny, nx] = True
                queue.append((ny, nx))

    # Apply: background → transparent, with soft feathered edges
    result = np.array(img)

    # Hard transparent for core background
    result[bg_mask, 3] = 0

    # Soft fade for near-background pixels at edges (feather zone)
    from scipy.ndimage import distance_transform_edt
    try:
        dist_from_bg = distance_transform_edt(~bg_mask)
        fade_zone = bg_mask & False  # start empty
        # Fade pixels within feather px of background that are somewhat white
        edge_near_white = near_white & ~bg_mask & (dist_from_bg < feather)
        alpha_fade = np.clip(dist_from_bg[edge_near_white] / feather * 255, 0, 255)
        result[edge_near_white, 3] = np.minimum(result[edge_near_white, 3], alpha_fade.astype(np.uint8))
    except ImportError:
        pass  # scipy not available, skip feathering

    out = Image.fromarray(result)
    bbox = out.getbbox()
    if bbox:
        out = out.crop(bbox)
    return out


def remove_white_bg_simple(img, threshold=25):
    """Simple white removal (distance from white, no flood fill). Fast fallback."""
    img = img.convert('RGBA')
    arr = np.array(img).copy()
    rgb = arr[:, :, :3].astype(int)
    dist = np.max(np.abs(rgb - 255), axis=2)
    alpha = np.where(dist < threshold, 0, 255).astype(np.uint8)
    edge_mask = (dist >= threshold) & (dist < threshold + 15)
    alpha[edge_mask] = np.clip((dist[edge_mask] - threshold) / 15.0 * 255, 0, 255).astype(np.uint8)
    arr[:, :, 3] = alpha
    out = Image.fromarray(arr)
    bbox = out.getbbox()
    if bbox:
        out = out.crop(bbox)
    return out


def process_source_file(src_path, out_path, target_size=280):
    """Process a source file from trinket-tin/trinkets or stickers."""
    img = Image.open(src_path).convert('RGBA')

    # Check if already has proper alpha channel
    arr = np.array(img)
    existing_transparent = (arr[:, :, 3] < 128).sum()
    total = arr[:, :, 3].size

    is_jpeg = src_path.lower().endswith(('.jpg', '.jpeg'))
    has_transparency = existing_transparent / total > 0.15

    if is_jpeg and not has_transparency:
        # JPEG with solid background - use rembg if available, else flood fill
        if HAS_REMBG:
            print(f"  Using rembg AI removal for: {os.path.basename(src_path)}")
            with open(src_path, 'rb') as f:
                raw = f.read()
            result_bytes = rembg_remove(raw)
            from io import BytesIO
            img = Image.open(BytesIO(result_bytes)).convert('RGBA')
        else:
            print(f"  Using flood-fill white removal for: {os.path.basename(src_path)}")
            img = remove_white_bg(img)
    elif not has_transparency:
        # Not transparent, try white removal
        print(f"  Removing white background from: {os.path.basename(src_path)}")
        img = remove_white_bg(img)
    else:
        # Already has transparency - just crop to bounding box
        print(f"  Already transparent, cropping: {os.path.basename(src_path)}")
        bbox = img.getbbox()
        if bbox:
            img = img.crop(bbox)

    # Scale to target size while maintaining aspect ratio
    w, h = img.size
    if max(w, h) > 0:
        scale = min(target_size / max(w, h), 1.0)  # don't upscale tiny crops
        if min(w, h) < 60:  # upscale very small items
            scale = target_size / max(w, h)
        new_w = max(1, int(w * scale))
        new_h = max(1, int(h * scale))
        img = img.resize((new_w, new_h), Image.LANCZOS)

    img.save(out_path, 'PNG')
    print(f"  Saved {os.path.basename(out_path)}: {img.size}")
    return img


def process_mockup_crop(mockup_img, box_pct, out_path, target_size=280):
    """
    Crop from mockup and remove white background using flood fill.
    box_pct = (x1, y1, x2, y2) as values 0-1000 out of 1000 scale
    """
    mw, mh = mockup_img.size
    x1 = int(box_pct[0] / 1000.0 * mw)
    y1 = int(box_pct[1] / 1000.0 * mh)
    x2 = int(box_pct[2] / 1000.0 * mw)
    y2 = int(box_pct[3] / 1000.0 * mh)

    # Add small padding for cleaner edges
    pad = 3
    x1 = max(0, x1 - pad)
    y1 = max(0, y1 - pad)
    x2 = min(mw, x2 + pad)
    y2 = min(mh, y2 + pad)

    crop = mockup_img.crop((x1, y1, x2, y2)).convert('RGBA')

    # Remove white background using flood fill (preserves ALL black details)
    cleaned = remove_white_bg_simple(crop, threshold=30)

    # Scale up to good size
    w, h = cleaned.size
    if max(w, h) > 0:
        scale = target_size / max(w, h)
        new_w = max(1, int(w * scale))
        new_h = max(1, int(h * scale))
        cleaned = cleaned.resize((new_w, new_h), Image.LANCZOS)

    cleaned.save(out_path, 'PNG')
    print(f"  Saved mockup crop {os.path.basename(out_path)}: {cleaned.size}")
    return cleaned


def main():
    os.makedirs(TRINKETS_DIR, exist_ok=True)

    # ── 1. Process source files from trinket-tin/trinkets/ and trinket-tin/stickers/ ──
    print("\n=== Processing source trinket files ===")
    source_map = {
        # (source_path, output_filename, display_name, category)
        'frog_calico_critter': (
            os.path.join(TIN_ROOT, 'trinkets', 'frog calico critter.jpg'),
            'frog_calico_critter.png', 'Frog Calico Critter', 'Patches & Pins'
        ),
        'extra_headphones': (
            os.path.join(TIN_ROOT, 'trinkets', 'headphones.webp'),
            'extra_headphones.png', 'Headphones', 'Accessories'
        ),
        'extra_lipgloss_tube': (
            os.path.join(TIN_ROOT, 'trinkets', 'lipgloss tube.png'),
            'extra_lipgloss_tube.png', 'Lipgloss Tube', 'Accessories'
        ),
        'extra_mirror': (
            os.path.join(TIN_ROOT, 'trinkets', 'mirror.png'),
            'extra_mirror.png', 'Mirror', 'Accessories'
        ),
        'extra_red_lipstick': (
            os.path.join(TIN_ROOT, 'trinkets', 'red lipstick.webp'),
            'extra_red_lipstick.png', 'Red Lipstick', 'Accessories'
        ),
        'extra_tamagotchi': (
            os.path.join(TIN_ROOT, 'trinkets', 'tamagotchi.png'),
            'extra_tamagotchi.png', 'Tamagotchi', 'Accessories'
        ),
        'extra_cherry_sticker': (
            os.path.join(TIN_ROOT, 'stickers', 'cherry sticker.jpg'),
            'extra_cherry_sticker.png', 'Cherry Sticker', 'Stickers'
        ),
    }

    for item_id, (src, out_name, name, cat) in source_map.items():
        out_path = os.path.join(TRINKETS_DIR, out_name)
        if os.path.exists(src):
            process_source_file(src, out_path, target_size=320)
        else:
            print(f"  WARNING: Source not found: {src}")

    # ── 2. Re-extract mockup-cropped items ──
    print("\n=== Re-extracting items from scattered mockup ===")

    # Find the mockup image
    mockup_img = None
    for mp in MOCKUP_FALLBACKS:
        if os.path.exists(mp):
            mockup_img = Image.open(mp).convert('RGBA')
            print(f"Using mockup: {mp} ({mockup_img.size})")
            break

    if not mockup_img:
        print("ERROR: Could not find mockup image!")
        return

    # Bounding box definitions (x1, y1, x2, y2 out of 1000-scale)
    trinket_defs = [
        ("ribbon_bow",       "Ribbon Bow",           "Ribbons & Stars",  (30,  30,  140, 150)),
        ("green_clover",     "Green Clover",          "Ribbons & Stars",  (140, 40,  220, 145)),
        ("teal_star",        "Teal Glitter Star",     "Ribbons & Stars",  (205, 110, 275, 195)),
        ("orange_candy",     "Orange Candy",          "Charms",           (70,  150, 185, 205)),
        ("pink_glitter_star","Pink Glitter Star",     "Ribbons & Stars",  (740, 110, 810, 195)),
        ("red_strawberry",   "Red Strawberry",        "Charms",           (810, 35,  870, 115)),
        ("yellow_star_pillow","Yellow Star Pillow",   "Patches & Pins",   (910, 40,  970, 115)),
        ("blue_cassette",    "Blue Cassette Tape",    "Charms",           (870, 120, 955, 205)),
        ("mirror",           "Vanity Mirror",         "Accessories",      (690, 230, 795, 395)),
        ("tamagotchi",       "Sunflower Tamagotchi",  "Accessories",      (820, 215, 960, 380)),
        ("beaded_bracelet",  "BFF Beaded Bracelet",   "Accessories",      (710, 410, 795, 555)),
        ("heart_locket",     "Silver Heart Locket",   "Accessories",      (810, 435, 940, 545)),
        ("lol_charm",        "LOL Phone Charm",       "Charms",           (675, 565, 755, 835)),
        ("lipstick",         "Red Lipstick",          "Accessories",      (780, 530, 830, 730)),
        ("smiley_face",      "Yellow Smiley Face",    "Patches & Pins",   (850, 575, 930, 675)),
        ("glitter_flower",   "Turquoise Glitter Flower","Ribbons & Stars",(840, 695, 915, 795)),
        ("gold_key",         "Gold Key",              "Charms",           (930, 680, 970, 800)),
        ("flip_phone",       "Pink Flip Phone",       "Accessories",      (735, 720, 825, 875)),
        ("lip_gloss",        "Pink Lip Gloss",        "Accessories",      (775, 820, 895, 980)),
        ("earphones",        "White Earphones",       "Accessories",      (880, 835, 970, 955)),
        ("flower_crochet",   "Yellow Flower Brooch",  "Patches & Pins",   (45,  650, 100, 720)),
        ("bear_patch",       "Teddy Bear Patch",      "Patches & Pins",   (95,  670, 150, 745)),
        ("tulip_crochet",    "Oval Tulip Patch",      "Patches & Pins",   (160, 650, 260, 725)),
        ("strawberry_patch", "Strawberry Patch",      "Patches & Pins",   (60,  720, 105, 785)),
        ("cherry_sticker",   "Bow Cherries Sticker",  "Stickers",         (25,  800, 95,  895)),
        ("blue_star_face",   "Blue Smiley Star",      "Stickers",         (110, 770, 170, 855)),
        ("frog_gift_patch",  "Frog with Gift Patch",  "Patches & Pins",   (170, 735, 255, 860)),
        ("gold_glitter_star","Gold Glitter Star",     "Ribbons & Stars",  (80,  900, 130, 960)),
        ("sky_stamp",        "Pastel Sky Stamp",      "Stickers",         (140, 875, 205, 965)),
        ("cat_charm",        "Cat Star Charm",        "Charms",           (260, 780, 350, 965)),
        ("ticket_admit_one", "Pink Ticket",           "Stickers",         (360, 905, 440, 970)),
        ("blue_twin_stars",  "Blue Twin Stars",       "Ribbons & Stars",  (465, 900, 545, 980)),
        ("frog_head_patch",  "Green Frog Patch",      "Patches & Pins",   (570, 890, 645, 980)),
        ("yellow_heart",     "Yellow Heart",          "Stickers",         (660, 905, 720, 970)),
    ]

    for item_id, name, cat, box in trinket_defs:
        out_path = os.path.join(TRINKETS_DIR, f'{item_id}.png')
        process_mockup_crop(mockup_img, box, out_path, target_size=280)

    # ── 3. Update assets.json sizes ──
    print("\n=== Updating assets.json ===")
    assets_json_path = os.path.join(ASSETS_DIR, 'assets.json')
    with open(assets_json_path) as f:
        data = json.load(f)

    # Rebuild trinket list with updated sizes
    all_trinkets = []
    for item_id, (src, out_name, name, cat) in source_map.items():
        out_path = os.path.join(TRINKETS_DIR, out_name)
        if os.path.exists(out_path):
            img = Image.open(out_path)
            all_trinkets.append({
                "id": item_id, "name": name, "category": cat,
                "src": f"assets/trinkets/{out_name}",
                "width": img.width, "height": img.height
            })

    for item_id, name, cat, box in trinket_defs:
        out_path = os.path.join(TRINKETS_DIR, f'{item_id}.png')
        if os.path.exists(out_path):
            img = Image.open(out_path)
            all_trinkets.append({
                "id": item_id, "name": name, "category": cat,
                "src": f"assets/trinkets/{item_id}.png",
                "width": img.width, "height": img.height
            })

    data['trinkets'] = all_trinkets
    with open(assets_json_path, 'w') as f:
        json.dump(data, f, indent=2)

    print(f"\nDone! Processed {len(all_trinkets)} trinkets total.")


if __name__ == '__main__':
    main()
