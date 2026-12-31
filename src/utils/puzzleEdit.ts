/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// 编辑器纯函数：对称映射、网格缩放裁剪、符号工厂、导入校验、题名校验

import {
  PuzzleDefinition,
  PuzzleSeed,
  Point,
  ExitDirection,
  SymmetryType,
  ColorType,
  CellSymbol,
  OutsideSymbol,
  edgeKey,
  normalizePuzzle,
} from '../types/puzzle';
import { getSymmetricPoint } from '../engine/validator';
import { PRESET_PUZZLES } from '../presets';

export const GRID_MIN = 1;
export const GRID_MAX = 8;

export const PRESET_TITLES = new Set(PRESET_PUZZLES.map((p) => p.title));

// ---------- 题名校验 ----------

type TitleError = 'empty' | 'whitespace' | 'preset';

/** 校验自制关卡题名：非空、不含空白字符（存档日志以空格分列）、不得与预设题同名 */
export function validateCustomTitle(name: string): TitleError | null {
  const trimmed = name.trim();
  if (!trimmed) return 'empty';
  if (/\s/.test(trimmed)) return 'whitespace';
  if (PRESET_TITLES.has(trimmed)) return 'preset';
  return null;
}

// ---------- 对称 ----------

/** 顶点 (r,c) 在对称模式下的镜像位置（none 时返回自身） */
export function mirrorVertex(p: Point, sym: SymmetryType, w: number, h: number): Point {
  return getSymmetricPoint(p, sym, w, h);
}

/** 格子 (r,c) 在对称模式下的镜像格（none 时返回自身） */
export function mirrorCell(
  r: number,
  c: number,
  sym: SymmetryType,
  w: number,
  h: number
): { r: number; c: number } {
  switch (sym) {
    case 'horizontal':
      return { r: h - 1 - r, c };
    case 'vertical':
      return { r, c: w - 1 - c };
    case 'rotational':
      return { r: h - 1 - r, c: w - 1 - c };
    default:
      return { r, c };
  }
}

/** 出口方向的镜像翻转：水平镜像上下翻，垂直镜像左右翻，中心旋转两者都翻 */
export function mirrorExitDir(dir: ExitDirection, sym: SymmetryType): ExitDirection {
  const flipV = (d: ExitDirection): ExitDirection =>
    d === 'up' ? 'down' : d === 'down' ? 'up' : d;
  const flipH = (d: ExitDirection): ExitDirection =>
    d === 'left' ? 'right' : d === 'right' ? 'left' : d;
  if (sym === 'horizontal') return flipV(dir);
  if (sym === 'vertical') return flipH(dir);
  if (sym === 'rotational') return flipH(flipV(dir));
  return dir;
}

// ---------- 出口方向 ----------

/** 顶点上合法的出口方向：出口必须朝题板外（上边缘↑ / 下边缘↓ / 左边缘← / 右边缘→）；
 *  角点有 2 个合法方向，非角边缘点 1 个，网格内部点没有合法的正交出口（返回空数组） */
export function allowedExitDirs(r: number, c: number, w: number, h: number): ExitDirection[] {
  const dirs: ExitDirection[] = [];
  if (r === 0) dirs.push('up');
  if (r === h) dirs.push('down');
  if (c === 0) dirs.push('left');
  if (c === w) dirs.push('right');
  return dirs;
}

/** 默认出口方向（按边缘位置猜：上边缘朝上、下边缘朝下、左边缘朝左、右边缘朝右，内部朝上） */
export function defaultExitDir(r: number, c: number, w: number, h: number): ExitDirection {
  if (r === 0) return 'up';
  if (r === h) return 'down';
  if (c === 0) return 'left';
  if (c === w) return 'right';
  return 'up';
}

// ---------- 网格缩放 ----------

function parseEdgeEndpoints(key: string): [Point, Point] | null {
  const parts = key.split('-');
  if (parts.length !== 2) return null;
  const a = parts[0].split(',').map(Number);
  const b = parts[1].split(',').map(Number);
  if (a.length !== 2 || b.length !== 2 || ![a[0], a[1], b[0], b[1]].every(Number.isFinite)) {
    return null;
  }
  return [
    { r: a[0], c: a[1] },
    { r: b[0], c: b[1] },
  ];
}

