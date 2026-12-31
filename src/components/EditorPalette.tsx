/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { PuzzleDefinition, ColorType, CellSymbol } from '../types/puzzle';
import { t, useLang, StringKey } from '../utils/i18n';
import { PuzzleSymbol, HexagonDot, COLOR_MAP } from './PuzzleSymbol';
import { RatioField } from './EditorFields';
import { Trash2 } from 'lucide-react';

interface EditorPaletteProps {
  puzzle: PuzzleDefinition;
  selectedTool: string;
  setSelectedTool: (tool: string) => void;
  selectedColor: ColorType;
  setSelectedColor: (col: ColorType) => void;
  toolColors: Record<string, ColorType>;
  triangleCount: number;
  setTriangleCount: (n: number) => void;
  polyominoShape: boolean[][];
  setPolyominoShape: React.Dispatch<React.SetStateAction<boolean[][]>>;
  rotatablePoly: boolean;
  setRotatablePoly: (v: boolean) => void;
  negativePoly: boolean;
  setNegativePoly: (v: boolean) => void;
  blockRatio: number | undefined;
  setBlockRatio: (v: number | undefined) => void;
  onUpdatePuzzle: (updated: PuzzleDefinition) => void;
}

// 调色板工具顺序：符号类（方块/星/三角/骨牌/消除）｜ 板面工具（点/阻断/起点出口）
// （无橡皮擦：同符号再点即擦除，不同符号点按直接覆盖）
const PALETTE_TOOLS: Array<{ id: string; key: StringKey }> = [
  { id: 'square', key: 'edToolSquare' },
  { id: 'star', key: 'edToolStar' },
  { id: 'triangle', key: 'edToolTriangle' },
  { id: 'polyomino', key: 'edToolPolyomino' },
  { id: 'cancellation', key: 'edToolCancellation' },
  { id: 'dot', key: 'edToolDot' },
  { id: 'broken_edge', key: 'edToolBroken' },
  { id: 'start_end', key: 'edToolStartEnd' },
];

// 可调颜色的工具（所有符号 + 六边形点）
const COLORABLE_TOOLS = ['square', 'star', 'triangle', 'polyomino', 'cancellation', 'dot'];

const COLOR_DEFS: Array<{ c: ColorType; key: StringKey; hex: string }> = [
  { c: 'black', key: 'edColor_black', hex: '#0f172a' },
  { c: 'white', key: 'edColor_white', hex: '#f8fafc' },
  { c: 'orange', key: 'edColor_orange', hex: '#f97316' },
  { c: 'magenta', key: 'edColor_magenta', hex: '#d946ef' },
  { c: 'cyan', key: 'edColor_cyan', hex: '#06b6d4' },
  { c: 'green', key: 'edColor_green', hex: '#22c55e' },
  { c: 'yellow', key: 'edColor_yellow', hex: '#eab308' },
  { c: 'blue', key: 'edColor_blue', hex: '#1e40af' },
];

// 骨牌预设形状（4×4 坐标），点击即载入形状
const POLY_PRESETS: Array<{ key: string; cells: Array<[number, number]> }> = [
  { key: '1', cells: [[0, 0]] },
  { key: '2', cells: [[0, 0], [0, 1]] },
  { key: '3', cells: [[0, 0], [0, 1], [0, 2]] },
  { key: 'L3', cells: [[0, 0], [1, 0], [1, 1]] },
  { key: '2×2', cells: [[0, 0], [0, 1], [1, 0], [1, 1]] },
  { key: 'T', cells: [[0, 0], [0, 1], [0, 2], [1, 1]] },
  { key: 'S', cells: [[0, 1], [0, 2], [1, 0], [1, 1]] },
  { key: 'L', cells: [[0, 0], [1, 0], [2, 0], [2, 1]] },
  { key: 'I', cells: [[0, 0], [0, 1], [0, 2], [0, 3]] },
];

const shapeFromCells = (cells: Array<[number, number]>): boolean[][] => {
  const g = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => false));
  for (const [r, c] of cells) g[r][c] = true;
  return g;
};

const sameShape = (a: boolean[][], b: boolean[][]) => JSON.stringify(a) === JSON.stringify(b);

const S = 42; // 调色板图标尺寸

