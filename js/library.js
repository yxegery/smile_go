import { parseSgf, stringifyTree, getGameInfo, getMainLine, getPropValues } from './sgf.js';

const DB_NAME = 'smile-go-library';
const DB_VERSION = 2;
const STORE = 'games';
const PACK_STORE = 'packs';
const META_STORE = 'meta';
const DEFAULT_PACK_ID_KEY = 'defaultPackId';
const DEFAULT_PACK_NAME = '我的棋谱';

export const PACK_FORMAT = 'smilego-pack';
export const PACK_VERSION = 1;

let dbPromise = null;
let lastIssuedAt = 0;

function nextTimestamp() {
  const now = Math.max(Date.now(), lastIssuedAt + 1);
  lastIssuedAt = now;
  return now;
}

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持 IndexedDB'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const tx = req.transaction;
      let gamesStore;
      if (!db.objectStoreNames.contains(STORE)) {
        gamesStore = db.createObjectStore(STORE, { keyPath: 'id' });
        gamesStore.createIndex('createdAt', 'createdAt');
      } else {
        gamesStore = tx.objectStore(STORE);
      }
      if (!db.objectStoreNames.contains(PACK_STORE)) {
        db.createObjectStore(PACK_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }

      const packsStore = tx.objectStore(PACK_STORE);
      const metaStore = tx.objectStore(META_STORE);
      const packId = newId();
      const now = Date.now();
      let hasLegacy = false;
      const cursorReq = gamesStore.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          const rec = cursor.value;
          if (rec && !rec.packId) {
            hasLegacy = true;
            cursor.update({ ...rec, packId });
          }
          cursor.continue();
        } else if (hasLegacy) {
          packsStore.put({
            id: packId,
            name: DEFAULT_PACK_NAME,
            description: '',
            createdAt: now,
            updatedAt: now,
          });
          metaStore.put({ key: DEFAULT_PACK_ID_KEY, value: packId });
        }
      };
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('无法打开棋谱库'));
    };
  });
  return dbPromise;
}

function requestToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('棋谱库操作失败'));
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('棋谱库事务失败'));
    tx.onabort = () => reject(tx.error || new Error('棋谱库事务中止'));
  });
}

function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function describeTree(tree, fallbackName = '') {
  const info = getGameInfo(tree);
  const mainLine = getMainLine(tree);
  let moves = 0;
  for (const node of mainLine) {
    if (node.props.has('B') || node.props.has('W')) moves++;
  }
  const players = [info.blackName, info.whiteName].filter(Boolean).join(' vs ');
  return {
    name: info.gameName || players || fallbackName || '未命名棋谱',
    width: info.size.width,
    height: info.size.height,
    blackName: info.blackName || '',
    whiteName: info.whiteName || '',
    event: info.event || '',
    date: info.date || '',
    result: info.result || '',
    moves,
  };
}

export function describeGame(text, fallbackName = '') {
  const trees = parseSgf(text);
  if (trees.length === 0) throw new Error('文件中没有棋谱');
  return describeTree(trees[0], fallbackName);
}

// 按棋谱树顺序提取所有节点的备注，path 与 GameModel.goPath 的子节点下标一致。
export function extractSgfNotes(sgf) {
  if (typeof sgf !== 'string' || sgf.trim() === '') return [];
  const trees = parseSgf(sgf);
  if (trees.length === 0) return [];
  const notes = [];
  const walk = (tree, prefixPath, movesBefore) => {
    let path = prefixPath;
    let moves = movesBefore;
    for (let i = 0; i < tree.nodes.length; i++) {
      if (i > 0) path = [...path, 0];
      const node = tree.nodes[i];
      const hasMove = node.props.has('B') || node.props.has('W');
      if (hasMove) moves++;
      const comment = getPropValues(node, 'C').join('\n').trim();
      if (comment) notes.push({ path: [...path], moveNumber: moves, hasMove, comment });
    }
    tree.branches.forEach((branch, index) => {
      walk(branch, [...path, index], moves);
    });
  };
  walk(trees[0], [], 0);
  return notes;
}

// ---------- 棋谱包与默认地址 ----------

export async function getDefaultPackId() {
  const db = await openDb();
  const tx = db.transaction(META_STORE, 'readonly');
  const row = await requestToPromise(tx.objectStore(META_STORE).get(DEFAULT_PACK_ID_KEY));
  return row?.value || null;
}

export async function setDefaultPackId(id) {
  const db = await openDb();
  const tx = db.transaction(META_STORE, 'readwrite');
  if (id) {
    tx.objectStore(META_STORE).put({ key: DEFAULT_PACK_ID_KEY, value: id });
  } else {
    tx.objectStore(META_STORE).delete(DEFAULT_PACK_ID_KEY);
  }
  await txDone(tx);
}

