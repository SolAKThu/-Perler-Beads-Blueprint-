class App {
  constructor() {
    this.canvas = document.getElementById('main-canvas');
    this.renderer = new Renderer(this.canvas);
    this.pixelizer = new Pixelizer();
    this.history = new HistoryManager(30);

    this.state = {
      uploadedImage: null,
      imageUrl: null,
      dominantPixels: null,
      initialMappedData: null,
      matchedPixels: null,
      colorMap: null,
      colorMatcher: null,
      mergeGroups: null,
      width: 0,
      height: 0,
      brand: 'perler',
      similarityThreshold: 25,
      ditherMode: 'none',
      quality: 'high',
      targetSize: 32,
      pixelSize: 20,
      showGrid: true,
      showLabels: true,
      showPegboard: false,
      pegboardSize: 29,
      mirror: false,
      ironRef: false,
      rotation: 0,
      bgTolerance: 20,
      editMode: 'none',
      batchSourceId: null,
      batchTargetId: null,
      excludedColors: new Set(),
      activeReplaceColor: null,
      eyedropperMode: false,
    };

    this.exporter = new Exporter(this.renderer, {
      get width() { return window.app.state.width; },
      get height() { return window.app.state.height; },
      get brand() { return window.app.state.brand; },
      get matchedPixels() { return window.app.state.matchedPixels; },
      get colorMap() { return window.app.state.colorMap; },
    });

    this.init();
    window.app = this;
  }

  init() {
    this.bindEvents();
    this.updateUI();
    this.saveState();
  }

  bindEvents() {
    document.getElementById('btn-upload').addEventListener('click', () => {
      document.getElementById('file-input').click();
    });

    document.getElementById('file-input').addEventListener('change', (e) => {
      if (e.target.files[0]) this.handleFileUpload(e.target.files[0]);
    });

    const dropZone = document.getElementById('drop-zone');
    const canvasContainer = document.getElementById('canvas-container');

    canvasContainer.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('drag-over');
    });
    canvasContainer.addEventListener('dragleave', () => {
      dropZone.classList.remove('drag-over');
    });
    canvasContainer.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith('image/')) this.handleFileUpload(file);
    });

    document.getElementById('select-brand').addEventListener('change', (e) => {
      this.state.brand = e.target.value;
      this.reprocessFull();
    });

    document.getElementById('similarity-threshold').addEventListener('input', (e) => {
      this.state.similarityThreshold = parseInt(e.target.value);
      document.getElementById('sim-label').textContent = `${this.state.similarityThreshold}`;
      this.reprocessMerge();
    });

    document.getElementById('btn-pixelize').addEventListener('click', () => this.runPixelize());
    document.getElementById('btn-downscale').addEventListener('click', () => this.runDownscale());
    document.getElementById('downscale-target').addEventListener('input', () => {
      this.updateDownscaleInfo();
    });
    document.getElementById('select-quality').addEventListener('change', (e) => {
      this.state.quality = e.target.value;
    });
    document.getElementById('target-size').addEventListener('input', (e) => {
      this.state.targetSize = parseInt(e.target.value);
      document.getElementById('size-label').textContent = `(${this.state.targetSize})`;
    });

    document.getElementById('pixel-size').addEventListener('input', (e) => {
      this.state.pixelSize = parseInt(e.target.value);
      this.renderer.pixelSize = this.state.pixelSize;
      this.refreshRender();
    });
    document.getElementById('show-grid').addEventListener('change', (e) => {
      this.state.showGrid = e.target.checked;
      this.renderer.showGrid = e.target.checked;
      this.refreshRender();
    });
    document.getElementById('show-labels').addEventListener('change', (e) => {
      this.state.showLabels = e.target.checked;
      this.renderer.showLabels = e.target.checked;
      this.refreshRender();
    });
    document.getElementById('show-pegboard').addEventListener('change', (e) => {
      this.state.showPegboard = e.target.checked;
      this.renderer.showPegboard = e.target.checked;
      this.refreshRender();
    });
    document.getElementById('select-pegboard').addEventListener('change', (e) => {
      this.state.pegboardSize = parseInt(e.target.value);
      this.renderer.pegboardSize = this.state.pegboardSize;
      this.refreshRender();
    });
    document.getElementById('select-rotate').addEventListener('change', (e) => {
      const deg = parseInt(e.target.value);
      this.state.rotation = deg;
      this.applyRotationToData(deg);
    });
    document.getElementById('show-mirror').addEventListener('change', (e) => {
      this.state.mirror = e.target.checked;
      this.renderer.mirror = e.target.checked;
      this.refreshRender();
    });
    document.getElementById('show-iron-ref').addEventListener('change', (e) => {
      this.state.ironRef = e.target.checked;
      this.renderer.ironRef = e.target.checked;
      this.refreshRender();
    });

    document.getElementById('modal-bead-price').addEventListener('input', () => {
      this.updateModalMaterial();
    });

    document.getElementById('btn-export-png').addEventListener('click', () => {
      this.exporter.exportPNG(`perler-${this.state.width}x${this.state.height}.png`);
    });
    document.getElementById('btn-export-pdf').addEventListener('click', () => {
      this.exporter.exportPDF(`perler-${this.state.width}x${this.state.height}.pdf`);
    });
    document.getElementById('btn-export-list').addEventListener('click', () => {
      this.exporter.copyMaterialList();
    });

    document.getElementById('btn-show-material').addEventListener('click', () => {
      this.showMaterialModal();
    });
    document.getElementById('btn-modal-close').addEventListener('click', () => {
      this.hideMaterialModal();
    });
    document.getElementById('btn-modal-close-btn').addEventListener('click', () => {
      this.hideMaterialModal();
    });
    document.getElementById('btn-modal-copy').addEventListener('click', () => {
      this.exporter.copyMaterialList();
    });
    document.getElementById('material-modal').addEventListener('click', (e) => {
      if (e.target === document.getElementById('material-modal')) {
        this.hideMaterialModal();
      }
    });

    document.getElementById('btn-undo').addEventListener('click', () => this.undo());
    document.getElementById('btn-redo').addEventListener('click', () => this.redo());
    document.getElementById('btn-reset').addEventListener('click', () => this.resetAll());

    document.getElementById('btn-zoom-in').addEventListener('click', () => {
      const ns = Math.min(40, this.state.pixelSize + 4);
      this.state.pixelSize = ns;
      document.getElementById('pixel-size').value = ns;
      this.renderer.pixelSize = ns;
      this.refreshRender();
    });
    document.getElementById('btn-zoom-out').addEventListener('click', () => {
      const ns = Math.max(8, this.state.pixelSize - 4);
      this.state.pixelSize = ns;
      document.getElementById('pixel-size').value = ns;
      this.renderer.pixelSize = ns;
      this.refreshRender();
    });
    document.getElementById('btn-zoom-fit').addEventListener('click', () => {
      this.fitCanvasSize();
      this.refreshRender();
    });

    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.key === 'z') { e.preventDefault(); this.undo(); }
      if (e.ctrlKey && e.key === 'y') { e.preventDefault(); this.redo(); }
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -2 : 2;
      const ns = Math.max(8, Math.min(40, this.state.pixelSize + delta));
      this.state.pixelSize = ns;
      document.getElementById('pixel-size').value = ns;
      this.renderer.pixelSize = ns;
      this.refreshRender();
    });

    this.canvas.addEventListener('click', (e) => {
      if (!this.state.matchedPixels || this.state.editMode === 'none') return;
      this.handleCanvasClick(e);
    });
    this.canvas.addEventListener('mousemove', (e) => {
      if (!this.state.matchedPixels || this.state.editMode !== 'erase') return;
      if (e.buttons === 1) {
        const pos = this.renderer.pixelFromMouse(e);
        if (pos.x < 0 || pos.x >= this.state.width || pos.y < 0 || pos.y >= this.state.height) return;
        const pixelMap = this.getPixelMap();
        const pixel = pixelMap[`${pos.x},${pos.y}`];
        if (pixel && pixel.matchedColorId !== '__BG__') {
          this.erasePixel(pos.x, pos.y);
          this.refreshRender();
          this.updateMaterialPanel();
        }
      }
    });

    document.getElementById('btn-edit-pick').addEventListener('click', () => {
      this.setEditMode('pickReplace');
      this.showPickPopup();
    });
    document.getElementById('btn-edit-batch').addEventListener('click', () => {
      this.setEditMode('batchReplace');
      this.state.batchSourceId = null;
      this.state.batchTargetId = null;
      this.renderer.clearEditPreview();
      this.refreshRender();
      this.showBatchPopup();
    });
    document.getElementById('btn-edit-erase').addEventListener('click', () => {
      this.setEditMode('erase');
    });
    document.getElementById('btn-edit-cancel').addEventListener('click', () => {
      this.closeEditPopup();
      this.setEditMode('none');
    });

    document.getElementById('btn-batch-confirm').addEventListener('click', () => {
      this.confirmBatchReplace();
    });
    document.getElementById('btn-batch-cancel').addEventListener('click', () => {
      this.cancelBatchReplace();
    });

    document.getElementById('btn-bg-auto').addEventListener('click', () => {
      this.autoRemoveBackground();
    });
    document.getElementById('btn-bg-manual').addEventListener('click', () => {
      if (!this.state.matchedPixels) return;
      this.setEditMode('bgSelect');
    });
    document.getElementById('bg-tolerance').addEventListener('input', (e) => {
      this.state.bgTolerance = parseInt(e.target.value);
    });
    document.getElementById('btn-bg-restore').addEventListener('click', () => {
      this.restoreBackground();
    });

    document.getElementById('close-popup').addEventListener('click', () => {
      this.closeEditPopup();
    });

    document.getElementById('btn-eyedropper').addEventListener('click', () => {
      this.state.eyedropperMode = !this.state.eyedropperMode;
      document.getElementById('btn-eyedropper').classList.toggle('active', this.state.eyedropperMode);
    });

    document.addEventListener('click', (e) => {
      const popup = document.getElementById('color-popup');
      if (!popup || popup.style.display !== 'block') return;
      if (popup.contains(e.target)) return;
      if (e.target === this.canvas) return;
      if (e.target.closest('#btn-edit-pick, #btn-edit-batch, #btn-eyedropper, #close-popup')) return;
      if (e.target.closest('.popup-color-swatch')) return;
      this.closeEditPopup();
    });
  }

  handleCanvasClick(e) {
    const pos = this.renderer.pixelFromMouse(e);
    if (pos.x < 0 || pos.x >= this.state.width || pos.y < 0 || pos.y >= this.state.height) return;

    const pixelMap = this.getPixelMap();
    const pixel = pixelMap[`${pos.x},${pos.y}`];
    if (!pixel) return;

    if (this.state.editMode === 'pickReplace') {
      if (this.state.eyedropperMode) {
        this.state.activeReplaceColor = pixel.matchedColorId;
        this.updateActiveColorDisplay();
        this.state.eyedropperMode = false;
        document.getElementById('btn-eyedropper').classList.remove('active');
        return;
      }
      if (this.state.activeReplaceColor) {
        this.saveState();
        this.replacePixel(pos.x, pos.y, this.state.activeReplaceColor);
        this.refreshRender();
        this.updateMaterialPanel();
      }
    } else if (this.state.editMode === 'batchReplace') {
      if (this.state.eyedropperMode) {
        this.state.batchTargetId = pixel.matchedColorId;
        const info = this.state.colorMatcher
          ? this.state.colorMatcher.getColorById(pixel.matchedColorId) : null;
        document.getElementById('active-swatch').style.background = info ? info.hex : '#CCC';
        document.getElementById('active-color-label').textContent =
          `目标: ${pixel.matchedColorId}  → 点击画布选择源颜色`;
        this.state.eyedropperMode = false;
        document.getElementById('btn-eyedropper').classList.remove('active');
        return;
      }
      if (!this.state.batchTargetId) return;
      this.state.batchSourceId = pixel.matchedColorId;
      this.previewBatchReplace();
    } else if (this.state.editMode === 'erase') {
      this.saveState();
      this.erasePixel(pos.x, pos.y);
      this.refreshRender();
      this.updateMaterialPanel();
    } else if (this.state.editMode === 'bgSelect') {
      this.removeBackgroundByColor(pixel.matchedColorId, this.state.bgTolerance);
      this.setEditMode('none');
    }
  }

  getPixelMap() {
    const map = {};
    for (const p of this.state.matchedPixels.pixels) {
      map[`${p.x},${p.y}`] = p;
    }
    return map;
  }

  setEditMode(mode) {
    this.state.editMode = mode;
    this.state.activeReplaceColor = null;
    this.state.eyedropperMode = false;
    document.getElementById('btn-eyedropper').classList.remove('active');
    this.renderer.clearHighlight();
    this.renderer.clearEditPreview();
    this.refreshRender();
    if (mode !== 'pickReplace' && mode !== 'batchReplace') this.hidePopup();

    const label = document.getElementById('edit-mode-label');
    label.textContent =
      mode === 'pickReplace' ? '拾色替换模式 - 在下方选色后点击画布像素' :
      mode === 'batchReplace' ? '批量替换 - 点击源颜色' :
      mode === 'erase' ? '橡皮擦模式' :
      mode === 'bgSelect' ? '点击背景色区域' : '未激活';
    label.className = mode === 'none' ? '' : 'edit-mode-active';

    document.getElementById('btn-edit-pick').classList.toggle('active', mode === 'pickReplace');
    document.getElementById('btn-edit-batch').classList.toggle('active', mode === 'batchReplace');
    document.getElementById('btn-edit-erase').classList.toggle('active', mode === 'erase');
    document.getElementById('btn-edit-cancel').style.display = mode === 'none' ? 'none' : 'inline-flex';
  }

  showBatchPopup() {
    const popup = document.getElementById('color-popup');
    const palette = getPalette(this.state.brand).colors;

    let html = '';
    for (const c of palette) {
      html += `<div class="popup-color-swatch"
        style="background:${c.hex}"
        data-color-id="${c.id}"
        title="${c.id} ${c.name}"></div>`;
    }
    document.getElementById('popup-colors').innerHTML = html;

    popup.style.left = '20px';
    popup.style.top = '60px';
    popup.style.display = 'block';

    document.getElementById('popup-header-label').textContent = '选择替换目标颜色';

    document.getElementById('popup-active-color').style.display = 'flex';
    const swatch = document.getElementById('active-swatch');
    swatch.style.background = '#CCC';
    document.getElementById('active-color-label').textContent = '请先选择目标颜色→再点击画布上的源颜色';

    const self = this;
    document.getElementById('popup-colors').querySelectorAll('.popup-color-swatch').forEach(el => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        self.state.batchTargetId = el.dataset.colorId;
        const info = self.state.colorMatcher
          ? self.state.colorMatcher.getColorById(el.dataset.colorId)
          : null;
        document.getElementById('active-swatch').style.background = info ? info.hex : '#CCC';
        document.getElementById('active-color-label').textContent =
          `目标: ${el.dataset.colorId}  → 点击画布选择源颜色`;
      });
    });

    document.getElementById('btn-eyedropper').style.display = 'inline-flex';
  }

  downscalePixels(targetWidth) {
    if (!this.state.matchedPixels) return;
    const pixels = this.state.matchedPixels.pixels;
    const srcW = this.state.width;
    const srcH = this.state.height;
    if (targetWidth >= srcW) return;

    const ratio = srcW / targetWidth;
    const targetHeight = Math.max(1, Math.round(srcH / ratio));

    const grid = Array.from({ length: srcH }, () => Array(srcW).fill(null));
    for (const p of pixels) {
      grid[p.y][p.x] = p.matchedColorId;
    }

    const cellW = srcW / targetWidth;
    const cellH = srcH / targetHeight;
    const colorLookup = {};
    for (const c of this.state.colorMap.colors) {
      colorLookup[c.id] = c;
    }

    const newPixels = [];
    const newColorCount = new Map();

    for (let ty = 0; ty < targetHeight; ty++) {
      const yStart = Math.floor(ty * cellH);
      const yEnd = Math.min(srcH, Math.floor((ty + 1) * cellH));
      for (let tx = 0; tx < targetWidth; tx++) {
        const xStart = Math.floor(tx * cellW);
        const xEnd = Math.min(srcW, Math.floor((tx + 1) * cellW));

        const freq = new Map();
        for (let sy = yStart; sy < yEnd; sy++) {
          for (let sx = xStart; sx < xEnd; sx++) {
            const cid = grid[sy][sx];
            freq.set(cid, (freq.get(cid) || 0) + 1);
          }
        }

        let bestId = '__BG__', bestCount = 0;
        for (const [id, count] of freq) {
          if (count > bestCount) { bestCount = count; bestId = id; }
        }

        const info = colorLookup[bestId];
        newPixels.push({
          x: tx, y: ty,
          originalRgb: info ? info.rgb : [220, 220, 220],
          matchedColorId: bestId,
          matchedRgb: info ? info.rgb : [220, 220, 220],
          matchedHex: info ? info.hex : '#DCDCDC'
        });
        newColorCount.set(bestId, (newColorCount.get(bestId) || 0) + 1);
      }
    }

    this.saveState();
    this.state.matchedPixels = { pixels: newPixels, colorCount: newColorCount };
    this.state.width = targetWidth;
    this.state.height = targetHeight;
    this.state.pixelSize = Math.min(40, Math.round(this.state.pixelSize * ratio));
    document.getElementById('pixel-size').value = this.state.pixelSize;
    this.refreshRender();
    this.updateMaterialPanel();
  }

  showPickPopup() {
    const popup = document.getElementById('color-popup');
    const palette = getPalette(this.state.brand).colors;

    let html = '';
    for (const c of palette) {
      html += `<div class="popup-color-swatch"
        style="background:${c.hex}"
        data-color-id="${c.id}"
        title="${c.id} ${c.name}"></div>`;
    }
    document.getElementById('popup-colors').innerHTML = html;

    popup.style.left = '20px';
    popup.style.top = '60px';
    popup.style.display = 'block';

    document.getElementById('btn-eyedropper').style.display = 'inline-flex';
    document.getElementById('popup-header-label').textContent = '选择替换颜色';

    const self = this;
    document.getElementById('popup-colors').querySelectorAll('.popup-color-swatch').forEach(el => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        self.state.activeReplaceColor = el.dataset.colorId;
        self.state.eyedropperMode = false;
        document.getElementById('btn-eyedropper').classList.remove('active');
        self.updateActiveColorDisplay();
      });
    });

    this.updateActiveColorDisplay();
    document.getElementById('popup-active-color').style.display = 'flex';
  }

  updateActiveColorDisplay() {
    const colorId = this.state.activeReplaceColor;
    const display = document.getElementById('popup-active-color');
    const swatch = document.getElementById('active-swatch');
    const label = document.getElementById('active-color-label');

    if (!colorId) {
      display.style.display = 'none';
      return;
    }

    display.style.display = 'flex';
    const colorInfo = this.state.colorMatcher
      ? this.state.colorMatcher.getColorById(colorId)
      : null;
    swatch.style.background = colorInfo ? colorInfo.hex : '#CCC';
    label.textContent = colorInfo ? `${colorId} ${colorInfo.name}` : colorId;
  }

  hidePopup() {
    document.getElementById('color-popup').style.display = 'none';
    document.getElementById('btn-eyedropper').style.display = 'inline-flex';
    document.getElementById('popup-header-label').textContent = '选择颜色';
  }

  closeEditPopup() {
    this.hidePopup();
    if (this.state.editMode === 'pickReplace' || this.state.editMode === 'batchReplace') {
      this.setEditMode('none');
    }
  }

  replacePixel(x, y, newColorId) {
    const matchedPixels = this.state.matchedPixels;
    const pixels = matchedPixels.pixels;
    const colorCount = matchedPixels.colorCount;

    const pixelIndex = pixels.findIndex(p => p.x === x && p.y === y);
    if (pixelIndex === -1) return;

    const oldColorId = pixels[pixelIndex].matchedColorId;
    if (oldColorId === newColorId) return;

    const colorInfo = this.state.colorMatcher.getColorById(newColorId);
    if (!colorInfo) return;

    colorCount.set(oldColorId, (colorCount.get(oldColorId) || 1) - 1);
    if (colorCount.get(oldColorId) <= 0) colorCount.delete(oldColorId);
    colorCount.set(newColorId, (colorCount.get(newColorId) || 0) + 1);

    pixels[pixelIndex] = {
      ...pixels[pixelIndex],
      matchedColorId: newColorId,
      matchedRgb: colorInfo.rgb,
      matchedHex: colorInfo.hex
    };

    this.refreshRender();
    this.updateMaterialPanel();
  }

  erasePixel(x, y) {
    const pixels = this.state.matchedPixels.pixels;
    const colorCount = this.state.matchedPixels.colorCount;

    const pixelIndex = pixels.findIndex(p => p.x === x && p.y === y);
    if (pixelIndex === -1) return;

    const oldColorId = pixels[pixelIndex].matchedColorId;
    if (oldColorId === '__BG__') return;

    colorCount.set(oldColorId, (colorCount.get(oldColorId) || 1) - 1);
    if (colorCount.get(oldColorId) <= 0) colorCount.delete(oldColorId);

    pixels[pixelIndex] = {
      ...pixels[pixelIndex],
      matchedColorId: '__BG__',
      matchedRgb: [220, 220, 220],
      matchedHex: '#DCDCDC',
      restoreColorId: oldColorId,
      restoreRgb: pixels[pixelIndex].matchedRgb,
      restoreHex: pixels[pixelIndex].matchedHex,
    };

    colorCount.set('__BG__', (colorCount.get('__BG__') || 0) + 1);
  }

  previewBatchReplace() {
    const pixels = this.state.matchedPixels.pixels;
    const sourceId = this.state.batchSourceId;
    const affected = [];
    for (const p of pixels) {
      if (p.matchedColorId === sourceId) affected.push({ x: p.x, y: p.y });
    }
    this.renderer.setEditPreview(affected);
    this.refreshRender();
    document.getElementById('batch-preview-panel').style.display = 'block';
    document.getElementById('batch-info').textContent =
      `将 ${affected.length} 个像素从 ${sourceId} 替换为 ${this.state.batchTargetId}`;
  }

  confirmBatchReplace() {
    this.saveState();
    const pixels = this.state.matchedPixels.pixels;
    const colorCount = this.state.matchedPixels.colorCount;
    const sourceId = this.state.batchSourceId;
    const targetId = this.state.batchTargetId;
    const colorInfo = this.state.colorMatcher.getColorById(targetId);
    let count = 0;
    for (const p of pixels) {
      if (p.matchedColorId === sourceId) {
        p.matchedColorId = targetId;
        if (colorInfo) { p.matchedRgb = colorInfo.rgb; p.matchedHex = colorInfo.hex; }
        count++;
      }
    }
    colorCount.set(targetId, (colorCount.get(targetId) || 0) + count);
    colorCount.delete(sourceId);
    this.state.batchSourceId = null;
    this.state.batchTargetId = null;
    this.renderer.clearEditPreview();
    document.getElementById('batch-preview-panel').style.display = 'none';
    this.hidePopup();
    this.setEditMode('none');
    this.refreshRender();
    this.updateMaterialPanel();
  }

  cancelBatchReplace() {
    this.state.batchSourceId = null;
    this.state.batchTargetId = null;
    this.renderer.clearEditPreview();
    document.getElementById('batch-preview-panel').style.display = 'none';
    this.hidePopup();
    this.setEditMode('none');
  }

  removeBackgroundByColor(colorId, tolerance) {
    this.saveState();
    const pixels = this.state.matchedPixels.pixels;
    const newColorCount = new Map();

    const targetRgb = (() => {
      const c = this.state.colorMatcher.getColorById(colorId);
      return c ? c.rgb : [128, 128, 128];
    })();

    for (const p of pixels) {
      if (p.matchedColorId === '__BG__') {
        newColorCount.set('__BG__', (newColorCount.get('__BG__') || 0) + 1);
        continue;
      }

      const pRgb = p.matchedRgb;
      const dr = targetRgb[0] - pRgb[0];
      const dg = targetRgb[1] - pRgb[1];
      const db = targetRgb[2] - pRgb[2];
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);

      if (dist < tolerance) {
        p.restoreColorId = p.matchedColorId;
        p.restoreRgb = pRgb;
        p.restoreHex = p.matchedHex;
        p.matchedColorId = '__BG__';
        p.matchedRgb = [220, 220, 220];
        p.matchedHex = '#DCDCDC';
      }
      newColorCount.set(p.matchedColorId, (newColorCount.get(p.matchedColorId) || 0) + 1);
    }

    this.state.matchedPixels.colorCount = newColorCount;
    this.refreshRender();
    this.updateMaterialPanel();
  }

  autoRemoveBackground() {
    if (!this.state.matchedPixels) return;
    this.saveState();

    const w = this.state.width, h = this.state.height;
    const bgKeys = this.pixelizer.identifyBackgroundColorKeys(
      this.state.matchedPixels.pixels, w, h
    );

    if (bgKeys.size === 0) return;

    const result = this.pixelizer.floodFillBackground(
      this.state.matchedPixels.pixels, w, h, bgKeys
    );

    const newColorCount = new Map();
    for (const p of result) {
      newColorCount.set(p.matchedColorId, (newColorCount.get(p.matchedColorId) || 0) + 1);
    }

    this.state.matchedPixels = { pixels: result, colorCount: newColorCount };
    this.refreshRender();
    this.updateMaterialPanel();
  }

  restoreBackground() {
    if (!this.state.matchedPixels) return;
    this.saveState();

    const pixels = this.state.matchedPixels.pixels;
    const newColorCount = new Map();

    for (const p of pixels) {
      if (p.matchedColorId === '__BG__' && p.restoreColorId) {
        p.matchedColorId = p.restoreColorId;
        p.matchedRgb = p.restoreRgb || p.matchedRgb;
        p.matchedHex = p.restoreHex || p.matchedHex;
      }
      newColorCount.set(p.matchedColorId, (newColorCount.get(p.matchedColorId) || 0) + 1);
    }

    this.state.matchedPixels.colorCount = newColorCount;
    this.refreshRender();
    this.updateMaterialPanel();
  }

  async handleFileUpload(file) {
    this.state.uploadedImage = file;
    this.state.imageUrl = URL.createObjectURL(file);

    const img = await this.loadImage(file);
    const maxDim = Math.max(img.width, img.height);

    let suggestedSize = this.state.targetSize;
    if (maxDim <= 64) suggestedSize = maxDim;
    else suggestedSize = Math.min(128, Math.round(maxDim * 0.3));

    this.state.targetSize = suggestedSize;
    document.getElementById('target-size').value = suggestedSize;
    document.getElementById('size-label').textContent = `(${suggestedSize})`;
    document.getElementById('btn-pixelize').disabled = false;

    if (maxDim <= 128) {
      this.runPixelize();
    } else {
      document.getElementById('drop-zone').querySelector('.drop-hint').innerHTML =
        `<span class="drop-icon">✓</span><p>图片已加载 (${img.width}×${img.height})</p><small>点击"执行像素化转换"或调整参数</small>`;
    }
  }

  loadImage(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  async runPixelize() {
    if (!this.state.uploadedImage && !this.state.imageUrl) {
      alert('请先上传一张图片'); return;
    }

    const source = this.state.uploadedImage || this.state.imageUrl;
    const targetSize = this.state.targetSize;

    document.getElementById('btn-pixelize').disabled = true;
    document.getElementById('btn-pixelize').textContent = '处理中...';

    try {
      const result = await this.pixelizer.pixelizeImage(
        source, targetSize, targetSize,
        'realistic', 50,
        { quality: this.state.quality }
      );

      this.state.dominantPixels = result.dominantPixels;
      this.state.width = result.width;
      this.state.height = result.height;

      this.reprocessFull();

      document.getElementById('drop-zone').style.display = 'none';
      document.getElementById('btn-export-png').disabled = false;
      document.getElementById('btn-export-pdf').disabled = false;
      document.getElementById('btn-export-list').disabled = false;
      document.getElementById('btn-show-material').disabled = false;
      document.getElementById('btn-bg-auto').disabled = false;
      document.getElementById('btn-bg-manual').disabled = false;
      document.getElementById('btn-bg-restore').disabled = false;
      document.getElementById('btn-downscale').disabled = false;
      this.updateDownscaleInfo();
    } catch (err) {
      console.error('处理失败:', err);
      alert('图片处理失败，请重试。');
    } finally {
      document.getElementById('btn-pixelize').disabled = false;
      document.getElementById('btn-pixelize').textContent = '执行像素化转换';
    }
  }

  runDownscale() {
    if (!this.state.matchedPixels) return;
    const target = parseInt(document.getElementById('downscale-target').value);
    if (isNaN(target) || target < 4 || target >= this.state.width) {
      alert(`请输入 4 ~ ${this.state.width - 1} 之间的宽度`);
      return;
    }
    this.downscalePixels(target);
  }

  updateDownscaleInfo() {
    if (!this.state.matchedPixels) return;
    const target = parseInt(document.getElementById('downscale-target').value);
    if (isNaN(target) || target >= this.state.width) {
      document.getElementById('downscale-info').textContent = '';
      return;
    }
    const ratio = this.state.width / target;
    const h = Math.max(1, Math.round(this.state.height / ratio));
    document.getElementById('downscale-info').textContent = `→ ${target}×${h}`;
  }

  reprocessFull() {
    if (!this.state.dominantPixels) return;

    const colorMap = getPalette(this.state.brand);
    this.state.colorMap = colorMap;
    this.state.colorMatcher = new ColorMatcher(colorMap.colors);

    this.state.initialMappedData = this.pixelizer.matchDominantToPalette(
      this.state.dominantPixels, colorMap.colors
    );

    this.pixelizer.initialMappedData = this.state.initialMappedData;
    this.pixelizer.lastWidth = this.state.width;
    this.pixelizer.lastHeight = this.state.height;

    this.reprocessMerge();
  }

  reprocessMerge() {
    if (!this.state.initialMappedData || !this.state.colorMatcher) return;

    const palette = this.state.colorMap.colors;
    const threshold = this.state.similarityThreshold;

    const data = this.state.initialMappedData.map(c => ({ ...c }));

    const merged = this.pixelizer.bfsRegionMerge(
      data, this.state.width, this.state.height, palette, threshold
    );

    const corrected = this.state.colorMatcher.neighborCorrect(
      merged, this.state.width, this.state.height
    );

    const colorCount = new Map();
    for (const p of corrected) {
      colorCount.set(p.matchedColorId, (colorCount.get(p.matchedColorId) || 0) + 1);
    }

    this.state.matchedPixels = {
      pixels: corrected,
      colorCount: colorCount
    };

    this.state.mergeGroups = this.state.colorMatcher.getMergeGroups(corrected);

    const label = document.getElementById('merge-count-label');
    if (label) {
      label.textContent = `(使用 ${colorCount.size} 色)`;
    }

    this.refreshRender();
    this.updateMaterialPanel();
    this.saveState();
  }

  applyRotationToData(deg) {
    if (!this.state.initialMappedData) return;

    let result = this.state.initialMappedData;
    let w = this.state.width;
    let h = this.state.height;

    for (let t = 0; t < deg / 90; t++) {
      const rotated = [];
      for (const p of result) {
        rotated.push({
          ...p,
          x: h - 1 - p.y,
          y: p.x,
        });
      }
      [w, h] = [h, w];
      result = rotated;
    }

    this.state.width = w;
    this.state.height = h;
    this.state.initialMappedData = result;
    this.pixelizer.initialMappedData = result;
    this.pixelizer.lastWidth = w;
    this.pixelizer.lastHeight = h;
    this.reprocessMerge();
  }

  refreshRender() {
    if (!this.state.matchedPixels) return;

    this.renderer.pixelSize = this.state.pixelSize;
    this.renderer.showGrid = this.state.showGrid;
    this.renderer.showLabels = this.state.showLabels;
    this.renderer.showPegboard = this.state.showPegboard;
    this.renderer.pegboardSize = this.state.pegboardSize;
    this.renderer.mirror = this.state.mirror;
    this.renderer.ironRef = this.state.ironRef;

    this.renderer.render(
      this.state.matchedPixels.pixels,
      this.state.width,
      this.state.height,
      this.state.colorMap
    );

    document.getElementById('zoom-level').textContent = `${this.state.pixelSize}px`;
  }

  fitCanvasSize() {
    if (!this.state.matchedPixels || !this.state.width) return;
    const container = this.canvas.parentElement;
    const cw = container.clientWidth - 20;
    const ch = container.clientHeight - 50;
    const maxPw = Math.floor(cw / this.state.width);
    const maxPh = Math.floor(ch / this.state.height);
    const ns = Math.max(8, Math.min(40, Math.min(maxPw, maxPh)));
    this.state.pixelSize = ns;
    document.getElementById('pixel-size').value = ns;
    this.renderer.pixelSize = ns;
  }

  updateMaterialPanel() {
    if (!this.state.matchedPixels) return;
    this.updateModalMaterial();
  }

  updateModalMaterial() {
    if (!this.state.matchedPixels) return;

    const sorted = Array.from(this.state.matchedPixels.colorCount.entries())
      .filter(([id]) => id !== '__BG__')
      .sort((a, b) => b[1] - a[1]);

    let colorInfoMap = {};
    if (this.state.colorMap) {
      for (const c of this.state.colorMap.colors) {
        colorInfoMap[c.id] = c;
      }
    }

    let html = '<table class="modal-table"><tr><th>预览</th><th>色号</th><th>名称</th><th>数量</th></tr>';
    for (const [colorId, count] of sorted) {
      const info = colorInfoMap[colorId];
      const hex = info ? info.hex : '#CCC';
      const name = info ? info.name : colorId;
      html += `<tr>
        <td><span class="color-swatch" style="background:${hex}"></span></td>
        <td>${colorId}</td>
        <td>${name}</td>
        <td>×${count}</td></tr>`;
    }
    html += '</table>';

    document.getElementById('modal-material-list').innerHTML = html;

    const total = this.state.width * this.state.height;
    const bg = this.state.matchedPixels.colorCount.get('__BG__') || 0;
    const price = parseFloat(document.getElementById('modal-bead-price').value || 0.1);
    document.getElementById('modal-summary').textContent =
      `图纸: ${this.state.width}×${this.state.height} | 总计 ${total} 颗 | 背景 ${bg} 颗 | 约 ¥${((total - bg) * price).toFixed(2)}`;
  }

  showMaterialModal() {
    this.updateModalMaterial();
    document.getElementById('material-modal').style.display = 'flex';
  }

  hideMaterialModal() {
    document.getElementById('material-modal').style.display = 'none';
  }

  saveState() {
    const state = {
      matchedPixels: this.state.matchedPixels ? {
        pixels: JSON.parse(JSON.stringify(this.state.matchedPixels.pixels)),
        colorCount: Object.fromEntries(this.state.matchedPixels.colorCount),
      } : null,
      mergeGroups: this.state.mergeGroups ? Object.fromEntries(this.state.mergeGroups) : null,
      width: this.state.width,
      height: this.state.height,
      brand: this.state.brand,
      similarityThreshold: this.state.similarityThreshold,
      pixelSize: this.state.pixelSize,
      showGrid: this.state.showGrid,
      showLabels: this.state.showLabels,
      showPegboard: this.state.showPegboard,
      pegboardSize: this.state.pegboardSize,
      mirror: this.state.mirror,
      ironRef: this.state.ironRef,
      rotation: this.state.rotation,
      bgTolerance: this.state.bgTolerance,
    };
    this.history.push(state);
    this.updateUndoRedoButtons();
  }

  undo() {
    const state = this.history.undo();
    if (!state) return;
    if (state.matchedPixels) {
      state.matchedPixels.colorCount = new Map(Object.entries(state.matchedPixels.colorCount));
    }
    if (state.mergeGroups) {
      state.mergeGroups = new Map(Object.entries(state.mergeGroups));
    }
    this.applyState(state);
    this.updateUndoRedoButtons();
  }

  redo() {
    const state = this.history.redo();
    if (!state) return;
    if (state.matchedPixels) {
      state.matchedPixels.colorCount = new Map(Object.entries(state.matchedPixels.colorCount));
    }
    if (state.mergeGroups) {
      state.mergeGroups = new Map(Object.entries(state.mergeGroups));
    }
    this.applyState(state);
    this.updateUndoRedoButtons();
  }

  applyState(state) {
    this.state.matchedPixels = state.matchedPixels;
    this.state.mergeGroups = state.mergeGroups;
    this.state.width = state.width;
    this.state.height = state.height;
    this.state.brand = state.brand;
    this.state.similarityThreshold = state.similarityThreshold;
    this.state.pixelSize = state.pixelSize;
    this.state.showGrid = state.showGrid;
    this.state.showLabels = state.showLabels;
    this.state.showPegboard = state.showPegboard;
    this.state.pegboardSize = state.pegboardSize;
    this.state.mirror = state.mirror;
    this.state.ironRef = state.ironRef;
    this.state.rotation = state.rotation;
    this.state.bgTolerance = state.bgTolerance;

    document.getElementById('select-brand').value = this.state.brand;
    document.getElementById('similarity-threshold').value = this.state.similarityThreshold;
    document.getElementById('sim-label').textContent = `${this.state.similarityThreshold}`;
    document.getElementById('pixel-size').value = this.state.pixelSize;
    document.getElementById('show-grid').checked = this.state.showGrid;
    document.getElementById('show-labels').checked = this.state.showLabels;
    document.getElementById('show-pegboard').checked = this.state.showPegboard;
    document.getElementById('select-pegboard').value = this.state.pegboardSize;
    document.getElementById('show-mirror').checked = this.state.mirror;
    document.getElementById('show-iron-ref').checked = this.state.ironRef;
    document.getElementById('select-rotate').value = this.state.rotation;
    document.getElementById('bg-tolerance').value = this.state.bgTolerance;

    if (this.state.matchedPixels) {
      const colorMap = getPalette(this.state.brand);
      this.state.colorMap = colorMap;
      this.state.colorMatcher = new ColorMatcher(colorMap.colors);
    }

    this.refreshRender();
    this.updateMaterialPanel();
  }

  updateUndoRedoButtons() {
    document.getElementById('btn-undo').disabled = !this.history.canUndo();
    document.getElementById('btn-redo').disabled = !this.history.canRedo();
  }

  updateUI() {
    document.getElementById('btn-undo').disabled = true;
    document.getElementById('btn-redo').disabled = true;
    document.getElementById('btn-export-png').disabled = true;
    document.getElementById('btn-export-pdf').disabled = true;
    document.getElementById('btn-export-list').disabled = true;
    document.getElementById('btn-pixelize').disabled = true;
    document.getElementById('btn-show-material').disabled = true;
    document.getElementById('btn-bg-auto').disabled = true;
    document.getElementById('btn-bg-manual').disabled = true;
    document.getElementById('btn-bg-restore').disabled = true;
  }

  resetAll() {
    this.state.uploadedImage = null;
    this.state.imageUrl = null;
    this.state.dominantPixels = null;
    this.state.initialMappedData = null;
    this.state.matchedPixels = null;
    this.state.colorMap = null;
    this.state.colorMatcher = null;
    this.state.mergeGroups = null;
    this.state.width = 0;
    this.state.height = 0;
    this.state.editMode = 'none';
    this.state.batchSourceId = null;
      this.state.batchTargetId = null;
      this.state.excludedColors = new Set();
      this.state.activeReplaceColor = null;
      this.state.eyedropperMode = false;

    this.canvas.width = 0;
    this.canvas.height = 0;
    this.history.clear();
    this.setEditMode('none');

    document.getElementById('drop-zone').style.display = 'flex';
    document.getElementById('drop-zone').querySelector('.drop-hint').innerHTML = `
      <span class="drop-icon">📁</span><p>拖拽图片到此处<br>或点击上方"上传图片"按钮</p><small>支持 PNG / JPG / BMP</small>`;

    document.getElementById('material-modal').style.display = 'none';
    document.getElementById('batch-preview-panel').style.display = 'none';
    document.getElementById('btn-export-png').disabled = true;
    document.getElementById('btn-export-pdf').disabled = true;
    document.getElementById('btn-export-list').disabled = true;
    document.getElementById('btn-pixelize').disabled = true;
    document.getElementById('btn-show-material').disabled = true;
    document.getElementById('btn-bg-auto').disabled = true;
    document.getElementById('btn-bg-manual').disabled = true;
    document.getElementById('btn-bg-restore').disabled = true;
    document.getElementById('btn-downscale').disabled = true;
    document.getElementById('zoom-level').textContent = '20px';
    document.getElementById('merge-count-label').textContent = '(使用 0 色)';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new App();
});
