class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.pixelSize = 20;
    this.showGrid = true;
    this.showLabels = true;
    this.showPegboard = false;
    this.pegboardSize = 29;
    this.mirror = false;
    this.ironRef = false;
    this.labelColor = '#333333';
    this.gridColor = '#CCCCCC';
    this.bgColor = '#FFFFFF';
    this.selectedPixel = null;
    this.highlightMode = null;
    this.editPreviewPixels = null;
  }

  render(matchedPixels, width, height, colorMap) {
    const ps = this.pixelSize;
    const cw = width * ps;
    const ch = height * ps;

    this.canvas.width = cw;
    this.canvas.height = ch;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);

    this.ctx.fillStyle = this.bgColor;
    this.ctx.fillRect(0, 0, cw, ch);

    const pixelMap = {};
    for (const p of matchedPixels) {
      pixelMap[`${p.x},${p.y}`] = p;
    }

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let drawX = x;
        let drawY = y;

        if (this.ironRef) drawX = width - 1 - x;

        const pixel = pixelMap[`${drawX},${drawY}`];
        if (!pixel) continue;

        const isErased = pixel.matchedColorId === '__BG__';

        if (isErased) {
          this.drawCheckerboard(x * ps, y * ps, ps);
        } else {
          this.ctx.fillStyle = pixel.matchedHex || '#000000';
          this.ctx.fillRect(x * ps, y * ps, ps, ps);
        }
      }
    }

    if (this.gridColor !== 'transparent' && this.showGrid) {
      this.ctx.strokeStyle = this.gridColor;
      this.ctx.lineWidth = 0.5;

      for (let x = 0; x <= width; x++) {
        this.ctx.beginPath();
        this.ctx.moveTo(x * ps, 0);
        this.ctx.lineTo(x * ps, ch);
        this.ctx.stroke();
      }

      for (let y = 0; y <= height; y++) {
        this.ctx.beginPath();
        this.ctx.moveTo(0, y * ps);
        this.ctx.lineTo(cw, y * ps);
        this.ctx.stroke();
      }
    }

    if (this.showLabels && ps >= 12) {
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      const fontSize = Math.max(6, Math.min(ps * 0.38, 10));
      this.ctx.font = `bold ${fontSize}px monospace`;

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const pixel = pixelMap[`${x},${y}`];
          if (!pixel) continue;
          if (pixel.matchedColorId === '__BG__') continue;

          const shortLabel = this.getShortLabel(pixel.matchedColorId);
          const cx = x * ps + ps / 2;
          const cy = y * ps + ps / 2;

          const bgRgb = pixel.matchedRgb || [128, 128, 128];
          const luminance = 0.299 * bgRgb[0] + 0.587 * bgRgb[1] + 0.114 * bgRgb[2];
          this.ctx.fillStyle = luminance > 140 ? '#1A1A1A' : '#FAFAFA';
          this.ctx.fillText(shortLabel, cx, cy);
        }
      }
    }

    if (this.showPegboard) {
      this.ctx.strokeStyle = 'rgba(255, 107, 107, 0.5)';
      this.ctx.lineWidth = 1.5;
      this.ctx.setLineDash([6, 4]);

      const pbs = this.pegboardSize;
      for (let bx = pbs; bx < width; bx += pbs) {
        this.ctx.beginPath();
        this.ctx.moveTo(bx * ps, 0);
        this.ctx.lineTo(bx * ps, ch);
        this.ctx.stroke();
      }
      for (let by = pbs; by < height; by += pbs) {
        this.ctx.beginPath();
        this.ctx.moveTo(0, by * ps);
        this.ctx.lineTo(cw, by * ps);
        this.ctx.stroke();
      }

      this.ctx.setLineDash([]);

      if (ps >= 15) {
        this.ctx.fillStyle = '#E53935';
        this.ctx.font = `bold ${Math.round(ps * 0.45)}px sans-serif`;
        this.ctx.textAlign = 'right';
        this.ctx.textBaseline = 'bottom';

        let boardNum = 1;
        for (let by = 0; by < height; by += pbs) {
          for (let bx = 0; bx < width; bx += pbs) {
            this.ctx.fillText(
              `板${boardNum++}`,
              (bx + pbs) * ps - 3,
              (by + pbs) * ps - 3
            );
          }
        }
      }
    }

    if (this.selectedPixel && this.highlightMode) {
      const { x, y } = this.selectedPixel;
      this.ctx.strokeStyle = this.highlightMode === 'erase' ? '#E53935' : '#1565C0';
      this.ctx.lineWidth = Math.max(2, Math.round(ps * 0.15));
      this.ctx.setLineDash([]);
      const pad = Math.max(1, Math.round(ps * 0.08));
      this.ctx.strokeRect(x * ps + pad, y * ps + pad, ps - pad * 2, ps - pad * 2);

      this.ctx.fillStyle = this.highlightMode === 'erase' ? 'rgba(229,57,53,0.3)' : 'rgba(21,101,192,0.25)';
      this.ctx.fillRect(x * ps, y * ps, ps, ps);
    }

    if (this.editPreviewPixels) {
      for (const p of this.editPreviewPixels) {
        this.ctx.strokeStyle = '#FF6D00';
        this.ctx.lineWidth = Math.max(2, Math.round(ps * 0.12));
        this.ctx.setLineDash([]);
        const pad = Math.max(1, Math.round(ps * 0.05));
        this.ctx.strokeRect(p.x * ps + pad, p.y * ps + pad, ps - pad * 2, ps - pad * 2);
        this.ctx.fillStyle = 'rgba(255,109,0,0.2)';
        this.ctx.fillRect(p.x * ps, p.y * ps, ps, ps);
      }
    }
  }

  drawCheckerboard(x, y, size) {
    const checkerSize = Math.max(2, Math.round(size / 4));
    const rows = Math.ceil(size / checkerSize);
    const cols = Math.ceil(size / checkerSize);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        this.ctx.fillStyle = (r + c) % 2 === 0 ? '#E8E8E8' : '#FAFAFA';
        const cw = Math.min(checkerSize, size - c * checkerSize);
        const ch = Math.min(checkerSize, size - r * checkerSize);
        this.ctx.fillRect(
          x + c * checkerSize,
          y + r * checkerSize,
          cw, ch
        );
      }
    }
  }

  pixelFromMouse(e) {
    const rect = this.canvas.getBoundingClientRect();
    const canvasX = e.clientX - rect.left;
    const canvasY = e.clientY - rect.top;

    const px = Math.floor(canvasX / this.pixelSize);
    const py = Math.floor(canvasY / this.pixelSize);

    return { x: px, y: py };
  }

  pixelToScreen(pixelX, pixelY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + pixelX * this.pixelSize + this.pixelSize / 2,
      y: rect.top + pixelY * this.pixelSize + this.pixelSize
    };
  }

  setHighlight(pixel, mode) {
    this.selectedPixel = pixel;
    this.highlightMode = mode;
  }

  clearHighlight() {
    this.selectedPixel = null;
    this.highlightMode = null;
  }

  setEditPreview(pixels) {
    this.editPreviewPixels = pixels;
  }

  clearEditPreview() {
    this.editPreviewPixels = null;
  }

  renderLegend(colorCount, colorMap, canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    const sorted = Array.from(colorCount.entries())
      .sort((a, b) => b[1] - a[1]);

    const itemHeight = 28;
    const padding = 8;
    canvas.width = 220;
    canvas.height = sorted.length * itemHeight + padding * 2;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#FAFAFA';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < sorted.length; i++) {
      const [colorId, count] = sorted[i];
      const y = padding + i * itemHeight;

      let colorInfo = null;
      for (const c of colorMap.colors) {
        if (c.id === colorId) {
          colorInfo = c;
          break;
        }
      }

      if (!colorInfo) continue;

      ctx.fillStyle = colorInfo.hex;
      ctx.fillRect(4, y + 4, 20, 20);

      ctx.strokeStyle = '#CCCCCC';
      ctx.strokeRect(4, y + 4, 20, 20);

      ctx.fillStyle = '#333333';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${colorId} ${colorInfo.name}`, 30, y + 14);

      ctx.fillStyle = '#888888';
      ctx.textAlign = 'right';
      ctx.fillText(`×${count}`, canvas.width - 12, y + 14);
    }
  }

  getShortLabel(colorId) {
    if (!colorId) return '?';
    const parts = colorId.match(/^([A-Z]+)(\d+)$/);
    if (parts) {
      return parts[2];
    }
    return colorId.length > 3 ? colorId.substring(colorId.length - 2) : colorId;
  }

  getRenderedData() {
    return this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
  }

  getCanvas() {
    return this.canvas;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Renderer };
}
