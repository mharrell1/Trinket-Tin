document.addEventListener('DOMContentLoaded', () => {
  // Global State
  let assetsData = null;
  
  // Independent Top and Bottom Background State
  let activeTopBgImage = null;
  let activeTopBgPath = null;
  let activeBotBgImage = null;
  let activeBotBgPath = null;
  let bgTargetMode = 'both'; // 'both', 'top', 'bottom'
  
  const preloadedImages = {};
  
  // Interactive Objects List
  let canvasObjects = [];
  let selectedObjectIndex = -1;
  
  // History Undo/Redo
  const historyStack = [];
  let historyIndex = -1;
  const MAX_HISTORY = 30;
  
  // Canvas Elements (980x980 resolution)
  const canvas = document.getElementById('tin-canvas');
  const ctx = canvas.getContext('2d');
  const canvasWrapper = document.getElementById('tin-canvas-wrapper');
  const floatingToolbar = document.getElementById('floating-toolbar');
  
  // UI Elements
  const bgGrid = document.getElementById('bg-grid');
  const bgTargetSelector = document.getElementById('bg-target-selector');
  const trinketGrid = document.getElementById('trinket-grid');
  const categoryTabs = document.getElementById('category-tabs');
  const btnUndo = document.getElementById('btn-undo');
  const btnRedo = document.getElementById('btn-redo');
  const btnClear = document.getElementById('btn-clear');
  const btnExport = document.getElementById('btn-export');
  const btnRemoveTopBg = document.getElementById('btn-remove-top-bg');
  const btnRemoveBotBg = document.getElementById('btn-remove-bot-bg');
  
  // Floating Toolbar Buttons
  const ftDup = document.getElementById('ft-dup');
  const ftFront = document.getElementById('ft-front');
  const ftBack = document.getElementById('ft-back');
  const ftRotate = document.getElementById('ft-rotate');
  const ftDel = document.getElementById('ft-del');

  // Modal Elements
  const exportModal = document.getElementById('export-modal');
  const modalClose = document.getElementById('modal-close');
  const exportPreviewImg = document.getElementById('export-preview-img');
  const downloadLink = document.getElementById('download-link');

  // Canvas Dimensions
  const CANVAS_WIDTH = 980;
  const CANVAS_HEIGHT = 980;

  // Interaction State
  let isInteracting = false;
  let interactionType = null; // 'move', 'scale-tl', 'scale-tr', 'scale-bl', 'scale-br', 'rotate'
  let dragStartX = 0;
  let dragStartY = 0;
  let initialObjState = null;

  const STORAGE_KEY_CUSTOM_BGS = 'trinket_tin_custom_bgs_v1';
  const STORAGE_KEY_CUSTOM_STICKERS = 'trinket_tin_custom_stickers_v1';

  function saveCustomAssetsToStorage() {
    try {
      const customBgs = assetsData.backgrounds.filter(b => typeof b === 'object' && b.id && b.id.startsWith('custom_bg_'));
      localStorage.setItem(STORAGE_KEY_CUSTOM_BGS, JSON.stringify(customBgs));

      const customStickers = assetsData.trinkets.filter(t => t.category === 'Custom' || (t.id && t.id.startsWith('custom_sticker_')));
      localStorage.setItem(STORAGE_KEY_CUSTOM_STICKERS, JSON.stringify(customStickers));
    } catch (e) {
      console.warn('LocalStorage save limit reached or unavailable:', e);
    }
  }

  function loadCustomAssetsFromStorageSync() {
    try {
      const savedBgs = localStorage.getItem(STORAGE_KEY_CUSTOM_BGS);
      if (savedBgs) {
        const customBgs = JSON.parse(savedBgs);
        for (const bg of customBgs) {
          if (bg && bg.full && !assetsData.backgrounds.some(existing => existing.id === bg.id)) {
            assetsData.backgrounds.push(bg);
            preloadImage(bg.full);
            if (bg.icon) preloadImage(bg.icon);
          }
        }
      }

      const savedStickers = localStorage.getItem(STORAGE_KEY_CUSTOM_STICKERS);
      if (savedStickers) {
        const customStickers = JSON.parse(savedStickers);
        for (const sticker of customStickers) {
          if (sticker && sticker.src && !assetsData.trinkets.some(existing => existing.id === sticker.id)) {
            assetsData.trinkets.push(sticker);
            preloadImage(sticker.src);
          }
        }
      }

      const bgBadge = document.getElementById('bg-count-badge');
      if (bgBadge) bgBadge.textContent = `${assetsData.backgrounds.length} Tiles`;
      const trinketBadge = document.getElementById('trinket-count-badge');
      if (trinketBadge) trinketBadge.textContent = `${assetsData.trinkets.length} Items`;
    } catch (e) {
      console.warn('Failed to load custom assets from storage:', e);
    }
  }

  // Initialize App
  async function init() {
    try {
      const response = await fetch('assets/assets.json');
      assetsData = await response.json();
      
      // Critical: Await preloading empty tin base & metallic overlay frame FIRST
      const baseKey = assetsData.emptyTinBase || 'assets/empty_tin_base.png';
      const overlayKey = assetsData.tinOverlay || 'assets/tin_overlay.png';
      
      await Promise.all([
        preloadImage(baseKey),
        preloadImage(overlayKey)
      ]);

      // Load saved custom uploaded backgrounds and custom stickers from LocalStorage
      try {
        loadCustomAssetsFromStorageSync();
      } catch (e) {
        console.warn('Storage load failed, continuing with defaults:', e);
      }

      renderBackgroundGrid();
      renderTrinketsGrid('All');
      setupEventListeners();
      
      try {
        updateArchiveBadge();
      } catch (e) {}

      saveState();
      renderCanvas();

      // Asynchronous background preloading of covers and trinket icons
      for (const bgItem of assetsData.backgrounds) {
        const fullPath = typeof bgItem === 'string' ? bgItem : bgItem.full;
        const iconPath = typeof bgItem === 'string' ? bgItem : (bgItem.icon || bgItem.full);
        preloadImage(fullPath);
        preloadImage(iconPath);
      }
      
      for (const trinket of assetsData.trinkets) {
        preloadImage(trinket.src);
      }
      // Check for deep links / shortcut URLs (e.g. ?view=archive)
      if (window.location.search.includes('view=archive')) {
        setTimeout(openArchiveModal, 300);
      }
    } catch (err) {
      console.error('Failed to initialize Trinket Tin app:', err);
    }
  }

  function preloadImage(src) {
    return new Promise((resolve) => {
      if (!src) {
        resolve(null);
        return;
      }
      if (preloadedImages[src]) {
        resolve(preloadedImages[src]);
        return;
      }
      const img = new Image();
      let resolved = false;

      const finish = (result) => {
        if (resolved) return;
        resolved = true;
        if (result) preloadedImages[src] = result;
        resolve(result);
      };

      let timer = setTimeout(() => {
        finish(img.complete && img.naturalWidth ? img : null);
      }, 1500);

      img.onload = () => {
        finish(img);
        renderCanvas();
      };
      img.onerror = () => finish(null);
      img.src = src;

      if (img.complete && img.naturalWidth) {
        finish(img);
      }
    });
  }

  // Render Background Patterns Palette
  function renderBackgroundGrid() {
    bgGrid.innerHTML = '';
    assetsData.backgrounds.forEach((bgItem) => {
      const fullPath = typeof bgItem === 'string' ? bgItem : bgItem.full;
      const iconPath = typeof bgItem === 'string' ? bgItem : (bgItem.icon || bgItem.full);
      
      const card = document.createElement('div');
      
      const isTop = activeTopBgPath === fullPath;
      const isBot = activeBotBgPath === fullPath;
      
      let activeClass = '';
      if (isTop && isBot) activeClass = ' active-both';
      else if (isTop) activeClass = ' active-top';
      else if (isBot) activeClass = ' active-bot';

      card.className = 'bg-card' + activeClass;
      card.style.backgroundImage = `url('${iconPath}')`;
      card.setAttribute('draggable', 'true');
      card.dataset.bgPath = fullPath;

      // Add Edit and Delete action buttons for custom uploaded background covers
      const isCustomBg = typeof bgItem === 'object' && (bgItem.id?.startsWith('custom_bg_') || bgItem.rawUncropped);
      if (isCustomBg) {
        const actionsContainer = document.createElement('div');
        actionsContainer.className = 'bg-card-actions';

        const editBtn = document.createElement('button');
        editBtn.className = 'bg-card-action-btn edit-btn';
        editBtn.title = 'Edit / Reposition';
        editBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`;
        editBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const rawImg = bgItem.rawUncropped ? await preloadImage(bgItem.rawUncropped) : await preloadImage(fullPath);
          if (rawImg) openBgCropModal(rawImg, bgTargetMode, bgItem);
        });

        const delBtn = document.createElement('button');
        delBtn.className = 'bg-card-action-btn del-btn';
        delBtn.title = 'Delete Custom Background';
        delBtn.innerHTML = `&times;`;
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          assetsData.backgrounds = assetsData.backgrounds.filter(b => b !== bgItem);
          if (activeTopBgPath === fullPath) {
            activeTopBgPath = null;
            activeTopBgImage = null;
          }
          if (activeBotBgPath === fullPath) {
            activeBotBgPath = null;
            activeBotBgImage = null;
          }
          const bgBadge = document.getElementById('bg-count-badge');
          if (bgBadge) bgBadge.textContent = `${assetsData.backgrounds.length} Tiles`;
          saveCustomAssetsToStorage();
          renderBackgroundGrid();
          saveState();
          renderCanvas();
        });

        actionsContainer.appendChild(editBtn);
        actionsContainer.appendChild(delBtn);
        card.appendChild(actionsContainer);
      }
      
      card.addEventListener('click', () => setBackgroundPattern(fullPath, bgTargetMode));
      card.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'background', path: fullPath }));
      });

      bgGrid.appendChild(card);
    });
  }

  // Set Active Background Pattern (Target: 'both', 'top', 'bottom')
  async function setBackgroundPattern(bgPath, target = 'both') {
    const loadedImg = bgPath ? await preloadImage(bgPath) : null;

    if (target === 'both') {
      activeTopBgImage = loadedImg;
      activeTopBgPath = bgPath;
      activeBotBgImage = loadedImg;
      activeBotBgPath = bgPath;
    } else if (target === 'top') {
      activeTopBgImage = loadedImg;
      activeTopBgPath = bgPath;
    } else if (target === 'bottom') {
      activeBotBgImage = loadedImg;
      activeBotBgPath = bgPath;
    }

    renderBackgroundGrid();
    saveState();
    renderCanvas();
  }

  // Render Trinkets Drawer Palette
  function renderTrinketsGrid(category) {
    trinketGrid.innerHTML = '';
    const filtered = category === 'All' 
      ? assetsData.trinkets 
      : assetsData.trinkets.filter(t => t.category === category);

    filtered.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'trinket-item';
      card.title = `${item.name} (${item.category})`;
      card.setAttribute('draggable', 'true');
      
      const img = document.createElement('img');
      img.src = item.src;
      img.alt = item.name;
      card.appendChild(img);

      card.addEventListener('click', () => {
        addTrinketToCanvas(item);
      });

      card.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'trinket', item }));
      });

      trinketGrid.appendChild(card);
    });
  }

  // Add Trinket Object to Canvas
  function addTrinketToCanvas(item, dropX = CANVAS_WIDTH / 2, dropY = CANVAS_HEIGHT / 2) {
    const imgObj = preloadedImages[item.src];
    const defaultScale = Math.min(100 / (imgObj ? imgObj.width : 80), 100 / (imgObj ? imgObj.height : 80), 1.0);
    const width = (imgObj ? imgObj.width : 80) * defaultScale;
    const height = (imgObj ? imgObj.height : 80) * defaultScale;

    const newObj = {
      id: item.id + '_' + Date.now(),
      src: item.src,
      name: item.name,
      x: dropX,
      y: dropY,
      width: width,
      height: height,
      rotation: 0,
      scaleX: 1,
      scaleY: 1
    };

    canvasObjects.push(newObj);
    selectedObjectIndex = canvasObjects.length - 1;
    saveState();
    renderCanvas();
  }

  // Main Canvas Render Pipeline
  function renderCanvas() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Window Cutout Regions from assets.json
    const topWin = assetsData ? assetsData.topLidWindow : { x: 215, y: 58, w: 550, h: 360, rx: 58 };
    const botWin = assetsData ? assetsData.bottomTubWindow : { x: 215, y: 456, w: 550, h: 450, rx: 58 };

    // Layer 0: Always draw the full empty tin base (grey interior always visible)
    const emptyTinBase = preloadedImages[assetsData ? assetsData.emptyTinBase : 'assets/empty_tin_base.png'];
    if (emptyTinBase) {
      ctx.drawImage(emptyTinBase, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }

    // Layer 1: Background Cover Fills (drawn inside clipped window regions, over the grey interior)
    if (activeTopBgImage) {
      drawWindowBackground(activeTopBgImage, topWin);
    }
    if (activeBotBgImage) {
      drawWindowBackground(activeBotBgImage, botWin);
    }

    // Layer 2: Tin Overlay Frame (metallic rim + hinge on top, transparent over cavity areas)
    const tinOverlay = preloadedImages[assetsData ? assetsData.tinOverlay : 'assets/tin_overlay.png'];
    if (tinOverlay) {
      ctx.drawImage(tinOverlay, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }

    // Layer 2: Placed Interactive Stickers & Trinkets (Clean alpha transparent)
    canvasObjects.forEach((obj) => {
      const img = preloadedImages[obj.src];
      if (!img) return;

      ctx.save();
      ctx.translate(obj.x, obj.y);
      ctx.rotate((obj.rotation * Math.PI) / 180);
      ctx.scale(obj.scaleX, obj.scaleY);
      
      ctx.drawImage(img, -obj.width / 2, -obj.height / 2, obj.width, obj.height);
      ctx.restore();
    });

    // Layer 3: Canva-Style Bounding Box & Handles for Selected Item
    if (selectedObjectIndex >= 0 && selectedObjectIndex < canvasObjects.length) {
      const selObj = canvasObjects[selectedObjectIndex];
      drawSelectionBoundingBox(selObj);
      updateFloatingToolbarPosition(selObj);
    } else {
      floatingToolbar.classList.add('hidden');
    }

    updateUndoRedoButtons();
  }

  // Draw Background Image inside a single window rect with full edge coverage
  function drawWindowBackground(bgImg, rect) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, rect.rx);
    ctx.clip();

    const bgAspect = bgImg.width / bgImg.height;
    const rectAspect = rect.w / rect.h;
    let drawW, drawH, drawX, drawY;

    if (bgAspect > rectAspect) {
      drawH = rect.h;
      drawW = rect.h * bgAspect;
      drawX = rect.x - (drawW - rect.w) / 2;
      drawY = rect.y;
    } else {
      drawW = rect.w;
      drawH = rect.w / bgAspect;
      drawX = rect.x;
      drawY = rect.y - (drawH - rect.h) / 2;
    }

    ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);
    ctx.restore();
  }

  // Draw Canva Bounding Box Controls
  function drawSelectionBoundingBox(obj) {
    ctx.save();
    ctx.translate(obj.x, obj.y);
    ctx.rotate((obj.rotation * Math.PI) / 180);

    const hw = obj.width / 2;
    const hh = obj.height / 2;

    // Selection Outline
    ctx.strokeStyle = '#ff75a0';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(-hw, -hh, obj.width, obj.height);
    ctx.setLineDash([]);

    // Corner Scale Handles
    const handleSize = 10;
    const corners = [
      { x: -hw, y: -hh, type: 'tl' },
      { x: hw, y: -hh, type: 'tr' },
      { x: -hw, y: hh, type: 'bl' },
      { x: hw, y: hh, type: 'br' }
    ];

    corners.forEach((c) => {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ff75a0';
      ctx.lineWidth = 2;
      ctx.fillRect(c.x - handleSize / 2, c.y - handleSize / 2, handleSize, handleSize);
      ctx.strokeRect(c.x - handleSize / 2, c.y - handleSize / 2, handleSize, handleSize);
    });

    // Top Rotation Knob & Line Stem
    const rotStemLength = 24;
    ctx.beginPath();
    ctx.moveTo(0, -hh);
    ctx.lineTo(0, -hh - rotStemLength);
    ctx.strokeStyle = '#ff75a0';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -hh - rotStemLength, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#ff75a0';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  // Position Floating Action Toolbar Above Active Bounding Box
  function updateFloatingToolbarPosition(obj) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / CANVAS_WIDTH;
    const scaleY = rect.height / CANVAS_HEIGHT;

    const canvasTopPx = obj.y * scaleY;
    const canvasLeftPx = obj.x * scaleX;

    floatingToolbar.style.left = `${canvasLeftPx}px`;
    floatingToolbar.style.top = `${canvasTopPx - (obj.height / 2 * scaleY) - 32}px`;
    floatingToolbar.classList.remove('hidden');
  }

  // Mouse / Touch Event Coordinates
  function getCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  // Handle Hit Testing
  function getHitHandle(pos, obj) {
    if (!obj) return null;

    const dx = pos.x - obj.x;
    const dy = pos.y - obj.y;
    const rad = (-obj.rotation * Math.PI) / 180;
    const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const ly = dx * Math.sin(rad) + dy * Math.cos(rad);

    const hw = obj.width / 2;
    const hh = obj.height / 2;
    const hSize = 14;

    if (Math.hypot(lx - 0, ly - (-hh - 24)) <= 12) return 'rotate';

    if (Math.abs(lx - (-hw)) <= hSize && Math.abs(ly - (-hh)) <= hSize) return 'scale-tl';
    if (Math.abs(lx - hw) <= hSize && Math.abs(ly - (-hh)) <= hSize) return 'scale-tr';
    if (Math.abs(lx - (-hw)) <= hSize && Math.abs(ly - hh) <= hSize) return 'scale-bl';
    if (Math.abs(lx - hw) <= hSize && Math.abs(ly - hh) <= hSize) return 'scale-br';

    if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) return 'move';

    return null;
  }

  function handlePointerDown(e) {
    const pos = getCanvasCoords(e);
    
    if (selectedObjectIndex >= 0) {
      const activeObj = canvasObjects[selectedObjectIndex];
      const hit = getHitHandle(pos, activeObj);
      if (hit) {
        isInteracting = true;
        interactionType = hit;
        dragStartX = pos.x;
        dragStartY = pos.y;
        initialObjState = { ...activeObj };
        return;
      }
    }

    let foundIndex = -1;
    for (let i = canvasObjects.length - 1; i >= 0; i--) {
      const hit = getHitHandle(pos, canvasObjects[i]);
      if (hit === 'move') {
        foundIndex = i;
        break;
      }
    }

    selectedObjectIndex = foundIndex;
    if (selectedObjectIndex >= 0) {
      isInteracting = true;
      interactionType = 'move';
      dragStartX = pos.x;
      dragStartY = pos.y;
      initialObjState = { ...canvasObjects[selectedObjectIndex] };
    }
    renderCanvas();
  }

  function handlePointerMove(e) {
    const pos = getCanvasCoords(e);

    if (!isInteracting) {
      if (selectedObjectIndex >= 0) {
        const hit = getHitHandle(pos, canvasObjects[selectedObjectIndex]);
        if (hit === 'rotate') canvas.style.cursor = 'grab';
        else if (hit === 'scale-tl' || hit === 'scale-br') canvas.style.cursor = 'nwse-resize';
        else if (hit === 'scale-tr' || hit === 'scale-bl') canvas.style.cursor = 'nesw-resize';
        else if (hit === 'move') canvas.style.cursor = 'move';
        else canvas.style.cursor = 'default';
      } else {
        canvas.style.cursor = 'default';
      }
      return;
    }

    const selObj = canvasObjects[selectedObjectIndex];
    if (!selObj) return;

    if (interactionType === 'move') {
      selObj.x = initialObjState.x + (pos.x - dragStartX);
      selObj.y = initialObjState.y + (pos.y - dragStartY);
    } else if (interactionType === 'rotate') {
      const angleRad = Math.atan2(pos.y - selObj.y, pos.x - selObj.x);
      let angleDeg = (angleRad * 180) / Math.PI + 90;
      selObj.rotation = (angleDeg + 360) % 360;
    } else if (interactionType.startsWith('scale-')) {
      const dx = pos.x - initialObjState.x;
      const dy = pos.y - initialObjState.y;
      const dist = Math.hypot(dx, dy);
      const initialDist = Math.hypot(dragStartX - initialObjState.x, dragStartY - initialObjState.y);
      const scaleFactor = Math.max(0.2, dist / (initialDist || 1));

      selObj.width = Math.max(24, initialObjState.width * scaleFactor);
      selObj.height = Math.max(24, initialObjState.height * scaleFactor);
    }

    renderCanvas();
  }

  function handlePointerUp() {
    if (isInteracting) {
      isInteracting = false;
      interactionType = null;
      saveState();
    }
  }

  function setupEventListeners() {
    canvas.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('mousemove', handlePointerMove);
    window.addEventListener('mouseup', handlePointerUp);

    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) handlePointerDown(e.touches[0]);
    });
    window.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1) handlePointerMove(e.touches[0]);
    });
    window.addEventListener('touchend', handlePointerUp);

    // Target Compartment Selector Mode
    bgTargetSelector.addEventListener('click', (e) => {
      const btn = e.target.closest('.target-btn');
      if (!btn) return;
      bgTargetSelector.querySelectorAll('.target-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      bgTargetMode = btn.dataset.target;
    });

    // Drag and Drop onto Canvas
    canvasWrapper.addEventListener('dragover', (e) => e.preventDefault());
    canvasWrapper.addEventListener('drop', (e) => {
      e.preventDefault();
      const pos = getCanvasCoords(e);
      try {
        const data = JSON.parse(e.dataTransfer.getData('text/plain'));
        if (data.type === 'background') {
          const dropTarget = pos.y < 370 ? 'top' : 'bottom';
          setBackgroundPattern(data.path, dropTarget);
        } else if (data.type === 'trinket') {
          addTrinketToCanvas(data.item, pos.x, pos.y);
        }
      } catch (err) {
        console.warn('Drop payload error:', err);
      }
    });

    if (categoryTabs) {
      categoryTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('.tab-btn');
        if (!btn) return;
        categoryTabs.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderTrinketsGrid(btn.dataset.cat);
      });
    }

    if (btnUndo) btnUndo.addEventListener('click', undo);
    if (btnRedo) btnRedo.addEventListener('click', redo);
    if (btnClear) btnClear.addEventListener('click', clearCanvas);
    if (btnExport) btnExport.addEventListener('click', openExportModal);
    if (btnRemoveTopBg) btnRemoveTopBg.addEventListener('click', () => setBackgroundPattern(null, 'top'));
    if (btnRemoveBotBg) btnRemoveBotBg.addEventListener('click', () => setBackgroundPattern(null, 'bottom'));

    const btnSaveDesign = document.getElementById('btn-save-design');
    const btnOpenArchive = document.getElementById('btn-open-archive');
    const archiveModalClose = document.getElementById('archive-modal-close');
    const btnCloseArchive = document.getElementById('btn-close-archive');
    const archiveModal = document.getElementById('archive-modal');

    if (btnSaveDesign) btnSaveDesign.addEventListener('click', saveDesignToArchive);
    if (btnOpenArchive) btnOpenArchive.addEventListener('click', openArchiveModal);
    if (archiveModalClose) archiveModalClose.addEventListener('click', closeArchiveModal);
    if (btnCloseArchive) btnCloseArchive.addEventListener('click', closeArchiveModal);
    if (archiveModal) {
      archiveModal.addEventListener('click', (e) => {
        if (e.target === archiveModal) closeArchiveModal();
      });
    }

    // --- PWA Installation & Offline Support ---
    let deferredInstallPrompt = null;
    const btnInstallApp = document.getElementById('btn-install-app');
    const installGuideModal = document.getElementById('install-guide-modal');
    const installModalClose = document.getElementById('install-modal-close');
    const btnCloseInstallModal = document.getElementById('btn-close-install-modal');
    const installPlatformTabs = document.getElementById('install-platform-tabs');
    const guideDesktop = document.getElementById('guide-desktop');
    const guideMobile = document.getElementById('guide-mobile');

    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

    function openInstallGuideModal(preferMobile = false) {
      if (installPlatformTabs && guideDesktop && guideMobile) {
        const desktopTab = document.getElementById('tab-inst-desktop');
        const mobileTab = document.getElementById('tab-inst-mobile');
        if (preferMobile || isIos) {
          desktopTab?.classList.remove('active');
          mobileTab?.classList.add('active');
          guideDesktop.classList.add('hidden');
          guideMobile.classList.remove('hidden');
        } else {
          desktopTab?.classList.add('active');
          mobileTab?.classList.remove('active');
          guideDesktop.classList.remove('hidden');
          guideMobile.classList.add('hidden');
        }
      }
      if (installGuideModal) installGuideModal.classList.remove('hidden');
    }

    function closeInstallGuideModal() {
      if (installGuideModal) installGuideModal.classList.add('hidden');
    }

    if (installModalClose) installModalClose.addEventListener('click', closeInstallGuideModal);
    if (btnCloseInstallModal) btnCloseInstallModal.addEventListener('click', closeInstallGuideModal);
    if (installGuideModal) {
      installGuideModal.addEventListener('click', (e) => {
        if (e.target === installGuideModal) closeInstallGuideModal();
      });
    }

    if (installPlatformTabs) {
      installPlatformTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('.tab-btn');
        if (!btn) return;
        const platform = btn.dataset.platform;
        installPlatformTabs.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
        if (platform === 'mobile') {
          guideDesktop?.classList.add('hidden');
          guideMobile?.classList.remove('hidden');
        } else {
          guideDesktop?.classList.remove('hidden');
          guideMobile?.classList.add('hidden');
        }
      });
    }

    if (isStandalone) {
      if (btnInstallApp) btnInstallApp.classList.add('hidden');
    } else {
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
      });
    }

    if (btnInstallApp) {
      btnInstallApp.addEventListener('click', async () => {
        if (deferredInstallPrompt) {
          deferredInstallPrompt.prompt();
          const { outcome } = await deferredInstallPrompt.userChoice;
          if (outcome === 'accepted') {
            btnInstallApp.classList.add('hidden');
          }
          deferredInstallPrompt = null;
        } else {
          openInstallGuideModal(isIos);
        }
      });
    }

    window.addEventListener('appinstalled', () => {
      if (btnInstallApp) btnInstallApp.classList.add('hidden');
      deferredInstallPrompt = null;
      closeInstallGuideModal();
    });

    const toggleLeftBtn = document.getElementById('toggle-left-sidebar');
    const toggleRightBtn = document.getElementById('toggle-right-sidebar');
    const leftSidebar = document.querySelector('.left-sidebar');
    const rightSidebar = document.querySelector('.right-sidebar');

    if (toggleLeftBtn && leftSidebar) {
      toggleLeftBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        leftSidebar.classList.toggle('collapsed');
      });
    }

    if (toggleRightBtn && rightSidebar) {
      toggleRightBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        rightSidebar.classList.toggle('collapsed');
      });
    }

    if (ftDup) ftDup.addEventListener('click', duplicateSelected);
    if (ftFront) ftFront.addEventListener('click', bringSelectedToFront);
    if (ftBack) ftBack.addEventListener('click', sendSelectedToBack);
    if (ftRotate) ftRotate.addEventListener('click', rotateSelected90);
    if (ftDel) ftDel.addEventListener('click', deleteSelected);

    if (modalClose && exportModal) modalClose.addEventListener('click', () => exportModal.classList.add('hidden'));
    if (exportModal) {
      exportModal.addEventListener('click', (e) => {
        if (e.target === exportModal) exportModal.classList.add('hidden');
      });
    }

    // Custom Background Upload
    const customBgInput = document.getElementById('custom-bg-input');
    if (customBgInput) {
      customBgInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (evt) => {
          const fullDataUrl = evt.target.result;
          const img = await preloadImage(fullDataUrl);
          if (!img) return;

          // Open interactive crop & position modal for perfect placement
          openBgCropModal(img, bgTargetMode);
          customBgInput.value = '';
        };
        reader.readAsDataURL(file);
      });
    }

    // Crop Modal Controls
    const bgCropModal = document.getElementById('bg-crop-modal');
    const bgCropClose = document.getElementById('bg-crop-close');
    const btnCancelCrop = document.getElementById('btn-cancel-crop');
    const btnApplyCrop = document.getElementById('btn-apply-crop');
    const cropZoomSlider = document.getElementById('crop-zoom-slider');
    const cropZoomVal = document.getElementById('crop-zoom-val');
    const cropPreviewBox = document.getElementById('crop-preview-box');
    const modalBgTargetSelector = document.getElementById('modal-bg-target-selector');

    if (bgCropClose) bgCropClose.addEventListener('click', () => bgCropModal.classList.add('hidden'));
    if (btnCancelCrop) btnCancelCrop.addEventListener('click', () => bgCropModal.classList.add('hidden'));

    if (cropZoomSlider) {
      cropZoomSlider.addEventListener('input', (e) => {
        cropScale = parseFloat(e.target.value) / 100;
        if (cropZoomVal) cropZoomVal.textContent = `${e.target.value}%`;
        renderCropPreview();
      });
    }

    if (modalBgTargetSelector) {
      modalBgTargetSelector.addEventListener('click', (e) => {
        const btn = e.target.closest('.target-btn');
        if (!btn) return;
        modalBgTargetSelector.querySelectorAll('.target-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        cropTarget = btn.dataset.target;
      });
    }

    if (cropPreviewBox) {
      cropPreviewBox.addEventListener('mousedown', (e) => {
        isDraggingCrop = true;
        cropDragStartX = e.clientX - cropOffsetX;
        cropDragStartY = e.clientY - cropOffsetY;
      });

      window.addEventListener('mousemove', (e) => {
        if (!isDraggingCrop) return;
        cropOffsetX = e.clientX - cropDragStartX;
        cropOffsetY = e.clientY - cropDragStartY;
        renderCropPreview();
      });

      window.addEventListener('mouseup', () => {
        isDraggingCrop = false;
      });
    }

    if (btnApplyCrop) {
      btnApplyCrop.addEventListener('click', async () => {
        const croppedFullDataUrl = generateCroppedBgDataUrl();
        if (!croppedFullDataUrl) return;

        const img = await preloadImage(croppedFullDataUrl);
        const iconDataUrl = createCroppedBgIcon(img);
        await preloadImage(iconDataUrl);

        if (editingBgItem) {
          editingBgItem.full = croppedFullDataUrl;
          editingBgItem.icon = iconDataUrl;
          editingBgItem.cropScale = cropScale;
          editingBgItem.cropOffsetX = cropOffsetX;
          editingBgItem.cropOffsetY = cropOffsetY;
          editingBgItem.cropTarget = cropTarget;
        } else {
          const newBgItem = {
            id: 'custom_bg_' + Date.now(),
            full: croppedFullDataUrl,
            icon: iconDataUrl,
            rawUncropped: cropModalImg ? cropModalImg.src : croppedFullDataUrl,
            cropScale: cropScale,
            cropOffsetX: cropOffsetX,
            cropOffsetY: cropOffsetY,
            cropTarget: cropTarget
          };
          assetsData.backgrounds.push(newBgItem);
        }

        const bgBadge = document.getElementById('bg-count-badge');
        if (bgBadge) bgBadge.textContent = `${assetsData.backgrounds.length} Tiles`;

        saveCustomAssetsToStorage();
        setBackgroundPattern(croppedFullDataUrl, cropTarget);
        if (bgCropModal) bgCropModal.classList.add('hidden');
        editingBgItem = null;
      });
    }

    // Custom Sticker Creation with Background Removal
    const customStickerInput = document.getElementById('custom-sticker-input');
    if (customStickerInput) {
      customStickerInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (evt) => {
          const rawDataUrl = evt.target.result;
          const rawImg = await preloadImage(rawDataUrl);
          if (!rawImg) return;

          // Remove background and crop
          const cleanedDataUrl = removeBackgroundFromImage(rawImg);
          const cleanImg = await preloadImage(cleanedDataUrl);
          if (!cleanImg) return;

          const newSticker = {
            id: 'custom_sticker_' + Date.now(),
            name: file.name.replace(/\.[^/.]+$/, "") || 'Custom Sticker',
            category: 'Custom',
            src: cleanedDataUrl,
            width: cleanImg.width,
            height: cleanImg.height
          };

          assetsData.trinkets.push(newSticker);
          const trinketBadge = document.getElementById('trinket-count-badge');
          if (trinketBadge) trinketBadge.textContent = `${assetsData.trinkets.length} Items`;

          saveCustomAssetsToStorage();

          // Immediately add to canvas and switch drawer tab to Custom
          addTrinketToCanvas(newSticker);

          categoryTabs.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
          const customTab = categoryTabs.querySelector('.tab-btn[data-cat="Custom"]');
          if (customTab) customTab.classList.add('active');
          renderTrinketsGrid('Custom');

          customStickerInput.value = '';
        };
        reader.readAsDataURL(file);
      });
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedObjectIndex >= 0 && document.activeElement.tagName !== 'INPUT') {
          deleteSelected();
        }
      } else if (e.key === 'Escape') {
        selectedObjectIndex = -1;
        renderCanvas();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
        redo();
      }
    });
  }

  // Interactive Crop & Position Modal Functions
  let cropModalImg = null;
  let editingBgItem = null;
  let cropScale = 1.0;
  let cropOffsetX = 0;
  let cropOffsetY = 0;
  let cropTarget = 'both';
  let isDraggingCrop = false;
  let cropDragStartX = 0;
  let cropDragStartY = 0;

  function openBgCropModal(img, defaultTarget = 'both', bgItemToEdit = null) {
    cropModalImg = img;
    editingBgItem = bgItemToEdit;

    if (bgItemToEdit) {
      cropScale = bgItemToEdit.cropScale || 1.0;
      cropOffsetX = bgItemToEdit.cropOffsetX || 0;
      cropOffsetY = bgItemToEdit.cropOffsetY || 0;
      cropTarget = bgItemToEdit.cropTarget || defaultTarget;
    } else {
      cropScale = 1.0;
      cropOffsetX = 0;
      cropOffsetY = 0;
      cropTarget = defaultTarget;
    }

    const zoomSlider = document.getElementById('crop-zoom-slider');
    const zoomVal = document.getElementById('crop-zoom-val');
    const zoomPct = Math.round(cropScale * 100);
    if (zoomSlider) zoomSlider.value = zoomPct;
    if (zoomVal) zoomVal.textContent = `${zoomPct}%`;

    const modalTargetSelector = document.getElementById('modal-bg-target-selector');
    if (modalTargetSelector) {
      modalTargetSelector.querySelectorAll('.target-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.target === cropTarget);
      });
    }

    const bgCropModal = document.getElementById('bg-crop-modal');
    if (bgCropModal) bgCropModal.classList.remove('hidden');

    renderCropPreview();
  }

  function renderCropPreview() {
    const canvas = document.getElementById('crop-preview-canvas');
    if (!canvas || !cropModalImg) return;
    const ctx = canvas.getContext('2d');
    const cw = canvas.width;
    const ch = canvas.height;

    ctx.clearRect(0, 0, cw, ch);

    // Draw cover shape boundary (rounded rectangle)
    const rx = 36;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(10, 10, cw - 20, ch - 20, rx);
    ctx.clip();

    // Fill background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);

    // Draw image transformed by scale and offset
    const imgAspect = cropModalImg.width / cropModalImg.height;
    const boxW = cw - 20;
    const boxH = ch - 20;
    const boxAspect = boxW / boxH;

    let baseW, baseH;
    if (imgAspect > boxAspect) {
      baseH = boxH;
      baseW = boxH * imgAspect;
    } else {
      baseW = boxW;
      baseH = boxW / imgAspect;
    }

    const scaledW = baseW * cropScale;
    const scaledH = baseH * cropScale;

    const centerX = 10 + boxW / 2 + cropOffsetX;
    const centerY = 10 + boxH / 2 + cropOffsetY;

    const drawX = centerX - scaledW / 2;
    const drawY = centerY - scaledH / 2;

    ctx.drawImage(cropModalImg, drawX, drawY, scaledW, scaledH);
    ctx.restore();

    // Draw tin cover metallic outline frame around preview
    ctx.save();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#94a3b8';
    ctx.beginPath();
    ctx.roundRect(10, 10, cw - 20, ch - 20, rx);
    ctx.stroke();
    ctx.restore();
  }

  function generateCroppedBgDataUrl() {
    if (!cropModalImg) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 980;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');

    const cw = 980;
    const ch = 640;
    const previewBoxW = 420;
    const scaleFactor = cw / previewBoxW;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);

    const imgAspect = cropModalImg.width / cropModalImg.height;
    const boxAspect = cw / ch;

    let baseW, baseH;
    if (imgAspect > boxAspect) {
      baseH = ch;
      baseW = ch * imgAspect;
    } else {
      baseW = cw;
      baseH = cw / imgAspect;
    }

    const scaledW = baseW * cropScale;
    const scaledH = baseH * cropScale;

    const centerX = cw / 2 + cropOffsetX * scaleFactor;
    const centerY = ch / 2 + cropOffsetY * scaleFactor;

    const drawX = centerX - scaledW / 2;
    const drawY = centerY - scaledH / 2;

    ctx.drawImage(cropModalImg, drawX, drawY, scaledW, scaledH);
    return canvas.toDataURL('image/png');
  }

  // Automatic Background Removal for Custom Uploaded Stickers
  function removeBackgroundFromImage(imgElement) {
    const canvas = document.createElement('canvas');
    const w = imgElement.naturalWidth || imgElement.width;
    const h = imgElement.naturalHeight || imgElement.height;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(imgElement, 0, 0);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // Check if pixel is background (near-white, near-black, or transparent)
    const isBGPixel = (r, g, b, a) => {
      if (a < 15) return true;
      return (r > 215 && g > 215 && b > 215) || (r < 35 && g < 35 && b < 35);
    };

    // Breadth-First-Search flood fill from borders
    const visited = new Uint8Array(w * h);
    const queue = [];

    for (let x = 0; x < w; x++) {
      queue.push(x);
      queue.push((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      queue.push(y * w);
      queue.push(y * w + (w - 1));
    }

    while (queue.length > 0) {
      const idx = queue.pop();
      if (visited[idx]) continue;
      visited[idx] = 1;

      const px = idx * 4;
      const r = data[px], g = data[px + 1], b = data[px + 2], a = data[px + 3];

      if (isBGPixel(r, g, b, a)) {
        data[px + 3] = 0; // Make 100% transparent

        const x = idx % w;
        const y = Math.floor(idx / w);

        if (x > 0 && !visited[idx - 1]) queue.push(idx - 1);
        if (x < w - 1 && !visited[idx + 1]) queue.push(idx + 1);
        if (y > 0 && !visited[idx - w]) queue.push(idx - w);
        if (y < h - 1 && !visited[idx + w]) queue.push(idx + w);
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // Crop to tight bounding box of remaining artwork
    let minX = w, minY = h, maxX = 0, maxY = 0;
    let hasContent = false;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          hasContent = true;
        }
      }
    }

    if (!hasContent) return canvas.toDataURL('image/png');

    const cropW = Math.max(1, maxX - minX + 1);
    const cropH = Math.max(1, maxY - minY + 1);
    const croppedCanvas = document.createElement('canvas');
    croppedCanvas.width = cropW;
    croppedCanvas.height = cropH;
    const croppedCtx = croppedCanvas.getContext('2d');

    croppedCtx.drawImage(canvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
    return croppedCanvas.toDataURL('image/png');
  }

  // Create Cropped Icon Thumbnail for Custom Uploaded Backgrounds
  function createCroppedBgIcon(imgElement) {
    const canvas = document.createElement('canvas');
    const w = imgElement.naturalWidth || imgElement.width;
    const h = imgElement.naturalHeight || imgElement.height;
    
    const insetPct = 0.20;
    const ix = Math.floor(w * insetPct);
    const iy = Math.floor(h * insetPct);
    const iw = w - 2 * ix;
    const ih = h - 2 * iy;
    const cropSize = Math.min(iw, ih);

    canvas.width = cropSize;
    canvas.height = cropSize;
    const ctx = canvas.getContext('2d');

    const cx = ix + Math.floor(iw / 2);
    const cy = iy + Math.floor(ih / 2);
    const left = Math.max(0, cx - Math.floor(cropSize / 2));
    const top = Math.max(0, cy - Math.floor(cropSize / 2));

    ctx.drawImage(imgElement, left, top, cropSize, cropSize, 0, 0, cropSize, cropSize);
    return canvas.toDataURL('image/png');
  }

  function duplicateSelected() {
    if (selectedObjectIndex < 0) return;
    const orig = canvasObjects[selectedObjectIndex];
    const clone = {
      ...orig,
      id: orig.id + '_copy',
      x: orig.x + 20,
      y: orig.y + 20
    };
    canvasObjects.push(clone);
    selectedObjectIndex = canvasObjects.length - 1;
    saveState();
    renderCanvas();
  }

  function bringSelectedToFront() {
    if (selectedObjectIndex < 0 || selectedObjectIndex === canvasObjects.length - 1) return;
    const obj = canvasObjects.splice(selectedObjectIndex, 1)[0];
    canvasObjects.push(obj);
    selectedObjectIndex = canvasObjects.length - 1;
    saveState();
    renderCanvas();
  }

  function sendSelectedToBack() {
    if (selectedObjectIndex <= 0) return;
    const obj = canvasObjects.splice(selectedObjectIndex, 1)[0];
    canvasObjects.unshift(obj);
    selectedObjectIndex = 0;
    saveState();
    renderCanvas();
  }

  function rotateSelected90() {
    if (selectedObjectIndex < 0) return;
    canvasObjects[selectedObjectIndex].rotation = (canvasObjects[selectedObjectIndex].rotation + 90) % 360;
    saveState();
    renderCanvas();
  }

  function deleteSelected() {
    if (selectedObjectIndex < 0) return;
    canvasObjects.splice(selectedObjectIndex, 1);
    selectedObjectIndex = -1;
    saveState();
    renderCanvas();
  }

  function clearCanvas() {
    if (canvasObjects.length === 0 && !activeTopBgPath && !activeBotBgPath) return;
    if (confirm('Clear all stickers and reset top/bottom backgrounds?')) {
      canvasObjects = [];
      selectedObjectIndex = -1;
      activeTopBgImage = null;
      activeTopBgPath = null;
      activeBotBgImage = null;
      activeBotBgPath = null;
      renderBackgroundGrid();
      saveState();
      renderCanvas();
    }
  }

  function saveState() {
    const currentState = {
      topBgPath: activeTopBgPath,
      botBgPath: activeBotBgPath,
      objects: JSON.parse(JSON.stringify(canvasObjects))
    };

    if (historyIndex < historyStack.length - 1) {
      historyStack.splice(historyIndex + 1);
    }

    historyStack.push(currentState);
    if (historyStack.length > MAX_HISTORY) historyStack.shift();
    historyIndex = historyStack.length - 1;

    updateUndoRedoButtons();
  }

  async function undo() {
    if (historyIndex > 0) {
      historyIndex--;
      await loadHistoryState(historyStack[historyIndex]);
    }
  }

  async function redo() {
    if (historyIndex < historyStack.length - 1) {
      historyIndex++;
      await loadHistoryState(historyStack[historyIndex]);
    }
  }

  async function loadHistoryState(state) {
    activeTopBgPath = state.topBgPath;
    activeBotBgPath = state.botBgPath;

    activeTopBgImage = activeTopBgPath ? await preloadImage(activeTopBgPath) : null;
    activeBotBgImage = activeBotBgPath ? await preloadImage(activeBotBgPath) : null;

    renderBackgroundGrid();
    canvasObjects = JSON.parse(JSON.stringify(state.objects));
    selectedObjectIndex = -1;
    renderCanvas();
  }

  function updateUndoRedoButtons() {
    btnUndo.disabled = historyIndex <= 0;
    btnRedo.disabled = historyIndex >= historyStack.length - 1;
  }

  let tinOnlyDataUrl = null;
  let fullSceneDataUrl = null;
  let activeExportMode = 'tin';

  async function openExportModal() {
    const prevSel = selectedObjectIndex;
    selectedObjectIndex = -1;
    renderCanvas();

    // 1. Tin Only Data URL
    tinOnlyDataUrl = canvas.toDataURL('image/png', 1.0);

    // 2. Whole Scene Data URL (with scattered trinket background)
    const sceneCanvas = document.createElement('canvas');
    sceneCanvas.width = 1024;
    sceneCanvas.height = 723;
    const sCtx = sceneCanvas.getContext('2d');

    const pageBgImg = preloadedImages['assets/page_background.png'] || await preloadImage('assets/page_background.png');
    if (pageBgImg) {
      sCtx.drawImage(pageBgImg, 0, 0, 1024, 723);
    } else {
      sCtx.fillStyle = '#ffffff';
      sCtx.fillRect(0, 0, 1024, 723);
    }

    const tinImg = await preloadImage(tinOnlyDataUrl);
    if (tinImg) {
      const tw = 350;
      const th = 350;
      const tx = Math.floor((1024 - tw) / 2);
      const ty = Math.floor((723 - th) / 2) + 18;
      sCtx.drawImage(tinImg, tx, ty, tw, th);
    }

    fullSceneDataUrl = sceneCanvas.toDataURL('image/png', 1.0);

    const downloadTinLink = document.getElementById('download-tin-link');
    const downloadFullLink = document.getElementById('download-full-link');

    if (downloadTinLink) downloadTinLink.href = tinOnlyDataUrl;
    if (downloadFullLink) downloadFullLink.href = fullSceneDataUrl;

    // Reset tabs to Tin Only by default
    activeExportMode = 'tin';
    updateExportModalPreview();

    exportModal.classList.remove('hidden');

    selectedObjectIndex = prevSel;
    renderCanvas();
  }

  function updateExportModalPreview() {
    const exportTabs = document.getElementById('export-tabs');
    const tabTin = document.getElementById('tab-export-tin');
    const tabFull = document.getElementById('tab-export-full');

    if (tabTin) tabTin.classList.toggle('active', activeExportMode === 'tin');
    if (tabFull) tabFull.classList.toggle('active', activeExportMode === 'full');

    if (activeExportMode === 'tin') {
      exportPreviewImg.src = tinOnlyDataUrl || '';
    } else {
      exportPreviewImg.src = fullSceneDataUrl || '';
    }
  }

  // Setup Export Tab Listeners
  const exportTabsContainer = document.getElementById('export-tabs');
  if (exportTabsContainer) {
    exportTabsContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('.tab-btn');
      if (!btn) return;
      activeExportMode = btn.dataset.export;
      updateExportModalPreview();
    });
  }

  // Saved Designs Archive Logic
  const STORAGE_KEY_ARCHIVED_DESIGNS = 'trinket_tin_archive_designs_v1';

  function getArchivedDesigns() {
    try {
      const data = localStorage.getItem(STORAGE_KEY_ARCHIVED_DESIGNS);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.warn('Failed to read archived designs:', e);
      return [];
    }
  }

  function updateArchiveBadge() {
    const badge = document.getElementById('archive-count-badge');
    const designs = getArchivedDesigns();
    if (badge) badge.textContent = designs.length;
  }

  function saveDesignToArchive() {
    const designs = getArchivedDesigns();
    const defaultName = 'My Trinket Tin #' + (designs.length + 1);
    const name = prompt('Save design to archive:\nEnter a name for your design:', defaultName);
    if (name === null) return; // User cancelled

    const prevSel = selectedObjectIndex;
    selectedObjectIndex = -1;
    renderCanvas();

    const thumbnail = canvas.toDataURL('image/png', 0.85);

    const newDesign = {
      id: 'archive_' + Date.now(),
      name: name.trim() || defaultName,
      timestamp: Date.now(),
      dateStr: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
      topBgPath: activeTopBgPath,
      botBgPath: activeBotBgPath,
      canvasObjects: JSON.parse(JSON.stringify(canvasObjects)),
      thumbnail: thumbnail
    };

    designs.unshift(newDesign);
    try {
      localStorage.setItem(STORAGE_KEY_ARCHIVED_DESIGNS, JSON.stringify(designs));
      updateArchiveBadge();
      alert(`✨ "${newDesign.name}" has been saved to your archive!`);
    } catch (e) {
      alert('Could not save design. Storage limit reached.');
    }

    selectedObjectIndex = prevSel;
    renderCanvas();
  }

  function openArchiveModal() {
    renderArchiveGrid();
    const modal = document.getElementById('archive-modal');
    if (modal) modal.classList.remove('hidden');
  }

  function closeArchiveModal() {
    const modal = document.getElementById('archive-modal');
    if (modal) modal.classList.add('hidden');
  }

  function renderArchiveGrid() {
    const grid = document.getElementById('archive-grid');
    if (!grid) return;
    grid.innerHTML = '';

    const designs = getArchivedDesigns();
    updateArchiveBadge();

    if (designs.length === 0) {
      grid.innerHTML = `<div class="empty-archive-msg">No saved designs yet! Click "Save Design" in the top bar to archive your creations.</div>`;
      return;
    }

    designs.forEach((design) => {
      const card = document.createElement('div');
      card.className = 'archive-card';

      card.innerHTML = `
        <div class="archive-thumb">
          <img src="${design.thumbnail}" alt="${design.name}">
        </div>
        <div class="archive-info">
          <div class="archive-title" title="${design.name}">${design.name}</div>
          <div class="archive-date">Saved on ${design.dateStr}</div>
        </div>
        <div class="archive-actions">
          <button class="primary-btn flex-btn load-design-btn" style="padding: 6px 12px; font-size: 12px;">Load</button>
          <button class="danger-btn flex-btn del-design-btn" style="padding: 6px 10px; font-size: 12px;" title="Delete Design">&times;</button>
        </div>
      `;

      card.querySelector('.load-design-btn').addEventListener('click', () => {
        loadArchivedDesign(design);
      });

      card.querySelector('.del-design-btn').addEventListener('click', () => {
        if (confirm(`Are you sure you want to delete "${design.name}" from your archive?`)) {
          deleteArchivedDesign(design.id);
        }
      });

      grid.appendChild(card);
    });
  }

  async function loadArchivedDesign(design) {
    activeTopBgPath = design.topBgPath;
    activeBotBgPath = design.botBgPath;

    activeTopBgImage = activeTopBgPath ? await preloadImage(activeTopBgPath) : null;
    activeBotBgImage = activeBotBgPath ? await preloadImage(activeBotBgPath) : null;

    canvasObjects = JSON.parse(JSON.stringify(design.canvasObjects));
    for (const obj of canvasObjects) {
      await preloadImage(obj.src);
    }

    selectedObjectIndex = -1;
    renderBackgroundGrid();
    saveState();
    renderCanvas();

    closeArchiveModal();
  }

  function deleteArchivedDesign(designId) {
    let designs = getArchivedDesigns();
    designs = designs.filter(d => d.id !== designId);
    try {
      localStorage.setItem(STORAGE_KEY_ARCHIVED_DESIGNS, JSON.stringify(designs));
      renderArchiveGrid();
    } catch (e) {
      console.warn('Failed to delete design:', e);
    }
  }

  init();

  // Service Worker Registration for Offline Capabilities & PWA
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js')
        .then((reg) => {
          console.log('✨ Trinket Tin Service Worker active:', reg.scope);
        })
        .catch((err) => {
          console.warn('Trinket Tin Service Worker registration error:', err);
        });
    });
  }
});