export async function listPacks() {
  const db = await openDb();
  const tx = db.transaction(PACK_STORE, 'readonly');
  const items = await requestToPromise(tx.objectStore(PACK_STORE).getAll());
  return items.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

export async function getPack(id) {
  const db = await openDb();
  const tx = db.transaction(PACK_STORE, 'readonly');
  return requestToPromise(tx.objectStore(PACK_STORE).get(id));
}

export async function createPack(name, description = '') {
  const cleanName = String(name ?? '').trim();
  if (!cleanName) throw new Error('棋谱包名称不能为空');
  const packs = await listPacks();
  if (packs.some((p) => p.name === cleanName)) {
    throw new Error(`已存在同名棋谱包「${cleanName}」`);
  }
  const now = nextTimestamp();
  const pack = {
    id: newId(),
    name: cleanName,
    description: String(description ?? '').trim(),
    createdAt: now,
    updatedAt: now,
  };
  const db = await openDb();
  const tx = db.transaction(PACK_STORE, 'readwrite');
  tx.objectStore(PACK_STORE).put(pack);
  await txDone(tx);
  return pack;
}

export async function renamePack(id, name, description = undefined) {
  const cleanName = String(name ?? '').trim();
  if (!cleanName) throw new Error('棋谱包名称不能为空');
  const packs = await listPacks();
  const existing = packs.find((p) => p.id === id);
  if (!existing) throw new Error('未找到该棋谱包');
  if (packs.some((p) => p.id !== id && p.name === cleanName)) {
    throw new Error(`已存在同名棋谱包「${cleanName}」`);
  }
  const updated = {
    ...existing,
    name: cleanName,
    description: description === undefined ? (existing.description || '') : String(description ?? '').trim(),
    updatedAt: nextTimestamp(),
  };
  const db = await openDb();
  const tx = db.transaction(PACK_STORE, 'readwrite');
  tx.objectStore(PACK_STORE).put(updated);
  await txDone(tx);
  return updated;
}

export async function deletePack(id) {
  const packs = await listPacks();
  const remaining = packs.filter((p) => p.id !== id);
  const games = await listGames();
  const gameIds = games.filter((g) => g.packId === id).map((g) => g.id);
  const defaultPackId = await getDefaultPackId();
  const nextDefault = defaultPackId === id ? (remaining[0]?.id ?? null) : defaultPackId;
  const db = await openDb();
  const tx = db.transaction([STORE, PACK_STORE, META_STORE], 'readwrite');
  for (const gameId of gameIds) tx.objectStore(STORE).delete(gameId);
  tx.objectStore(PACK_STORE).delete(id);
  if (defaultPackId === id) {
    if (nextDefault) {
      tx.objectStore(META_STORE).put({ key: DEFAULT_PACK_ID_KEY, value: nextDefault });
    } else {
      tx.objectStore(META_STORE).delete(DEFAULT_PACK_ID_KEY);
    }
  }
  await txDone(tx);
  return { deletedGames: gameIds.length, defaultPackId: nextDefault };
}

export function uniquePackName(baseName, existingNames = []) {
  const clean = String(baseName ?? '').trim() || '未命名棋谱包';
  const taken = new Set(existingNames.map((n) => String(n ?? '').trim()));
  if (!taken.has(clean)) return clean;
  for (let i = 2; i < 10000; i++) {
    const candidate = `${clean} (${i})`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${clean} (${Date.now()})`;
}

// ---------- 棋谱记录 ----------

export async function saveGame({ id = null, sgf, name = '', displayName = '', packId = undefined }) {
  if (typeof sgf !== 'string' || sgf.trim() === '') throw new Error('棋谱内容为空');
  const meta = describeGame(sgf, name);
  const db = await openDb();
  let existing = null;
  if (id) {
    const readTx = db.transaction(STORE, 'readonly');
    existing = await requestToPromise(readTx.objectStore(STORE).get(id));
  }
  let resolvedPackId;
  if (packId !== undefined) {
    resolvedPackId = packId || null;
  } else if (existing) {
    resolvedPackId = existing.packId ?? null;
  } else {
    resolvedPackId = await getDefaultPackId();
  }
  const now = nextTimestamp();
  const customName = String(displayName ?? '').trim();
  const record = {
    ...meta,
    name: customName || (existing ? existing.name : meta.name),
    id: id || newId(),
    packId: resolvedPackId,
    sgf,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).put(record);
  await txDone(tx);
  return record;
}

export async function getGame(id) {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readonly');
  return requestToPromise(tx.objectStore(STORE).get(id));
}

export async function listGames() {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readonly');
  const items = await requestToPromise(tx.objectStore(STORE).getAll());
  return items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function deleteGame(id) {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).delete(id);
  await txDone(tx);
}

export async function clearLibrary() {
  const db = await openDb();
  const tx = db.transaction([STORE, PACK_STORE, META_STORE], 'readwrite');
  tx.objectStore(STORE).clear();
  tx.objectStore(PACK_STORE).clear();
  tx.objectStore(META_STORE).clear();
  await txDone(tx);
}

// files: [{ name, text }]；一个文件内含多局时拆成多条记录。
export async function importSgfTexts(files, { packId = undefined } = {}) {
  const resolvedPackId = packId === undefined ? await getDefaultPackId() : (packId || null);
  const added = [];
  const failed = [];
  for (const { name = '', text = '' } of files) {
    try {
      if (typeof text !== 'string' || text.trim() === '') throw new Error('无法读取文件内容');
      const trees = parseSgf(text);
      if (trees.length === 0) throw new Error('文件中没有棋谱');
      const base = String(name).replace(/\.[^.\\/]+$/, '').trim() || '未命名棋谱';
      for (let i = 0; i < trees.length; i++) {
        const sgf = stringifyTree(trees[i]);
        const fallback = trees.length > 1 ? `${base} #${i + 1}` : base;
        added.push(await saveGame({ sgf, name: fallback, packId: resolvedPackId }));
      }
    } catch (err) {
      failed.push({ name: name || '未命名文件', error: err.message || String(err) });
    }
  }
  return { added, failed };
}

