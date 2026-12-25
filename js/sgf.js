// SGF (FF[4]) 解析与序列化。
// 数据模型：Collection = GameTree[]，GameTree = { nodes: Node[], branches: GameTree[] }，
// Node = { props: Map<string, string[]> }。branches 按 SGF 中出现的顺序保存（首个为主变化）。

export class SgfError extends Error {
  constructor(message, index = -1, line = 1, column = 1) {
    super(index >= 0 ? `${message}（第 ${line} 行，第 ${column} 列）` : message);
    this.name = 'SgfError';
    this.index = index;
    this.line = line;
    this.column = column;
  }
}

const WS = new Set([' ', '\t', '\r', '\n', '\f', '\v']);

function isLetter(ch) {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

function locate(text, index) {
  let line = 1;
  let column = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text[i] === '\n') {
      line++;
      column = 1;
    } else {
      column++;
    }
  }
  return { line, column };
}

export function createNode(initial = null) {
  const props = new Map();
  if (initial) {
    const entries = initial instanceof Map
      ? initial.entries()
      : Array.isArray(initial)
        ? initial
        : Object.entries(initial);
    for (const [id, value] of entries) {
      const list = Array.isArray(value) ? value : [value];
      props.set(String(id).toUpperCase(), list.map(String));
    }
  }
  return { props, children: [] };
}

export function getProp(node, id) {
  const values = node.props.get(id.toUpperCase());
  return values && values.length > 0 ? values[0] : undefined;
}

export function getPropValues(node, id) {
  return node.props.get(id.toUpperCase()) ?? [];
}

export function setProp(node, id, value) {
  const values = Array.isArray(value) ? value : [value];
  node.props.set(id.toUpperCase(), values.map(String));
}

export function removeProp(node, id) {
  node.props.delete(id.toUpperCase());
}

export function parseSgf(text) {
  if (typeof text !== 'string') {
    throw new TypeError('SGF 内容必须是字符串');
  }
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const len = text.length;

  const fail = (message, at = i) => {
    const { line, column } = locate(text, at);
    throw new SgfError(message, at, line, column);
  };

  const skipWs = () => {
    while (i < len && WS.has(text[i])) i++;
  };

  const parseValue = () => {
    // 当前位于 '[' 之后
    let value = '';
    while (i < len) {
      const ch = text[i];
      if (ch === '\\') {
        i++;
        if (i >= len) fail('属性值中的转义符未结束');
        const next = text[i];
        if (next === '\n') {
          i++;
          continue;
        }
        if (next === '\r') {
          i++;
          if (text[i] === '\n') i++;
          continue;
        }
        value += next;
        i++;
      } else if (ch === ']') {
        i++;
        return value;
      } else {
        value += ch;
        i++;
      }
    }
    return fail('属性值缺少结束的 "]"');
  };

  const parseProperty = (node) => {
    const start = i;
    let id = '';
    while (i < len && isLetter(text[i])) {
      id += text[i];
      i++;
    }
    id = id.toUpperCase();
    skipWs();
    const values = [];
    while (i < len && text[i] === '[') {
      i++;
      values.push(parseValue());
      skipWs();
    }
    if (values.length === 0) {
      fail(`属性 ${id} 缺少值`, start);
    }
    if (node.props.has(id)) {
      node.props.get(id).push(...values);
    } else {
      node.props.set(id, values);
    }
  };

  const parseNode = () => {
    // 当前位于 ';'
    i++;
    const node = createNode();
    while (true) {
      skipWs();
      if (i >= len) fail('节点未闭合，缺少 ")"');
      const ch = text[i];
      if (ch === ';' || ch === '(' || ch === ')') break;
      if (isLetter(ch)) {
        parseProperty(node);
      } else {
        fail(`节点中出现意外字符 "${ch}"`);
      }
    }
    return node;
  };

  const parseGameTree = () => {
    skipWs();
    if (i >= len || text[i] !== '(') {
      fail('棋局树缺少 "("');
    }
    const openAt = i;
    i++;
    const nodes = [];
    const branches = [];

    skipWs();
    while (i < len && text[i] === ';') {
      nodes.push(parseNode());
      skipWs();
    }

    if (nodes.length === 0) {
      fail('棋局树中没有任何节点', openAt);
    }

    while (i < len && text[i] === '(') {
      branches.push(parseGameTree());
      skipWs();
    }

    if (i >= len || text[i] !== ')') {
      fail('棋局树缺少 ")"', openAt);
    }
    i++;
    return { nodes, branches };
  };

  const trees = [];
  skipWs();
  while (i < len) {
    if (text[i] !== '(') {
      fail(`意外字符 "${text[i]}"，应为 "("`);
    }
    trees.push(parseGameTree());
    skipWs();
  }
  return trees;
}

