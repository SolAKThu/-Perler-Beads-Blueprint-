class ColorMatcher {
  constructor(paletteColors) {
    this.colors = paletteColors.map(c => ({
      ...c,
      lab: ColorMatcher.rgbToLab(c.rgb[0], c.rgb[1], c.rgb[2])
    }));
    this.labCache = new Map();
    this.idToColor = {};
    for (const c of this.colors) {
      this.idToColor[c.id] = c;
    }
  }

  static rgbToLab(r, g, b) {
    let rr = r / 255;
    let gg = g / 255;
    let bb = b / 255;

    rr = rr > 0.04045 ? Math.pow((rr + 0.055) / 1.055, 2.4) : rr / 12.92;
    gg = gg > 0.04045 ? Math.pow((gg + 0.055) / 1.055, 2.4) : gg / 12.92;
    bb = bb > 0.04045 ? Math.pow((bb + 0.055) / 1.055, 2.4) : bb / 12.92;

    const x = (rr * 0.4124564 + gg * 0.3575761 + bb * 0.1804375) / 0.95047;
    const y = (rr * 0.2126729 + gg * 0.7151522 + bb * 0.072175);
    const z = (rr * 0.0193339 + gg * 0.119192 + bb * 0.9503041) / 1.08883;

    const fx = x > 0.008856 ? Math.cbrt(x) : (7.787 * x) + (16 / 116);
    const fy = y > 0.008856 ? Math.cbrt(y) : (7.787 * y) + (16 / 116);
    const fz = z > 0.008856 ? Math.cbrt(z) : (7.787 * z) + (16 / 116);

    return [
      (116 * fy) - 16,
      500 * (fx - fy),
      200 * (fy - fz)
    ];
  }

  static deltaE(lab1, lab2) {
    const dL = lab1[0] - lab2[0];
    const da = lab1[1] - lab2[1];
    const db = lab1[2] - lab2[2];
    return Math.sqrt(dL * dL + da * da + db * db);
  }

  static deltaE76(lab1, lab2) {
    return ColorMatcher.deltaE(lab1, lab2);
  }

  getCachedLab(r, g, b) {
    const key = `${r},${g},${b}`;
    if (!this.labCache.has(key)) {
      this.labCache.set(key, ColorMatcher.rgbToLab(r, g, b));
    }
    return this.labCache.get(key);
  }

  findNearest(r, g, b) {
    const lab = this.getCachedLab(r, g, b);
    let minDist = Infinity;
    let nearest = this.colors[0];

    for (const color of this.colors) {
      const dist = ColorMatcher.deltaE76(lab, color.lab);
      if (dist < minDist) {
        minDist = dist;
        nearest = color;
      }
    }

    return { color: nearest, distance: minDist };
  }

  matchAll(pixels) {
    const result = [];
    const colorCount = new Map();

    for (const pixel of pixels) {
      const match = this.findNearest(pixel.r, pixel.g, pixel.b);
      result.push({
        x: pixel.x,
        y: pixel.y,
        originalRgb: [pixel.r, pixel.g, pixel.b],
        matchedColorId: match.color.id,
        matchedRgb: match.color.rgb,
        matchedHex: match.color.hex,
        distance: match.distance
      });

      const key = match.color.id;
      colorCount.set(key, (colorCount.get(key) || 0) + 1);
    }

    return { pixels: result, colorCount };
  }

  getColorById(id) {
    return this.idToColor[id] || this.colors.find(c => c.id === id) || null;
  }

  getMergeGroups(matchedPixels) {
    const groups = new Map();
    for (const p of matchedPixels) {
      const id = p.matchedColorId;
      if (!groups.has(id)) {
        const color = this.getColorById(id);
        groups.set(id, {
          representativeId: id,
          representativeRgb: color ? color.rgb : [0, 0, 0],
          representativeHex: color ? color.hex : '#000000',
          members: [id],
          count: 0,
          mergedFrom: []
        });
      }
      groups.get(id).count++;
    }
    return groups;
  }

  neighborCorrect(matchedPixels, width, height) {
    const pixelMap = new Map();
    for (const p of matchedPixels) {
      pixelMap.set(`${p.x},${p.y}`, p);
    }

    const whiteIds = new Set();
    for (const c of this.colors) {
      const lab = c.lab;
      if (lab[0] > 80 && Math.abs(lab[1]) < 15 && Math.abs(lab[2]) < 15) {
        whiteIds.add(c.id);
      }
    }

    const corrected = matchedPixels.map(p => {
      const { x, y } = p;
      if (!whiteIds.has(p.matchedColorId)) return p;

      const neighbors = [
        [-1, -1], [0, -1], [1, -1],
        [-1, 0],           [1, 0],
        [-1, 1],  [0, 1],  [1, 1]
      ];

      const counts = new Map();
      for (const [dx, dy] of neighbors) {
        const nx = x + dx, ny = y + dy;
        const neighbor = pixelMap.get(`${nx},${ny}`);
        if (neighbor && !whiteIds.has(neighbor.matchedColorId)) {
          const nid = neighbor.matchedColorId;
          counts.set(nid, (counts.get(nid) || 0) + 1);
        }
      }

      if (counts.size === 0) return p;

      let bestNeighbor = null;
      let bestCount = 0;
      for (const [nid, cnt] of counts) {
        if (cnt > bestCount) { bestCount = cnt; bestNeighbor = nid; }
      }

      if (bestCount >= 2) {
        const colorInfo = this.getColorById(bestNeighbor);
        if (colorInfo) {
          return {
            ...p,
            matchedColorId: bestNeighbor,
            matchedRgb: colorInfo.rgb,
            matchedHex: colorInfo.hex,
            correctedBy: p.matchedColorId
          };
        }
      }

      return p;
    });

    return corrected;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ColorMatcher };
}
