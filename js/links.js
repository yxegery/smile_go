// 节点备注关联跳转：存于 SGF 自定义属性 XL，可重复，值为 "显示文字|目标|落点手数"。
export const LIBRARY_TARGET_PREFIX = 'lib:';

export function normalizeLinkLabel(text) {
  return String(text ?? '').replace(/\|/g, '｜').replace(/[\r\n]+/g, ' ').trim();
}

export function formatXlValue({ label = '', target = '', landing = 0 } = {}) {
  const cleanTarget = String(target ?? '').trim();
  if (!cleanTarget) return '';
  const cleanLabel = normalizeLinkLabel(label);
  const cleanLanding = Number.isInteger(landing) && landing > 0 ? landing : 0;
  return `${cleanLabel}|${cleanTarget}|${cleanLanding}`;
}

export function parseXlValue(raw) {
  if (typeof raw !== 'string') return null;
  const parts = raw.split('|');
  if (parts.length < 2) return null;
  const target = parts[1].trim();
  if (!target) return null;
  const parsedLanding = Number.parseInt(parts[2] ?? '', 10);
  const landing = Number.isInteger(parsedLanding) && parsedLanding > 0 ? parsedLanding : 0;
  return { label: parts[0].trim(), target, landing };
}

export function parseXlValues(values) {
  const links = [];
  for (const raw of values ?? []) {
    const parsed = parseXlValue(raw);
    if (parsed) links.push(parsed);
  }
  return links;
}

export function libraryTarget(id) {
  return id ? `${LIBRARY_TARGET_PREFIX}${id}` : '';
}

export function libraryTargetId(target) {
  if (typeof target !== 'string' || !target.startsWith(LIBRARY_TARGET_PREFIX)) return null;
  const id = target.slice(LIBRARY_TARGET_PREFIX.length).trim();
  return id || null;
}