function escapeValue(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/\]/g, '\\]');
}

function stringifyNode(node) {
  let out = ';';
  for (const [id, values] of node.props) {
    out += id;
    for (const value of values) {
      out += `[${escapeValue(value)}]`;
    }
  }
  return out;
}

export function stringifyTree(tree) {
  let out = '(';
  for (const node of tree.nodes) out += stringifyNode(node);
  for (const branch of tree.branches) out += stringifyTree(branch);
  return out + ')';
}

export function stringifySgf(trees) {
  const list = Array.isArray(trees) ? trees : [trees];
  return list.map(stringifyTree).join('\n');
}

export function getRoot(tree) {
  return tree.nodes.length > 0 ? tree.nodes[0] : null;
}

// 主变化：沿 nodes 走到底，再从首个分支继续。
export function getMainLine(tree) {
  const line = [...tree.nodes];
  let current = tree;
  while (current.branches.length > 0) {
    current = current.branches[0];
    line.push(...current.nodes);
  }
  return line;
}

// SZ 支持 "19" 与 "19:13"（宽:高）；缺省 19x19。
export function parseSize(raw) {
  if (!raw) return { width: 19, height: 19 };
  const parts = String(raw).split(':').map((s) => Number.parseInt(s.trim(), 10));
  if (parts.some((v) => !Number.isInteger(v) || v < 2 || v > 52)) {
    return { width: 19, height: 19 };
  }
  return { width: parts[0], height: parts.length > 1 ? parts[1] : parts[0] };
}

export function getBoardSize(tree) {
  const root = getRoot(tree);
  return parseSize(root ? getProp(root, 'SZ') : undefined);
}

export function getGameInfo(tree) {
  const root = getRoot(tree);
  const size = getBoardSize(tree);
  const pick = (id) => (root ? getProp(root, id) ?? '' : '');
  return {
    size,
    gameType: pick('GM') || '1',
    fileFormat: pick('FF') || '4',
    charset: pick('CA'),
    blackName: pick('PB'),
    blackRank: pick('BR'),
    whiteName: pick('PW'),
    whiteRank: pick('WR'),
    komi: pick('KM'),
    result: pick('RE'),
    handicap: pick('HA'),
    date: pick('DT'),
    event: pick('EV'),
    place: pick('PC'),
    round: pick('RO'),
    gameName: pick('GN'),
    comment: pick('GC'),
    application: pick('AP'),
  };
}

export function parsePoint(str) {
  if (typeof str !== 'string' || str.length !== 2) return null;
  const x = str.charCodeAt(0) - 97;
  const y = str.charCodeAt(1) - 97;
  if (x < 0 || x >= 26 || y < 0 || y >= 26) return null;
  return { x, y };
}

export function sgfCoord(point) {
  return String.fromCharCode(97 + point.x, 97 + point.y);
}

// 展开属性值列表中的坐标，支持 "aa" 以及压缩区间 "aa:cc"。
export function expandPointList(values) {
  const points = [];
  for (const value of values) {
    const [head, tail] = value.split(':');
    const a = parsePoint(head);
    if (!a) continue;
    if (tail === undefined) {
      points.push(a);
      continue;
    }
    const b = parsePoint(tail);
    if (!b) continue;
    const x0 = Math.min(a.x, b.x);
    const x1 = Math.max(a.x, b.x);
    const y0 = Math.min(a.y, b.y);
    const y1 = Math.max(a.y, b.y);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        points.push({ x, y });
      }
    }
  }
  return points;
}