/** 调整网格尺寸：裁剪所有越界数据（起点/出口/格子符号/顶点/边/阻断），不凭空补起点出口 */
function resizePuzzle(p: PuzzleDefinition, w: number, h: number): PuzzleDefinition {
  const newW = Math.max(GRID_MIN, Math.min(GRID_MAX, Math.floor(w)));
  const newH = Math.max(GRID_MIN, Math.min(GRID_MAX, Math.floor(h)));
  if (newW === p.width && newH === p.height) return p;

  const inVertex = (pt: Point) => pt.r >= 0 && pt.r <= newH && pt.c >= 0 && pt.c <= newW;
  const inCell = (r: number, c: number) => r >= 0 && r < newH && c >= 0 && c < newW;

  const cellSymbols: Record<string, CellSymbol> = {};
  for (const [k, v] of Object.entries(p.cellSymbols)) {
    const [r, c] = k.split(',').map(Number);
    if (inCell(r, c)) cellSymbols[k] = v;
  }
  const vertexDots: Record<string, ColorType> = {};
  for (const [k, v] of Object.entries(p.vertexDots)) {
    const [r, c] = k.split(',').map(Number);
    if (Number.isFinite(r) && Number.isFinite(c) && inVertex({ r, c })) vertexDots[k] = v;
  }
  const edgeDots: Record<string, ColorType> = {};
  for (const [k, v] of Object.entries(p.edgeDots)) {
    const ends = parseEdgeEndpoints(k);
    if (ends && inVertex(ends[0]) && inVertex(ends[1])) edgeDots[k] = v;
  }
  const brokenEdges = p.brokenEdges.filter((k) => {
    const ends = parseEdgeEndpoints(k);
    return ends != null && inVertex(ends[0]) && inVertex(ends[1]);
  });

  return {
    ...p,
    width: newW,
    height: newH,
    starts: p.starts.filter(inVertex),
    ends: p.ends.filter(inVertex),
    cellSymbols,
    vertexDots,
    edgeDots,
    brokenEdges,
  };
}

// ---------- 方向性扩缩（题板四周的 ± 按钮） ----------

type ResizeSide = 'top' | 'bottom' | 'left' | 'right';

/** 整体平移所有坐标（不改变尺寸）：从上/左侧扩缩时把既有内容跟着挪 */
function shiftCoordinates(p: PuzzleDefinition, dr: number, dc: number): PuzzleDefinition {
  if (dr === 0 && dc === 0) return p;
  const shiftPt = (pt: Point): Point => ({ r: pt.r + dr, c: pt.c + dc });
  const shiftPk = (k: string): string => {
    const [r, c] = k.split(',').map(Number);
    return `${r + dr},${c + dc}`;
  };
  const shiftEk = (k: string): string => {
    const ends = parseEdgeEndpoints(k);
    if (!ends) return k;
    return edgeKey(shiftPt(ends[0]), shiftPt(ends[1]));
  };
  const cellSymbols: Record<string, CellSymbol> = {};
  for (const [k, v] of Object.entries(p.cellSymbols)) cellSymbols[shiftPk(k)] = v;
  const vertexDots: Record<string, ColorType> = {};
  for (const [k, v] of Object.entries(p.vertexDots)) vertexDots[shiftPk(k)] = v;
  const edgeDots: Record<string, ColorType> = {};
  for (const [k, v] of Object.entries(p.edgeDots)) edgeDots[shiftEk(k)] = v;
  return {
    ...p,
    starts: p.starts.map(shiftPt),
    ends: p.ends.map((e) => ({ ...e, ...shiftPt(e) })),
    cellSymbols,
    vertexDots,
    edgeDots,
    brokenEdges: p.brokenEdges.map(shiftEk),
  };
}

/** 在指定方向扩大题板：左/上会在对应侧插入一行/列（既有内容坐标随之平移） */
export function expandPuzzle(p: PuzzleDefinition, side: ResizeSide): PuzzleDefinition {
  const horiz = side === 'left' || side === 'right';
  if (horiz ? p.width >= GRID_MAX : p.height >= GRID_MAX) return p;
  let q = p;
  if (side === 'left') q = shiftCoordinates(q, 0, 1);
  if (side === 'top') q = shiftCoordinates(q, 1, 0);
  return resizePuzzle(q, q.width + (horiz ? 1 : 0), q.height + (horiz ? 0 : 1));
}

