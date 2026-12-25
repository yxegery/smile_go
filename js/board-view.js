import { EMPTY, BLACK, WHITE } from './board.js';
import { GTP_COLUMNS } from './katago.js';

const STAR_POINTS = {
  19: [3, 9, 15],
  17: [3, 8, 13],
  15: [3, 7, 11],
  13: [3, 6, 9],
  11: [2, 5, 8],
  9: [2, 4, 6],
};

function starPointsFor(width, height) {
  const anchors = STAR_POINTS[width];
  if (!anchors || width !== height) return [];
  const points = [];
  if (width === 9) {
    for (const y of [2, 6]) for (const x of [2, 6]) points.push({ x, y });
    points.push({ x: 4, y: 4 });
    return points;
  }
  for (const y of anchors) {
    for (const x of anchors) points.push({ x, y });
  }
  return points;
}

export class BoardView {
  constructor(canvas, { onPoint } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onPoint = onPoint ?? (() => {});
    this.state = {
      width: 19,
      height: 19,
      cells: null,
      moveNums: null,
      showMoveNumbers: false,
      lastMove: null,
      nextColor: BLACK,
      previewColor: null,
      marks: null,
      hover: null,
      showCoordinates: false,
      candidates: null,
    };
    this.layout = null;

    canvas.addEventListener('click', (event) => this._handleClick(event));
    canvas.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'mouse') this._handleHover(event);
    });
    canvas.addEventListener('pointerleave', () => {
      if (this.state.hover) {
        this.state.hover = null;
        this.draw();
      }
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.draw());
      this.resizeObserver.observe(canvas);
    }
  }

  setPosition({
    width,
    height,
    board,
    moveNums,
    showMoveNumbers,
    lastMove,
    nextColor,
    previewColor,
    marks,
    showCoordinates,
    candidates,
  }) {
    this.state.width = width;
    this.state.height = height;
    this.state.cells = board.cells;
    this.state.moveNums = moveNums ?? null;
    this.state.showMoveNumbers = Boolean(showMoveNumbers);
    this.state.lastMove = lastMove;
    this.state.nextColor = nextColor;
    this.state.previewColor = previewColor === undefined ? nextColor : previewColor;
    this.state.marks = marks ?? null;
    this.state.showCoordinates = Boolean(showCoordinates);
    this.state.candidates = candidates && candidates.length > 0 ? candidates : null;
    this.state.hover = null;
    this.canvas.style.aspectRatio = `${width} / ${height}`;
    this.draw();
  }

  setCandidates(candidates) {
    this.state.candidates = candidates && candidates.length > 0 ? candidates : null;
    this.draw();
  }

  _handleClick(event) {
    const pt = this._eventToPoint(event);
    if (pt) this.onPoint(pt.x, pt.y);
  }

  _handleHover(event) {
    const pt = this._eventToPoint(event);
    const { cells, width, height } = this.state;
    const inside = pt && pt.x >= 0 && pt.y >= 0 && pt.x < width && pt.y < height;
    const target = inside && cells && cells[pt.y * width + pt.x] === EMPTY ? pt : null;
    const prev = this.state.hover;
    if ((prev && target && prev.x === target.x && prev.y === target.y) || (!prev && !target)) {
      return;
    }
    this.state.hover = target;
    this.draw();
  }

  _eventToPoint(event) {
    const layout = this.layout;
    if (!layout) return null;
    const rect = this.canvas.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const x = Math.round((px - layout.ox) / layout.cell);
    const y = Math.round((py - layout.oy) / layout.cell);
    if (x < 0 || y < 0 || x >= this.state.width || y >= this.state.height) return null;
    const cx = layout.ox + x * layout.cell;
    const cy = layout.oy + y * layout.cell;
    if (Math.hypot(px - cx, py - cy) > layout.cell * 0.58) return null;
    return { x, y };
  }

  draw() {
    const cw = this.canvas.clientWidth;
    const ch = this.canvas.clientHeight;
    if (!cw || !ch) return;
    const dpr = window.devicePixelRatio || 1;
    const pxW = Math.round(cw * dpr);
    const pxH = Math.round(ch * dpr);
    if (this.canvas.width !== pxW || this.canvas.height !== pxH) {
      this.canvas.width = pxW;
      this.canvas.height = pxH;
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const {
      width,
      height,
      cells,
      moveNums,
      showMoveNumbers,
      lastMove,
      hover,
      previewColor,
      marks,
      showCoordinates,
      candidates,
    } = this.state;

    const bg = ctx.createLinearGradient(0, 0, cw, ch);
    bg.addColorStop(0, '#e4bf70');
    bg.addColorStop(0.5, '#dcb35c');
    bg.addColorStop(1, '#cda34d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    const padRatio = 0.95;
    const cell = Math.min(cw / (width - 1 + 2 * padRatio), ch / (height - 1 + 2 * padRatio));
    const gridW = cell * (width - 1);
    const gridH = cell * (height - 1);
    const ox = (cw - gridW) / 2;
    const oy = (ch - gridH) / 2;
    this.layout = { cell, ox, oy };

    const gx = (x) => ox + x * cell;
    const gy = (y) => oy + y * cell;

    ctx.strokeStyle = 'rgba(48, 32, 9, 0.78)';
    ctx.lineWidth = Math.max(1, cell * 0.035);
    ctx.beginPath();
    for (let x = 0; x < width; x++) {
      ctx.moveTo(gx(x), gy(0));
      ctx.lineTo(gx(x), gy(height - 1));
    }
    for (let y = 0; y < height; y++) {
      ctx.moveTo(gx(0), gy(y));
      ctx.lineTo(gx(width - 1), gy(y));
    }
    ctx.stroke();

    ctx.lineWidth = Math.max(1.5, cell * 0.06);
    ctx.strokeRect(ox, oy, gridW, gridH);

    ctx.fillStyle = 'rgba(40, 26, 6, 0.85)';
    for (const pt of starPointsFor(width, height)) {
      ctx.beginPath();
      ctx.arc(gx(pt.x), gy(pt.y), Math.max(1.8, cell * 0.1), 0, Math.PI * 2);
      ctx.fill();
    }

    if (showCoordinates) {
      this._drawCoordinates(gx, gy, cell);
    }

    if (!cells) return;
    const radius = cell * 0.46;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const value = cells[idx];
        if (value === EMPTY) continue;
        this._drawStone(gx(x), gy(y), radius, value === BLACK ? BLACK : WHITE, 1);
        if (showMoveNumbers && moveNums) {
          const num = moveNums[idx];
          if (num > 0) {
            this._drawMoveNumber(gx(x), gy(y), cell, num, value === BLACK);
          }
        }
      }
    }

    if (marks && marks.size > 0) {
      const half = cell * 0.2;
      ctx.save();
      ctx.strokeStyle = 'rgba(179, 64, 47, 0.85)';
      ctx.lineWidth = Math.max(1.5, cell * 0.09);
      ctx.lineCap = 'round';
      for (const idx of marks) {
        const cx = gx(idx % width);
        const cy = gy((idx / width) | 0);
        ctx.beginPath();
        ctx.moveTo(cx - half, cy - half);
        ctx.lineTo(cx + half, cy + half);
        ctx.moveTo(cx + half, cy - half);
        ctx.lineTo(cx - half, cy + half);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (hover && previewColor && cells[hover.y * width + hover.x] === EMPTY) {
      this._drawStone(gx(hover.x), gy(hover.y), radius, previewColor, 0.42);
    }

    if (!showMoveNumbers && lastMove && !lastMove.pass && lastMove.x >= 0 && lastMove.y >= 0) {
      const markerColor = lastMove.color === BLACK ? '#fffdf8' : '#27282b';
      ctx.fillStyle = markerColor;
      ctx.beginPath();
      ctx.arc(gx(lastMove.x), gy(lastMove.y), Math.max(2, cell * 0.14), 0, Math.PI * 2);
      ctx.fill();
    }

    if (candidates && candidates.length > 0) {
      candidates.forEach((cand, index) => {
        if (!cand || !Number.isInteger(cand.x) || !Number.isInteger(cand.y)) return;
        if (cand.x < 0 || cand.y < 0 || cand.x >= width || cand.y >= height) return;
        if (cells[cand.y * width + cand.x] !== EMPTY) return;
        const rawRank = Number(cand.rank);
        const rank = Number.isInteger(rawRank) && rawRank > 0 ? rawRank : index + 1;
        this._drawCandidate(gx(cand.x), gy(cand.y), cell, rank);
      });
    }
  }

  _drawCoordinates(gx, gy, cell) {
    const { width, height } = this.state;
    const ctx = this.ctx;
    const fontSize = Math.max(7, cell * 0.34);
    const offset = cell * 0.56;
    ctx.save();
    ctx.fillStyle = 'rgba(48, 32, 9, 0.86)';
    ctx.font = `600 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let x = 0; x < width; x++) {
      const label = GTP_COLUMNS[x];
      if (!label) continue;
      ctx.fillText(label, gx(x), gy(0) - offset);
      ctx.fillText(label, gx(x), gy(height - 1) + offset);
    }
    for (let y = 0; y < height; y++) {
      const label = String(height - y);
      ctx.fillText(label, gx(0) - offset, gy(y));
      ctx.fillText(label, gx(width - 1) + offset, gy(y));
    }
    ctx.restore();
  }

  _drawCandidate(cx, cy, cell, rank) {
    const ctx = this.ctx;
    const isTop = rank === 1;
    const radius = cell * (isTop ? 0.36 : 0.31);
    const digits = String(rank).length;
    const fontSize = Math.max(8, cell * (digits > 1 ? 0.28 : 0.4));
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = radius * 0.35;
    ctx.shadowOffsetY = radius * 0.14;
    ctx.fillStyle = isTop ? '#c2410c' : '#1d4ed8';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1.5, cell * 0.055);
    ctx.strokeStyle = isTop ? '#fff7ed' : 'rgba(255, 255, 255, 0.92)';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(rank), cx, cy + fontSize * 0.05);
    ctx.restore();
  }

  _drawMoveNumber(cx, cy, cell, num, isBlack) {
    const ctx = this.ctx;
    const digits = String(num).length;
    const factor = digits === 1 ? 0.46 : digits === 2 ? 0.38 : 0.3;
    const fontSize = Math.max(8, cell * factor);
    ctx.save();
    ctx.fillStyle = isBlack ? '#fffdf8' : '#27282b';
    ctx.font = `600 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(num), cx, cy + fontSize * 0.04);
    ctx.restore();
  }

  _drawStone(cx, cy, radius, color, alpha) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (alpha === 1) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
      ctx.shadowBlur = radius * 0.35;
      ctx.shadowOffsetY = radius * 0.16;
    }
    const grad = ctx.createRadialGradient(
      cx - radius * 0.35,
      cy - radius * 0.4,
      radius * 0.1,
      cx,
      cy,
      radius,
    );
    if (color === BLACK) {
      grad.addColorStop(0, '#5a5a5c');
      grad.addColorStop(0.45, '#232325');
      grad.addColorStop(1, '#0b0b0c');
    } else {
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.6, '#f2efe7');
      grad.addColorStop(1, '#cfc9ba');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (color === WHITE) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = 'rgba(60, 55, 45, 0.45)';
      ctx.lineWidth = Math.max(0.8, radius * 0.05);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}
