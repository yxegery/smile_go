import { getProp, parsePoint } from './sgf.js';
import {
  BLACK,
  WHITE,
  createBoard,
  applySetup,
  playMove,
  passMove,
} from './board.js';

export const GTP_COLUMNS = 'ABCDEFGHJKLMNOPQRSTUVWXYZ';
export const DEFAULT_ANALYSIS_OPTIONS = Object.freeze({
  rules: 'chinese',
  komi: 7.5,
  maxVisits: 100,
});
export const RULES_LABELS = Object.freeze({
  chinese: '中国规则',
  japanese: '日本规则',
  korean: '韩国规则',
  'tromp-taylor': 'Tromp-Taylor',
});

// 棋盘坐标（左上角为 0,0）转为 GTP 坐标（如 Q16）。
export function pointToGtp(x, y, height) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(height)) return '';
  if (x < 0 || y < 0 || x >= GTP_COLUMNS.length || y >= height) return '';
  return `${GTP_COLUMNS[x]}${height - y}`;
}

// GTP 坐标转为棋盘坐标；pass 或非法坐标返回 null，需用 isPassMove 判断停一手。
export function gtpToPoint(coord, width, height) {
  if (typeof coord !== 'string') return null;
  const value = coord.trim().toUpperCase();
  if (!value || value === 'PASS') return null;
  const match = /^([A-Z])(\d{1,2})$/.exec(value);
  if (!match) return null;
  const x = GTP_COLUMNS.indexOf(match[1]);
  const row = Number.parseInt(match[2], 10);
  const y = height - row;
  if (x < 0 || x >= width || !Number.isInteger(y) || y < 0 || y >= height) return null;
  return { x, y };
}

export function isPassMove(coord) {
  return typeof coord === 'string' && coord.trim().toLowerCase() === 'pass';
}

export function stoneToGtpColor(color) {
  return color === WHITE ? 'W' : 'B';
}

export function boardToStones(board) {
  const { width, height, cells } = board;
  const stones = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const value = cells[y * width + x];
      if (value !== BLACK && value !== WHITE) continue;
      stones.push([value === BLACK ? 'B' : 'W', pointToGtp(x, y, height)]);
    }
  }
  return stones;
}

export function normalizeAnalysisOptions(options = {}) {
  const rawRules = String(options.rules ?? DEFAULT_ANALYSIS_OPTIONS.rules)
    .trim()
    .toLowerCase();
  const rules = /^[a-z0-9-]{1,32}$/.test(rawRules) ? rawRules : DEFAULT_ANALYSIS_OPTIONS.rules;
  const rawKomi = Number(options.komi);
  const komi = Number.isFinite(rawKomi) && rawKomi >= -100 && rawKomi <= 100
    ? rawKomi
    : DEFAULT_ANALYSIS_OPTIONS.komi;
  const rawVisits = Number(options.maxVisits);
  const maxVisits = Number.isInteger(rawVisits) && rawVisits >= 1
    ? Math.min(rawVisits, 5000)
    : DEFAULT_ANALYSIS_OPTIONS.maxVisits;
  return { rules, komi, maxVisits };
}

// 当前局面作为“摆子 + 先手”的快照发送，避免依赖主变化历史。
export function buildPositionQuery({
  width,
  height,
  board,
  toPlay,
  rules,
  komi,
  maxVisits,
} = {}) {
  const opts = normalizeAnalysisOptions({ rules, komi, maxVisits });
  const initialStones = boardToStones(board);
  const query = {
    boardXSize: width,
    boardYSize: height,
    initialPlayer: stoneToGtpColor(toPlay),
    moves: [],
    rules: opts.rules,
    komi: opts.komi,
    maxVisits: opts.maxVisits,
    analyzeTurns: [0],
  };
  if (initialStones.length > 0) query.initialStones = initialStones;
  return query;
}