// ---------- 棋谱包导出 / 打开 ----------

export async function buildPackExport(packId) {
  const pack = await getPack(packId);
  if (!pack) throw new Error('未找到该棋谱包');
  const games = (await listGames())
    .filter((g) => g.packId === packId)
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  if (games.length === 0) throw new Error('棋谱包为空，无法导出');
  return {
    format: PACK_FORMAT,
    version: PACK_VERSION,
    name: pack.name,
    description: pack.description || '',
    exportedAt: new Date().toISOString(),
    games: games.map((g) => ({ name: g.name, sgf: g.sgf })),
  };
}

export function serializePack(pack) {
  return JSON.stringify(pack, null, 2);
}

export function parsePack(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('棋谱包文件不是有效的 JSON');
  }
  return parsePackData(raw);
}

export function parsePackData(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('棋谱包内容格式不正确');
  }
  if (raw.format !== PACK_FORMAT) {
    throw new Error('不是 Smile Go 棋谱包文件');
  }
  const version = Number(raw.version) || 1;
  if (version > PACK_VERSION) {
    throw new Error('棋谱包版本较新，请升级软件后再打开');
  }
  if (!Array.isArray(raw.games)) {
    throw new Error('棋谱包缺少棋谱列表');
  }
  const name = String(raw.name ?? '').trim() || '未命名棋谱包';
  const description = String(raw.description ?? '').trim();
  const games = [];
  const skipped = [];
  raw.games.forEach((entry, index) => {
    const sgf = typeof entry === 'string'
      ? entry
      : (entry && typeof entry.sgf === 'string' ? entry.sgf : '');
    const fallbackName = entry && typeof entry === 'object' && typeof entry.name === 'string'
      ? entry.name.trim()
      : '';
    try {
      if (!sgf.trim()) throw new Error('棋谱内容为空');
      const meta = describeGame(sgf, fallbackName);
      games.push({
        name: fallbackName || meta.name,
        sgf,
        width: meta.width,
        height: meta.height,
        moves: meta.moves,
      });
    } catch (err) {
      skipped.push({
        index: index + 1,
        name: fallbackName || `第 ${index + 1} 份`,
        error: err.message || String(err),
      });
    }
  });
  if (games.length === 0) {
    const reason = skipped.length ? `（${skipped[0].error}）` : '';
    throw new Error(`棋谱包中没有可用的棋谱${reason}`);
  }
  return {
    format: PACK_FORMAT,
    version: PACK_VERSION,
    name,
    description,
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '',
    games,
    skipped,
  };
}

export async function importPack(packData, { name = '' } = {}) {
  const games = Array.isArray(packData?.games) ? packData.games : [];
  if (games.length === 0) throw new Error('棋谱包中没有可用的棋谱');
  const cleanName = String(name || packData?.name || '').trim();
  if (!cleanName) throw new Error('棋谱包名称不能为空');
  const existingPacks = await listPacks();
  if (existingPacks.some((p) => p.name === cleanName)) {
    throw new Error(`已存在同名棋谱包「${cleanName}」`);
  }
  const pack = await createPack(cleanName, packData.description || '');
  const added = [];
  for (const game of games) {
    added.push(await saveGame({
      sgf: game.sgf,
      name: game.name || '',
      displayName: game.name || '',
      packId: pack.id,
    }));
  }
  const currentDefault = await getDefaultPackId();
  if (!currentDefault || !existingPacks.some((p) => p.id === currentDefault)) {
    await setDefaultPackId(pack.id);
  }
  return { pack, added };
}