/** 从指定方向缩小题板：左/上会从对应侧移除最外侧一行/列（既有内容坐标随之平移） */
export function shrinkPuzzle(p: PuzzleDefinition, side: ResizeSide): PuzzleDefinition {
  const horiz = side === 'left' || side === 'right';
  if (horiz ? p.width <= GRID_MIN : p.height <= GRID_MIN) return p;
  let q = p;
  if (side === 'left') q = shiftCoordinates(q, 0, -1);
  if (side === 'top') q = shiftCoordinates(q, -1, 0);
  return resizePuzzle(q, q.width - (horiz ? 1 : 0), q.height - (horiz ? 0 : 1));
}

// ---------- 符号工厂 ----------

export interface ToolConfig {
  tool: string;
  color: ColorType;
  triangleCount: number;
  polyominoShape: boolean[][];
  rotatablePoly: boolean;
  negativePoly: boolean;
  blockRatio?: number;
}

/** 符号类工具（可放到格子 / 题板外符号组） */
const SYMBOL_TOOLS = ['square', 'star', 'triangle', 'polyomino', 'cancellation'];

export function isSymbolTool(tool: string): boolean {
  return SYMBOL_TOOLS.includes(tool);
}

/** 按当前工具配置生成格子符号；非符号工具返回 null */
export function cellSymbolFromTool(cfg: ToolConfig): CellSymbol | null {
  switch (cfg.tool) {
    case 'square':
      return { type: 'square', color: cfg.color };
    case 'star':
      return { type: 'star', color: cfg.color };
    case 'triangle':
      return { type: 'triangle', count: cfg.triangleCount, color: cfg.color };
    case 'polyomino': {
      const sym: CellSymbol = {
        type: 'polyomino',
        color: cfg.color,
        shape: cfg.polyominoShape,
        rotatable: cfg.rotatablePoly,
        negative: cfg.negativePoly,
      };
      if (cfg.blockRatio != null) sym.blockRatio = cfg.blockRatio;
      return sym;
    }
    case 'cancellation':
      return { type: 'eraser', color: cfg.color };
    default:
      return null;
  }
}

