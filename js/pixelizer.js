class Pixelizer {
  constructor() {
    this.aiProviders = [];
    this.activeProvider = null;
    this.initialMappedData = null;
    this.lastWidth = 0;
    this.lastHeight = 0;
  }

  registerAIProvider(name, processor) {
    this.aiProviders.push({ name, processor });
    if (!this.activeProvider) this.activeProvider = name;
  }

  useAI(name) {
    const provider = this.aiProviders.find(p => p.name === name);
    if (provider) this.activeProvider = name;
  }

  getImageDataViaCanvas(source) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        resolve({ imageData: ctx.getImageData(0, 0, img.width, img.height), width: img.width, height: img.height });
      };
      img.onerror = reject;
      if (typeof source === 'string') {
        img.src = source;
      } else if (source instanceof Blob || source instanceof File) {
        img.src = URL.createObjectURL(source);
      } else {
        reject(new Error('Unsupported image source'));
      }
    });
  }

  async pixelizeImage(source, targetW, targetH, mode, sharpness, options = {}) {
    const { imageData, width: imgW, height: imgH } = await this.getImageDataViaCanvas(source);

    const aspectRatio = imgH / imgW;
    let N = targetW;
    let M = Math.max(1, Math.round(N * aspectRatio));
    if (options.keepSize) { N = targetW; M = targetH; }

    const quality = options.quality || 'high';
    let dominantPixels;
    if (quality === 'low') {
      dominantPixels = this.extractAverageColors(imageData, imgW, imgH, N, M);
    } else {
      dominantPixels = this.extractDominantColors(imageData, imgW, imgH, N, M);
    }

    this.lastWidth = N;
    this.lastHeight = M;

    return {
      dominantPixels,
      width: N,
      height: M,
      imgWidth: imgW,
      imgHeight: imgH
    };
  }

  extractDominantColors(imageData, iw, ih, N, M) {
    const cellW = iw / N;
    const cellH = ih / M;
    const data = imageData.data;
    const pixels = [];

    for (let ny = 0; ny < M; ny++) {
      for (let nx = 0; nx < N; nx++) {
        const startX = Math.floor(nx * cellW);
        const startY = Math.floor(ny * cellH);
        const endX = Math.floor((nx + 1) * cellW);
        const endY = Math.floor((ny + 1) * cellH);

        const colorCount = new Map();

        for (let py = startY; py < endY; py++) {
          for (let px = startX; px < endX; px++) {
            const idx = (py * iw + px) * 4;
            const a = data[idx + 3];
            if (a < 128) continue;

            const r = Math.min(255, Math.round(data[idx] / 16) * 16);
            const g = Math.min(255, Math.round(data[idx + 1] / 16) * 16);
            const b = Math.min(255, Math.round(data[idx + 2] / 16) * 16);
            const key = `${r},${g},${b}`;
            colorCount.set(key, (colorCount.get(key) || 0) + 1);
          }
        }

        if (colorCount.size === 0) {
          pixels.push({ x: nx, y: ny, r: 255, g: 255, b: 255 });
          continue;
        }

        let bestKey = null;
        let bestCount = 0;
        for (const [key, count] of colorCount) {
          if (count > bestCount) { bestCount = count; bestKey = key; }
        }

        const parts = bestKey.split(',').map(Number);
        pixels.push({ x: nx, y: ny, r: parts[0], g: parts[1], b: parts[2] });
      }
    }

    return pixels;
  }

  extractAverageColors(imageData, iw, ih, N, M) {
    const cellW = iw / N;
    const cellH = ih / M;
    const data = imageData.data;
    const pixels = [];

    for (let ny = 0; ny < M; ny++) {
      for (let nx = 0; nx < N; nx++) {
        const startX = Math.floor(nx * cellW);
        const startY = Math.floor(ny * cellH);
        const endX = Math.floor((nx + 1) * cellW);
        const endY = Math.floor((ny + 1) * cellH);

        let sumR = 0, sumG = 0, sumB = 0, count = 0;

        for (let py = startY; py < endY; py++) {
          for (let px = startX; px < endX; px++) {
            const idx = (py * iw + px) * 4;
            if (data[idx + 3] < 128) continue;
            sumR += data[idx];
            sumG += data[idx + 1];
            sumB += data[idx + 2];
            count++;
          }
        }

        if (count === 0) {
          pixels.push({ x: nx, y: ny, r: 255, g: 255, b: 255 });
        } else {
          pixels.push({
            x: nx, y: ny,
            r: Math.round(sumR / count),
            g: Math.round(sumG / count),
            b: Math.round(sumB / count)
          });
        }
      }
    }

    return pixels;
  }

  findNearestEuclidean(r, g, b, palette) {
    let minDist = Infinity;
    let nearest = palette[0];
    for (const c of palette) {
      const dr = r - c.rgb[0];
      const dg = g - c.rgb[1];
      const db = b - c.rgb[2];
      const dist = dr * dr + dg * dg + db * db;
      if (dist < minDist) { minDist = dist; nearest = c; }
    }
    return nearest;
  }

  matchDominantToPalette(dominantPixels, palette) {
    const result = [];
    const paletteWithLab = palette.map(c => ({
      ...c,
      lab: ColorMatcher.rgbToLab(c.rgb[0], c.rgb[1], c.rgb[2])
    }));
    const labCache = new Map();

    for (const p of dominantPixels) {
      let lab;
      const key = `${p.r},${p.g},${p.b}`;
      if (labCache.has(key)) {
        lab = labCache.get(key);
      } else {
        lab = ColorMatcher.rgbToLab(p.r, p.g, p.b);
        labCache.set(key, lab);
      }

      let minDist = Infinity;
      let nearest = paletteWithLab[0];
      for (const c of paletteWithLab) {
        const dL = lab[0] - c.lab[0];
        const da = lab[1] - c.lab[1];
        const db = lab[2] - c.lab[2];
        const dist = Math.sqrt(dL * dL + da * da + db * db);
        if (dist < minDist) { minDist = dist; nearest = c; }
      }

      result.push({
        x: p.x, y: p.y,
        originalRgb: [p.r, p.g, p.b],
        matchedColorId: nearest.id,
        matchedRgb: nearest.rgb,
        matchedHex: nearest.hex
      });
    }
    return result;
  }

  bfsRegionMerge(data, width, height, palette, similarityThreshold) {
    if (similarityThreshold <= 0) return data;

    const grid = Array.from({ length: height }, () => Array(width).fill(null));
    for (const cell of data) {
      grid[cell.y][cell.x] = cell;
    }

    const visited = Array.from({ length: height }, () => Array(width).fill(false));
    const result = data.map(c => ({ ...c }));
    const resultMap = {};
    for (const cell of result) {
      resultMap[`${cell.x},${cell.y}`] = cell;
    }

    const thr = similarityThreshold;

    const palLabMap = {};
    for (const c of palette) {
      palLabMap[c.id] = ColorMatcher.rgbToLab(c.rgb[0], c.rgb[1], c.rgb[2]);
    }

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (visited[y][x]) continue;
        const cell = grid[y][x];
        if (!cell) continue;

        const cellLab = palLabMap[cell.matchedColorId];
        if (!cellLab) continue;

        const region = [];
        const queue = [{ x, y }];
        let queueHead = 0;
        visited[y][x] = true;

        while (queueHead < queue.length) {
          const { x: cx, y: cy } = queue[queueHead++];
          region.push(grid[cy][cx]);

          const neighbors = [[0, -1], [1, 0], [0, 1], [-1, 0]];
          for (const [dx, dy] of neighbors) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            if (visited[ny][nx]) continue;

            const nCell = grid[ny][nx];
            if (!nCell) continue;

            const nLab = palLabMap[nCell.matchedColorId];
            if (!nLab) continue;

            const dL = cellLab[0] - nLab[0];
            const da = cellLab[1] - nLab[1];
            const db = cellLab[2] - nLab[2];
            const dist = Math.sqrt(dL * dL + da * da + db * db);

            if (dist < thr) {
              visited[ny][nx] = true;
              queue.push({ x: nx, y: ny });
            }
          }
        }

        if (region.length > 1) {
          const freq = new Map();
          for (const rc of region) {
            freq.set(rc.matchedColorId, (freq.get(rc.matchedColorId) || 0) + 1);
          }
          let bestId = null, bestCount = 0;
          for (const [id, count] of freq) {
            if (count > bestCount) { bestCount = count; bestId = id; }
          }

          const colorInfo = palette.find(c => c.id === bestId);
          if (colorInfo) {
            for (const rc of region) {
              const rcell = resultMap[`${rc.x},${rc.y}`];
              if (rcell) {
                rcell.matchedColorId = bestId;
                rcell.matchedRgb = colorInfo.rgb;
                rcell.matchedHex = colorInfo.hex;
              }
            }
          }
        }
      }
    }

    return result;
  }

  floodFillBackground(matchedPixels, width, height, bgColorIds) {
    const grid = Array.from({ length: height }, () => Array(width).fill(null));
    for (const p of matchedPixels) {
      grid[p.y][p.x] = p;
    }

    const isExternal = Array.from({ length: height }, () => Array(width).fill(false));
    const queue = [];

    for (let x = 0; x < width; x++) {
      const topCell = grid[0][x];
      if (topCell && bgColorIds.has(topCell.matchedColorId)) {
        queue.push({ x, y: 0 });
        isExternal[0][x] = true;
      }
      const bottomCell = grid[height - 1][x];
      if (bottomCell && bgColorIds.has(bottomCell.matchedColorId)) {
        queue.push({ x, y: height - 1 });
        isExternal[height - 1][x] = true;
      }
    }
    for (let y = 1; y < height - 1; y++) {
      const leftCell = grid[y][0];
      if (leftCell && bgColorIds.has(leftCell.matchedColorId)) {
        queue.push({ x: 0, y });
        isExternal[y][0] = true;
      }
      const rightCell = grid[y][width - 1];
      if (rightCell && bgColorIds.has(rightCell.matchedColorId)) {
        queue.push({ x: width - 1, y });
        isExternal[y][width - 1] = true;
      }
    }

    while (queue.length > 0) {
      const { x, y } = queue.shift();
      const neighbors = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (const [dx, dy] of neighbors) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        if (isExternal[ny][nx]) continue;

        const cell = grid[ny][nx];
        if (cell && bgColorIds.has(cell.matchedColorId)) {
          isExternal[ny][nx] = true;
          queue.push({ x: nx, y: ny });
        }
      }
    }

    const result = [];
    for (const p of matchedPixels) {
      if (isExternal[p.y][p.x]) {
        result.push({
          ...p,
          matchedColorId: '__BG__',
          matchedRgb: [220, 220, 220],
          matchedHex: '#DCDCDC',
          restoreColorId: p.matchedColorId,
          restoreRgb: p.matchedRgb,
          restoreHex: p.matchedHex
        });
      } else {
        result.push(p);
      }
    }

    return result;
  }

  identifyBackgroundColorKeys(matchedPixels, width, height) {
    const idToLab = new Map();
    const allIds = new Set();

    const edgeSet = new Set();
    for (let x = 0; x < width; x++) {
      edgeSet.add(`0,${x}`);
      edgeSet.add(`${height - 1},${x}`);
    }
    for (let y = 1; y < height - 1; y++) {
      edgeSet.add(`${y},0`);
      edgeSet.add(`${y},${width - 1}`);
    }

    const edgeCounts = new Map();
    for (const p of matchedPixels) {
      allIds.add(p.matchedColorId);
      if (edgeSet.has(`${p.y},${p.x}`)) {
        edgeCounts.set(p.matchedColorId, (edgeCounts.get(p.matchedColorId) || 0) + 1);
      }
    }

    for (const id of allIds) {
      const color = getPaletteColors('perler');
      const found = color.find(c => c.id === id);
      if (!found) {
        const artkal = getPaletteColors('artkal');
        const fa = artkal.find(c => c.id === id);
        if (fa) {
          idToLab.set(id, ColorMatcher.rgbToLab(fa.rgb[0], fa.rgb[1], fa.rgb[2]));
        }
        continue;
      }
      idToLab.set(id, ColorMatcher.rgbToLab(found.rgb[0], found.rgb[1], found.rgb[2]));
    }

    const bgKeys = new Set();
    for (const [id, count] of edgeCounts) {
      const lab = idToLab.get(id);
      if (lab && lab[0] > 78) {
        bgKeys.add(id);
      }
    }

    if (bgKeys.size === 0 && edgeCounts.size > 0) {
      let bestId = null, bestCount = 0;
      for (const [id, count] of edgeCounts) {
        if (count > bestCount) { bestCount = count; bestId = id; }
      }
      if (bestId) bgKeys.add(bestId);
    }

    return bgKeys;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Pixelizer };
}
