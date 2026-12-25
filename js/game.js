import {
  parseSgf,
  stringifySgf,
  createNode,
  getProp,
  getPropValues,
  setProp,
  removeProp,
  parsePoint,
  sgfCoord,
  parseSize,
  expandPointList,
  SgfError,
} from './sgf.js';
import {
  EMPTY,
  BLACK,
  WHITE,
  createBoard,
  applySetup,
  playMove,
  passMove,
  colorProp,
} from './board.js';
import {
  formatXlValue,
  normalizeLinkLabel,
  parseXlValue,
} from './links.js';

// SGF 树（序列 + 分支）转为普通节点树：每个节点 { props, children }。
export function sgfTreeToNodeTree(tree) {
  let first = null;
  let prev = null;
  for (const node of tree.nodes) {
    const copy = {
      props: new Map([...node.props].map(([id, values]) => [id, [...values]])),
      children: [],
    };
    if (prev) prev.children.push(copy);
    else first = copy;
    prev = copy;
  }
  for (const branch of tree.branches) {
    prev.children.push(sgfTreeToNodeTree(branch));
  }
  return first;
}

// 普通节点树转回 SGF 树：单子节点链合并为同一序列，分叉处拆成多个分支。
export function nodeTreeToSgfTree(root) {
  let cur = root;
  const nodes = [cur];
  while (cur.children.length === 1) {
    cur = cur.children[0];
    nodes.push(cur);
  }
  const branches = cur.children.map((child) => nodeTreeToSgfTree(child));
  return { nodes, branches };
}

export function computePosition(path, width, height) {
  const board = createBoard(width, height);
  const moveNums = new Int16Array(width * height);
  let lastMove = null;
  let moveNumber = 0;
  let skipped = 0;
  for (const node of path) {
    applySetup(board, node, moveNums);
    const black = getProp(node, 'B');
    const white = getProp(node, 'W');
    const raw = black !== undefined ? black : white;
    if (raw === undefined) continue;
    const color = black !== undefined ? BLACK : WHITE;
    moveNumber++;
    if (raw === '') {
      passMove(board);
      lastMove = { color, pass: true, x: -1, y: -1 };
      continue;
    }
    const pt = parsePoint(raw);
    if (!pt || pt.x >= width || pt.y >= height) {
      skipped++;
      lastMove = { color, pass: true, x: -1, y: -1, invalid: true };
      continue;
    }
    const res = playMove(board, color, pt.x, pt.y);
    if (res.ok) {
      for (const capturedIdx of res.captured) moveNums[capturedIdx] = 0;
      moveNums[pt.y * width + pt.x] = moveNumber;
      lastMove = { color, pass: false, x: pt.x, y: pt.y };
    } else {
      skipped++;
      lastMove = { color, pass: false, x: pt.x, y: pt.y, invalid: true };
    }
  }
  return { board, moveNums, lastMove, moveNumber, skipped };
}

function moveOf(node) {
  const black = getProp(node, 'B');
  if (black !== undefined) return { color: BLACK, raw: black };
  const white = getProp(node, 'W');
  if (white !== undefined) return { color: WHITE, raw: white };
  return null;
}

export class GameModel {
  constructor(root) {
    this.root = root;
    this.parents = new Map();
    this.current = root;
    this._reindex();
  }

  static fromSgf(text) {
    const trees = parseSgf(text);
    if (trees.length === 0) throw new SgfError('文件中没有棋谱');
    return new GameModel(sgfTreeToNodeTree(trees[0]));
  }

  static empty(width = 19, height = width) {
    const size = width === height ? String(width) : `${width}:${height}`;
    return new GameModel(createNode({ GM: '1', FF: '4', CA: 'UTF-8', SZ: size }));
  }

  _reindex() {
    this.parents.clear();
    const walk = (node, parent) => {
      if (parent) this.parents.set(node, parent);
      for (const child of node.children) walk(child, node);
    };
    walk(this.root, null);
  }

  boardSize() {
    return parseSize(getProp(this.root, 'SZ'));
  }

  pathTo(node = this.current) {
    const path = [];
    let cur = node;
    while (cur) {
      path.push(cur);
      cur = this.parents.get(cur);
    }
    return path.reverse();
  }

  back() {
    const parent = this.parents.get(this.current);
    if (!parent) return null;
    this.current = parent;
    return parent;
  }

  forward() {
    const next = this.current.children[0];
    if (!next) return null;
    this.current = next;
    return next;
  }

  first() {
    this.current = this.root;
  }

  last() {
    let node = this.current;
    while (node.children.length > 0) node = node.children[0];
    this.current = node;
    return node;
  }

  goSibling(delta) {
    const parent = this.parents.get(this.current);
    if (!parent) return null;
    const idx = parent.children.indexOf(this.current);
    const target = parent.children[idx + delta];
    if (!target) return null;
    this.current = target;
    return target;
  }

