import { getGameInfo, getProp, parsePoint } from './sgf.js';
import { GameModel, nodeTreeToSgfTree } from './game.js';
import { BLACK, WHITE, EMPTY, colorLabel } from './board.js';
import { BoardView } from './board-view.js';
import { searchTree, MODE_FULL } from './search.js';
import {
  listGames,
  saveGame,
  deleteGame,
  importSgfTexts,
  getGame,
  listPacks,
  getDefaultPackId,
  setDefaultPackId,
  createPack,
  renamePack,
  deletePack,
  uniquePackName,
  buildPackExport,
  serializePack,
  parsePack,
  importPack,
  extractSgfNotes,
} from './library.js';
import { libraryTarget, libraryTargetId } from './links.js';
import {
  buildPositionQuery,
  buildMainLineQuery,
  evaluateForColor,
  summarizeGameAnalysis,
  extractCandidatePoints,
  formatWinrate,
  formatLoss,
  formatMoveLabel,
  gtpToPoint,
  isPassMove,
  GTP_COLUMNS,
  analyzeWithKatago,
  fetchKatagoStatus,
} from './katago.js';

const els = {
  board: document.getElementById('board'),
  exportBtn: document.getElementById('export-btn'),
  newBtn: document.getElementById('new-btn'),
  newSize: document.getElementById('new-size'),
  status: document.getElementById('status'),
  info: document.getElementById('game-info'),
  moveInfo: document.getElementById('move-info'),
  moveMessage: document.getElementById('move-message'),
  nodeMove: document.getElementById('node-move'),
  nodeDetail: document.getElementById('node-detail'),
  nodeTurn: document.getElementById('node-turn'),
  variationPanel: document.getElementById('variation-panel'),
  variationTitle: document.getElementById('variation-title'),
  variationList: document.getElementById('variation-list'),
  comment: document.getElementById('comment-input'),
  navFirst: document.getElementById('nav-first'),
  navPrev10: document.getElementById('nav-prev-10'),
  navPrev: document.getElementById('nav-prev'),
  navNext: document.getElementById('nav-next'),
  navNext10: document.getElementById('nav-next-10'),
  navLast: document.getElementById('nav-last'),
  passBtn: document.getElementById('pass-btn'),
  deleteBtn: document.getElementById('delete-btn'),
  showNumbers: document.getElementById('show-numbers'),
  showCandidates: document.getElementById('show-candidates'),
  showCoordinates: document.getElementById('show-coordinates'),
  setupBtn: document.getElementById('setup-btn'),
  setupToolbar: document.getElementById('setup-toolbar'),
  setupTools: [...document.querySelectorAll('.setup-tool')],
  setupTurn: document.getElementById('setup-turn'),
  setupClear: document.getElementById('setup-clear'),
  jumpBackBtn: document.getElementById('jump-back-btn'),
  linkAddToggle: document.getElementById('link-add-toggle'),
  linkEditor: document.getElementById('link-editor'),
  linkTarget: document.getElementById('link-target'),
  linkLanding: document.getElementById('link-landing'),
  linkLabel: document.getElementById('link-label'),
  linkInsertBtn: document.getElementById('link-insert-btn'),
  linkCancelBtn: document.getElementById('link-cancel-btn'),
  commentLinks: document.getElementById('comment-links'),
  libraryStatus: document.getElementById('library-status'),
  librarySaveBtn: document.getElementById('library-save-btn'),
  libraryFileInput: document.getElementById('library-file-input'),
  libraryList: document.getElementById('library-list'),
  libraryDefaultPack: document.getElementById('library-default-pack'),
  libraryNewPackBtn: document.getElementById('library-new-pack-btn'),
  libraryPackInput: document.getElementById('library-pack-input'),
  libraryPackSection: document.getElementById('library-pack-section'),
  libraryPackList: document.getElementById('library-pack-list'),
  libraryFilter: document.getElementById('library-filter'),
  librarySearch: document.getElementById('library-search'),
  librarySearchClear: document.getElementById('library-search-clear'),
  saveDialog: document.getElementById('save-dialog'),
  saveForm: document.getElementById('save-form'),
  saveDialogTitle: document.getElementById('save-dialog-title'),
  saveNameInput: document.getElementById('save-name-input'),
  savePackSelect: document.getElementById('save-pack-select'),
  saveNewPackField: document.getElementById('save-new-pack-field'),
  saveNewPackInput: document.getElementById('save-new-pack-input'),
  saveDialogHint: document.getElementById('save-dialog-hint'),
  saveCancelBtn: document.getElementById('save-cancel-btn'),
  saveConfirmBtn: document.getElementById('save-confirm-btn'),
  packDialog: document.getElementById('pack-dialog'),
  packForm: document.getElementById('pack-form'),
  packDialogTitle: document.getElementById('pack-dialog-title'),
  packNameInput: document.getElementById('pack-name-input'),
  packDescField: document.getElementById('pack-desc-field'),
  packDescInput: document.getElementById('pack-desc-input'),
  packDialogHint: document.getElementById('pack-dialog-hint'),
  packCancelBtn: document.getElementById('pack-cancel-btn'),
  packConfirmBtn: document.getElementById('pack-confirm-btn'),
  packImportDialog: document.getElementById('pack-import-dialog'),
  packImportForm: document.getElementById('pack-import-form'),
  packImportSummary: document.getElementById('pack-import-summary'),
  packImportName: document.getElementById('pack-import-name'),
  packImportDesc: document.getElementById('pack-import-desc'),
  packImportGames: document.getElementById('pack-import-games'),
  packImportStatus: document.getElementById('pack-import-status'),
  packImportCancel: document.getElementById('pack-import-cancel'),
  packImportConfirm: document.getElementById('pack-import-confirm'),
  searchBoard: document.getElementById('search-board'),
  searchTools: [...document.querySelectorAll('.search-tool')],
  searchMode: document.getElementById('search-mode'),
  searchSize: document.getElementById('search-size'),
  searchUseCurrent: document.getElementById('search-use-current'),
  searchClearBtn: document.getElementById('search-clear-btn'),
  searchRunBtn: document.getElementById('search-run-btn'),
  searchStatus: document.getElementById('search-status'),
  searchResults: document.getElementById('search-results'),
  analysisEngine: document.getElementById('analysis-engine'),
  analysisStatus: document.getElementById('analysis-status'),
  analysisVisits: document.getElementById('analysis-visits'),
  analysisRules: document.getElementById('analysis-rules'),
  analysisKomi: document.getElementById('analysis-komi'),
  analysisCurrentBtn: document.getElementById('analysis-current-btn'),
  analysisGameBtn: document.getElementById('analysis-game-btn'),
  analysisRefreshBtn: document.getElementById('analysis-refresh-btn'),
  analysisCurrent: document.getElementById('analysis-current'),
  winrateBar: document.getElementById('winrate-bar'),
  winrateBlack: document.getElementById('winrate-black'),
  winrateBlackLabel: document.getElementById('winrate-black-label'),
  winrateWhiteLabel: document.getElementById('winrate-white-label'),
  analysisSummary: document.getElementById('analysis-summary'),
  analysisMoves: document.getElementById('analysis-moves'),
  analysisGame: document.getElementById('analysis-game'),
  analysisGameSummary: document.getElementById('analysis-game-summary'),
  analysisGameBody: document.getElementById('analysis-game-body'),
};

const INFO_LABELS = [
  ['size', '棋盘'],
  ['blackName', '黑方'],
  ['whiteName', '白方'],
  ['blackRank', '黑段位'],
  ['whiteRank', '白段位'],
  ['komi', '贴目'],
  ['handicap', '让子'],
  ['result', '结果'],
  ['date', '日期'],
  ['event', '赛事'],
  ['gameName', '名称'],
  ['comment', '说明'],
];

let model = GameModel.empty(19, 19);
let fileName = null;
let showMoveNumbers = false;
let showCandidates = true;
let showCoordinates = false;
let setupMode = false;
let setupColor = BLACK;
let currentLibraryId = null;
let libraryGames = [];
let libraryPacks = [];
let defaultPackId = null;
let libraryFilterPackId = '';
let librarySearchQuery = '';
const libraryNoteCache = new Map();
let saveDialogMode = 'new';
let saveDialogEditId = null;
let packDialogContext = null;
let pendingPackData = null;
let pendingImport = null;
let searchWidth = 19;
let searchHeight = 19;
let searchMarks = new Map();
let searchTool = BLACK; // null 表示橡皮
let searchBusy = false;
let jumpHistory = [];
let linkEditorNode = null;
let jumpPending = false;
let katagoAvailable = false;
let analysisBusy = false;
let analysisRequestToken = 0;
let mutationGeneration = 0;
let currentAnalysisModel = null;
let currentAnalysisNode = null;
let currentAnalysisCandidates = [];
let gameAnalysisModel = null;
let gameAnalysisNodes = [];
let gameAnalysisCandidates = new Map();

const SEARCH_LIMIT = 100;

const view = new BoardView(els.board, { onPoint: handlePoint });
const searchView = new BoardView(els.searchBoard, { onPoint: handleSearchPoint });

function humanCoord(x, y, height) {
  const col = GTP_COLUMNS[x] ?? '?';
  return `${col}${height - y}`;
}

function setStatus(text, isError = false) {
  els.status.textContent = text;
  els.status.classList.toggle('error', isError);
}

function setMessage(text, isError = false) {
  els.moveMessage.textContent = text;
  els.moveMessage.classList.toggle('error', isError);
}

function renderInfo() {
  const info = getGameInfo(nodeTreeToSgfTree(model.root));
  els.info.replaceChildren();
  for (const [key, label] of INFO_LABELS) {
    const value = key === 'size'
      ? `${info.size.width} × ${info.size.height}`
      : info[key];
    if (!value) continue;
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    els.info.append(dt, dd);
  }
}

function describeMove(lastMove, height) {
  if (!lastMove) return '根节点（未落子）';
  if (lastMove.pass) return `${colorLabel(lastMove.color)}停一手`;
  const coord = humanCoord(lastMove.x, lastMove.y, height);
  const prefix = lastMove.color === BLACK ? '黑' : '白';
  return `${prefix} ${coord}${lastMove.invalid ? '（未应用）' : ''}`;
}

function describeNodeMove(node, height) {
  const black = getProp(node, 'B');
  if (black !== undefined) {
    if (black === '') return '黑方停一手';
    const pt = parsePoint(black);
    return pt ? `黑 ${humanCoord(pt.x, pt.y, height)}` : '黑方';
  }
  const white = getProp(node, 'W');
  if (white !== undefined) {
    if (white === '') return '白方停一手';
    const pt = parsePoint(white);
    return pt ? `白 ${humanCoord(pt.x, pt.y, height)}` : '白方';
  }
  return '节点';
}

