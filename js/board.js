import { expandPointList } from './sgf.js';

export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;

export function createBoard(width, height) {
  return {
    width,
    height,
    cells: new Int8Array(width * height),
    koPoint: -1,
  };
}

export function colorProp(color) {
  return color === BLACK ? 'B' : 'W';
}

export function colorLabel(color) {
  return color === BLACK ? '黑方' : '白方';
}

function neighborsOf(idx, width, height) {
  const x = idx % width;
  const y = (idx / width) | 0;
  const result = [];
  if (x > 0) result.push(idx - 1);
  if (x < width - 1) result.push(idx + 1);
  if (y > 0) result.push(idx - width);
  if (y < height - 1) result.push(idx + width);
  return result;
}

function groupInfo(cells, start, width, height) {
  const color = cells[start];
  const stones = [];
  const liberties = new Set();
  const visited = new Set([start]);
  const stack = [start];
  while (stack.length > 0) {
    const cur = stack.pop();
    stones.push(cur);
    for (const n of neighborsOf(cur, width, height)) {
      if (visited.has(n)) continue;
      visited.add(n);
      const v = cells[n];
      if (v === EMPTY) liberties.add(n);
      else if (v === color) stack.push(n);
    }
  }
  return { stones, liberties };
}

// 应用节点上的 AB/AW/AE 摆子属性；未出现摆子属性时不动劫争点。
// 传入 moveNums 时同步清零摆子所在格的手数（摆子没有手数）。
export function applySetup(board, node, moveNums = null) {
  const hasSetup = node.props.has('AB') || node.props.has('AW') || node.props.has('AE');
  if (!hasSetup) return;
  const { width, height, cells } = board;
  const groups = [
    ['AE', EMPTY],
    ['AB', BLACK],
    ['AW', WHITE],
  ];
  for (const [id, value] of groups) {
    const values = node.props.get(id);
    if (!values) continue;
    for (const pt of expandPointList(values)) {
      if (pt.x < 0 || pt.y < 0 || pt.x >= width || pt.y >= height) continue;
      const idx = pt.y * width + pt.x;
      cells[idx] = value;
      if (moveNums) moveNums[idx] = 0;
    }
  }
  board.koPoint = -1;
}

// 在副本上落子，返回 { ok, reason?, captured? }；false 时原盘面不变。
export function playMove(board, color, x, y) {
  const { width, height, cells } = board;
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= width || y >= height) {
    return { ok: false, reason: 'out' };
  }
  const idx = y * width + x;
  if (cells[idx] !== EMPTY) return { ok: false, reason: 'occupied' };
  if (board.koPoint === idx) return { ok: false, reason: 'ko' };

  const opponent = color === BLACK ? WHITE : BLACK;
  cells[idx] = color;

  const captured = [];
  for (const n of neighborsOf(idx, width, height)) {
    if (cells[n] !== opponent) continue;
    const info = groupInfo(cells, n, width, height);
    if (info.liberties.size === 0) {
      for (const stone of info.stones) {
        cells[stone] = EMPTY;
        captured.push(stone);
      }
    }
  }

  const own = groupInfo(cells, idx, width, height);
  if (captured.length === 0 && own.liberties.size === 0) {
    cells[idx] = EMPTY;
    return { ok: false, reason: 'suicide' };
  }

  board.koPoint = -1;
  if (
    captured.length === 1
    && own.stones.length === 1
    && own.liberties.size === 1
    && own.liberties.has(captured[0])
  ) {
    board.koPoint = captured[0];
  }
  return { ok: true, captured };
}

export function passMove(board) {
  board.koPoint = -1;
}