// 主变化从起点摆子开始逐手推进，映射 analyzeTurns -> 节点便于整谱结果跳转。
export function buildMainLineQuery(model, options = {}) {
  const opts = normalizeAnalysisOptions(options);
  const { width, height } = model.boardSize();
  const root = model.root;
  const setupMap = model.getSetup(root);
  const initialStones = [];
  for (const idx of [...setupMap.keys()].sort((a, b) => a - b)) {
    const color = setupMap.get(idx);
    if (color !== BLACK && color !== WHITE) continue;
    const x = idx % width;
    const y = Math.floor(idx / width);
    initialStones.push([color === BLACK ? 'B' : 'W', pointToGtp(x, y, height)]);
  }
  const initialPlayer = stoneToGtpColor(model.colorToPlay(root));
  const board = createBoard(width, height);
  applySetup(board, root);

  const moves = [];
  const nodes = [root];
  let node = root;
  while (node.children.length > 0) {
    const next = node.children[0];
    if (next.props.has('AB') || next.props.has('AW') || next.props.has('AE')) {
      return {
        ok: false,
        error: '主变化中途包含摆子属性，暂不支持整谱分析；可使用“分析当前局面”逐手查看。',
      };
    }
    const black = getProp(next, 'B');
    const white = getProp(next, 'W');
    if (black === undefined && white === undefined) {
      node = next;
      continue;
    }
    const color = black !== undefined ? BLACK : WHITE;
    const raw = black !== undefined ? black : white;
    const gtpColor = color === BLACK ? 'B' : 'W';
    if (raw === '') {
      passMove(board);
      moves.push([gtpColor, 'pass']);
      nodes.push(next);
      node = next;
      continue;
    }
    const pt = parsePoint(raw);
    if (!pt || pt.x >= width || pt.y >= height) {
      return {
        ok: false,
        error: `主变化第 ${moves.length + 1} 手坐标无效，暂不支持整谱分析。`,
      };
    }
    const res = playMove(board, color, pt.x, pt.y);
    if (!res.ok) {
      return {
        ok: false,
        error: `主变化第 ${moves.length + 1} 手无法落子（${res.reason}），暂不支持整谱分析。`,
      };
    }
    moves.push([gtpColor, pointToGtp(pt.x, pt.y, height)]);
    nodes.push(next);
    node = next;
  }

  const query = {
    boardXSize: width,
    boardYSize: height,
    initialPlayer,
    moves,
    rules: opts.rules,
    komi: opts.komi,
    maxVisits: opts.maxVisits,
    analyzeTurns: Array.from({ length: moves.length + 1 }, (_, i) => i),
  };
  if (initialStones.length > 0) query.initialStones = initialStones;
  return { ok: true, query, moves, nodes };
}

// KataGo 统一按黑方视角返回胜率/目差，这里换算到指定颜色视角。
export function evaluateForColor(info, color) {
  const source = info || {};
  const rawWin = Number(source.winrate);
  const blackWinrate = Number.isFinite(rawWin) ? Math.min(1, Math.max(0, rawWin)) : 0;
  const rawLead = Number(source.scoreLead);
  const blackLead = Number.isFinite(rawLead) ? rawLead : 0;
  const rawVisits = Number(source.visits);
  const visits = Number.isFinite(rawVisits) ? rawVisits : 0;
  const isBlack = color === BLACK || color === 'B' || color === 'black';
  return {
    winrate: isBlack ? blackWinrate : 1 - blackWinrate,
    scoreLead: isBlack ? blackLead : -blackLead,
    visits,
  };
}

export function formatWinrate(winrate) {
  return Number.isFinite(winrate) ? `${(winrate * 100).toFixed(1)}%` : '—';
}

export function formatScoreLead(scoreLead) {
  if (!Number.isFinite(scoreLead)) return '—';
  const value = Math.abs(scoreLead) < 0.05 ? 0 : scoreLead;
  if (value === 0) return '0.0 目';
  return `${value > 0 ? '+' : '-'}${Math.abs(value).toFixed(1)} 目`;
}

export function formatLoss(loss) {
  if (!Number.isFinite(loss)) return '—';
  const value = Math.max(0, loss * 100);
  return `${value.toFixed(1)}%`;
}

export function formatMoveLabel(color, coord) {
  const side = color === 'W' ? '白' : '黑';
  if (isPassMove(coord)) return `${side} 停一手`;
  return `${side} ${coord}`;
}