function renderVariations(height) {
  const choices = model.variationChoices();
  els.variationPanel.hidden = !choices;
  els.variationList.replaceChildren();
  if (!choices) return;

  const { mode, items } = choices;
  els.variationTitle.textContent = mode === 'children'
    ? `后续变化（${items.length}）`
    : `变化列表（${items.length}）`;

  for (const item of items) {
    const row = document.createElement('li');
    row.className = 'variation-row';

    const select = document.createElement('button');
    select.type = 'button';
    select.className = 'variation-select';
    if (item.active) select.setAttribute('aria-current', 'true');
    select.title = `切换到变化 ${item.index + 1}`;
    const radio = document.createElement('span');
    radio.className = 'variation-radio';
    const label = document.createElement('span');
    label.className = 'variation-label';
    label.textContent = `变化 ${item.index + 1} · ${describeNodeMove(item.node, height)}`;
    select.append(radio, label);
    select.addEventListener('click', () => {
      if (setupMode) exitSetupMode();
      model.goTo(item.node);
      renderAll();
      setMessage('');
    });

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'variation-name';
    nameInput.placeholder = '命名此变化';
    nameInput.value = item.name;
    nameInput.setAttribute('aria-label', `变化 ${item.index + 1} 名称`);
    nameInput.addEventListener('input', () => {
      model.setVariationName(item.node, nameInput.value);
    });

    row.append(select, nameInput);
    els.variationList.append(row);
  }
}

function renderAll() {
  const pos = model.positionAt();
  const nextColor = model.colorToPlay();
  const rootSetupCount = model.current === model.root ? model.getSetup().size : 0;

  view.setPosition({
    width: pos.width,
    height: pos.height,
    board: pos.board,
    moveNums: pos.moveNums,
    showMoveNumbers,
    lastMove: pos.lastMove,
    nextColor,
    previewColor: setupMode ? (setupColor === EMPTY ? null : setupColor) : nextColor,
    showCoordinates,
    candidates: getBoardCandidates(),
  });

  els.nodeMove.textContent = `第 ${pos.moveNumber} 手`;
  els.nodeDetail.textContent = model.current === model.root && rootSetupCount > 0
    ? `根节点 · 摆子 ${rootSetupCount} 颗`
    : describeMove(pos.lastMove, pos.height);
  els.nodeTurn.textContent = colorLabel(nextColor);
  if (setupMode) els.setupTurn.value = String(nextColor);

  renderVariations(pos.height);

  els.comment.value = model.getComment();
  if (!els.linkEditor.hidden && linkEditorNode !== model.current) closeLinkEditor();
  renderCommentLinks();
  els.jumpBackBtn.hidden = jumpHistory.length === 0;

  const atRoot = model.current === model.root;
  const hasNext = model.current.children.length > 0;
  els.navFirst.disabled = setupMode || atRoot;
  els.navPrev10.disabled = setupMode || atRoot;
  els.navPrev.disabled = setupMode || atRoot;
  els.navNext.disabled = setupMode || !hasNext;
  els.navNext10.disabled = setupMode || !hasNext;
  els.navLast.disabled = setupMode || !hasNext;
  els.deleteBtn.disabled = setupMode || atRoot;
  els.passBtn.disabled = setupMode;
  els.setupClear.disabled = !setupMode || rootSetupCount === 0;

  let moveDesc = pos.moveNumber === 0 ? '空棋盘' : `第 ${pos.moveNumber} 手 · ${describeMove(pos.lastMove, pos.height)}`;
  if (setupMode) {
    moveDesc = `摆子编辑${rootSetupCount > 0 ? `（起点 ${rootSetupCount} 颗）` : '（起点空盘）'}`;
  } else if (pos.moveNumber === 0 && rootSetupCount > 0) {
    moveDesc = `起点盘面（摆子 ${rootSetupCount} 颗）`;
  }
  els.moveInfo.textContent = `${moveDesc} · 轮到${colorLabel(nextColor)}`;
  syncAnalysisContext();
}

function syncSetupUI() {
  els.setupBtn.setAttribute('aria-pressed', String(setupMode));
  els.setupToolbar.hidden = !setupMode;
}

function exitSetupMode() {
  if (!setupMode) return;
  setupMode = false;
  syncSetupUI();
}

function setSetupMode(on) {
  if (setupMode === on) return;
  setupMode = on;
  if (on) {
    invalidateCurrentAnalysis();
    model.first();
    els.setupTurn.value = String(model.colorToPlay());
  }
  syncSetupUI();
  renderAll();
  setMessage(on ? '摆子编辑：点击棋盘摆放或移除棋子' : '');
}

const ERROR_TEXT = {
  occupied: '该位置已有棋子',
  suicide: '禁着点：落子后无气',
  ko: '打劫：不能立即提回',
  out: '超出棋盘范围',
};

function handlePoint(x, y) {
  if (setupMode) {
    handleSetupPoint(x, y);
    return;
  }
  const color = model.colorToPlay();
  const res = model.play(x, y, color);
  if (!res.ok) {
    setMessage(ERROR_TEXT[res.reason] ?? '无法落子', true);
    return;
  }
  noteBoardChanged();
  renderAll();
  if (res.existing) setMessage('已跳转到已有变化');
  else if (res.branch) setMessage(`已落子，新建变化（当前共 ${model.variationInfo().count} 个变化）`);
  else setMessage('');
}

function handleSetupPoint(x, y) {
  const res = model.setSetupPoint(x, y, setupColor);
  if (!res.ok) {
    setMessage(ERROR_TEXT[res.reason] ?? '无法摆子', true);
    return;
  }
  if (res.changed) noteBoardChanged();
  renderAll();
  const label = res.color === BLACK ? '黑子' : '白子';
  if (!res.changed) {
    setMessage(res.color === EMPTY ? '该点没有棋子' : `该点已是${label}`);
    return;
  }
  const coord = humanCoord(x, y, model.boardSize().height);
  setMessage(res.color === EMPTY ? `已清除 ${coord}` : `已摆放${label} ${coord}`);
}

function handlePass() {
  const color = model.colorToPlay();
  const res = model.pass(color);
  noteBoardChanged();
  renderAll();
  setMessage(res.existing ? '已跳转到已有节点' : `${colorLabel(color)}停一手`);
}

function handleDelete() {
  if (model.current === model.root) return;
  if (model.current.children.length > 0
    && !window.confirm('删除此节点会同时删除其后续变化，确定继续吗？')) {
    return;
  }
  model.deleteCurrent();
  noteBoardChanged();
  renderAll();
  setMessage('已删除当前节点');
}

function navigate(action) {
  if (action()) {
    renderAll();
    setMessage('');
  }
}

function stepBy(direction, count) {
  let moved = null;
  for (let i = 0; i < count; i++) {
    const node = direction < 0 ? model.back() : model.forward();
    if (!node) break;
    moved = node;
  }
  return moved;
}

function loadModelFromSgf(text, name, libraryId = null, noteJump = null) {
  exitSetupMode();
  const loaded = GameModel.fromSgf(text);
  model = loaded;
  fileName = name || null;
  currentLibraryId = libraryId;
  const jumpedNode = noteJump ? model.goPath(noteJump.path) : null;
  jumpHistory = [];
  noteBoardChanged();
  syncAnalysisOptionsFromSgf();
  renderInfo();
  renderAll();
  renderLibrary();
  const info = getGameInfo(nodeTreeToSgfTree(model.root));
  if (jumpedNode) {
    setStatus(`已打开：${name || '棋谱'}（${noteLocationLabel(noteJump)}）`);
  } else {
    setStatus(`已打开：${name || '剪贴板/文本'}（${info.size.width}×${info.size.height}，主变化 ${model.totalMoves()} 手）`);
  }
  setMessage('');
}

function handleNew() {
  exitSetupMode();
  const size = Number.parseInt(els.newSize.value, 10) || 19;
  model = GameModel.empty(size, size);
  fileName = null;
  currentLibraryId = null;
  jumpHistory = [];
  noteBoardChanged();
  resetAnalysisOptions();
  renderInfo();
  renderAll();
  renderLibrary();
  setStatus(`新棋谱（${size} 路）`);
  setMessage('');
}

function suggestFilename() {
  const info = getGameInfo(nodeTreeToSgfTree(model.root));
  const players = [info.blackName, info.whiteName].filter(Boolean).join('-vs-');
  const base = info.gameName || players || 'smile-go';
  const safe = base.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'smile-go';
  return `${safe}.sgf`;
}