  variationInfo() {
    const parent = this.parents.get(this.current);
    if (!parent || parent.children.length < 2) return null;
    return { index: parent.children.indexOf(this.current), count: parent.children.length };
  }

  // 多变化时给出可选列表：
  // 若当前节点属于某个多子节点分支，列出兄弟变化并标出当前项；
  // 否则若当前节点自身是分叉点，列出后续各个变化供选择。
  variationChoices() {
    const build = (nodes) => nodes.map((node, index) => ({
      node,
      index,
      name: getProp(node, 'N') ?? '',
    }));
    const parent = this.parents.get(this.current);
    if (parent && parent.children.length > 1) {
      const activeIndex = parent.children.indexOf(this.current);
      return {
        mode: 'siblings',
        items: build(parent.children).map((item) => ({ ...item, active: item.index === activeIndex })),
      };
    }
    if (this.current.children.length > 1) {
      return {
        mode: 'children',
        items: build(this.current.children).map((item) => ({ ...item, active: false })),
      };
    }
    return null;
  }

  goTo(node) {
    if (node === this.root || this.parents.has(node)) {
      this.current = node;
      return node;
    }
    return null;
  }

  // 按从根节点开始的子节点下标序列定位节点，根节点对应空数组。
  goPath(path) {
    let node = this.root;
    for (const index of path) {
      const next = node.children[index];
      if (!next) return null;
      node = next;
    }
    this.current = node;
    return node;
  }

  // 沿主变化（每层首个子节点）定位到第 n 手，0 为根节点起点。
  goMoveNumber(target) {
    const wanted = Number.isInteger(target) && target > 0 ? target : 0;
    if (wanted === 0) {
      this.current = this.root;
      return this.root;
    }
    let node = this.root;
    let count = 0;
    while (node.children.length > 0) {
      node = node.children[0];
      if (node.props.has('B') || node.props.has('W')) {
        count++;
        if (count === wanted) {
          this.current = node;
          return node;
        }
      }
    }
    return null;
  }

  setVariationName(node, name) {
    const value = String(name ?? '');
    if (value.trim().length > 0) setProp(node, 'N', value);
    else removeProp(node, 'N');
  }

  positionAt(node = this.current) {
    const { width, height } = this.boardSize();
    return { width, height, ...computePosition(this.pathTo(node), width, height) };
  }

  colorToPlay(node = this.current) {
    const path = this.pathTo(node);
    for (let i = path.length - 1; i >= 0; i--) {
      const n = path[i];
      if (getProp(n, 'B') !== undefined) return WHITE;
      if (getProp(n, 'W') !== undefined) return BLACK;
      const pl = getProp(n, 'PL');
      if (pl === 'B') return BLACK;
      if (pl === 'W') return WHITE;
    }
    const handicap = Number.parseInt(getProp(this.root, 'HA') ?? '', 10);
    if (handicap >= 2) return WHITE;
    return BLACK;
  }

