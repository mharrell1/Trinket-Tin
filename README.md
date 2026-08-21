# 🎀 Build Your Own Trinket Tin 🎀

An interactive, high-resolution aesthetic web app that allows users to customize, mix-and-match, decorate, archive, and export personalized keepsake trinket tins. Now also installable and downloadable as a Progressive Web Application (PWA) on desktop and mobile devices!

![Build Your Own Trinket Tin](test_tin_alignment.png)

## 🌐 Live Google Cloud Site
Play with the live web application on Google Cloud:
👉 **[Build Your Own Trinket Tin Live App](https://storage.googleapis.com/trinket-tin-mharrell/index.html)**

---

## ✨ Features

- **📱 Installable Web App (PWA)**: Download Trinket Tin directly to your Mac Dock, Windows Start Menu, or iPhone/Android Home Screen for instant offline access and standalone window experience with a custom frog tin app icon.
- **🎨 Mix-and-Match Background Covers**: Select from 22 curated aesthetic cover patterns (pink, yellow, green, blue, and purple themes) or upload your own custom patterns for the top lid, bottom tub, or both.
- **✨ Drag & Drop Trinkets & Stickers**: Place, drag, rotate (90° or fine knob), scale, layer (bring forward/send backward), duplicate, and delete over 34 unique Y2K, cottagecore, and kawaii trinket stickers.
- **🪄 Automatic Client-Side Background Removal**: Upload any custom photo or graphic to instantly remove its outer background and convert it into a placeable sticker!
- **✂️ Position & Zoom Cropper**: Interactive modal to pan, zoom (100%–300%), and position custom uploaded cover patterns for both lid and tub.
- **💾 Design Archiving**: Save your trinket tin creations directly to your browser's local archive under custom names and load them back onto your canvas anytime.
- **🖼️ Dual PNG Export**: Export your creation as either:
  - **Tin Only**: A clean, high-resolution transparent PNG of just your decorated tin.
  - **Whole Scene**: A full 1024x723 composite picture featuring your decorated tin surrounded by scattered trinkets background artwork.

---

## 📲 How to Download & Install (PWA)

Trinket Tin is a full Progressive Web Application (PWA). You can install it on any device to use as a native app with offline support:

### 💻 Desktop (Chrome, Edge, Brave - Mac & Windows)
1. Open the [Live App](https://storage.googleapis.com/trinket-tin-mharrell/index.html) in your browser.
2. Click the **📲 Install App** button in the header toolbar, or click the **Install icon** in the right side of the browser address bar.
3. Click **Install** in the popup prompt.
4. Trinket Tin will launch in its own standalone window and be added to your Mac Dock / Launchpad or Windows Start Menu!

### 📱 iOS / iPhone / iPad (Safari)
1. Open the [Live App](https://storage.googleapis.com/trinket-tin-mharrell/index.html) in **Safari**.
2. Tap the **Share** button (the square icon with an arrow pointing up at the bottom of the screen).
3. Scroll down and tap **"Add to Home Screen"**.
4. Tap **Add** in the top right corner. The cute frog trinket tin app icon will now appear on your home screen!

### 🤖 Android (Chrome)
1. Open the [Live App](https://storage.googleapis.com/trinket-tin-mharrell/index.html) in **Chrome**.
2. Tap the **📲 Install App** button in the header or open the Chrome menu (three dots `⋮`) and tap **"Install app"** or **"Add to Home Screen"**.
3. Tap **Install** to add Trinket Tin to your app drawer and home screen.

---

## 🛠️ Technology Stack

- **Core**: HTML5, Vanilla JavaScript (ES6+), Progressive Web App (PWA) Manifest & Service Worker
- **Styling**: Modern CSS3 (CSS Variables, Flexbox, CSS Grid, Glassmorphism, Micro-animations)
- **Canvas API**: High-resolution 980x980 HTML5 2D Canvas rendering engine
- **Storage**: Browser LocalStorage API & Cache API for offline persistence
- **Cloud Hosting**: Google Cloud Run & Google Cloud Storage

---

## 📁 Repository Structure

```
├── index.html              # Main application markup & modal structures
├── style.css               # Design system & responsive layout styling
├── app.js                  # Canvas engine, state management, PWA install handlers
├── sw.js                   # Service Worker for offline asset caching
├── manifest.webmanifest    # PWA Web App Manifest
├── assets/                 # App assets & catalog
│   ├── icons/              # Multi-resolution PWA app icons & favicons
│   ├── assets.json         # Master asset catalog metadata
│   ├── empty_tin_base.png  # Base interior tin image
│   ├── tin_overlay.png     # Metallic rim overlay frame
│   ├── page_background.png # Base page scattered trinket background
│   ├── backgrounds/        # 22 default background cover tiles
│   └── trinkets/           # 34 default trinket sticker PNGs
├── Dockerfile              # Container definition for Cloud Run
├── nginx.conf              # Production Nginx web server configuration
└── README.md               # Documentation & setup guide
```

---

## 🚀 Getting Started Locally

1. **Clone the Repository**:
   ```bash
   git clone https://github.com/mharrell1/Trinket-Tin.git
   cd Trinket-Tin
   ```

2. **Run Locally**:
   You can serve the static directory using any HTTP server:
   ```bash
   # Python 3
   python3 -m http.server 8000
   ```
   Open `http://localhost:8000` in your web browser.

---

## 📄 License
Created with ❤️ for trinket lovers and creative tin decorators!