function downloadTextFile(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function handleExport() {
  const sgf = model.toSgf();
  downloadTextFile(suggestFilename(), sgf, 'application/x-go-sgf;charset=utf-8');
  setStatus(`已导出 SGF（${sgf.length} 字符）`);
  setMessage('已导出 SGF 文件');
}

// ---------- 棋谱库 ----------

function setLibraryStatus(text, isError = false) {
  els.libraryStatus.textContent = text;
  els.libraryStatus.classList.toggle('error', isError);
}

function formatLibraryMeta(record) {
  const parts = [];
  parts.push(record.width === record.height ? `${record.width} 路` : `${record.width}×${record.height}`);
  if (record.blackName || record.whiteName) {
    parts.push(`${record.blackName || '?'} vs ${record.whiteName || '?'}`);
  }
  if (record.result) parts.push(record.result);
  if (record.date) parts.push(record.date);
  parts.push(`${record.moves} 手`);
  return parts.join(' · ');
}

function packName(packId) {
  return libraryPacks.find((pack) => pack.id === packId)?.name || '未分组';
}

function packGameCount(packId) {
  return libraryGames.filter((game) => game.packId === packId).length;
}

function normalizeLibrarySearch(text) {
  return String(text ?? '').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
}

function noteLocationLabel(note) {
  if (!note) return '备注';
  if (note.hasMove) return `第 ${note.moveNumber} 手备注`;
  if (note.path.length === 0) return '起点备注';
  return note.moveNumber > 0 ? `第 ${note.moveNumber} 手后备注` : '节点备注';
}

function getLibraryNotes(game) {
  const cacheKey = `${game.updatedAt ?? ''}:${typeof game.sgf === 'string' ? game.sgf.length : 0}`;
  const cached = libraryNoteCache.get(game.id);
  if (cached && cached.key === cacheKey) return cached.notes;
  let notes = [];
  try {
    notes = extractSgfNotes(game.sgf).map((note) => ({
      ...note,
      normalized: normalizeLibrarySearch(note.comment),
    }));
  } catch {
    notes = [];
  }
  libraryNoteCache.set(game.id, { key: cacheKey, notes });
  return notes;
}

function buildNoteSnippet(comment, normalizedQuery, radius = 28) {
  const clean = String(comment).replace(/\s+/g, ' ').trim();
  const normalizedClean = normalizeLibrarySearch(clean);
  const index = normalizedQuery ? normalizedClean.indexOf(normalizedQuery) : -1;
  if (index < 0) {
    return clean.length > radius * 2 ? `${clean.slice(0, radius * 2)}…` : clean;
  }
  const start = Math.max(0, index - radius);
  const end = Math.min(clean.length, index + normalizedQuery.length + radius * 2);
  return `${start > 0 ? '…' : ''}${clean.slice(start, end)}${end < clean.length ? '…' : ''}`;
}

function findLibraryNoteMatch(game, normalizedQuery) {
  let first = null;
  let count = 0;
  for (const note of getLibraryNotes(game)) {
    if (!note.normalized.includes(normalizedQuery)) continue;
    count++;
    if (!first) {
      first = {
        ...note,
        snippet: buildNoteSnippet(note.comment, normalizedQuery),
      };
    }
  }
  if (!first) return null;
  return { ...first, count };
}

function buildLibraryView() {
  const normalizedQuery = normalizeLibrarySearch(librarySearchQuery);
  const filtered = libraryFilterPackId
    ? libraryGames.filter((game) => game.packId === libraryFilterPackId)
    : libraryGames;
  if (!normalizedQuery) {
    return {
      active: false,
      query: '',
      items: filtered.map((game) => ({ game, noteMatch: null })),
      nameMatches: 0,
      noteMatches: 0,
    };
  }
  const items = [];
  let nameMatches = 0;
  let noteMatches = 0;
  for (const game of filtered) {
    const nameMatch = normalizeLibrarySearch(game.name).includes(normalizedQuery);
    const noteMatch = findLibraryNoteMatch(game, normalizedQuery);
    if (!nameMatch && !noteMatch) continue;
    if (nameMatch) nameMatches++;
    if (noteMatch) noteMatches++;
    items.push({ game, noteMatch });
  }
  return {
    active: true,
    query: librarySearchQuery.trim(),
    items,
    nameMatches,
    noteMatches,
  };
}

function setLibraryDefaultStatus() {
  setLibraryStatus(libraryGames.length > 0
    ? `共 ${libraryGames.length} 份棋谱${libraryPacks.length > 0 ? ` · ${libraryPacks.length} 个棋谱包` : ''}`
    : '棋谱库为空，可保存当前棋谱或导入 SGF');
}

function applyLibraryViewStatus(summary) {
  if (!summary.active) {
    setLibraryDefaultStatus();
    return;
  }
  if (summary.items.length === 0) {
    const scope = libraryFilterPackId ? '（当前只搜索所选棋谱包，可切换到“全部棋谱”）' : '';
    setLibraryStatus(`未找到匹配「${summary.query}」的棋谱${scope}`);
    return;
  }
  setLibraryStatus(`找到 ${summary.items.length} 份棋谱（名称命中 ${summary.nameMatches} · 备注命中 ${summary.noteMatches}）`);
}

function openLibraryGame(game, noteMatch = null) {
  try {
    loadModelFromSgf(game.sgf, game.name, game.id, noteMatch);
  } catch (err) {
    setLibraryStatus(`打开失败：${err.message}`, true);
  }
}

function setDialogMessage(el, text, isError = false) {
  el.textContent = text || '';
  el.hidden = !text;
  el.classList.toggle('error', Boolean(text) && Boolean(isError));
}

function openDialogEl(dialog) {
  if (typeof dialog.showModal === 'function') {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
}

function closeDialogEl(dialog) {
  if (typeof dialog.close === 'function' && dialog.open) dialog.close();
  else dialog.removeAttribute('open');
}

function formatPackExportedAt(value) {
  if (typeof value !== 'string' || !value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-CN', { hour12: false });
}

function suggestLibraryName() {
  const info = getGameInfo(nodeTreeToSgfTree(model.root));
  const players = [info.blackName, info.whiteName].filter(Boolean).join(' vs ');
  const fallback = fileName ? fileName.replace(/\.sgf$/i, '') : '';
  return info.gameName || players || fallback || '未命名棋谱';
}

function renderLibraryPacks() {
  const defaultSelect = els.libraryDefaultPack;
  defaultSelect.replaceChildren();
  if (libraryPacks.length === 0) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = '首次保存时设置';
    defaultSelect.append(option);
    defaultSelect.disabled = true;
  } else {
    if (!defaultPackId || !libraryPacks.some((pack) => pack.id === defaultPackId)) {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = '请选择默认地址';
      defaultSelect.append(option);
    }
    for (const pack of libraryPacks) {
      const option = document.createElement('option');
      option.value = pack.id;
      option.textContent = `${pack.name}（${packGameCount(pack.id)} 份）`;
      defaultSelect.append(option);
    }
    defaultSelect.disabled = false;
    defaultSelect.value = defaultPackId && libraryPacks.some((pack) => pack.id === defaultPackId) ? defaultPackId : '';
  }

  if (libraryFilterPackId && !libraryPacks.some((pack) => pack.id === libraryFilterPackId)) {
    libraryFilterPackId = '';
  }
  const filterSelect = els.libraryFilter;
  filterSelect.replaceChildren();
  const allOption = document.createElement('option');
  allOption.value = '';
  allOption.textContent = '全部棋谱';
  filterSelect.append(allOption);
  for (const pack of libraryPacks) {
    const option = document.createElement('option');
    option.value = pack.id;
    option.textContent = pack.name;
    filterSelect.append(option);
  }
  filterSelect.value = libraryFilterPackId;

  els.libraryPackSection.hidden = libraryPacks.length === 0;
  els.libraryPackList.replaceChildren();
  for (const pack of libraryPacks) {
    const row = document.createElement('li');
    row.className = 'pack-row';
    row.dataset.packId = pack.id;
    if (pack.id === defaultPackId) row.classList.add('is-default');

    const main = document.createElement('div');
    main.className = 'pack-main';
    const name = document.createElement('div');
    name.className = 'pack-name';
    const nameText = document.createElement('span');
    nameText.className = 'pack-name-text';
    nameText.textContent = pack.name;
    nameText.title = pack.name;
    name.append(nameText);
    if (pack.id === defaultPackId) {
      const badge = document.createElement('span');
      badge.className = 'pack-badge';
      badge.textContent = '默认';
      name.append(badge);
    }
    const meta = document.createElement('div');
    meta.className = 'pack-meta';
    const count = packGameCount(pack.id);
    meta.textContent = `${count} 份棋谱${pack.description ? ` · ${pack.description}` : ''}`;
    meta.title = meta.textContent;
    main.append(name, meta);

    const actions = document.createElement('div');
    actions.className = 'pack-actions';
    if (pack.id !== defaultPackId) {
      const defaultBtn = document.createElement('button');
      defaultBtn.type = 'button';
      defaultBtn.className = 'btn btn-small pack-default-btn';
      defaultBtn.textContent = '设为默认';
      defaultBtn.addEventListener('click', () => handlePackDefault(pack));
      actions.append(defaultBtn);
    }
    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'btn btn-small pack-export-btn';
    exportBtn.textContent = '导出';
    exportBtn.title = '导出棋谱包文件，分享给他人打开';
    exportBtn.addEventListener('click', () => handlePackExport(pack));
    const renameBtn = document.createElement('button');
    renameBtn.type = 'button';
    renameBtn.className = 'btn btn-small pack-rename-btn';
    renameBtn.textContent = '重命名';
    renameBtn.addEventListener('click', () => openPackDialog({ mode: 'rename', pack }));
    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn btn-small pack-delete-btn';
    deleteBtn.textContent = '删除';
    deleteBtn.addEventListener('click', () => handlePackDelete(pack));
    actions.append(exportBtn, renameBtn, deleteBtn);
    row.append(main, actions);
    els.libraryPackList.append(row);
  }
}

function renderLibrary() {
  els.librarySaveBtn.textContent = currentLibraryId && libraryGames.some((g) => g.id === currentLibraryId)
    ? '更新到棋谱库'
    : '保存到棋谱库';
  renderLibraryPacks();
  els.librarySearchClear.hidden = librarySearchQuery.length === 0;
  els.libraryList.replaceChildren();
  const summary = buildLibraryView();
  for (const { game, noteMatch } of summary.items) {
    const row = document.createElement('li');
    row.className = 'library-row';
    if (game.id === currentLibraryId) row.classList.add('is-current');
    if (noteMatch) row.classList.add('has-note-match');

    const main = document.createElement('div');
    main.className = 'library-main';
    const name = document.createElement('div');
    name.className = 'library-name';
    name.textContent = game.name;
    name.title = game.name;
    const meta = document.createElement('div');
    meta.className = 'library-meta';
    meta.textContent = `${packName(game.packId)} · ${formatLibraryMeta(game)}`;
    main.append(name, meta);
    if (noteMatch) {
      const hit = document.createElement('div');
      hit.className = 'library-hit';
      const countHint = noteMatch.count > 1 ? `（共 ${noteMatch.count} 处匹配）` : '';
      hit.textContent = `${noteLocationLabel(noteMatch)}：${noteMatch.snippet}${countHint}`;
      hit.title = noteMatch.comment;
      main.append(hit);
    }

    const actions = document.createElement('div');
    actions.className = 'library-actions';
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'btn btn-small library-open';
    openBtn.textContent = '打开';
    openBtn.addEventListener('click', () => openLibraryGame(game, noteMatch));
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn-small library-edit';
    editBtn.textContent = '编辑';
    editBtn.title = '修改棋谱名称或所属棋谱包';
    editBtn.addEventListener('click', () => openSaveDialog('edit', game));
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-small library-delete';
    delBtn.textContent = '删除';
    delBtn.addEventListener('click', () => handleLibraryDelete(game));
    actions.append(openBtn, editBtn, delBtn);

    row.append(main, actions);
    els.libraryList.append(row);
  }
  return summary;
}

async function refreshLibrary() {
  try {
    const [games, packs, defId] = await Promise.all([listGames(), listPacks(), getDefaultPackId()]);
    libraryGames = games;
    libraryPacks = packs;
    defaultPackId = defId && packs.some((pack) => pack.id === defId) ? defId : null;
    const activeIds = new Set(games.map((game) => game.id));
    for (const id of libraryNoteCache.keys()) {
      if (!activeIds.has(id)) libraryNoteCache.delete(id);
    }
    const summary = renderLibrary();
    applyLibraryViewStatus(summary);
    renderCommentLinks();
  } catch (err) {
    renderLibrary();
    setLibraryStatus(`棋谱库不可用：${err.message}`, true);
    renderCommentLinks();
  }
}

function syncSaveNewPackField() {
  const isNew = els.savePackSelect.value === '__new__';
  els.saveNewPackField.hidden = !isNew;
  if (isNew && !els.saveNewPackInput.value.trim()) {
    els.saveNewPackInput.value = libraryPacks.length === 0 ? '我的棋谱' : '';
  }
}

function fillSavePackSelect(preferredId) {
  const select = els.savePackSelect;
  select.replaceChildren();
  for (const pack of libraryPacks) {
    const option = document.createElement('option');
    option.value = pack.id;
    option.textContent = pack.name;
    select.append(option);
  }
  const newOption = document.createElement('option');
  newOption.value = '__new__';
  newOption.textContent = '新建棋谱包…';
  select.append(newOption);
  const preferred = preferredId && libraryPacks.some((pack) => pack.id === preferredId) ? preferredId : null;
  if (preferred) select.value = preferred;
  else if (libraryPacks.length > 0) select.value = libraryPacks[0].id;
  else select.value = '__new__';
  syncSaveNewPackField();
}

function openSaveDialog(mode, game = null) {
  saveDialogMode = mode;
  saveDialogEditId = game?.id ?? null;
  els.saveNewPackInput.value = '';
  if (mode === 'edit' && game) {
    els.saveDialogTitle.textContent = '编辑棋谱信息';
    els.saveNameInput.value = game.name;
    fillSavePackSelect(game.packId || defaultPackId || null);
    setDialogMessage(els.saveDialogHint, '可修改名称或移动到其他棋谱包；修改棋谱包不会改变默认地址。', false);
    els.saveConfirmBtn.textContent = '保存修改';
  } else {
    els.saveDialogTitle.textContent = '保存到棋谱库';
    els.saveNameInput.value = suggestLibraryName();
    fillSavePackSelect(defaultPackId || null);
    if (libraryPacks.length === 0) {
      setDialogMessage(els.saveDialogHint, '首次保存：请为新棋谱包命名，保存后将设为默认地址；以后保存只需填写棋谱名称。', false);
    } else if (!defaultPackId) {
      setDialogMessage(els.saveDialogHint, '请选择或新建保存地址，保存后将设为默认地址。', false);
    } else {
      setDialogMessage(els.saveDialogHint, `已预选默认地址「${packName(defaultPackId)}」，直接填写棋谱名称即可；也可更改地址或新建棋谱包。`, false);
    }
    els.saveConfirmBtn.textContent = '保存';
  }
  openDialogEl(els.saveDialog);
  els.saveNameInput.focus();
  els.saveNameInput.select();
}

function closeSaveDialog() {
  saveDialogMode = 'new';
  saveDialogEditId = null;
  closeDialogEl(els.saveDialog);
}

async function handleSaveSubmit(event) {
  event.preventDefault();
  if (els.saveConfirmBtn.disabled) return;
  const name = els.saveNameInput.value.trim();
  if (!name) {
    setDialogMessage(els.saveDialogHint, '请输入棋谱名称', true);
    els.saveNameInput.focus();
    return;
  }
  const packChoice = els.savePackSelect.value;
  let newPackName = '';
  if (packChoice === '__new__') {
    newPackName = els.saveNewPackInput.value.trim();
    if (!newPackName) {
      setDialogMessage(els.saveDialogHint, '请输入新棋谱包名称', true);
      els.saveNewPackInput.focus();
      return;
    }
    if (libraryPacks.some((pack) => pack.name === newPackName)) {
      setDialogMessage(els.saveDialogHint, `已存在同名棋谱包「${newPackName}」，请直接选择该棋谱包或换一个名称`, true);
      els.saveNewPackInput.focus();
      return;
    }
  } else if (!libraryPacks.some((pack) => pack.id === packChoice)) {
    setDialogMessage(els.saveDialogHint, '保存地址无效，请重新选择', true);
    return;
  }

  const mode = saveDialogMode;
  const editId = saveDialogEditId;
  els.saveConfirmBtn.disabled = true;
  try {
    let targetPackId = packChoice;
    if (packChoice === '__new__') {
      const pack = await createPack(newPackName);
      targetPackId = pack.id;
    }
    const fallback = fileName ? fileName.replace(/\.sgf$/i, '') : '';
    if (mode === 'edit' && editId) {
      const game = libraryGames.find((item) => item.id === editId);
      if (!game) throw new Error('原棋谱记录已不存在');
      const record = await saveGame({
        id: game.id,
        sgf: game.sgf,
        displayName: name,
        packId: targetPackId,
      });
      if (!defaultPackId) await setDefaultPackId(targetPackId);
      await refreshLibrary();
      closeSaveDialog();
      setLibraryStatus(`已保存修改：${record.name}（${record.moves} 手，地址：${packName(record.packId)}）`);
    } else {
      const record = await saveGame({
        id: null,
        sgf: model.toSgf(),
        name: fallback,
        displayName: name,
        packId: targetPackId,
      });
      await setDefaultPackId(targetPackId);
      currentLibraryId = record.id;
      if (libraryFilterPackId && libraryFilterPackId !== targetPackId) libraryFilterPackId = '';
      await refreshLibrary();
      closeSaveDialog();
      setLibraryStatus(`已保存：${record.name}（${record.moves} 手）→ 地址「${packName(targetPackId)}」`);
    }
  } catch (err) {
    setDialogMessage(els.saveDialogHint, `保存失败：${err.message}`, true);
  } finally {
    els.saveConfirmBtn.disabled = false;
  }
}

function openPackDialog(context) {
  packDialogContext = context;
  const rename = context.mode === 'rename';
  els.packDialogTitle.textContent = context.title || (rename ? '重命名棋谱包' : '新建棋谱包');
  els.packConfirmBtn.textContent = context.confirmText || (rename ? '保存' : '创建');
  els.packNameInput.value = context.nameValue ?? (rename ? context.pack.name : '');
  els.packDescInput.value = context.descValue ?? (rename ? (context.pack.description || '') : '');
  els.packDescField.hidden = Boolean(context.hideDescription);
  setDialogMessage(
    els.packDialogHint,
    context.hint || (rename ? '可修改棋谱包名称和简介。' : '创建后将设为默认保存地址。'),
    false,
  );
  openDialogEl(els.packDialog);
  els.packNameInput.focus();
  els.packNameInput.select();
}

function closePackDialog(notifyCancel = false) {
  const ctx = packDialogContext;
  packDialogContext = null;
  closeDialogEl(els.packDialog);
  if (notifyCancel && ctx?.onCancel) ctx.onCancel();
}

async function handlePackSubmit(event) {
  event.preventDefault();
  if (!packDialogContext || els.packConfirmBtn.disabled) return;
  const ctx = packDialogContext;
  const name = els.packNameInput.value.trim();
  const desc = els.packDescInput.value.trim();
  if (!name) {
    setDialogMessage(els.packDialogHint, '请输入棋谱包名称', true);
    els.packNameInput.focus();
    return;
  }
  els.packConfirmBtn.disabled = true;
  try {
    if (ctx.mode === 'rename') {
      const pack = await renamePack(ctx.pack.id, name, desc);
      closePackDialog(false);
      await refreshLibrary();
      setLibraryStatus(`已保存棋谱包信息：${pack.name}`);
    } else {
      const pack = await createPack(name, desc);
      await setDefaultPackId(pack.id);
      const afterCreate = ctx.afterCreate;
      closePackDialog(false);
      if (afterCreate) {
        await afterCreate(pack);
      } else {
        await refreshLibrary();
        setLibraryStatus(`已创建棋谱包「${pack.name}」并设为默认地址`);
      }
    }
  } catch (err) {
    setDialogMessage(els.packDialogHint, err.message, true);
  } finally {
    els.packConfirmBtn.disabled = false;
  }
}

async function handlePackDefault(pack) {
  try {
    await setDefaultPackId(pack.id);
    await refreshLibrary();
    setLibraryStatus(`默认地址已设为「${pack.name}」`);
  } catch (err) {
    setLibraryStatus(`设置默认地址失败：${err.message}`, true);
  }
}

async function handleDefaultPackChange() {
  const id = els.libraryDefaultPack.value;
  if (!id || !libraryPacks.some((pack) => pack.id === id)) {
    renderLibraryPacks();
    return;
  }
  try {
    await setDefaultPackId(id);
    await refreshLibrary();
    setLibraryStatus(`默认地址已设为「${packName(id)}」`);
  } catch (err) {
    setLibraryStatus(`设置默认地址失败：${err.message}`, true);
  }
}

async function handlePackExport(pack) {
  try {
    const data = await buildPackExport(pack.id);
    const safe = pack.name.replace(/[\\/:*?"<>|]+/g, '_').trim() || '棋谱包';
    downloadTextFile(`棋谱包-${safe}.smilego-pack.json`, serializePack(data), 'application/json;charset=utf-8');
    setLibraryStatus(`已导出棋谱包：${pack.name}（${data.games.length} 份棋谱）`);
  } catch (err) {
    setLibraryStatus(`导出棋谱包失败：${err.message}`, true);
  }
}

async function handlePackDelete(pack) {
  const count = packGameCount(pack.id);
  const prompt = count > 0
    ? `删除棋谱包「${pack.name}」及其中 ${count} 份棋谱吗？此操作不可撤销。`
    : `删除空棋谱包「${pack.name}」吗？`;
  if (!window.confirm(prompt)) return;
  try {
    const affectedIds = new Set(
      libraryGames.filter((game) => game.packId === pack.id).map((game) => game.id),
    );
    const result = await deletePack(pack.id);
    if (currentLibraryId && affectedIds.has(currentLibraryId)) currentLibraryId = null;
    if (libraryFilterPackId === pack.id) libraryFilterPackId = '';
    await refreshLibrary();
    setLibraryStatus(`已删除棋谱包「${pack.name}」${result.deletedGames > 0 ? `及其中 ${result.deletedGames} 份棋谱` : ''}`);
  } catch (err) {
    setLibraryStatus(`删除棋谱包失败：${err.message}`, true);
  }
}

function setPackImportStatus(text, isError = false) {
  setDialogMessage(els.packImportStatus, text, isError);
}

function closePackImportDialog() {
  pendingPackData = null;
  setPackImportStatus('');
  closeDialogEl(els.packImportDialog);
  els.packImportConfirm.disabled = false;
}

async function handleLibraryPackFile() {
  const file = els.libraryPackInput.files && els.libraryPackInput.files[0];
  els.libraryPackInput.value = '';
  if (!file) return;
  let text;
  try {
    text = await file.text();
  } catch (err) {
    setLibraryStatus(`读取棋谱包失败：${err.message}`, true);
    return;
  }
  let data;
  try {
    data = parsePack(text);
  } catch (err) {
    setLibraryStatus(`打开棋谱包失败：${err.message}`, true);
    return;
  }
  pendingPackData = data;
  els.packImportName.value = uniquePackName(data.name, libraryPacks.map((pack) => pack.name));
  const exportedAt = formatPackExportedAt(data.exportedAt);
  const summaryParts = [`文件：${file.name}`, `共 ${data.games.length} 份棋谱`];
  if (exportedAt) summaryParts.push(`导出时间 ${exportedAt}`);
  if (data.skipped.length > 0) summaryParts.push(`忽略 ${data.skipped.length} 份损坏棋谱`);
  els.packImportSummary.textContent = summaryParts.join(' · ');
  els.packImportDesc.textContent = data.description ? `简介：${data.description}` : '该棋谱包没有填写简介';
  els.packImportGames.replaceChildren();
  for (const game of data.games) {
    const li = document.createElement('li');
    const nameSpan = document.createElement('span');
    nameSpan.className = 'pack-preview-name';
    nameSpan.textContent = game.name;
    nameSpan.title = game.name;
    const metaSpan = document.createElement('span');
    metaSpan.className = 'pack-preview-meta';
    metaSpan.textContent = `${game.width === game.height ? `${game.width} 路` : `${game.width}×${game.height}`} · ${game.moves} 手`;
    li.append(nameSpan, metaSpan);
    els.packImportGames.append(li);
  }
  setPackImportStatus('');
  openDialogEl(els.packImportDialog);
  els.packImportName.focus();
  els.packImportName.select();
}

async function handlePackImportSubmit(event) {
  event.preventDefault();
  if (!pendingPackData || els.packImportConfirm.disabled) return;
  const name = els.packImportName.value.trim();
  if (!name) {
    setPackImportStatus('请输入棋谱包名称', true);
    els.packImportName.focus();
    return;
  }
  const data = pendingPackData;
  els.packImportConfirm.disabled = true;
  try {
    const { pack, added } = await importPack(data, { name });
    closePackImportDialog();
    libraryFilterPackId = pack.id;
    await refreshLibrary();
    setLibraryStatus(`已将棋谱包「${pack.name}」保存到本地（${added.length} 份棋谱）${data.skipped.length > 0 ? `，忽略 ${data.skipped.length} 份损坏棋谱` : ''}`);
  } catch (err) {
    setPackImportStatus(err.message, true);
  } finally {
    els.packImportConfirm.disabled = false;
  }
}

async function handleLibrarySave() {
  const updating = currentLibraryId !== null && libraryGames.some((game) => game.id === currentLibraryId);
  if (!updating) {
    openSaveDialog('new');
    return;
  }
  try {
    const fallback = fileName ? fileName.replace(/\.sgf$/i, '') : '';
    const record = await saveGame({ id: currentLibraryId, sgf: model.toSgf(), name: fallback });
    currentLibraryId = record.id;
    await refreshLibrary();
    setLibraryStatus(`已更新：${record.name}（${record.moves} 手）`);
  } catch (err) {
    setLibraryStatus(`保存失败：${err.message}`, true);
  }
}

async function handleLibraryDelete(game) {
  if (!window.confirm(`从棋谱库删除「${game.name}」吗？`)) return;
  try {
    await deleteGame(game.id);
    if (currentLibraryId === game.id) currentLibraryId = null;
    await refreshLibrary();
    setLibraryStatus(`已删除：${game.name}`);
  } catch (err) {
    setLibraryStatus(`删除失败：${err.message}`, true);
  }
}

async function runImportFiles(items, unreadable, packId) {
  setLibraryStatus(`正在导入 ${items.length} 个文件…`);
  try {
    const { added, failed } = await importSgfTexts(items, { packId });
    const allFailed = [...unreadable, ...failed];
    if (added.length > 0) {
      librarySearchQuery = '';
      els.librarySearch.value = '';
      if (libraryFilterPackId && libraryFilterPackId !== packId) libraryFilterPackId = '';
    }
    await refreshLibrary();
    const parts = [`已导入 ${added.length} 份棋谱到「${packName(packId)}」`];
    if (added.length > 0) parts.push('可在目录中选择打开');
    if (allFailed.length > 0) parts.push(`${allFailed.length} 个文件失败（${allFailed[0].name}：${allFailed[0].error}）`);
    setLibraryStatus(parts.join('，'), added.length === 0 && allFailed.length > 0);
  } catch (err) {
    setLibraryStatus(`导入失败：${err.message}`, true);
  }
}

async function handleLibraryFiles() {
  const files = [...(els.libraryFileInput.files || [])];
  els.libraryFileInput.value = '';
  if (files.length === 0) return;
  setLibraryStatus(`正在读取 ${files.length} 个文件…`);
  const items = [];
  const unreadable = [];
  for (const file of files) {
    try {
      items.push({ name: file.name, text: await file.text() });
    } catch (err) {
      unreadable.push({ name: file.name, error: err.message || '无法读取' });
    }
  }
  if (items.length === 0) {
    setLibraryStatus(`导入失败：无法读取文件（${unreadable[0]?.name}：${unreadable[0]?.error}）`, true);
    return;
  }
  const activeDefault = defaultPackId && libraryPacks.some((pack) => pack.id === defaultPackId)
    ? defaultPackId
    : null;
  if (!activeDefault) {
    pendingImport = { items, unreadable };
    openPackDialog({
      mode: 'create',
      title: '设置默认保存地址',
      confirmText: '创建并导入',
      hint: '首次导入前请先创建棋谱包作为默认地址，导入的棋谱将保存到该棋谱包，可在目录中选择打开。',
      nameValue: '我的棋谱',
      hideDescription: true,
      afterCreate: async (pack) => {
        const pending = pendingImport;
        pendingImport = null;
        if (pending) await runImportFiles(pending.items, pending.unreadable, pack.id);
      },
      onCancel: () => {
        pendingImport = null;
        setLibraryStatus('已取消导入');
      },
    });
    return;
  }
  await runImportFiles(items, unreadable, activeDefault);
}

// ---------- 备注跳转 ----------

function findLibraryGame(id) {
  return libraryGames.find((game) => game.id === id) ?? null;
}

function renderCommentLinks() {
  const links = model.getCommentLinks();
  els.commentLinks.replaceChildren();
  for (const link of links) {
    const targetId = libraryTargetId(link.target);
    const target = targetId ? findLibraryGame(targetId) : null;
    const label = link.label || target?.name || '关联棋谱';
    const landingText = link.landing > 0 ? `第 ${link.landing} 手` : '起点';

    const row = document.createElement('li');
    row.className = 'comment-link-row';

    const jump = document.createElement('button');
    jump.type = 'button';
    jump.className = 'comment-link-jump';
    jump.dataset.target = link.target;
    const labelEl = document.createElement('span');
    labelEl.className = 'comment-link-label';
    labelEl.textContent = `↗ ${label}`;
    const metaEl = document.createElement('span');
    metaEl.className = 'comment-link-meta';
    if (!targetId) {
      metaEl.textContent = `不支持的跳转目标：${link.target}`;
      jump.classList.add('is-missing');
    } else if (target) {
      metaEl.textContent = `${target.name} · ${landingText}`;
    } else {
      metaEl.textContent = `棋谱库中未找到该棋谱 · ${landingText}`;
      jump.classList.add('is-missing');
    }
    jump.title = target
      ? `跳转到「${target.name}」${landingText}`
      : `跳转到 ${link.target}（${landingText}）`;
    jump.append(labelEl, metaEl);
    jump.addEventListener('click', () => handleCommentJump(link));

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn btn-small comment-link-remove';
    remove.textContent = '移除';
    remove.setAttribute('aria-label', `移除跳转「${label}」`);
    remove.addEventListener('click', () => {
      model.removeCommentLink(link.index);
      renderCommentLinks();
      setMessage(`已移除跳转：${label}`);
    });

    row.append(jump, remove);
    els.commentLinks.append(row);
  }
}

function currentLinkTargetGame() {
  const id = libraryTargetId(els.linkTarget.value);
  return id ? findLibraryGame(id) : null;
}

function populateLinkTargets() {
  const previous = els.linkTarget.value;
  els.linkTarget.replaceChildren();
  for (const game of libraryGames) {
    const option = document.createElement('option');
    option.value = libraryTarget(game.id);
    option.textContent = `${game.name}（${game.moves} 手）`;
    els.linkTarget.append(option);
  }
  if (libraryGames.length === 0) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = '棋谱库为空，请先保存或导入棋谱';
    els.linkTarget.append(option);
  } else if (previous && libraryGames.some((game) => libraryTarget(game.id) === previous)) {
    els.linkTarget.value = previous;
  }
  els.linkInsertBtn.disabled = libraryGames.length === 0;
  els.linkLanding.max = String(currentLinkTargetGame()?.moves ?? 0);
}

function openLinkEditor() {
  populateLinkTargets();
  els.linkLanding.value = '0';
  els.linkLabel.value = '';
  els.linkEditor.hidden = false;
  linkEditorNode = model.current;
  els.linkAddToggle.setAttribute('aria-expanded', 'true');
  els.linkAddToggle.textContent = '收起';
  els.linkTarget.focus();
}

function closeLinkEditor() {
  els.linkEditor.hidden = true;
  linkEditorNode = null;
  els.linkAddToggle.setAttribute('aria-expanded', 'false');
  els.linkAddToggle.textContent = '插入跳转';
}

function handleLinkInsert() {
  const game = currentLinkTargetGame();
  if (!game) {
    setMessage('棋谱库为空：请先把目标棋谱保存或导入到本地棋谱库', true);
    return;
  }
  const landing = Number.parseInt(els.linkLanding.value, 10);
  if (!Number.isInteger(landing) || landing < 0 || landing > game.moves) {
    setMessage(`落点手数需在 0–${game.moves} 之间（目标棋谱共 ${game.moves} 手）`, true);
    return;
  }
  const label = els.linkLabel.value.trim();
  const added = model.addCommentLink({
    label,
    target: libraryTarget(game.id),
    landing,
  });
  if (!added) {
    setMessage('插入跳转失败：目标无效', true);
    return;
  }
  const shown = label || game.name;
  const where = landing > 0 ? `第 ${landing} 手` : '起点';
  renderCommentLinks();
  closeLinkEditor();
  setMessage(added.duplicate
    ? `该跳转已存在：${shown}（${where}）`
    : `已插入跳转：${shown}（${where}）`);
}

async function handleCommentJump(link) {
  if (jumpPending) return;
  const targetId = libraryTargetId(link.target);
  if (!targetId) {
    setMessage(`不支持的跳转目标：${link.target}`, true);
    return;
  }
  jumpPending = true;
  try {
    const game = await getGame(targetId);
    if (!game) {
      setMessage('未找到目标棋谱：它可能已从本地棋谱库中删除', true);
      return;
    }
    const targetModel = GameModel.fromSgf(game.sgf);
    const landingNode = targetModel.goMoveNumber(link.landing);
    if (!landingNode) {
      setMessage(`无法定位：目标棋谱共 ${game.moves} 手，没有第 ${link.landing} 手`, true);
      return;
    }
    const fromName = fileName || (currentLibraryId ? findLibraryGame(currentLibraryId)?.name : '') || '当前棋谱';
    jumpHistory.push({ model, fileName, currentLibraryId });
    exitSetupMode();
    model = targetModel;
    fileName = game.name;
    currentLibraryId = game.id;
    noteBoardChanged();
    syncAnalysisOptionsFromSgf();
    renderInfo();
    renderAll();
    renderLibrary();
    const where = link.landing > 0 ? `第 ${link.landing} 手` : '起点盘面';
    setStatus(`已跳转：${game.name}（${where}）`);
    setMessage(`已从「${fromName}」跳转到「${game.name}」，可点“返回上一棋谱”`);
    window.scrollTo(0, 0);
  } catch (err) {
    setMessage(`跳转失败：${err.message}`, true);
  } finally {
    jumpPending = false;
  }
}

function handleJumpBack() {
  const prev = jumpHistory.pop();
  if (!prev) return;
  exitSetupMode();
  model = prev.model;
  fileName = prev.fileName;
  currentLibraryId = prev.currentLibraryId;
  noteBoardChanged();
  syncAnalysisOptionsFromSgf();
  renderInfo();
  renderAll();
  renderLibrary();
  const where = model.moveNumber() > 0 ? `（第 ${model.moveNumber()} 手）` : '';
  setStatus(`已返回：${fileName || '当前棋谱'}${where}`);
  setMessage('已返回上一棋谱');
  window.scrollTo(0, 0);
}

// ---------- 本地 KataGo 分析 ----------

function setAnalysisStatus(text, isError = false) {
  els.analysisStatus.textContent = text;
  els.analysisStatus.classList.toggle('error', isError);
}

function syncAnalysisButtons() {
  const disabled = analysisBusy || !katagoAvailable;
  els.analysisCurrentBtn.disabled = disabled;
  els.analysisGameBtn.disabled = disabled;
  els.analysisRefreshBtn.disabled = analysisBusy;
  els.analysisVisits.disabled = analysisBusy;
  els.analysisRules.disabled = analysisBusy;
  els.analysisKomi.disabled = analysisBusy;
}

function setAnalysisBusy(busy) {
  analysisBusy = busy;
  syncAnalysisButtons();
}

function resetAnalysisOptions() {
  els.analysisKomi.value = '7.5';
  els.analysisRules.value = 'chinese';
}

function syncAnalysisOptionsFromSgf() {
  resetAnalysisOptions();
  const info = getGameInfo(nodeTreeToSgfTree(model.root));
  const komi = Number.parseFloat(info.komi);
  if (Number.isFinite(komi) && komi >= -100 && komi <= 100) els.analysisKomi.value = String(komi);
  const ru = String(getProp(model.root, 'RU') ?? '').toLowerCase();
  let rules = 'chinese';
  if (ru.includes('japan')) rules = 'japanese';
  else if (ru.includes('korea')) rules = 'korean';
  else if (ru.includes('tromp') || ru.includes('tt')) rules = 'tromp-taylor';
  if ([...els.analysisRules.options].some((option) => option.value === rules)) {
    els.analysisRules.value = rules;
  }
}

function readAnalysisOptions() {
  const rawKomi = els.analysisKomi.value.trim();
  const komi = Number(rawKomi);
  if (rawKomi === '' || !Number.isFinite(komi) || komi < -100 || komi > 100) {
    setAnalysisStatus('贴目需为数字（-100 到 100，例如 7.5）', true);
    return null;
  }
  const visits = Number.parseInt(els.analysisVisits.value, 10);
  return {
    maxVisits: Number.isInteger(visits) && visits > 0 ? visits : 100,
    rules: els.analysisRules.value || 'chinese',
    komi,
  };
}

function getBoardCandidates() {
  if (!showCandidates || setupMode) return null;
  if (currentAnalysisModel === model && currentAnalysisNode === model.current) {
    return currentAnalysisCandidates;
  }
  if (gameAnalysisModel === model) {
    const turnIndex = gameAnalysisNodes.indexOf(model.current);
    if (turnIndex >= 0) return gameAnalysisCandidates.get(turnIndex) || null;
  }
  return null;
}

function refreshBoardCandidates() {
  view.setCandidates(getBoardCandidates());
}

function invalidateCurrentAnalysis() {
  els.analysisCurrent.hidden = true;
  els.analysisMoves.replaceChildren();
  els.analysisSummary.textContent = '';
  els.winrateBlack.style.width = '50%';
  els.winrateBlackLabel.textContent = '';
  els.winrateWhiteLabel.textContent = '';
  currentAnalysisModel = null;
  currentAnalysisNode = null;
  currentAnalysisCandidates = [];
  refreshBoardCandidates();
}

function invalidateGameAnalysis() {
  els.analysisGame.hidden = true;
  els.analysisGameSummary.textContent = '';
  els.analysisGameBody.replaceChildren();
  gameAnalysisModel = null;
  gameAnalysisNodes = [];
  gameAnalysisCandidates = new Map();
  refreshBoardCandidates();
}

function noteBoardChanged() {
  mutationGeneration++;
  invalidateCurrentAnalysis();
  invalidateGameAnalysis();
}

function updateGameActiveRow() {
  const activeTurn = gameAnalysisModel === model ? gameAnalysisNodes.indexOf(model.current) : -1;
  for (const row of els.analysisGameBody.children) {
    row.classList.toggle('is-active', Number(row.dataset.turn) === activeTurn);
  }
}

function syncAnalysisContext() {
  if (currentAnalysisModel && (currentAnalysisModel !== model || currentAnalysisNode !== model.current)) {
    invalidateCurrentAnalysis();
  }
  if (gameAnalysisModel && gameAnalysisModel !== model) {
    invalidateGameAnalysis();
  }
  if (gameAnalysisModel === model) updateGameActiveRow();
}

function formatLeadForPlayer(scoreLead) {
  if (!Number.isFinite(scoreLead)) return '目差 —';
  if (Math.abs(scoreLead) < 0.05) return '盘面相当';
  return scoreLead > 0
    ? `领先 ${Math.abs(scoreLead).toFixed(1)} 目`
    : `落后 ${Math.abs(scoreLead).toFixed(1)} 目`;
}

function renderCurrentAnalysis(turn, context) {
  const { width, height } = model.boardSize();
  currentAnalysisCandidates = extractCandidatePoints(turn, width, height, 8);
  const rootInfo = turn.rootInfo || {};
  const currentPlayer = rootInfo.currentPlayer === 'B' || rootInfo.currentPlayer === 'W'
    ? rootInfo.currentPlayer
    : context.toPlay;
  const rawWin = Number(rootInfo.winrate);
  const blackWin = Number.isFinite(rawWin) ? Math.min(1, Math.max(0, rawWin)) : 0.5;
  const whiteWin = 1 - blackWin;
  els.winrateBlack.style.width = `${(blackWin * 100).toFixed(2)}%`;
  els.winrateBlackLabel.textContent = `黑 ${formatWinrate(blackWin)}`;
  els.winrateWhiteLabel.textContent = `白 ${formatWinrate(whiteWin)}`;
  els.winrateBar.setAttribute(
    'aria-label',
    `黑方胜率 ${formatWinrate(blackWin)}，白方胜率 ${formatWinrate(whiteWin)}`,
  );

  const lead = Number(rootInfo.scoreLead);
  let leadText = '目差 —';
  if (Number.isFinite(lead)) {
    leadText = Math.abs(lead) < 0.05
      ? '盘面相当'
      : `${lead > 0 ? '黑' : '白'}领先 ${Math.abs(lead).toFixed(1)} 目`;
  }
  const rawVisits = Number(rootInfo.visits);
  const visitsText = Number.isFinite(rawVisits) ? ` · ${rawVisits} 次访问` : '';
  const playerLabel = currentPlayer === 'B' ? '黑方' : '白方';
  els.analysisSummary.textContent = `第 ${context.moveNumber} 手 · 轮到${playerLabel} · ${leadText}${visitsText}`;

  els.analysisMoves.replaceChildren();
  const moveInfos = (turn.moveInfos || [])
    .filter((info) => info && typeof info.move === 'string')
    .slice(0, 8);
  if (moveInfos.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'analysis-missing';
    empty.textContent = 'KataGo 未返回候选着法';
    els.analysisMoves.append(empty);
  } else {
    moveInfos.forEach((info, index) => {
      const playerEval = evaluateForColor(info, currentPlayer);
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'analysis-move-btn';
      btn.dataset.move = info.move;

      const head = document.createElement('span');
      head.className = 'analysis-move-head';
      const left = document.createElement('span');
      left.className = 'analysis-move-coord';
      const rank = document.createElement('span');
      rank.className = 'analysis-move-rank';
      rank.textContent = `${Number.isFinite(Number(info.order)) ? info.order : index + 1}.`;
      const coord = document.createElement('span');
      coord.textContent = isPassMove(info.move) ? '停一手' : info.move;
      left.append(rank, coord);
      const stats = document.createElement('span');
      stats.className = 'analysis-move-stats';
      const visits = Number.isFinite(Number(info.visits)) ? ` · ${Number(info.visits)} 次` : '';
      stats.textContent = `胜率 ${formatWinrate(playerEval.winrate)} · ${formatLeadForPlayer(playerEval.scoreLead)}${visits}`;
      head.append(left, stats);

      const pvEl = document.createElement('span');
      pvEl.className = 'analysis-move-pv';
      const rawPv = Array.isArray(info.pv) ? info.pv : [];
      const pvText = rawPv.slice(0, 10).map((move) => (isPassMove(move) ? 'pass' : move)).join(' ');
      pvEl.textContent = pvText ? `参考顺序：${pvText}${rawPv.length > 10 ? ' …' : ''}` : '';

      btn.append(head, pvEl);
      btn.title = `点击落子：${isPassMove(info.move) ? '停一手' : info.move}`;
      btn.addEventListener('click', () => playAnalysisMove(info.move));
      li.append(btn);
      els.analysisMoves.append(li);
    });
  }
  els.analysisCurrent.hidden = false;
  refreshBoardCandidates();
}

function renderGameAnalysis(summary) {
  els.analysisGameBody.replaceChildren();
  const maxText = summary.maxLoss > 0
    ? `最大损失 ${formatLoss(summary.maxLoss)}（第 ${summary.maxLossTurn} 手）`
    : '没有明显胜率损失';
  els.analysisGameSummary.textContent = `主变化 ${summary.totalMoves} 手 · 推荐命中 ${summary.bestCount}/${summary.analyzedMoves} 手 · ${maxText}（点击行定位）`;

  for (const row of summary.rows) {
    const tr = document.createElement('tr');
    tr.className = 'analysis-game-row';
    tr.dataset.turn = String(row.turn);
    tr.tabIndex = 0;
    tr.setAttribute('aria-label', `定位到第 ${row.turn} 手 ${formatMoveLabel(row.color, row.coord)}`);

    const tdTurn = document.createElement('td');
    tdTurn.textContent = String(row.turn);
    const tdMove = document.createElement('td');
    tdMove.textContent = formatMoveLabel(row.color, row.coord);
    const tdWin = document.createElement('td');
    tdWin.textContent = row.missing ? '—' : formatWinrate(row.winrate);
    const tdLoss = document.createElement('td');
    if (row.missing) {
      tdLoss.textContent = '—';
      tdLoss.className = 'analysis-loss analysis-missing';
    } else {
      tdLoss.textContent = formatLoss(row.loss);
      tdLoss.className = 'analysis-loss';
      if (row.isBest || row.loss <= 0.01) tdLoss.classList.add('is-good');
      else if (row.loss >= 0.10) tdLoss.classList.add('is-big');
      else if (row.loss >= 0.04) tdLoss.classList.add('is-mid');
    }
    const tdBest = document.createElement('td');
    if (row.missing) {
      tdBest.textContent = '—';
      tdBest.className = 'analysis-missing';
    } else if (row.isBest) {
      tdBest.textContent = '最佳';
      tdBest.className = 'analysis-best';
    } else if (row.bestMove) {
      tdBest.textContent = isPassMove(row.bestMove) ? '停一手' : row.bestMove;
    } else {
      tdBest.textContent = '—';
      tdBest.className = 'analysis-missing';
    }
    tr.append(tdTurn, tdMove, tdWin, tdLoss, tdBest);

    const jump = () => {
      if (gameAnalysisModel !== model) return;
      const node = gameAnalysisNodes[row.turn];
      if (!node) return;
      if (setupMode) exitSetupMode();
      model.goTo(node);
      renderAll();
      setMessage(`已定位到第 ${row.turn} 手：${formatMoveLabel(row.color, row.coord)}`);
      if (window.matchMedia('(max-width: 860px)').matches) {
        els.board.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
    tr.addEventListener('click', jump);
    tr.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        jump();
      }
    });
    els.analysisGameBody.append(tr);
  }
  els.analysisGame.hidden = false;
  updateGameActiveRow();
}

function playAnalysisMove(move) {
  if (analysisBusy) return;
  if (setupMode) {
    setMessage('请先退出摆子编辑模式，再点击推荐着法', true);
    return;
  }
  if (currentAnalysisModel !== model || currentAnalysisNode !== model.current) {
    setMessage('当前盘面已变化，请重新分析后再点击推荐着法', true);
    return;
  }
  const color = model.colorToPlay();
  const gtpColor = color === WHITE ? 'W' : 'B';
  let res;
  if (isPassMove(move)) {
    res = model.pass(color);
  } else {
    const { width, height } = model.boardSize();
    const pt = gtpToPoint(move, width, height);
    if (!pt) {
      setMessage(`推荐坐标无效：${move}`, true);
      return;
    }
    res = model.play(pt.x, pt.y, color);
  }
  if (!res.ok) {
    setMessage(ERROR_TEXT[res.reason] ?? '无法落子', true);
    return;
  }
  const label = formatMoveLabel(gtpColor, move);
  noteBoardChanged();
  renderAll();
  if (res.existing) setMessage(`已跳转到已有变化：${label}`);
  else if (res.branch) setMessage(`已落子：${label}（新建变化）`);
  else setMessage(`已落子：${label}`);
}

async function handleAnalyzeCurrent() {
  if (analysisBusy) return;
  if (!katagoAvailable) {
    setAnalysisStatus('本地 KataGo 桥接不可用：请先运行 python server.py 启动本软件', true);
    return;
  }
  const options = readAnalysisOptions();
  if (!options) return;
  const capturedModel = model;
  const capturedNode = model.current;
  const capturedGeneration = mutationGeneration;
  const pos = model.positionAt();
  const toPlayColor = model.colorToPlay();
  const toPlay = toPlayColor === WHITE ? 'W' : 'B';
  const moveNumber = pos.moveNumber;
  const query = buildPositionQuery({
    width: pos.width,
    height: pos.height,
    board: pos.board,
    toPlay,
    ...options,
  });
  const token = ++analysisRequestToken;
  setAnalysisBusy(true);
  setAnalysisStatus('正在分析当前局面…');
  try {
    const data = await analyzeWithKatago(query);
    if (token !== analysisRequestToken) return;
    if (
      capturedModel !== model
      || capturedNode !== model.current
      || capturedGeneration !== mutationGeneration
    ) {
      setAnalysisStatus('盘面已变化，已忽略过期的分析结果');
      return;
    }
    const turn = data.turns.find((item) => item.turnNumber === 0) ?? data.turns[0];
    if (!turn) throw new Error('分析结果为空');
    currentAnalysisModel = model;
    currentAnalysisNode = model.current;
    renderCurrentAnalysis(turn, { toPlay, moveNumber });
    const seconds = Number.isFinite(data.elapsedMs) ? `（${(data.elapsedMs / 1000).toFixed(1)} 秒）` : '';
    setAnalysisStatus(`当前局面分析完成${seconds}`);
  } catch (err) {
    if (token === analysisRequestToken) setAnalysisStatus(`分析失败：${err.message}`, true);
  } finally {
    if (token === analysisRequestToken) setAnalysisBusy(false);
  }
}

async function handleAnalyzeGame() {
  if (analysisBusy) return;
  if (!katagoAvailable) {
    setAnalysisStatus('本地 KataGo 桥接不可用：请先运行 python server.py 启动本软件', true);
    return;
  }
  const options = readAnalysisOptions();
  if (!options) return;
  const built = buildMainLineQuery(model, options);
  if (!built.ok) {
    setAnalysisStatus(built.error, true);
    return;
  }
  if (built.moves.length === 0) {
    setAnalysisStatus('当前棋谱还没有落子，无法进行整谱分析', true);
    return;
  }
  const capturedModel = model;
  const capturedGeneration = mutationGeneration;
  const token = ++analysisRequestToken;
  setAnalysisBusy(true);
  setAnalysisStatus(`正在分析整谱（主变化 ${built.moves.length} 手，每手 ${options.maxVisits} 次）…`);
  try {
    const data = await analyzeWithKatago(built.query);
    if (token !== analysisRequestToken) return;
    if (capturedModel !== model || capturedGeneration !== mutationGeneration) {
      setAnalysisStatus('棋谱已变化，已忽略过期的整谱分析结果');
      return;
    }
    const summary = summarizeGameAnalysis({ turns: data.turns, moves: built.moves });
    if (summary.rows.length === 0) throw new Error('没有可用的整谱分析结果');
    gameAnalysisModel = model;
    gameAnalysisNodes = built.nodes;
    gameAnalysisCandidates = new Map();
    for (const turn of data.turns) {
      if (!turn || !Number.isInteger(turn.turnNumber)) continue;
      gameAnalysisCandidates.set(
        turn.turnNumber,
        extractCandidatePoints(turn, built.query.boardXSize, built.query.boardYSize, 8),
      );
    }
    renderGameAnalysis(summary);
    refreshBoardCandidates();
    const seconds = Number.isFinite(data.elapsedMs) ? `，耗时 ${(data.elapsedMs / 1000).toFixed(1)} 秒` : '';
    const missing = summary.missingCount > 0 ? `，${summary.missingCount} 手缺少结果` : '';
    setAnalysisStatus(`整谱分析完成（${summary.analyzedMoves}/${summary.totalMoves} 手${seconds}${missing}）`);
  } catch (err) {
    if (token === analysisRequestToken) setAnalysisStatus(`分析失败：${err.message}`, true);
  } finally {
    if (token === analysisRequestToken) setAnalysisBusy(false);
  }
}

async function checkKatagoStatus({ initial = false } = {}) {
  if (initial) setAnalysisStatus('正在检查本地桥接服务…');
  else if (!analysisBusy) setAnalysisStatus('正在检测 KataGo 连接…');
  try {
    const data = await fetchKatagoStatus();
    katagoAvailable = Boolean(data.available);
    const modelName = data.config?.modelName || '';
    els.analysisEngine.title = modelName ? `模型：${modelName}` : '';
    if (katagoAvailable) {
      const engine = data.engine || {};
      if (engine.running && engine.ready) setAnalysisStatus('已连接 KataGo（引擎运行中）');
      else if (engine.running) setAnalysisStatus('已连接 KataGo（引擎启动中）');
      else setAnalysisStatus('已连接 KataGo（首次分析会自动启动引擎）');
    } else {
      const reason = data.error
        || (Array.isArray(data.problems) ? data.problems[0] : '')
        || '请检查 katago_config.json';
      setAnalysisStatus(`KataGo 当前不可用：${reason}`, true);
    }
  } catch (err) {
    katagoAvailable = false;
    els.analysisEngine.title = '';
    setAnalysisStatus(err.message, true);
  } finally {
    syncAnalysisButtons();
  }
}

// ---------- 盘面搜索 ----------

function setSearchStatus(text, isError = false) {
  els.searchStatus.textContent = text;
  els.searchStatus.classList.toggle('error', isError);
}

function syncSearchSizeSelect() {
  if (searchWidth !== searchHeight) return;
  const value = String(searchWidth);
  if ([...els.searchSize.options].some((o) => o.value === value)) els.searchSize.value = value;
}

function invalidateSearchResults() {
  els.searchResults.replaceChildren();
  setSearchStatus('');
}

function renderSearchBoard() {
  const cells = new Int8Array(searchWidth * searchHeight);
  const emptyMarks = new Set();
  for (const [idx, color] of searchMarks) {
    if (color === EMPTY) emptyMarks.add(idx);
    else cells[idx] = color;
  }
  const preview = searchTool === BLACK || searchTool === WHITE ? searchTool : null;
  searchView.setPosition({
    width: searchWidth,
    height: searchHeight,
    board: { cells },
    moveNums: null,
    showMoveNumbers: false,
    lastMove: null,
    nextColor: preview ?? BLACK,
    previewColor: preview,
    marks: emptyMarks,
  });
  els.searchClearBtn.disabled = searchMarks.size === 0;
}

function applySearchSize(width, height, { clear = true } = {}) {
  searchWidth = width;
  searchHeight = height;
  if (clear) searchMarks = new Map();
  syncSearchSizeSelect();
  renderSearchBoard();
}

function handleSearchPoint(x, y) {
  const idx = y * searchWidth + x;
  if (searchTool === null) {
    if (!searchMarks.has(idx)) return;
    searchMarks.delete(idx);
  } else if (searchMarks.get(idx) === searchTool) {
    searchMarks.delete(idx);
  } else {
    searchMarks.set(idx, searchTool);
  }
  invalidateSearchResults();
  renderSearchBoard();
}

function handleSearchUseCurrent() {
  const pos = model.positionAt();
  searchWidth = pos.width;
  searchHeight = pos.height;
  searchMarks = new Map();
  for (let idx = 0; idx < pos.board.cells.length; idx++) {
    const value = pos.board.cells[idx];
    if (value !== EMPTY) searchMarks.set(idx, value);
  }
  syncSearchSizeSelect();
  invalidateSearchResults();
  renderSearchBoard();
  setSearchStatus(searchMarks.size > 0
    ? `已取当前盘面：${searchMarks.size} 颗棋子（${searchWidth} 路），可继续编辑标记后搜索`
    : `当前为空白盘面（${searchWidth} 路），请先标记棋子`);
}

function handleSearchClear() {
  searchMarks = new Map();
  invalidateSearchResults();
  renderSearchBoard();
  setSearchStatus('');
}

function renderSearchResults(results, totalGames) {
  els.searchResults.replaceChildren();
  if (totalGames === 0) {
    setSearchStatus('棋谱库为空：请先保存当前棋谱或导入 SGF');
    return;
  }
  if (results.length === 0) {
    setSearchStatus('没有找到匹配的棋谱');
    return;
  }
  const capped = results.length >= SEARCH_LIMIT;
  setSearchStatus(`找到 ${results.length} 处匹配${capped ? `（最多显示 ${SEARCH_LIMIT} 处）` : ''}`);
  for (const { game, match } of results) {
    const row = document.createElement('li');
    row.className = 'search-result-row';

    const main = document.createElement('div');
    main.className = 'search-result-main';
    const name = document.createElement('div');
    name.className = 'search-result-name';
    name.textContent = game.name;
    name.title = game.name;
    const meta = document.createElement('div');
    meta.className = 'search-result-meta';
    const sizeText = game.width === game.height ? `${game.width} 路` : `${game.width}×${game.height}`;
    const where = match.moveNumber === 0
      ? '起点盘面'
      : `第 ${match.moveNumber} 手${match.move ? ` · ${describeMove(match.move, game.height)}` : ''}`;
    meta.textContent = `${sizeText} · ${where}`;
    main.append(name, meta);

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'btn btn-small search-result-open';
    openBtn.textContent = '定位';
    openBtn.addEventListener('click', () => openSearchResult(game, match));

    row.append(main, openBtn);
    els.searchResults.append(row);
  }
}

function openSearchResult(game, match) {
  try {
    loadModelFromSgf(game.sgf, game.name, game.id);
  } catch (err) {
    setSearchStatus(`打开失败：${err.message}`, true);
    return;
  }
  const node = model.goPath(match.path);
  renderAll();
  if (node) {
    setMessage(match.moveNumber === 0 ? '已定位到起点盘面' : `已定位到第 ${match.moveNumber} 手`);
    setSearchStatus(`已打开：${game.name}（第 ${match.moveNumber} 手）`);
    window.scrollTo(0, 0);
  }
}

async function handleSearchRun() {
  if (searchBusy) return;
  if (searchMarks.size === 0) {
    setSearchStatus('请先在条件棋盘上标记棋子或空点（或点“取当前盘面”）', true);
    return;
  }
  const mode = els.searchMode.value;
  const pattern = { width: searchWidth, height: searchHeight, marks: new Map(searchMarks) };
  searchBusy = true;
  els.searchRunBtn.disabled = true;
  els.searchResults.replaceChildren();
  setSearchStatus('搜索中…');
  try {
    const games = await listGames();
    const results = [];
    for (const game of games) {
      let gameModel;
      try {
        gameModel = GameModel.fromSgf(game.sgf);
      } catch {
        continue;
      }
      const { width, height } = gameModel.boardSize();
      if (mode === MODE_FULL && (width !== pattern.width || height !== pattern.height)) continue;
      const matches = searchTree(gameModel.root, width, height, pattern, mode, {
        limit: SEARCH_LIMIT - results.length,
      });
      for (const match of matches) results.push({ game, match });
      if (results.length >= SEARCH_LIMIT) break;
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    renderSearchResults(results, games.length);
  } catch (err) {
    setSearchStatus(`搜索失败：${err.message}`, true);
  } finally {
    searchBusy = false;
    els.searchRunBtn.disabled = false;
  }
}

els.exportBtn.addEventListener('click', handleExport);
els.newBtn.addEventListener('click', handleNew);
els.passBtn.addEventListener('click', handlePass);
els.deleteBtn.addEventListener('click', handleDelete);
els.showNumbers.addEventListener('change', () => {
  showMoveNumbers = els.showNumbers.checked;
  renderAll();
});
els.showCandidates.addEventListener('change', () => {
  showCandidates = els.showCandidates.checked;
  refreshBoardCandidates();
});
els.showCoordinates.addEventListener('change', () => {
  showCoordinates = els.showCoordinates.checked;
  renderAll();
});
els.setupBtn.addEventListener('click', () => setSetupMode(!setupMode));
for (const btn of els.setupTools) {
  btn.addEventListener('click', () => {
    setupColor = Number(btn.dataset.color);
    for (const other of els.setupTools) {
      other.setAttribute('aria-pressed', String(other === btn));
    }
    renderAll();
  });
}
els.setupTurn.addEventListener('change', () => {
  const color = Number(els.setupTurn.value);
  model.setRootTurn(color);
  noteBoardChanged();
  renderAll();
  setMessage(`先手设为${colorLabel(color)}`);
});
els.setupClear.addEventListener('click', () => {
  if (model.getSetup().size === 0) return;
  if (!window.confirm('确定清空起点的所有摆子吗？')) return;
  model.clearSetup();
  noteBoardChanged();
  renderAll();
  setMessage('已清空摆子');
});

els.librarySaveBtn.addEventListener('click', handleLibrarySave);
els.libraryFileInput.addEventListener('change', handleLibraryFiles);
els.libraryNewPackBtn.addEventListener('click', () => openPackDialog({ mode: 'create' }));
els.libraryPackInput.addEventListener('change', handleLibraryPackFile);
els.libraryDefaultPack.addEventListener('change', handleDefaultPackChange);
els.libraryFilter.addEventListener('change', () => {
  libraryFilterPackId = els.libraryFilter.value;
  applyLibraryViewStatus(renderLibrary());
});
els.librarySearch.addEventListener('input', () => {
  librarySearchQuery = els.librarySearch.value;
  applyLibraryViewStatus(renderLibrary());
});
els.librarySearchClear.addEventListener('click', () => {
  els.librarySearch.value = '';
  librarySearchQuery = '';
  applyLibraryViewStatus(renderLibrary());
  els.librarySearch.focus();
});
els.saveForm.addEventListener('submit', handleSaveSubmit);
els.saveCancelBtn.addEventListener('click', closeSaveDialog);
els.saveDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeSaveDialog();
});
els.savePackSelect.addEventListener('change', syncSaveNewPackField);
els.packForm.addEventListener('submit', handlePackSubmit);
els.packCancelBtn.addEventListener('click', () => closePackDialog(true));
els.packDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closePackDialog(true);
});
els.packImportForm.addEventListener('submit', handlePackImportSubmit);
els.packImportCancel.addEventListener('click', closePackImportDialog);
els.packImportDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closePackImportDialog();
});
els.jumpBackBtn.addEventListener('click', handleJumpBack);
els.linkAddToggle.addEventListener('click', () => {
  if (els.linkEditor.hidden) openLinkEditor();
  else closeLinkEditor();
});
els.linkCancelBtn.addEventListener('click', closeLinkEditor);
els.linkInsertBtn.addEventListener('click', handleLinkInsert);
els.linkTarget.addEventListener('change', () => {
  els.linkLanding.max = String(currentLinkTargetGame()?.moves ?? 0);
});
for (const input of [els.linkLanding, els.linkLabel]) {
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleLinkInsert();
    }
  });
}
els.searchUseCurrent.addEventListener('click', handleSearchUseCurrent);
els.searchClearBtn.addEventListener('click', handleSearchClear);
els.searchRunBtn.addEventListener('click', handleSearchRun);
els.searchSize.addEventListener('change', () => {
  const size = Number.parseInt(els.searchSize.value, 10) || 19;
  applySearchSize(size, size);
  invalidateSearchResults();
});
els.searchMode.addEventListener('change', () => invalidateSearchResults());
for (const btn of els.searchTools) {
  btn.addEventListener('click', () => {
    searchTool = btn.dataset.action === 'erase' ? null : Number(btn.dataset.color);
    for (const other of els.searchTools) {
      other.setAttribute('aria-pressed', String(other === btn));
    }
    renderSearchBoard();
  });
}

