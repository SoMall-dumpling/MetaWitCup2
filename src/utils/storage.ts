/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { PuzzleDefinition, Point, normalizePuzzle } from '../types/puzzle';

// ============================================================
// 存档槽
// 进度数据按存档槽隔离（witness_slot{n}_xxx），共 SLOT_COUNT 个本地槽。
// 自制关卡库、语言、主题、计时器显隐等设置是全局的，不分槽。
// ============================================================

const SLOT_COUNT = 4;

const ACTIVE_SLOT_KEY = 'witness_active_slot';
const SLOTS_INIT_KEY = 'witness_slots_initialized';
const TIMER_HIDDEN_KEY = 'witness_timer_hidden';

// 槽作用域的逻辑键（实际 localStorage 键为 witness_slot{n}_{suffix}）
const SLOT_SCOPED_KEYS = [
  'puzzle_scores',
  'solved',
  'revealed_max',
  'puzzle_answers',
  'timer_start',
  'timer_stop',
  'save_log',
] as const;
type SlotScopedKey = (typeof SLOT_SCOPED_KEYS)[number];

function slotKey(suffix: SlotScopedKey, slot: number): string {
  return `witness_slot${slot}_${suffix}`;
}

export function getActiveSlot(): number {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = Number(localStorage.getItem(ACTIVE_SLOT_KEY));
    return Number.isInteger(raw) && raw >= 1 && raw <= SLOT_COUNT ? raw : 1;
  } catch {
    return 1;
  }
}

export function setActiveSlot(slot: number): void {
  try {
    const s = Math.max(1, Math.min(SLOT_COUNT, Math.floor(slot)));
    localStorage.setItem(ACTIVE_SLOT_KEY, String(s));
  } catch (err) {
    console.error('Failed to set active slot', err);
  }
}

// 首次启用存档槽：把旧的无前缀键复制为槽 1（不覆盖已有槽 1 键），默认激活槽 1。
// 旧键保留不删（旧版本单文件仍可读取，也不影响新逻辑）。
function ensureSlotsInitialized(): void {
  if (typeof window === 'undefined') return;
  try {
    if (localStorage.getItem(SLOTS_INIT_KEY)) return;
    for (const suffix of SLOT_SCOPED_KEYS) {
      const legacy = localStorage.getItem(`witness_${suffix}`);
      const s1 = slotKey(suffix, 1);
      if (legacy != null && localStorage.getItem(s1) == null) {
        localStorage.setItem(s1, legacy);
      }
    }
    if (localStorage.getItem(ACTIVE_SLOT_KEY) == null) {
      localStorage.setItem(ACTIVE_SLOT_KEY, '1');
    }
    localStorage.setItem(SLOTS_INIT_KEY, '1');
  } catch (err) {
    console.error('Failed to initialize save slots', err);
  }
}
ensureSlotsInitialized();