  // 若已有相同落子的后续变化则直接跳转；否则新建节点，已有后续时形成新分支。
  play(x, y, color = this.colorToPlay()) {
    const key = colorProp(color);
    const coord = sgfCoord({ x, y });
    const existing = this.current.children.find((child) => getProp(child, key) === coord);
    if (existing) {
      this.current = existing;
      return { ok: true, existing: true, node: existing, branch: false };
    }
    const { width, height } = this.boardSize();
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= width || y >= height) {
      return { ok: false, reason: 'out' };
    }
    const { board } = computePosition(this.pathTo(this.current), width, height);
    const res = playMove(board, color, x, y);
    if (!res.ok) return { ok: false, reason: res.reason };
    const node = createNode({ [key]: coord });
    const branch = this.current.children.length > 0;
    this.current.children.push(node);
    this.parents.set(node, this.current);
    this.current = node;
    return { ok: true, existing: false, node, branch };
  }

  pass(color = this.colorToPlay()) {
    const key = colorProp(color);
    const existing = this.current.children.find((child) => getProp(child, key) === '');
    if (existing) {
      this.current = existing;
      return { ok: true, existing: true, node: existing, branch: false };
    }
    const node = createNode({ [key]: '' });
    const branch = this.current.children.length > 0;
    this.current.children.push(node);
    this.parents.set(node, this.current);
    this.current = node;
    return { ok: true, existing: false, node, branch };
  }

  deleteCurrent() {
    if (this.current === this.root) return false;
    const parent = this.parents.get(this.current);
    const idx = parent.children.indexOf(this.current);
    parent.children.splice(idx, 1);
    this.current = parent;
    this._reindex();
    return true;
  }

  getComment(node = this.current) {
    return getProp(node, 'C') ?? '';
  }

  setComment(text, node = this.current) {
    if (text && text.length > 0) setProp(node, 'C', text);
    else removeProp(node, 'C');
  }

  // 备注关联跳转（XL 属性），index 为 XL 原始值下标，与 getCommentLinks 返回一致。
  getCommentLinks(node = this.current) {
    const links = [];
    const values = getPropValues(node, 'XL');
    for (let index = 0; index < values.length; index++) {
      const parsed = parseXlValue(values[index]);
      if (parsed) links.push({ ...parsed, index });
    }
    return links;
  }

  addCommentLink({ label = '', target = '', landing = 0 } = {}, node = this.current) {
    const cleanTarget = String(target ?? '').trim();
    if (!cleanTarget) return null;
    const cleanLabel = normalizeLinkLabel(label);
    const cleanLanding = Number.isInteger(landing) && landing > 0 ? landing : 0;
    const value = formatXlValue({ label: cleanLabel, target: cleanTarget, landing: cleanLanding });
    if (!value) return null;
    const values = getPropValues(node, 'XL');
    const duplicate = values.some((raw) => {
      const existing = parseXlValue(raw);
      return existing
        && existing.label === cleanLabel
        && existing.target === cleanTarget
        && existing.landing === cleanLanding;
    });
    if (duplicate) return { label: cleanLabel, target: cleanTarget, landing: cleanLanding, duplicate: true };
    setProp(node, 'XL', [...values, value]);
    return { label: cleanLabel, target: cleanTarget, landing: cleanLanding, duplicate: false };
  }

  removeCommentLink(index, node = this.current) {
    const values = [...getPropValues(node, 'XL')];
    if (!Number.isInteger(index) || index < 0 || index >= values.length) return false;
    values.splice(index, 1);
    if (values.length > 0) setProp(node, 'XL', values);
    else removeProp(node, 'XL');
    return true;
  }

  // 节点自身的摆子设置：按 AE→AB→AW 顺序生效，返回 Map<格索引, 颜色>（空点不入表）。
  getSetup(node = this.root) {
    const { width, height } = this.boardSize();
    const map = new Map();
    if (!node) return map;
    for (const [id, color] of [['AE', EMPTY], ['AB', BLACK], ['AW', WHITE]]) {
      const values = node.props.get(id);
      if (!values) continue;
      for (const pt of expandPointList(values)) {
        if (pt.x < 0 || pt.y < 0 || pt.x >= width || pt.y >= height) continue;
        const idx = pt.y * width + pt.x;
        if (color === EMPTY) map.delete(idx);
        else map.set(idx, color);
      }
    }
    return map;
  }

  _writeSetup(node, map) {
    const { width } = this.boardSize();
    const ab = [];
    const aw = [];
    for (const idx of [...map.keys()].sort((a, b) => a - b)) {
      const coord = sgfCoord({ x: idx % width, y: (idx / width) | 0 });
      if (map.get(idx) === BLACK) ab.push(coord);
      else aw.push(coord);
    }
    if (ab.length > 0) setProp(node, 'AB', ab);
    else removeProp(node, 'AB');
    if (aw.length > 0) setProp(node, 'AW', aw);
    else removeProp(node, 'AW');
    removeProp(node, 'AE');
  }

  setSetupPoint(x, y, color, node = this.root) {
    const { width, height } = this.boardSize();
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= width || y >= height) {
      return { ok: false, reason: 'out' };
    }
    if (color !== BLACK && color !== WHITE && color !== EMPTY) {
      return { ok: false, reason: 'color' };
    }
    const map = this.getSetup(node);
    const idx = y * width + x;
    const prev = map.get(idx) ?? EMPTY;
    if (color === EMPTY) map.delete(idx);
    else map.set(idx, color);
    if (color === prev) return { ok: true, changed: false, color };
    this._writeSetup(node, map);
    return { ok: true, changed: true, color };
  }

  clearSetup(node = this.root) {
    const changed = node.props.has('AB') || node.props.has('AW') || node.props.has('AE');
    removeProp(node, 'AB');
    removeProp(node, 'AW');
    removeProp(node, 'AE');
    return changed;
  }

  setRootTurn(color) {
    if (color !== BLACK && color !== WHITE) return;
    setProp(this.root, 'PL', color === BLACK ? 'B' : 'W');
  }

  moveNumber(node = this.current) {
    let count = 0;
    for (const n of this.pathTo(node)) {
      if (n.props.has('B') || n.props.has('W')) count++;
    }
    return count;
  }

  totalMoves() {
    let node = this.root;
    let count = 0;
    while (node) {
      if (moveOf(node)) count++;
      node = node.children[0] ?? null;
    }
    return count;
  }

  toSgf() {
    const root = this.root;
    if (!root.props.has('GM')) setProp(root, 'GM', '1');
    if (!root.props.has('FF')) setProp(root, 'FF', '4');
    if (!root.props.has('CA')) setProp(root, 'CA', 'UTF-8');
    if (!root.props.has('SZ')) {
      const { width, height } = this.boardSize();
      setProp(root, 'SZ', width === height ? String(width) : `${width}:${height}`);
    }
    return stringifySgf(nodeTreeToSgfTree(root));
  }
}

export { EMPTY, BLACK, WHITE };