els.analysisCurrentBtn.addEventListener('click', handleAnalyzeCurrent);
els.analysisGameBtn.addEventListener('click', handleAnalyzeGame);
els.analysisRefreshBtn.addEventListener('click', () => checkKatagoStatus());
for (const input of [els.analysisVisits, els.analysisRules, els.analysisKomi]) {
  input.addEventListener('change', () => {
    if (analysisBusy) return;
    invalidateCurrentAnalysis();
    invalidateGameAnalysis();
  });
}

els.navFirst.addEventListener('click', () => navigate(() => {
  model.first();
  return true;
}));
els.navPrev10.addEventListener('click', () => navigate(() => stepBy(-1, 10)));
els.navPrev.addEventListener('click', () => navigate(() => model.back()));
els.navNext.addEventListener('click', () => navigate(() => model.forward()));
els.navNext10.addEventListener('click', () => navigate(() => stepBy(1, 10)));
els.navLast.addEventListener('click', () => navigate(() => {
  if (model.current.children.length === 0) return null;
  return model.last();
}));

els.comment.addEventListener('input', () => {
  model.setComment(els.comment.value);
});

window.addEventListener('keydown', (event) => {
  const target = event.target;
  const tag = target && target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (target && target.isContentEditable)) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (setupMode) return;
  if (event.key === 'ArrowLeft') {
    event.preventDefault();
    navigate(() => (event.shiftKey ? stepBy(-1, 10) : model.back()));
  } else if (event.key === 'ArrowRight') {
    event.preventDefault();
    navigate(() => (event.shiftKey ? stepBy(1, 10) : model.forward()));
  } else if (event.key === 'Home') {
    event.preventDefault();
    navigate(() => {
      model.first();
      return true;
    });
  } else if (event.key === 'End') {
    event.preventDefault();
    navigate(() => {
      if (model.current.children.length === 0) return null;
      return model.last();
    });
  }
});

showCandidates = els.showCandidates.checked;
showCoordinates = els.showCoordinates.checked;
renderInfo();
renderAll();
applySearchSize(Number.parseInt(els.searchSize.value, 10) || 19, Number.parseInt(els.searchSize.value, 10) || 19);
syncAnalysisButtons();
refreshLibrary();
checkKatagoStatus({ initial: true });
setStatus('新棋谱（19 路）· 点击棋盘交叉点落子，右侧可编辑节点备注');

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service Worker 注册失败：', err);
    });
  });
}