// 编辑器底部调色板：一排可放置的符号/工具（渲染真实符号外观，随当前配置实时变化）
// + 上方随所选工具出现的上下文选项条（颜色/三角形边数/骨牌形状/出口方向）
export const EditorPalette: React.FC<EditorPaletteProps> = ({
  puzzle,
  selectedTool,
  setSelectedTool,
  selectedColor,
  setSelectedColor,
  toolColors,
  triangleCount,
  setTriangleCount,
  polyominoShape,
  setPolyominoShape,
  rotatablePoly,
  setRotatablePoly,
  negativePoly,
  setNegativePoly,
  blockRatio,
  setBlockRatio,
  onUpdatePuzzle,
}) => {
  useLang();
  const [confirmClear, setConfirmClear] = useState(false);

  const togglePolyCell = (r: number, c: number) => {
    setPolyominoShape((prev) =>
      prev.map((row, ri) => row.map((val, ci) => (ri === r && ci === c ? !val : val)))
    );
  };

  const handleClearAll = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 4000);
      return;
    }
    onUpdatePuzzle({
      ...puzzle,
      cellSymbols: {},
      edgeDots: {},
      vertexDots: {},
      brokenEdges: [],
      outsideSymbols: [],
    });
    setConfirmClear(false);
  };

  const symbolSvg = (sym: CellSymbol, size: number = S) => (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <PuzzleSymbol symbol={sym} cx={size / 2} cy={size / 2} size={size} />
    </svg>
  );
  // 左侧 5 个符号图标比其它图标再大一号（按钮尺寸不变）
  const SYM = 52;

  // 各工具的预览图：形状/参数取当前配置，颜色取「该工具自己的颜色」
  // （改一个工具的颜色不会影响其他图标的显示）
  const colorOf = (toolId: string): ColorType => toolColors[toolId] ?? 'black';
  const previewFor = (toolId: string): React.ReactNode => {
    switch (toolId) {
      case 'square':
        return symbolSvg({ type: 'square', color: colorOf('square') }, SYM);
      case 'star':
        return symbolSvg({ type: 'star', color: colorOf('star') }, SYM);
      case 'triangle':
        return symbolSvg({ type: 'triangle', count: triangleCount, color: colorOf('triangle') }, SYM);
      case 'polyomino':
        return symbolSvg(
          {
            type: 'polyomino',
            color: colorOf('polyomino'),
            shape: polyominoShape,
            rotatable: rotatablePoly,
            negative: negativePoly,
            blockRatio,
          },
          SYM
        );
      case 'cancellation':
        return symbolSvg({ type: 'eraser', color: colorOf('cancellation') }, SYM);
      case 'dot':
        return (
          <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`}>
            <HexagonDot
              cx={S / 2}
              cy={S / 2}
              radius={8}
              color={COLOR_MAP[colorOf('dot')]?.fill ?? '#0f172a'}
            />
          </svg>
        );
      case 'broken_edge': {
        // 两个长方形中间断开（与题板上的断路画法一致），水平垂直居中
        const cy = S / 2;
        return (
          <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`}>
            <rect x={cy - 14} y={cy - 3.5} width={10} height={7} className="fill-slate-300" />
            <rect x={cy + 4} y={cy - 3.5} width={10} height={7} className="fill-slate-300" />
          </svg>
        );
      }
      case 'start_end': {
        // 起点圆 → 向右连线 → 终点：直径等于连线宽度（4px）的小圆，整体居中
        const cy = S / 2;
        const startCx = cy - 8;
        const endX = cy + 10;
        return (
          <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`}>
            <circle cx={startCx} cy={cy} r={5} className="fill-slate-300" />
            <line x1={startCx} y1={cy} x2={endX} y2={cy} strokeWidth={4} className="stroke-slate-300" />
            <circle cx={endX} cy={cy} r={2} className="fill-slate-300" />
          </svg>
        );
      }
      default:
        return null;
    }
  };

  const renderTile = (tool: { id: string; key: StringKey }) => {
    const selected = selectedTool === tool.id;
    return (
      <button
        key={tool.id}
        onClick={() => setSelectedTool(tool.id)}
        title={t(tool.key)}
        className={`flex h-16 w-16 items-center justify-center rounded-xl border transition-colors ${
          selected
            ? 'border-amber-400 bg-amber-400/20 ring-2 ring-amber-400/50'
            : 'border-slate-700 bg-slate-800/80 hover:border-slate-500 hover:bg-slate-700'
        }`}
      >
        <span className="flex items-center justify-center">{previewFor(tool.id)}</span>
      </button>
    );
  };

  const stripCls =
    'flex max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl border border-slate-800 bg-slate-900/95 px-4 py-2 shadow-lg backdrop-blur';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center">
      <div className="pointer-events-auto mb-3 flex max-w-[96vw] flex-col items-center gap-2">
        {/* —— 上下文选项条（随所选工具变化） —— */}
        {COLORABLE_TOOLS.includes(selectedTool) && (
          <div className={stripCls}>
            <span className="text-xs font-medium text-slate-400">{t('edColors')}</span>
            {COLOR_DEFS.map((col) => (
              <button
                key={col.c}
                title={t(col.key)}
                onClick={() => setSelectedColor(col.c)}
                className={`h-5 w-5 rounded-full border transition-all ${
                  selectedColor === col.c
                    ? 'scale-125 border-white ring-2 ring-amber-400'
                    : 'border-transparent opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: col.hex }}
              />
            ))}
          </div>
        )}

        {selectedTool === 'triangle' && (
          <div className={stripCls}>
            <span className="text-xs font-medium text-slate-400">{t('edTriangleCount')}</span>
            {[1, 2, 3].map((cnt) => (
              <button
                key={cnt}
                onClick={() => setTriangleCount(cnt)}
                title={String(cnt)}
                className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
                  triangleCount === cnt
                    ? 'border-amber-400 bg-amber-400/20 ring-1 ring-amber-400/50'
                    : 'border-slate-700 bg-slate-800/70 hover:border-slate-500'
                }`}
              >
                <svg width={24} height={24} viewBox="0 0 24 24">
                  <PuzzleSymbol
                    symbol={{ type: 'triangle', count: cnt, color: selectedColor }}
                    cx={12}
                    cy={12}
                    size={24}
                  />
                </svg>
              </button>
            ))}
          </div>
        )}

        {selectedTool === 'polyomino' && (
          <div className={stripCls}>
            {/* 预设形状（点击载入） */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-400">{t('edPolyPresets')}</span>
              {POLY_PRESETS.map((p) => {
                const presetShape = shapeFromCells(p.cells);
                const active = sameShape(polyominoShape, presetShape);
                return (
                  <button
                    key={p.key}
                    onClick={() => setPolyominoShape(presetShape)}
                    title={p.key}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-400/20 ring-1 ring-amber-400/50'
                        : 'border-slate-700 bg-slate-800/70 hover:border-slate-500'
                    }`}
                  >
                    <svg width={28} height={28} viewBox="0 0 28 28">
                      <PuzzleSymbol
                        symbol={{
                          type: 'polyomino',
                          color: selectedColor,
                          shape: presetShape,
                          negative: negativePoly,
                        }}
                        cx={14}
                        cy={14}
                        size={28}
                      />
                    </svg>
                  </button>
                );
              })}
            </div>
            {/* 自定义 4×4 网格 */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-400">{t('edPolyShape')}</span>
              <div className="grid grid-cols-4 gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
                {polyominoShape.map((row, ri) =>
                  row.map((val, ci) => (
                    <button
                      key={`${ri}-${ci}`}
                      onClick={() => togglePolyCell(ri, ci)}
                      className={`h-4 w-4 rounded-sm transition-colors ${
                        val ? (negativePoly ? 'bg-cyan-500' : 'bg-yellow-400') : 'bg-slate-800 hover:bg-slate-700'
                      }`}
                    />
                  ))
                )}
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={rotatablePoly}
                onChange={(e) => setRotatablePoly(e.target.checked)}
                className="accent-amber-400"
              />
              {t('edPolyRotatable')}
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={negativePoly}
                onChange={(e) => {
                  setNegativePoly(e.target.checked);
                  // 空心骨牌默认自动换成深蓝色（之后仍可手动改色）
                  if (e.target.checked) setSelectedColor('blue');
                }}
                className="accent-amber-400"
              />
              {t('edPolyNegative')}
            </label>
            <span className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-400">{t('edBlockRatio')}</span>
              <RatioField
                value={blockRatio}
                placeholder="0.16"
                onCommit={setBlockRatio}
                title={t('edBlockRatio')}
              />
            </span>
          </div>
        )}

        {/* —— 底部符号调色板：一排可放置的符号/工具 —— */}
        <div className="flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-slate-700 bg-slate-900/95 px-3 py-2 shadow-2xl backdrop-blur">
          {PALETTE_TOOLS.slice(0, 5).map(renderTile)}
          <span className="mx-0.5 h-10 w-px bg-slate-700" />
          {PALETTE_TOOLS.slice(5).map(renderTile)}
          <span className="mx-1 h-10 w-px bg-slate-700" />
          {/* 清空所有符号（含题板外符号组；不删起点/出口） */}
          <button
            onClick={handleClearAll}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all ${
              confirmClear
                ? 'border-red-500 bg-red-600 text-white shadow-md animate-pulse'
                : 'border-red-400/60 bg-red-500/15 text-red-400 hover:bg-red-500/25'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{confirmClear ? t('edClearConfirm') : t('edClearSymbols')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
