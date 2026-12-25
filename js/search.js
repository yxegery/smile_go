import {
  EMPTY,
  BLACK,
  WHITE,
  createBoard,
  applySetup,
  playMove,
  passMove,
} from './board.js';
import { getProp, parsePoint } from './sgf.js';

export const MODE_FULL = 'full';
export const MODE_LOCAL = 'local';
export const MODE_SLIDE = 'slide';

// pattern: { width, height, marks: Map<idx, color> }
// marks 中值为 EMPTY 表示"该点必须为空"，未出现的点：完整盘面视为空，局部模式视为不关心。
// 返回 { dx, dy } 表示棋盘坐标 = 条件坐标 + (dx, dy)，不匹配返回 null。
export function findMatchPosition(cells, width, height, pattern, mode) {
  const marks = pattern && pattern.marks;
  if (!marks || marks.size === 0) return null;

  if (mode === MODE_FULL) {
    if (width !== pattern.width || height !== pattern.height) return null;
    for (let idx = 0; idx < width * height; idx++) {
      const want = marks.get(idx);
      const actual = cells[idx];
      if (want === undefined || want === EMPTY) {
        if (actual !== EMPTY) return null;
      } else if (actual !== want) {
        return null;
      }
    }
    return { dx: 0, dy: 0 };
  }

  const points = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  for (const [idx, color] of marks) {
    const x = idx % pattern.width;
    const y = (idx / pattern.width) | 0;
    points.push({ x, y, color });
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  if (mode === MODE_LOCAL) {
    for (const p of points) {
      if (p.x < 0 || p.y < 0 || p.x >= width || p.y >= height) return null;
      if (cells[p.y * width + p.x] !== p.color) return null;
    }
    return { dx: 0, dy: 0 };
  }

  if (mode !== MODE_SLIDE) return null;

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  if (bw > width || bh > height) return null;
  for (let oy = 0; oy <= height - bh; oy++) {
    for (let ox = 0; ox <= width - bw; ox++) {
      let ok = true;
      for (const p of points) {
        const bx = p.x - minX + ox;
        const by = p.y - minY + oy;
        if (cells[by * width + bx] !== p.color) {
          ok = false;
          break;
        }
      }
      if (ok) return { dx: ox - minX, dy: oy - minY };
    }
  }
  return null;
}

function cloneBoard(board) {
  return {
    width: board.width,
    height: board.height,
    cells: board.cells.slice(),
    koPoint: board.koPoint,
  };
}

// 遍历整棵棋谱树（含分支与起点摆子），返回每个匹配节点：
// { path: 从根节点开始的子节点下标序列, moveNumber, move: { color, pass, x, y, invalid? } | null }
export function searchTree(root, width, height, pattern, mode, { limit = 200 } = {}) {
  if (!root || !pattern || !pattern.marks || pattern.marks.size === 0 || limit <= 0) return [];
  const matches = [];
  const start = createBoard(width, height);

  const walk = (node, parentBoard, moveNumber, path) => {
    if (matches.length >= limit) return;
    const board = cloneBoard(parentBoard);
    applySetup(board, node);
    let number = moveNumber;
    const black = getProp(node, 'B');
    const white = getProp(node, 'W');
    const raw = black !== undefined ? black : white;
    let move = null;
    if (raw !== undefined) {
      const color = black !== undefined ? BLACK : WHITE;
      number++;
      if (raw === '') {
        passMove(board);
        move = { color, pass: true, x: -1, y: -1 };
      } else {
        const pt = parsePoint(raw);
        if (pt && pt.x >= 0 && pt.y >= 0 && pt.x < width && pt.y < height) {
          const res = playMove(board, color, pt.x, pt.y);
          move = res.ok
            ? { color, pass: false, x: pt.x, y: pt.y }
            : { color, pass: false, x: pt.x, y: pt.y, invalid: true };
        } else {
          move = { color, pass: true, x: -1, y: -1, invalid: true };
        }
      }
    }
    const hit = findMatchPosition(board.cells, width, height, pattern, mode);
    if (hit) {
      matches.push({ path: path.slice(), moveNumber: number, move });
      if (matches.length >= limit) return;
    }
    for (let i = 0; i < node.children.length; i++) {
      walk(node.children[i], board, number, [...path, i]);
    }
  };

  walk(root, start, 0, []);
  return matches;
}
