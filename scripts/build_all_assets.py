import os
import glob
from PIL import Image, ImageFilter
import numpy as np
import json

def process_all_assets():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    project_dir = os.path.dirname(base_dir)
    tin_root = '/Users/makaelaharrell/trinket-tin'
    
    assets_dir = os.path.join(project_dir, 'assets')
    bg_dir = os.path.join(assets_dir, 'backgrounds')
    trinkets_dir = os.path.join(assets_dir, 'trinkets')
    
    os.makedirs(bg_dir, exist_ok=True)
    os.makedirs(trinkets_dir, exist_ok=True)

    # 1. Process Empty Tin Overlay with clean floodfill / thresholding for corner-to-corner background fill
    empty_tin_path = os.path.join(tin_root, 'empty tin.png')
    if os.path.exists(empty_tin_path):
        tin_img = Image.open(empty_tin_path).convert('RGBA')
        arr = np.array(tin_img)
        h, w, _ = arr.shape
        
        tin_overlay_arr = arr.copy()
        alpha = tin_overlay_arr[:, :, 3]

        # Top lid window bounds: X: 215..765, Y: 60..425
        # Bottom tub window bounds: X: 215..765, Y: 485..915
        
        # Color variance (grey) inside cavity
        grey_std = np.std(arr[:, :, :3], axis=2)
        mean_val = np.mean(arr[:, :, :3], axis=2)
        
        # Inner cavity grey pixels (std < 35, mean < 160) inside top and bottom compartments
        top_box = np.zeros((h, w), dtype=bool)
        top_box[60:425, 215:765] = True
        
        bot_box = np.zeros((h, w), dtype=bool)
        bot_box[485:915, 215:765] = True
        
        cavity_pixels = (grey_std < 35) & (mean_val < 160) & (mean_val > 35)
        
        alpha[top_box & cavity_pixels] = 0
        alpha[bot_box & cavity_pixels] = 0

        tin_overlay_arr[:, :, 3] = alpha
        tin_overlay_out = Image.fromarray(tin_overlay_arr)
        tin_overlay_out.save(os.path.join(assets_dir, 'tin_overlay.png'))
        print("Generated precision tin_overlay.png for corner-to-corner background filling.")

    # 2. Copy and Process All Background Images from trinket-tin/backgrounds
    src_bg_dir = os.path.join(tin_root, 'backgrounds')
    bg_paths = []
    
    if os.path.exists(src_bg_dir):
        bg_files = sorted(os.listdir(src_bg_dir))
        for idx, filename in enumerate(bg_files):
            if filename.startswith('.') or not filename.lower().endswith(('.jpg', '.jpeg', '.png', '.webp', '.avif')):
                continue
            src_file = os.path.join(src_bg_dir, filename)
            try:
                b_img = Image.open(src_file).convert('RGB')
                out_name = f'full_bg_{idx+1:02d}.jpg'
                out_path = os.path.join(bg_dir, out_name)
                b_img.save(out_path, 'JPEG', quality=90)
                bg_paths.append(f'assets/backgrounds/{out_name}')
                print(f"Loaded background: {filename}")
            except Exception as e:
                print(f"Error processing background {filename}: {e}")

    # Also extract original mockup background pattern grid (bg_01 to bg_20)
    mockup_path = os.path.join(project_dir, 'Trinket Tin Base Page Mockup.png')
    if os.path.exists(mockup_path):
        m_img = Image.open(mockup_path).convert('RGBA')
        grid_x1, grid_y1 = 111, 330
        grid_x2, grid_y2 = 582, 799
        col_w = (grid_x2 - grid_x1) / 4.0
        row_h = (grid_y2 - grid_y1) / 5.0
        
        for row in range(5):
            for col in range(4):
                x1 = int(grid_x1 + col * col_w)
                x2 = int(grid_x1 + (col + 1) * col_w)
                y1 = int(grid_y1 + row * row_h)
                y2 = int(grid_y1 + (row + 1) * row_h)
                
                card_crop = m_img.crop((x1, y1, x2, y2))
                c_arr = np.array(card_crop)
                diff = np.max(np.abs(c_arr[:, :, :3].astype(int) - 255), axis=2)
                ys, xs = np.where(diff > 15)
                if len(xs) > 0 and len(ys) > 0:
                    pad = 1
                    bx1, bx2 = max(0, xs.min() - pad), min(c_arr.shape[1], xs.max() + 1 + pad)
                    by1, by2 = max(0, ys.min() - pad), min(c_arr.shape[0], ys.max() + 1 + pad)
                    card_crop = card_crop.crop((bx1, by1, bx2, by2))
                
                out_name = f'tile_bg_{row*4+col+1:02d}.png'
                card_crop.save(os.path.join(bg_dir, out_name))
                bg_paths.append(f'assets/backgrounds/{out_name}')

    # Helper function for transparent background removal
    def make_transparent(crop_img, threshold=25):
        c_arr = np.array(crop_img).copy()
        rgb = c_arr[:, :, :3].astype(int)
        dist = np.max(np.abs(rgb - 255), axis=2)
        alpha = np.where(dist < threshold, 0, 255).astype(np.uint8)
        edge_mask = (dist >= threshold) & (dist < threshold + 15)
        alpha[edge_mask] = np.clip((dist[edge_mask] - threshold) / 15.0 * 255, 0, 255).astype(np.uint8)
        c_arr[:, :, 3] = alpha
        res = Image.fromarray(c_arr)
        bbox = res.getbbox()
        if bbox:
            res = res.crop(bbox)
        return res

    # 3. Process Trinkets & Stickers from trinket-tin/trinkets and trinket-tin/stickers
    extracted_trinkets = []
    
    # Process extra folders
    extra_sources = [
        (os.path.join(tin_root, 'trinkets'), 'Accessories'),
        (os.path.join(tin_root, 'stickers'), 'Stickers'),
    ]
    
    # Also check standalone images like frog calico critter.jpg
    standalone = os.path.join(tin_root, 'frog calico critter.jpg')
    if os.path.exists(standalone):
        try:
            s_img = Image.open(standalone).convert('RGBA')
            t_img = make_transparent(s_img)
            out_name = 'frog_calico_critter.png'
            t_img.save(os.path.join(trinkets_dir, out_name))
            extracted_trinkets.append({
                "id": "frog_calico_critter",
                "name": "Frog Calico Critter",
                "category": "Patches & Pins",
                "src": f"assets/trinkets/{out_name}",
                "width": t_img.width,
                "height": t_img.height
            })
            print("Loaded trinket: Frog Calico Critter")
        except Exception as e:
            print(f"Error loading calico critter: {e}")

    for src_folder, default_cat in extra_sources:
        if os.path.exists(src_folder):
            for filename in sorted(os.listdir(src_folder)):
                if filename.startswith('.') or not filename.lower().endswith(('.jpg', '.jpeg', '.png', '.webp', '.avif')):
                    continue
                file_path = os.path.join(src_folder, filename)
                item_id = os.path.splitext(filename)[0].replace(' ', '_').lower()
                item_name = os.path.splitext(filename)[0].replace('_', ' ').replace('-', ' ').title()
                try:
                    img_raw = Image.open(file_path).convert('RGBA')
                    t_img = make_transparent(img_raw)
                    out_name = f'extra_{item_id}.png'
                    t_img.save(os.path.join(trinkets_dir, out_name))
                    extracted_trinkets.append({
                        "id": f"extra_{item_id}",
                        "name": item_name,
                        "category": default_cat,
                        "src": f"assets/trinkets/{out_name}",
                        "width": t_img.width,
                        "height": t_img.height
                    })
                    print(f"Loaded trinket from {src_folder}: {item_name}")
                except Exception as e:
                    print(f"Error processing trinket {filename}: {e}")

    # Add standard base mockup trinkets
    trinket_definitions = [
        {"id": "ribbon_bow", "name": "Ribbon Bow", "box": (30, 30, 140, 150), "category": "Ribbons & Stars"},
        {"id": "green_clover", "name": "Green Clover", "box": (140, 40, 220, 145), "category": "Ribbons & Stars"},
        {"id": "teal_star", "name": "Teal Glitter Star", "box": (205, 110, 275, 195), "category": "Ribbons & Stars"},
        {"id": "orange_candy", "name": "Orange Candy", "box": (70, 150, 185, 205), "category": "Charms"},
        {"id": "pink_glitter_star", "name": "Pink Glitter Star", "box": (740, 110, 810, 195), "category": "Ribbons & Stars"},
        {"id": "red_strawberry", "name": "Red Strawberry", "box": (810, 35, 870, 115), "category": "Charms"},
        {"id": "yellow_star_pillow", "name": "Yellow Star Pillow", "box": (910, 40, 970, 115), "category": "Patches & Pins"},
        {"id": "blue_cassette", "name": "Blue Cassette Tape", "box": (870, 120, 955, 205), "category": "Charms"},
        {"id": "mirror", "name": "Vanity Mirror", "box": (690, 230, 795, 395), "category": "Accessories"},
        {"id": "tamagotchi", "name": "Sunflower Tamagotchi", "box": (820, 215, 960, 380), "category": "Accessories"},
        {"id": "beaded_bracelet", "name": "BFF Beaded Bracelet", "box": (710, 410, 795, 555), "category": "Accessories"},
        {"id": "heart_locket", "name": "Silver Heart Locket", "box": (810, 435, 940, 545), "category": "Accessories"},
        {"id": "lol_charm", "name": "LOL Phone Charm", "box": (675, 565, 755, 835), "category": "Charms"},
        {"id": "lipstick", "name": "Red Lipstick", "box": (780, 530, 830, 730), "category": "Accessories"},
        {"id": "smiley_face", "name": "Yellow Smiley Face", "box": (850, 575, 930, 675), "category": "Patches & Pins"},
        {"id": "glitter_flower", "name": "Turquoise Glitter Flower", "box": (840, 695, 915, 795), "category": "Ribbons & Stars"},
        {"id": "gold_key", "name": "Gold Key", "box": (930, 680, 970, 800), "category": "Charms"},
        {"id": "flip_phone", "name": "Pink Flip Phone", "box": (735, 720, 825, 875), "category": "Accessories"},
        {"id": "lip_gloss", "name": "Pink Lip Gloss", "box": (775, 820, 895, 980), "category": "Accessories"},
        {"id": "earphones", "name": "White Earphones", "box": (880, 835, 970, 955), "category": "Accessories"},
        {"id": "flower_crochet", "name": "Yellow Flower Brooch", "box": (45, 650, 100, 720), "category": "Patches & Pins"},
        {"id": "bear_patch", "name": "Teddy Bear Patch", "box": (95, 670, 150, 745), "category": "Patches & Pins"},
        {"id": "tulip_crochet", "name": "Oval Tulip Patch", "box": (160, 650, 260, 725), "category": "Patches & Pins"},
        {"id": "strawberry_patch", "name": "Strawberry Patch", "box": (60, 720, 105, 785), "category": "Patches & Pins"},
        {"id": "cherry_sticker", "name": "Bow Cherries Sticker", "box": (25, 800, 95, 895), "category": "Stickers"},
        {"id": "blue_star_face", "name": "Blue Smiley Star", "box": (110, 770, 170, 855), "category": "Stickers"},
        {"id": "frog_gift_patch", "name": "Frog with Gift Patch", "box": (170, 735, 255, 860), "category": "Patches & Pins"},
        {"id": "gold_glitter_star", "name": "Gold Glitter Star", "box": (80, 900, 130, 960), "category": "Ribbons & Stars"},
        {"id": "sky_stamp", "name": "Pastel Sky Stamp", "box": (140, 875, 205, 965), "category": "Stickers"},
        {"id": "cat_charm", "name": "Cat Star Charm", "box": (260, 780, 350, 965), "category": "Charms"},
        {"id": "ticket_admit_one", "name": "Pink Ticket", "box": (360, 905, 440, 970), "category": "Stickers"},
        {"id": "blue_twin_stars", "name": "Blue Twin Stars", "box": (465, 900, 545, 980), "category": "Ribbons & Stars"},
        {"id": "frog_head_patch", "name": "Green Frog Patch", "box": (570, 890, 645, 980), "category": "Patches & Pins"},
        {"id": "yellow_heart", "name": "Yellow Heart", "box": (660, 905, 720, 970), "category": "Stickers"}
    ]
    
    if os.path.exists(mockup_path):
        m_img = Image.open(mockup_path).convert('RGBA')
        mw, mh = m_img.size
        for item in trinket_definitions:
            x1_pct, y1_pct, x2_pct, y2_pct = item["box"]
            px1 = int(x1_pct / 1000.0 * mw)
            py1 = int(y1_pct / 1000.0 * mh)
            px2 = int(x2_pct / 1000.0 * mw)
            py2 = int(y2_pct / 1000.0 * mh)
            
            crop = m_img.crop((px1, py1, px2, py2))
            t_img = make_transparent(crop)
            out_filename = f'{item["id"]}.png'
            t_img.save(os.path.join(trinkets_dir, out_filename))
            extracted_trinkets.append({
                "id": item["id"],
                "name": item["name"],
                "category": item["category"],
                "src": f"assets/trinkets/{out_filename}",
                "width": t_img.width,
                "height": t_img.height
            })

    # Save assets metadata JSON
    metadata = {
        "title": "assets/title.png",
        "backgrounds": bg_paths,
        "trinkets": extracted_trinkets,
        "tinOverlay": "assets/tin_overlay.png",
        "topLidWindow": {"x": 215, "y": 60, "w": 550, "h": 365, "rx": 44},
        "bottomTubWindow": {"x": 215, "y": 485, "w": 550, "h": 430, "rx": 44}
    }
    
    metadata_path = os.path.join(assets_dir, 'assets.json')
    with open(metadata_path, 'w') as f:
        json.dump(metadata, f, indent=2)
    print(f"Successfully processed all assets! Total backgrounds: {len(bg_paths)}, Total trinkets: {len(extracted_trinkets)}")

if __name__ == '__main__':
    process_all_assets()