export function summarizeGameAnalysis({ turns, moves } = {}) {
  const rows = [];
  const byTurn = new Map();
  for (const turn of turns || []) {
    if (turn && Number.isInteger(turn.turnNumber)) byTurn.set(turn.turnNumber, turn);
  }
  let maxLoss = 0;
  let maxLossTurn = 0;
  let bestCount = 0;
  let missingCount = 0;
  for (let k = 1; k <= (moves || []).length; k++) {
    const [gtpColor, coord] = moves[k - 1];
    const color = gtpColor === 'W' ? WHITE : BLACK;
    const before = byTurn.get(k - 1);
    const after = byTurn.get(k);
    if (!before || !after || !before.rootInfo || !after.rootInfo) {
      missingCount++;
      rows.push({
        turn: k,
        color: gtpColor === 'W' ? 'W' : 'B',
        coord,
        missing: true,
        winrate: null,
        scoreLead: null,
        loss: null,
        bestMove: null,
        bestWinrate: null,
        bestScoreLead: null,
        isBest: false,
      });
      continue;
    }
    const beforeEval = evaluateForColor(before.rootInfo, color);
    const afterEval = evaluateForColor(after.rootInfo, color);
    const loss = Math.max(0, beforeEval.winrate - afterEval.winrate);
    const best = (before.moveInfos || [])[0] || null;
    const bestMove = best ? best.move : null;
    const bestEval = best ? evaluateForColor(best, color) : null;
    const isBest = bestMove !== null && bestMove === coord;
    if (isBest) bestCount++;
    if (loss > maxLoss) {
      maxLoss = loss;
      maxLossTurn = k;
    }
    rows.push({
      turn: k,
      color: gtpColor === 'W' ? 'W' : 'B',
      coord,
      missing: false,
      winrate: afterEval.winrate,
      scoreLead: afterEval.scoreLead,
      loss,
      bestMove,
      bestWinrate: bestEval ? bestEval.winrate : null,
      bestScoreLead: bestEval ? bestEval.scoreLead : null,
      isBest,
    });
  }
  return {
    rows,
    totalMoves: rows.length,
    analyzedMoves: rows.length - missingCount,
    missingCount,
    maxLoss,
    maxLossTurn,
    bestCount,
  };
}

// 推荐着法转为盘面坐标；停一手与非法坐标会被忽略，rank 与候选列表顺序对应。
export function extractCandidatePoints(turn, width, height, limit = 8) {
  const infos = Array.isArray(turn?.moveInfos) ? turn.moveInfos : [];
  const points = [];
  for (let index = 0; index < infos.length && points.length < limit; index++) {
    const info = infos[index];
    if (!info || typeof info.move !== 'string' || isPassMove(info.move)) continue;
    const pt = gtpToPoint(info.move, width, height);
    if (!pt) continue;
    const rawOrder = Number(info.order);
    points.push({
      x: pt.x,
      y: pt.y,
      move: info.move,
      rank: Number.isInteger(rawOrder) && rawOrder > 0 ? rawOrder : index + 1,
    });
  }
  return points;
}

export async function fetchKatagoStatus() {
  let response;
  try {
    response = await fetch('/api/katago/status', { cache: 'no-store' });
  } catch {
    throw new Error('未检测到本地桥接服务：AI 分析仅支持 PC 端本地服务（运行 SmileGo.exe 或 python server.py）；记谱与搜索仍可正常使用');
  }
  if (response.status === 404) {
    throw new Error('未检测到本地桥接服务：AI 分析仅支持 PC 端本地服务（运行 SmileGo.exe 或 python server.py）；记谱与搜索仍可正常使用');
  }
  if (!response.ok) {
    throw new Error(`桥接服务响应异常（HTTP ${response.status}）`);
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('桥接服务返回了无法解析的数据');
  }
  if (!data || data.ok !== true) {
    throw new Error(data?.error?.message || data?.error || '桥接服务状态未知');
  }
  return data;
}

export async function analyzeWithKatago(query) {
  let response;
  try {
    response = await fetch('/api/katago/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(query),
      cache: 'no-store',
    });
  } catch {
    throw new Error('无法连接本地桥接服务：请确认 SmileGo.exe（或 python server.py）正在运行');
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok || !data || data.ok !== true) {
    const raw = data?.error;
    const message = typeof raw === 'string'
      ? raw
      : raw?.message || `分析失败（HTTP ${response.status}）`;
    const error = new Error(message);
    error.code = raw?.code || 'http';
    throw error;
  }
  if (!Array.isArray(data.turns)) {
    throw new Error('分析结果格式异常：缺少 turns');
  }
  return data;
}
