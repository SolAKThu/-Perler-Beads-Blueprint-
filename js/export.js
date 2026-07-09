class Exporter {
  constructor(renderer, appState) {
    this.renderer = renderer;
    this.appState = appState;
  }

  renderTextToDataUrl(text, fontSize, color) {
    const scale = 3;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const fSize = (fontSize || 14) * scale;
    ctx.font = `bold ${fSize}px "Microsoft YaHei", "SimHei", "PingFang SC", sans-serif`;
    const metrics = ctx.measureText(text);
    const w = Math.ceil(metrics.width) + 4;
    const h = Math.ceil(fSize * 1.5);
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.font = `bold ${fSize}px "Microsoft YaHei", "SimHei", "PingFang SC", sans-serif`;
    ctx.fillStyle = color || '#333333';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(text, 0, 0);
    return { dataUrl: canvas.toDataURL('image/png'), width: w / scale, height: h / scale };
  }

  renderMultiTextToDataUrl(lines, fontSize, color) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const fSize = fontSize || 12;
    const lineHeight = fSize * 1.4;
    ctx.font = `${fSize}px "Microsoft YaHei", "SimHei", "PingFang SC", sans-serif`;

    let maxW = 0;
    for (const line of lines) {
      const m = ctx.measureText(line);
      if (m.width > maxW) maxW = m.width;
    }

    const w = Math.ceil(maxW) + 4;
    const h = Math.ceil(lines.length * lineHeight) + 4;
    canvas.width = w;
    canvas.height = h;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.font = `${fSize}px "Microsoft YaHei", "SimHei", "PingFang SC", sans-serif`;
    ctx.fillStyle = color || '#333333';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], 2, 2 + i * lineHeight);
    }

    return canvas.toDataURL('image/png');
  }

  renderTableToDataUrl(headers, rows, colWidths) {
    const scale = 3;
    const fontSize = 10 * scale;
    const rowHeight = 18 * scale;
    const headerHeight = 22 * scale;
    const padding = 4 * scale;
    const scaledWidths = colWidths.map(w => w * scale);

    const totalWidth = scaledWidths.reduce((a, b) => a + b, 0);
    const totalHeight = headerHeight + rows.length * rowHeight + padding * 2;

    const canvas = document.createElement('canvas');
    canvas.width = totalWidth + padding * 2;
    canvas.height = totalHeight;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#F0F0F0';
    ctx.fillRect(padding, padding, totalWidth, headerHeight);

    ctx.font = `bold ${fontSize}px "Microsoft YaHei", "SimHei", sans-serif`;
    ctx.fillStyle = '#333333';
    ctx.textBaseline = 'middle';

    let cx = padding + 2 * scale;
    for (let i = 0; i < headers.length; i++) {
      ctx.fillText(headers[i], cx, padding + headerHeight / 2);
      cx += scaledWidths[i];
    }

    ctx.font = `${fontSize}px "Microsoft YaHei", "SimHei", sans-serif`;

    for (let r = 0; r < rows.length; r++) {
      const y = padding + headerHeight + r * rowHeight;
      if (r % 2 === 0) {
        ctx.fillStyle = '#FAFAFA';
        ctx.fillRect(padding, y, totalWidth, rowHeight);
      }

      if (rows[r].swatch) {
        ctx.fillStyle = rows[r].swatch;
        ctx.fillRect(padding + 2 * scale, y + 2 * scale, 14 * scale, 14 * scale);
        ctx.strokeStyle = '#DDD';
        ctx.strokeRect(padding + 2 * scale, y + 2 * scale, 14 * scale, 14 * scale);
      }

      cx = padding + 2 * scale + scaledWidths[0];
      ctx.fillStyle = '#333333';
      for (let c = 1; c < rows[r].values.length; c++) {
        ctx.fillText(rows[r].values[c], cx, y + rowHeight / 2);
        cx += scaledWidths[c];
      }
    }

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: (totalWidth + padding * 2) / scale,
      height: totalHeight / scale
    };
  }

  exportPNG(filename) {
    return new Promise((resolve, reject) => {
      const origPs = this.renderer.pixelSize;
      const targetPs = Math.max(40, origPs * 2);
      this.renderer.pixelSize = targetPs;

      if (window.app && window.app.state && window.app.state.matchedPixels) {
        const app = window.app;
        this.renderer.render(
          app.state.matchedPixels.pixels,
          app.state.width,
          app.state.height,
          app.state.colorMap
        );
      }

      const canvas = this.renderer.getCanvas();
      canvas.toBlob((blob) => {
        this.renderer.pixelSize = origPs;
        if (window.app && window.app.state && window.app.state.matchedPixels) {
          this.renderer.render(
            window.app.state.matchedPixels.pixels,
            window.app.state.width,
            window.app.state.height,
            window.app.state.colorMap
          );
        }
        if (!blob) {
          reject(new Error('PNG export failed'));
          return;
        }
        this.downloadBlob(blob, filename || 'perler-blueprint.png');
        resolve(blob);
      }, 'image/png', 1.0);
    });
  }

  async exportPDF(filename) {
    const { jsPDF } = window.jspdf;
    if (!jsPDF) {
      alert('PDF 导出需要 jsPDF 库，请检查网络连接。');
      return;
    }

    const origPs = this.renderer.pixelSize;
    const targetPs = Math.max(40, origPs * 2);
    this.renderer.pixelSize = targetPs;

    if (window.app && window.app.state && window.app.state.matchedPixels) {
      const app = window.app;
      this.renderer.render(
        app.state.matchedPixels.pixels,
        app.state.width,
        app.state.height,
        app.state.colorMap
      );
    }

    const canvas = this.renderer.getCanvas();
    const imgData = canvas.toDataURL('image/png');

    this.renderer.pixelSize = origPs;
    if (window.app && window.app.state && window.app.state.matchedPixels) {
      this.renderer.render(
        window.app.state.matchedPixels.pixels,
        window.app.state.width,
        window.app.state.height,
        window.app.state.colorMap
      );
    }

    const bw = this.appState.width;
    const bh = this.appState.height;
    const beadMm = 5;
    const marginMm = 6;
    const pageW = bw * beadMm + marginMm * 2;
    const pageH = bh * beadMm + marginMm * 2;
    const minPage = 30;
    const finalW = Math.max(minPage, Math.ceil(pageW));
    const finalH = Math.max(minPage, Math.ceil(pageH));

    const doc = new jsPDF({
      orientation: finalW > finalH ? 'landscape' : 'portrait',
      unit: 'mm',
      format: [finalW, finalH],
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const maxW = pageWidth - marginMm * 2;
    const maxH = pageHeight - marginMm * 2;
    const scale = Math.min(maxW / canvas.width * 0.264583, maxH / canvas.height * 0.264583);
    const imgW = canvas.width * scale;
    const imgH = canvas.height * scale;
    const x = (pageWidth - imgW) / 2;
    const y = (pageHeight - imgH) / 2;

    doc.addImage(imgData, 'PNG', x, y, imgW, imgH);

    doc.save(filename || 'perler-blueprint.pdf');
  }

  renderTextToDataUrlAsync(text, fontSize, color) {
    return new Promise((resolve) => {
      setTimeout(() => resolve(this.renderTextToDataUrl(text, fontSize, color)), 0);
    });
  }

  renderTableToDataUrlAsync(headers, rows, colWidths) {
    return new Promise((resolve) => {
      setTimeout(() => resolve(this.renderTableToDataUrl(headers, rows, colWidths)), 0);
    });
  }

  getMaterialListText() {
    if (!this.appState.matchedPixels) return '';

    const sorted = Array.from(this.appState.matchedPixels.colorCount.entries())
      .filter(([colorId]) => colorId !== '__BG__')
      .sort((a, b) => b[1] - a[1]);

    let colorInfoMap = {};
    if (this.appState.colorMap) {
      for (const c of this.appState.colorMap.colors) {
        colorInfoMap[c.id] = c;
      }
    }

    const totalBeads = this.appState.width * this.appState.height;
    const bgBeads = this.appState.matchedPixels.colorCount.get('__BG__') || 0;

    let text = '===== Perler Beads Material List =====\n';
    text += `Size: ${this.appState.width} x ${this.appState.height}\n`;
    text += `Brand: ${this.appState.brand || '-'}\n`;
    text += `Active beads: ${totalBeads - bgBeads} / ${totalBeads}\n`;
    text += '--------------------------------------\n';
    text += 'ID    Name              Count\n';
    text += '--------------------------------------\n';

    for (const [colorId, count] of sorted) {
      const info = colorInfoMap[colorId];
      const name = info ? info.name.padEnd(18, ' ') : '-'.padEnd(18, ' ');
      text += `${colorId.padEnd(5, ' ')} ${name} x${count}\n`;
    }

    const price = parseFloat(document.getElementById('bead-price')?.value || 0.1);
    if (price > 0) {
      text += '--------------------------------------\n';
      text += `Est. cost: ¥${((totalBeads - bgBeads) * price).toFixed(2)} (¥${price}/bead)\n`;
    }

    return text;
  }

  copyMaterialList() {
    const text = this.getMaterialListText();
    if (!text) return;

    navigator.clipboard.writeText(text).then(() => {
      alert('材料清单已复制到剪贴板！');
    }).catch(() => {
      prompt('请手动复制以下内容:', text);
    });
  }

  downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Exporter };
}