/** 按当前工具配置生成题板外符号；非符号工具返回 null */
export function outsideSymbolFromTool(cfg: ToolConfig, groupId: string): OutsideSymbol | null {
  const base = cellSymbolFromTool(cfg);
  if (!base) return null;
  return {
    ...base,
    id: `out-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    groupId,
  };
}

// ---------- 导入校验 ----------

type SeedError = 'json' | 'title' | 'size' | 'starts' | 'ends' | 'symbols' | 'symmetry';

type SeedResult =
  | { ok: true; puzzle: PuzzleDefinition }
  | { ok: false; errors: SeedError[] };

// ---------- 编辑器操作结果类型（App 与编辑器组件共用） ----------

export type SaveCustomResult =
  | { ok: true }
  | { ok: false; code: 'empty' | 'whitespace' | 'preset' | 'cancelled' };

export type RenameResult =
  | { ok: true }
  | { ok: false; code: 'empty' | 'whitespace' | 'preset' | 'taken' };

export type ImportItemError =
  | { code: 'invalid'; errors: SeedError[] }
  | { code: 'preset'; title: string }
  | { code: 'empty' }
  | { code: 'whitespace' };

export type ImportSingleResult = { ok: true } | ({ ok: false } & ImportItemError);

export interface ImportManyResult {
  imported: number;
  errors: Array<{ index: number; error: ImportItemError }>;
}

const COLOR_SET = new Set<string>(['black', 'white', 'orange', 'magenta', 'cyan', 'green', 'yellow', 'blue']);
const SYMBOL_TYPE_SET = new Set<string>(['square', 'dot', 'star', 'polyomino', 'triangle', 'eraser']);
const SYM_SET = new Set<string>(['none', 'horizontal', 'vertical', 'rotational']);
const DIR_SET = new Set<string>(['up', 'down', 'left', 'right']);

function isPlainObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isVertex(v: unknown, w: number, h: number): v is Point {
  if (!isPlainObj(v)) return false;
  const { r, c } = v as Record<string, unknown>;
  return (
    typeof r === 'number' &&
    typeof c === 'number' &&
    Number.isInteger(r) &&
    Number.isInteger(c) &&
    r >= 0 &&
    r <= h &&
    c >= 0 &&
    c <= w
  );
}

function isValidEdgeKey(k: string, w: number, h: number): boolean {
  const ends = parseEdgeEndpoints(k);
  return ends != null && isVertex(ends[0], w, h) && isVertex(ends[1], w, h);
}

function isValidCellSymbol(v: unknown): boolean {
  if (!isPlainObj(v)) return false;
  if (!SYMBOL_TYPE_SET.has(v.type as string)) return false;
  if (v.color !== undefined && !COLOR_SET.has(v.color as string)) return false;
  if (v.count !== undefined && ![1, 2, 3].includes(v.count as number)) return false;
  if (v.shape !== undefined) {
    if (
      !Array.isArray(v.shape) ||
      !v.shape.every((row) => Array.isArray(row) && row.every((x) => typeof x === 'boolean'))
    ) {
      return false;
    }
  }
  return true;
}

/** 校验任意导入数据是否为合法谜题（返回补齐默认值后的 PuzzleDefinition） */
export function validatePuzzleSeed(raw: unknown): SeedResult {
  if (!isPlainObj(raw)) return { ok: false, errors: ['json'] };
  const obj = raw as Record<string, unknown>;
  const errors: SeedError[] = [];

  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  if (!title) errors.push('title');

  const width = obj.width;
  const height = obj.height;
  const sizeOk =
    typeof width === 'number' &&
    typeof height === 'number' &&
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width >= GRID_MIN &&
    width <= GRID_MAX &&
    height >= GRID_MIN &&
    height <= GRID_MAX;
  if (!sizeOk) errors.push('size');

  if (sizeOk) {
    const w = width as number;
    const h = height as number;
    if (!Array.isArray(obj.starts) || !obj.starts.every((s) => isVertex(s, w, h))) {
      errors.push('starts');
    }
    if (
      !Array.isArray(obj.ends) ||
      !obj.ends.every((e) => {
        if (!isVertex(e, w, h)) return false;
        const dir = (e as Point & { dir?: unknown }).dir;
        return typeof dir === 'string' && DIR_SET.has(dir);
      })
    ) {
      errors.push('ends');
    }

    let symbolsOk = true;
    if (obj.cellSymbols !== undefined) {
      if (!isPlainObj(obj.cellSymbols)) {
        symbolsOk = false;
      } else {
        for (const [k, v] of Object.entries(obj.cellSymbols)) {
          const [r, c] = k.split(',').map(Number);
          if (
            !Number.isInteger(r) ||
            !Number.isInteger(c) ||
            r < 0 ||
            r >= h ||
            c < 0 ||
            c >= w ||
            !isValidCellSymbol(v)
          ) {
            symbolsOk = false;
            break;
          }
        }
      }
    }
    if (obj.outsideSymbols !== undefined) {
      if (
        !Array.isArray(obj.outsideSymbols) ||
        !obj.outsideSymbols.every(
          (s) => isValidCellSymbol(s) && typeof (s as Record<string, unknown>).id === 'string'
        )
      ) {
        symbolsOk = false;
      }
    }
    if (obj.vertexDots !== undefined) {
      if (!isPlainObj(obj.vertexDots)) {
        symbolsOk = false;
      } else {
        for (const [k, v] of Object.entries(obj.vertexDots)) {
          const [r, c] = k.split(',').map(Number);
          if (!Number.isInteger(r) || !Number.isInteger(c) || !isVertex({ r, c }, w, h) || !COLOR_SET.has(v as string)) {
            symbolsOk = false;
            break;
          }
        }
      }
    }
    if (obj.edgeDots !== undefined) {
      if (!isPlainObj(obj.edgeDots)) {
        symbolsOk = false;
      } else {
        for (const [k, v] of Object.entries(obj.edgeDots)) {
          if (!isValidEdgeKey(k, w, h) || !COLOR_SET.has(v as string)) {
            symbolsOk = false;
            break;
          }
        }
      }
    }
    if (obj.brokenEdges !== undefined) {
      if (!Array.isArray(obj.brokenEdges) || !obj.brokenEdges.every((k) => typeof k === 'string' && isValidEdgeKey(k, w, h))) {
        symbolsOk = false;
      }
    }
    if (!symbolsOk) errors.push('symbols');
  }

  if (obj.symmetry !== undefined && !SYM_SET.has(obj.symmetry as string)) {
    errors.push('symmetry');
  }

  if (errors.length > 0) return { ok: false, errors };
  const puzzle = normalizePuzzle({ ...(raw as PuzzleSeed), title });
  return { ok: true, puzzle };
}