function readSlotJSON<T>(suffix: SlotScopedKey, slot: number, fallback: T): T {
  try {
    const raw = localStorage.getItem(slotKey(suffix, slot));
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch (err) {
    console.error('Failed to load slot data', suffix, err);
    return fallback;
  }
}

function writeSlotJSON(suffix: SlotScopedKey, slot: number, value: unknown): void {
  localStorage.setItem(slotKey(suffix, slot), JSON.stringify(value));
}

function readSlotNumber(suffix: SlotScopedKey, slot: number): number | null {
  try {
    const raw = localStorage.getItem(slotKey(suffix, slot));
    const v = raw ? Number(raw) : NaN;
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch (err) {
    console.error('Failed to load slot number', suffix, err);
    return null;
  }
}

// 删除某个槽的全部进度数据
export function deleteSlot(slot: number): void {
  try {
    for (const suffix of SLOT_SCOPED_KEYS) {
      localStorage.removeItem(slotKey(suffix, slot));
    }
  } catch (err) {
    console.error('Failed to delete slot', err);
  }
}

// 清空当前槽的计时器（设置里的「重置计时器」）
export function clearSlotTimer(): void {
  try {
    const slot = getActiveSlot();
    localStorage.removeItem(slotKey('timer_start', slot));
    localStorage.removeItem(slotKey('timer_stop', slot));
  } catch (err) {
    console.error('Failed to clear timer', err);
  }
}

export interface SlotSummary {
  slot: number;
  active: boolean;
  totalScore: number;
  solvedCount: number;
  timerElapsedSec: number | null; // 无计时起点（尚未开始计时）时为 null
}

function getSlotSummary(slot: number): SlotSummary {
  const scores = readSlotJSON<Record<string, number>>('puzzle_scores', slot, {});
  const solved = readSlotJSON<string[]>('solved', slot, []);
  const start = readSlotNumber('timer_start', slot);
  const stop = readSlotNumber('timer_stop', slot);
  let elapsed: number | null = null;
  if (start != null) {
    elapsed = Math.max(0, Math.floor(((stop ?? Date.now()) - start) / 1000));
  }
  return {
    slot,
    active: slot === getActiveSlot(),
    totalScore: Object.values(scores).reduce((sum, v) => sum + v, 0),
    solvedCount: Array.isArray(solved) ? solved.length : 0,
    timerElapsedSec: elapsed,
  };
}

export function getAllSlotSummaries(): SlotSummary[] {
  const list: SlotSummary[] = [];
  for (let s = 1; s <= SLOT_COUNT; s++) list.push(getSlotSummary(s));
  return list;
}

// 计时器显隐（全局设置）
export function isTimerHidden(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(TIMER_HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function setTimerHidden(hidden: boolean): void {
  try {
    if (hidden) localStorage.setItem(TIMER_HIDDEN_KEY, '1');
    else localStorage.removeItem(TIMER_HIDDEN_KEY);
  } catch (err) {
    console.error('Failed to save timer hidden flag', err);
  }
}

// ============================================================
// 自制关卡库（全局，不分槽）
// ============================================================

const STORAGE_KEY = 'witness_custom_puzzles';

export function getCustomPuzzles(): PuzzleDefinition[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const list: PuzzleDefinition[] = raw ? JSON.parse(raw) : [];
    return list.map(normalizePuzzle);
  } catch (err) {
    console.error('Failed to load custom puzzles', err);
    return [];
  }
}

export function saveCustomPuzzle(puzzle: PuzzleDefinition): PuzzleDefinition[] {
  try {
    const list = getCustomPuzzles();
    const normalized = normalizePuzzle(puzzle);
    const existingIdx = list.findIndex((p) => p.title === puzzle.title);
    let updated: PuzzleDefinition[];

    if (existingIdx >= 0) {
      updated = [...list];
      updated[existingIdx] = normalized;
    } else {
      updated = [normalized, ...list];
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch (err) {
    console.error('Failed to save puzzle', err);
    return getCustomPuzzles();
  }
}

export function deleteCustomPuzzle(title: string): PuzzleDefinition[] {
  try {
    const list = getCustomPuzzles();
    const updated = list.filter((p) => p.title !== title);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch (err) {
    console.error('Failed to delete puzzle', err);
    return getCustomPuzzles();
  }
}

/** 重命名自制关卡（只改关卡库里的 title；以题名为键的进度记录用 renameTitleRecords 迁移） */
export function renameCustomPuzzle(oldTitle: string, newTitle: string): PuzzleDefinition[] {
  try {
    const list = getCustomPuzzles();
    const updated = list.map((p) => (p.title === oldTitle ? { ...p, title: newTitle } : p));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch (err) {
    console.error('Failed to rename puzzle', err);
    return getCustomPuzzles();
  }
}

// ============================================================
// 各槽进度数据
// ============================================================

// 每题最高分（键为谜题 title，与 custom puzzles 的题号/标题唯一标识一致）
export function getBestScores(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  return readSlotJSON<Record<string, number>>('puzzle_scores', getActiveSlot(), {});
}

/**
 * 若得分刷新了该题的最高分则写入 localStorage，返回更新后的全量记录；
 * 未刷新（得分不高于已有纪录）返回 null，不写盘。
 */
export function saveBestScore(title: string, score: number): Record<string, number> | null {
  if (score < 0) return null;
  try {
    const slot = getActiveSlot();
    const scores = readSlotJSON<Record<string, number>>('puzzle_scores', slot, {});
    if (score <= (scores[title] ?? -1)) return null;
    scores[title] = score;
    writeSlotJSON('puzzle_scores', slot, scores);
    return scores;
  } catch (err) {
    console.error('Failed to save best score', err);
    return null;
  }
}

/**
 * 该题"拿到最高分"时对应的最终得分：完成计分上限（目标分）或达到最大分时的
 * 原始分 − 基准线 + 满分奖励加分。优先级与计分规则一致：计分上限优先于最大分。
 * 无 maxScore/targetScore 的题返回 null（永不金色）。
 */
export function getPuzzleMaxFinalScore(puzzle: PuzzleDefinition): number | null {
  const base = puzzle.baselineScore ?? 0;
  const extra = puzzle.extraBonus ?? 0;
  if (puzzle.targetScore != null) return puzzle.targetScore - base + extra;
  if (puzzle.maxScore != null) return puzzle.maxScore - base + extra;
  return null;
}

// 已解出（路径合法、题板符号全对）的题目：解锁下一关的依据，无论得分多少
export function getSolvedTitles(): string[] {
  if (typeof window === 'undefined') return [];
  return readSlotJSON<string[]>('solved', getActiveSlot(), []);
}

export function markSolved(title: string): string[] {
  try {
    const slot = getActiveSlot();
    const list = readSlotJSON<string[]>('solved', slot, []);
    if (!list.includes(title)) {
      list.push(title);
      writeSlotJSON('solved', slot, list);
    }
    return list;
  } catch (err) {
    console.error('Failed to mark solved', err);
    return getSolvedTitles();
  }
}

// 已向玩家揭示"最高分"数值的题目（达到过一次即永久揭示）
export function getRevealedMaxTitles(): string[] {
  if (typeof window === 'undefined') return [];
  return readSlotJSON<string[]>('revealed_max', getActiveSlot(), []);
}

export function markMaxRevealed(title: string): string[] {
  try {
    const slot = getActiveSlot();
    const list = readSlotJSON<string[]>('revealed_max', slot, []);
    if (!list.includes(title)) {
      list.push(title);
      writeSlotJSON('revealed_max', slot, list);
    }
    return list;
  } catch (err) {
    console.error('Failed to mark max revealed', err);
    return getRevealedMaxTitles();
  }
}

// 每题保存的答案（从起点出发的四方向序列，如 "urdl"）
export function getSavedAnswers(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  return readSlotJSON<Record<string, string>>('puzzle_answers', getActiveSlot(), {});
}

export function saveAnswer(title: string, dirs: string): Record<string, string> {
  try {
    const slot = getActiveSlot();
    const answers = readSlotJSON<Record<string, string>>('puzzle_answers', slot, {});
    answers[title] = dirs;
    writeSlotJSON('puzzle_answers', slot, answers);
    return answers;
  } catch (err) {
    console.error('Failed to save answer', err);
    return getSavedAnswers();
  }
}

const DIR_DELTAS: Record<string, Point> = {
  u: { r: -1, c: 0 },
  d: { r: 1, c: 0 },
  l: { r: 0, c: -1 },
  r: { r: 0, c: 1 },
};

/** 路径 → 方向串（u/d/l/r 紧凑形式）；路径含非法步长时返回空串 */
export function pathToDirections(path: Point[]): string {
  const dirs: string[] = [];
  for (let i = 1; i < path.length; i++) {
    const dr = path[i].r - path[i - 1].r;
    const dc = path[i].c - path[i - 1].c;
    if (dr === -1 && dc === 0) dirs.push('u');
    else if (dr === 1 && dc === 0) dirs.push('d');
    else if (dr === 0 && dc === -1) dirs.push('l');
    else if (dr === 0 && dc === 1) dirs.push('r');
    else return '';
  }
  return dirs.join('');
}

/** 方向串（u/d/l/r）→ 路径（从 start 出发）；方向非法或越出题板时返回空数组 */
export function directionsToPath(
  dirs: string,
  start: Point,
  width: number,
  height: number
): Point[] {
  const path: Point[] = [{ ...start }];
  for (const d of dirs.split('')) {
    const delta = DIR_DELTAS[d];
    if (!delta) return [];
    const last = path[path.length - 1];
    const next = { r: last.r + delta.r, c: last.c + delta.c };
    if (next.r < 0 || next.r > height || next.c < 0 || next.c > width) return [];
    path.push(next);
  }
  return path.length > 1 ? path : [];
}

export function decodePuzzleFromHash(hash: string): PuzzleDefinition | null {
  try {
    const clean = hash.replace(/^#/, '');
    if (!clean) return null;
    const str = decodeURIComponent(escape(atob(decodeURIComponent(clean))));
    return normalizePuzzle(JSON.parse(str));
  } catch {
    return null;
  }
}

// ============================================================
// 比赛计时器
// ============================================================

// 总分达到该值后比赛计时器停止（显示冻结在停止时刻）
export const TIMER_STOP_SCORE = 675;

// 比赛计时起点：解出第 0 题的瞬间（毫秒时间戳），只记录首次
export function getTimerStartMs(): number | null {
  if (typeof window === 'undefined') return null;
  return readSlotNumber('timer_start', getActiveSlot());
}

export function markTimerStart(ms: number): void {
  try {
    if (getTimerStartMs() == null) {
      localStorage.setItem(slotKey('timer_start', getActiveSlot()), String(ms));
    }
  } catch (err) {
    console.error('Failed to save timer start', err);
  }
}

// 比赛计时终点：总分达到 675 的瞬间（毫秒时间戳），只记录首次
export function getTimerStopMs(): number | null {
  if (typeof window === 'undefined') return null;
  return readSlotNumber('timer_stop', getActiveSlot());
}

export function markTimerStop(ms: number): void {
  try {
    if (getTimerStopMs() == null) {
      localStorage.setItem(slotKey('timer_stop', getActiveSlot()), String(ms));
    }
  } catch (err) {
    console.error('Failed to save timer stop', err);
  }
}

// ============================================================
// 存档日志：纯文本，在玩家分数变化或解出未解出的题目时追加一条。
// 每条记录：[HH:MM:SS] 谜题 解法 当前累计分
// ============================================================

function getSaveLog(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(slotKey('save_log', getActiveSlot())) ?? '';
  } catch (err) {
    console.error('Failed to load save log', err);
    return '';
  }
}

export function appendSaveEntry(entry: string): void {
  try {
    const prev = getSaveLog();
    localStorage.setItem(slotKey('save_log', getActiveSlot()), prev ? `${prev}\n${entry}` : entry);
  } catch (err) {
    console.error('Failed to append save entry', err);
  }
}

/** 存档日志单行解析： [HH:MM:SS] 题名 路径 累计分。
 *  路径允许为空（旧版写入的两空格形式）。 */
const SAVE_LINE_RE = /^\[(\d{2}):(\d{2}):(\d{2})\]\s+(\S+)(?:\s+([uldr]+))?\s+(-?\d+)$/;

/**
 * 同分覆盖：把存档日志中该题最后一条记录的路径替换为新解法
 * （时间戳与累计分不变）。返回是否找到并替换了该题的记录。
 */
export function replaceLastSaveLogPath(title: string, newDirs: string): boolean {
  if (!title || !newDirs) return false;
  try {
    const slot = getActiveSlot();
    const log = getSaveLog();
    if (!log) return false;
    const lines = log.split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
      const m = SAVE_LINE_RE.exec(lines[i].trim());
      if (!m) continue;
      if (m[4] !== title) continue;
      lines[i] = `[${m[1]}:${m[2]}:${m[3]}] ${title} ${newDirs} ${m[6]}`;
      localStorage.setItem(slotKey('save_log', slot), lines.join('\n'));
      return true;
    }
    return false;
  } catch (err) {
    console.error('Failed to replace save log path', err);
    return false;
  }
}

// 存档校验位：对日志内容做 FNV-1a 32 位哈希（十六进制）。
// 导出时附加在存档末尾，校验时对「校验位」行之前的内容重算即可
function computeSaveChecksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** 导出指定存档槽（默认当前槽）的存档文本（日志 + 末尾校验位行） */
export function exportSaveText(slot: number = getActiveSlot()): string {
  let data = '';
  try {
    data = localStorage.getItem(slotKey('save_log', slot)) ?? '';
  } catch (err) {
    console.error('Failed to read save log', err);
  }
  return `${data}${data ? '\n' : ''}校验位: ${computeSaveChecksum(data)}`;
}

// ============================================================
// 存档导入：解析 .save 文本并从日志重建全部进度
// ============================================================

interface SaveEntry {
  tSec: number;
  title: string;
  dirs: string;
  total: number;
  raw: string;
}

interface ParsedSave {
  entries: SaveEntry[];
  badLines: string[]; // 无法解析的行（跳过，但原样保留在 logText 中）
  logText: string; // 去掉校验位行后的日志原文
  hasChecksum: boolean;
}

type SaveParseResult =
  | { ok: true; parsed: ParsedSave }
  | { ok: false; error: 'checksum' | 'empty' | 'format' };

export function parseSaveText(text: string): SaveParseResult {
  const normalized = text.replace(/\r\n?/g, '\n').trimEnd();
  if (!normalized.trim()) return { ok: false, error: 'empty' };
  const lines = normalized.split('\n');
  let logLines = lines;
  let hasChecksum = false;
  const last = lines[lines.length - 1];
  if (/^校验位: [0-9a-f]{8}$/.test(last)) {
    hasChecksum = true;
    const expected = last.slice(last.indexOf(': ') + 2);
    logLines = lines.slice(0, -1);
    if (computeSaveChecksum(logLines.join('\n')) !== expected) {
      return { ok: false, error: 'checksum' };
    }
  }
  const entries: SaveEntry[] = [];
  const badLines: string[] = [];
  for (const raw of logLines) {
    const line = raw.trim();
    if (!line) continue;
    const m = SAVE_LINE_RE.exec(line);
    if (!m) {
      badLines.push(line);
      continue;
    }
    entries.push({
      tSec: Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]),
      title: m[4],
      dirs: m[5] ?? '',
      total: Number(m[6]),
      raw: line,
    });
  }
  if (entries.length === 0) return { ok: false, error: 'format' };
  return { ok: true, parsed: { entries, badLines, logText: logLines.join('\n'), hasChecksum } };
}

interface ImportSummary {
  bestScores: Record<string, number>;
  solved: string[];
  answers: Record<string, string>;
  revealedMax: string[];
  timerStartMs: number | null;
  timerStopMs: number | null;
  badDeltaLines: string[]; // 累计分回退的行（不计分）
  totalScore: number;
}

/**
 * 从存档日志重建进度：累计分增量按行归属到该行题目
 * （本游戏日志语义下「某题增量之和 = 该题最终最佳分」）。
 */
export function computeImportSummary(parsed: ParsedSave, presets: PuzzleDefinition[]): ImportSummary {
  const bestScores: Record<string, number> = {};
  const solvedSet = new Set<string>();
  const answers: Record<string, string> = {};
  const badDeltaLines: string[] = [];
  let prevCum = 0;
  let stopBaseT: number | null = null; // 累计分首次达到 675 的时间
  let lastT = 0;
  for (const e of parsed.entries) {
    const delta = e.total - prevCum;
    prevCum = e.total;
    lastT = e.tSec;
    if (delta < 0) {
      badDeltaLines.push(e.raw);
    } else if (delta > 0) {
      bestScores[e.title] = (bestScores[e.title] ?? 0) + delta;
    }
    // 出现过即有一条记录（首个解法 0 分的题也记 0 分，与游戏内 saveBestScore 行为一致）
    if (!(e.title in bestScores)) bestScores[e.title] = 0;
    solvedSet.add(e.title);
    if (e.dirs) answers[e.title] = e.dirs;
    if (stopBaseT == null && prevCum >= TIMER_STOP_SCORE) stopBaseT = e.tSec;
  }

  const revealedMax = presets
    .filter((p) => {
      const maxFinal = getPuzzleMaxFinalScore(p);
      return maxFinal != null && (bestScores[p.title] ?? -Infinity) >= maxFinal;
    })
    .map((p) => p.title);

  // 计时器按导出时的显示值恢复：导入后计时器显示与导出时相同的用时，
  // 若已达成 675（计时停止）则冻结在同一时刻
  const baseT = stopBaseT ?? lastT;
  const now = Date.now();
  const timerStartMs = now - baseT * 1000;
  const timerStopMs = stopBaseT != null ? timerStartMs + stopBaseT * 1000 : null;

  return {
    bestScores,
    solved: [...solvedSet],
    answers,
    revealedMax,
    timerStartMs,
    timerStopMs,
    badDeltaLines,
    totalScore: Object.values(bestScores).reduce((sum, v) => sum + v, 0),
  };
}

/** 用重建结果覆盖指定存档槽的全部进度 */
export function writeImportToSlot(slot: number, summary: ImportSummary, logText: string): void {
  try {
    deleteSlot(slot);
    writeSlotJSON('puzzle_scores', slot, summary.bestScores);
    writeSlotJSON('solved', slot, summary.solved);
    writeSlotJSON('revealed_max', slot, summary.revealedMax);
    writeSlotJSON('puzzle_answers', slot, summary.answers);
    if (summary.timerStartMs != null) {
      localStorage.setItem(slotKey('timer_start', slot), String(summary.timerStartMs));
    }
    if (summary.timerStopMs != null) {
      localStorage.setItem(slotKey('timer_stop', slot), String(summary.timerStopMs));
    }
    if (logText) localStorage.setItem(slotKey('save_log', slot), logText);
  } catch (err) {
    console.error('Failed to write imported save', err);
  }
}

// ============================================================
// 重命名迁移：以题名为键的记录随自制关卡改名一起迁移
// ============================================================

export function renameTitleRecords(oldTitle: string, newTitle: string): void {
  if (!oldTitle || !newTitle || oldTitle === newTitle) return;
  try {
    const slot = getActiveSlot();

    const scores = readSlotJSON<Record<string, number>>('puzzle_scores', slot, {});
    if (oldTitle in scores) {
      scores[newTitle] = Math.max(scores[newTitle] ?? 0, scores[oldTitle]);
      delete scores[oldTitle];
      writeSlotJSON('puzzle_scores', slot, scores);
    }

    for (const suffix of ['solved', 'revealed_max'] as const) {
      const list = readSlotJSON<string[]>(suffix, slot, []);
      if (!list.includes(oldTitle)) continue;
      const next = Array.from(new Set(list.map((t) => (t === oldTitle ? newTitle : t))));
      writeSlotJSON(suffix, slot, next);
    }

    const answers = readSlotJSON<Record<string, string>>('puzzle_answers', slot, {});
    if (oldTitle in answers) {
      answers[newTitle] = answers[oldTitle];
      delete answers[oldTitle];
      writeSlotJSON('puzzle_answers', slot, answers);
    }

    const log = getSaveLog();
    if (log) {
      let changed = false;
      const lines = log.split('\n').map((line) => {
        const m = /^(\[[^\]]+\])\s+(\S+)(\s+.*)$/.exec(line);
        if (m && m[2] === oldTitle) {
          changed = true;
          return `${m[1]} ${newTitle}${m[3]}`;
        }
        return line;
      });
      if (changed) localStorage.setItem(slotKey('save_log', slot), lines.join('\n'));
    }
  } catch (err) {
    console.error('Failed to rename title records', err);
  }
}
