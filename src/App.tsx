/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Point,
  PuzzleDefinition,
  ValidationResult,
  PlacementScoreResult,
  ColorType,
  normalizePuzzle,
} from './types/puzzle';
import { DEFAULT_BLANK_PUZZLE, PRESET_PUZZLES } from './presets';
import { validatePuzzle } from './engine/validator';
import { calculatePlacementScore } from './engine/metaScorer';
import { PuzzleCanvas } from './components/PuzzleCanvas';
import { LevelMap } from './components/LevelMap';
import { SettingsOverlay } from './components/SettingsOverlay';
import { EditorToolbar } from './components/EditorToolbar';
import { EditorLibraryPanel } from './components/EditorLibraryPanel';
import { EditorImportExportModal } from './components/EditorImportExportModal';
import { EditorPalette } from './components/EditorPalette';
import { sound } from './utils/audio';
import { t, useLang } from './utils/i18n';
import { ChevronLeft, ChevronRight, Map } from 'lucide-react';
import {
  getCustomPuzzles,
  saveCustomPuzzle,
  deleteCustomPuzzle,
  renameCustomPuzzle,
  renameTitleRecords,
  decodePuzzleFromHash,
  getBestScores,
  saveBestScore,
  getSavedAnswers,
  saveAnswer,
  pathToDirections,
  directionsToPath,
  getRevealedMaxTitles,
  markMaxRevealed,
  getSolvedTitles,
  markSolved,
  getTimerStartMs,
  markTimerStart,
  getTimerStopMs,
  markTimerStop,
  appendSaveEntry,
  replaceLastSaveLogPath,
  isTimerHidden,
  setTimerHidden as persistTimerHidden,
  TIMER_STOP_SCORE,
} from './utils/storage';
import {
  validateCustomTitle,
  validatePuzzleSeed,
  PRESET_TITLES,
  SaveCustomResult,
  RenameResult,
  ImportSingleResult,
  ImportManyResult,
} from './utils/puzzleEdit';

// 关卡所属行的标识（与地图的分行一致）：'0' 自成一行；'C-N' → 'C'；'E-x-y' → 'E-x'
const rowKeyOf = (title: string): string => {
  if (title === '0') return '0';
  const m = /^(E-\d+|\d+)-/.exec(title);
  return m ? m[1] : title;
};

// 比赛计时器：自解出第 0 题的瞬间起计（首解时间存 localStorage），每秒自刷；
// 总分达到 675 后停止（停止时间存 localStorage），显示冻结在停止时刻。
// 固定在屏幕左上角（地图按钮右侧），解题与地图界面位置一致
const CompetitionTimer: React.FC = () => {
  const [now, setNow] = useState(() => Date.now());
  const [startMs, setStartMs] = useState<number | null>(() => getTimerStartMs());
  const [stopMs, setStopMs] = useState<number | null>(() => getTimerStopMs());
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now());
      // 无条件同步（可能回到 null：重置计时器 / 切换存档槽后归零）
      setStartMs(getTimerStartMs());
      setStopMs(getTimerStopMs());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  const elapsed = startMs == null ? 0 : Math.max(0, (stopMs ?? now) - startMs);
  const total = Math.floor(elapsed / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return (
    <span className="text-amber-400 font-black text-4xl md:text-7xl leading-none">
      {`${pad(h)}:${pad(m)}:${pad(s)}`}
    </span>
  );
};

// 存档条目：时间戳（按比赛计时器，计时停止后冻结）+ 谜题 + 谜题解法 + 当前分数（当时的总分）
const makeSaveEntry = (title: string, dirs: string, totalScore: number): string => {
  const start = getTimerStartMs();
  const stop = getTimerStopMs();
  const elapsed = start == null ? 0 : Math.max(0, (stop ?? Date.now()) - start);
  const total = Math.floor(elapsed / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `[${pad(h)}:${pad(m)}:${pad(s)}] ${title} ${dirs} ${totalScore}`;
};

// —— 编辑器撤销/重做历史 ——
const HISTORY_CAP = 100;

const clonePuzzle = (p: PuzzleDefinition): PuzzleDefinition => {
  try {
    return typeof structuredClone === 'function'
      ? structuredClone(p)
      : JSON.parse(JSON.stringify(p));
  } catch {
    return JSON.parse(JSON.stringify(p));
  }
};

interface HistoryState {
  puzzle: PuzzleDefinition;
  undoStack: PuzzleDefinition[];
  redoStack: PuzzleDefinition[];
  baseline: PuzzleDefinition | null; // null = 未保存草稿（从未保存/载入的修改状态）
}

function usePuzzleHistory(initial: PuzzleDefinition) {
  const [state, setState] = useState<HistoryState>(() => ({
    puzzle: initial,
    undoStack: [],
    redoStack: [],
    baseline: clonePuzzle(initial),
  }));

  // 编辑器内的每次修改：把当前关卡压入撤销栈
  const commit = useCallback((next: PuzzleDefinition) => {
    setState((s) => ({
      puzzle: next,
      undoStack: [...s.undoStack.slice(-(HISTORY_CAP - 1)), s.puzzle],
      redoStack: [],
      baseline: s.baseline,
    }));
  }, []);

  const undo = useCallback(() => {
    setState((s) => {
      if (s.undoStack.length === 0) return s;
      return {
        puzzle: s.undoStack[s.undoStack.length - 1],
        undoStack: s.undoStack.slice(0, -1),
        redoStack: [...s.redoStack, s.puzzle],
        baseline: s.baseline,
      };
    });
  }, []);

  const redo = useCallback(() => {
    setState((s) => {
      if (s.redoStack.length === 0) return s;
      return {
        puzzle: s.redoStack[s.redoStack.length - 1],
        undoStack: [...s.undoStack, s.puzzle],
        redoStack: s.redoStack.slice(0, -1),
        baseline: s.baseline,
      };
    });
  }, []);

  // 载入一道新关卡（新建/打开/导入/分享）：清空撤销栈；dirty=true 表示作为未保存草稿载入
  const reset = useCallback((next: PuzzleDefinition, dirty = false) => {
    setState({
      puzzle: next,
      undoStack: [],
      redoStack: [],
      baseline: dirty ? null : clonePuzzle(next),
    });
  }, []);

  // 当前关卡变为未保存草稿（例：从关卡库删除正在编辑的关卡）
  const markDraft = useCallback(() => {
    setState((s) => (s.baseline == null ? s : { ...s, baseline: null }));
  }, []);

  const isDirty =
    state.baseline == null || JSON.stringify(state.puzzle) !== JSON.stringify(state.baseline);

  return {
    puzzle: state.puzzle,
    baseline: state.baseline,
    commit,
    undo,
    redo,
    reset,
    markDraft,
    canUndo: state.undoStack.length > 0,
    canRedo: state.redoStack.length > 0,
    isDirty,
  };
}

// 读取地址栏 #puzzle= 分享链接中的谜题
function readHashPuzzle(): PuzzleDefinition | null {
  if (typeof window === 'undefined' || !window.location.hash) return null;
  const match = window.location.hash.match(/#puzzle=([^&]+)/);
  if (!match) return null;
  return decodePuzzleFromHash(match[1]);
}

// 读取后把 #puzzle= hash 从地址栏清掉（不触发 hashchange、不新增历史记录）
function clearPuzzleHash(): void {
  try {
    if (window.location.hash.startsWith('#puzzle=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  } catch {
    /* ignore */
  }
}

// 分享链接的题不能与预设题同名（避免在做题模式污染预设记录）；重名时加「分享」后缀
function withShareTitle(p: PuzzleDefinition): PuzzleDefinition {
  if (!PRESET_TITLES.has(p.title)) return p;
  const suffix = t('edSharedSuffix');
  const customs = getCustomPuzzles();
  let name = `${p.title} (${suffix})`;
  let i = 2;
  while (PRESET_TITLES.has(name) || customs.some((c) => c.title === name)) {
    name = `${p.title} (${suffix}${i++})`;
  }
  return { ...p, title: name };
}

// 各符号工具的默认颜色（进入编辑模式 / 新开一题时重置为这些默认值）
const DEFAULT_TOOL_COLORS: Record<string, ColorType> = {
  square: 'black',
  star: 'orange',
  triangle: 'orange',
  polyomino: 'yellow',
  cancellation: 'white',
  dot: 'black',
};

type AppMode = 'solve' | 'edit' | 'playtest';

export default function App() {
  useLang(); // 语言切换时重渲染（总分标签等文案）

  // 初始关卡：URL hash 分享优先，其次第一道预设题
  const [initInfo] = useState(() => {
    const fromHash = readHashPuzzle();
    const shared = fromHash ? withShareTitle(fromHash) : null;
    const initial =
      shared ??
      (PRESET_PUZZLES.length > 0
        ? PRESET_PUZZLES[0]
        : getCustomPuzzles()[0] ?? DEFAULT_BLANK_PUZZLE);
    return { shared, initial };
  });

  const history = usePuzzleHistory(initInfo.initial);
  const { puzzle, baseline, isDirty } = history;
  const commitPuzzle = history.commit;
  const resetPuzzle = history.reset;
  const undo = history.undo;
  const redo = history.redo;
  const markDraft = history.markDraft;

  // 模式：做题 / 编辑 / 编辑器内试玩（试玩走做题交互，但不记录任何进度）
  const [mode, setMode] = useState<AppMode>(initInfo.shared ? 'edit' : 'solve');
  const isEditMode = mode === 'edit';
  const isPlaytest = mode === 'playtest';

  const [showMap, setShowMap] = useState<boolean>(false);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [activePath, setActivePath] = useState<Point[]>([]);
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
  const [placementScore, setPlacementScore] = useState<PlacementScoreResult | null>(null);
  const [bestScores, setBestScores] = useState<Record<string, number>>(() => getBestScores());
  const [savedAnswers, setSavedAnswers] = useState<Record<string, string>>(() => getSavedAnswers());
  const [revealedMaxTitles, setRevealedMaxTitles] = useState<string[]>(() => getRevealedMaxTitles());
  const [solvedTitles, setSolvedTitles] = useState<string[]>(() => getSolvedTitles());

  // Editor states
  const [selectedTool, setSelectedTool] = useState<string>('square');
  // 每个工具独立的颜色（默认值见 DEFAULT_TOOL_COLORS）；进入编辑模式或新开一题时重置
  const [toolColors, setToolColors] = useState<Record<string, ColorType>>(() => ({
    ...DEFAULT_TOOL_COLORS,
  }));
  const resetToolColors = useCallback(() => setToolColors({ ...DEFAULT_TOOL_COLORS }), []);
  const selectedColor = toolColors[selectedTool] ?? 'black';
  const setSelectedColor = useCallback(
    (c: ColorType) => setToolColors((prev) => ({ ...prev, [selectedTool]: c })),
    [selectedTool]
  );
  const [triangleCount, setTriangleCount] = useState<number>(1);
  const [polyominoShape, setPolyominoShape] = useState<boolean[][]>([
    [false, true, false, false],
    [true, true, true, false],
    [false, false, false, false],
    [false, false, false, false],
  ]);
  const [rotatablePoly, setRotatablePoly] = useState<boolean>(false);
  const [negativePoly, setNegativePoly] = useState<boolean>(false);
  const [blockRatio, setBlockRatio] = useState<number | undefined>(undefined);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(true);
  const [timerHidden, setTimerHiddenState] = useState<boolean>(() => isTimerHidden());
  const [customPuzzles, setCustomPuzzles] = useState<PuzzleDefinition[]>(() =>
    getCustomPuzzles()
  );
  const [showLibrary, setShowLibrary] = useState<boolean>(false);
  const [showDataModal, setShowDataModal] = useState<boolean>(false);

  // Meta-rule state: selected symbol group ID and independently selected symbol ID
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [selectedSymbolId, setSelectedSymbolId] = useState<string | null>(null);
  const [showResonanceHeatmap, setShowResonanceHeatmap] = useState<boolean>(true);

  // Sync selected group and symbol when puzzle changes
  useEffect(() => {
    setSelectedGroupId(null);
    setSelectedSymbolId(null);
    setActivePath([]);
    setValidationResult(null);
    setPlacementScore(null);
  }, [puzzle.title]);

  // 做过的题默认显示保存的解法（仅做题模式；编辑/试玩不预载）
  useEffect(() => {
    if (mode === 'solve') showSavedAnswer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle.title]);

  // Whenever the player starts drawing a new line (or aborts/resets), clear
  // the previous validation state so error symbols revert to their original
  // colors. Note: must NOT clear on every path change — reaching an exit
  // vertex updates the path and triggers validation in the same event.
  useEffect(() => {
    if (activePath.length <= 1) {
      setValidationResult(null);
      setPlacementScore(null);
      setSelectedGroupId(null);
      setSelectedSymbolId(null);
    }
  }, [activePath]);

  // Handle path validation when an exit node is reached
  const handleValidatePath = useCallback(
    (path: Point[]) => {
      const res = validatePuzzle(puzzle, path);
      setValidationResult(res);

      if (!res.valid) {
        sound.playFailure();
        setPlacementScore(null);
        return;
      }
      sound.playSuccess();

      const activeFilter = selectedSymbolId || selectedGroupId;
      const scoreRes = calculatePlacementScore(puzzle, path, activeFilter);
      setPlacementScore(scoreRes);

      // 试玩模式：只做判定与计分显示，不写任何记录（分数/解法/日志/计时/解锁）
      if (mode !== 'solve') {
        return;
      }

      const title = puzzle.title;
      // 解出即记录：只要路径合法（题板符号全对），无论得分多少都解锁下一关
      const newlySolved = !solvedTitles.includes(title);
      setSolvedTitles(markSolved(title));
      // 解出第 0 题：记录比赛计时起点（仅首次），存档时间戳自此起算
      if (title === '0') markTimerStart(Date.now());
      // 曾达到过最大分 → 永久揭示该题的最高分数值
      if (scoreRes.maxReached) {
        setRevealedMaxTitles(markMaxRevealed(title));
      }

      // 有分、达到计分上限/完成计分目标（含上限为 0 的题），或该题尚无任何
      // 纪录时（首个解法即最高分——包括低于下限、超上限、无下限的 0 分解），
      // 保存最优解与最高分
      const dirs = pathToDirections(path);
      const prevBest = bestScores[title];
      let scoreImproved = false;
      let newBestScores: Record<string, number> | null = null;
      if (
        scoreRes.totalScore > 0 ||
        scoreRes.maxReached === true ||
        scoreRes.targetMet === true ||
        prevBest == null
      ) {
        // 刷新纪录时写入 localStorage 并同步 state
        const updated = saveBestScore(title, scoreRes.totalScore);
        scoreImproved = updated != null;
        newBestScores = updated;
        if (updated) {
          setBestScores(updated);
          // 同步保存这条最优解（四方向序列）
          if (dirs) setSavedAnswers(saveAnswer(title, dirs));
        }
      }
      // 同分覆盖：实际得分与历史最高一致、且新解法与已记录的不同 → 用新解法覆盖
      // 已保存解法，并同步替换存档日志中该题最后一条记录的路径（时间与分数不变）
      if (
        !scoreImproved &&
        prevBest != null &&
        scoreRes.totalScore === prevBest &&
        dirs &&
        savedAnswers[title] !== dirs
      ) {
        setSavedAnswers(saveAnswer(title, dirs));
        replaceLastSaveLogPath(title, dirs);
      }

      // 存档日志：分数变化或解出未解出的题目时追加一条（分数记当时的总分）
      if (scoreImproved || newlySolved) {
        const totals = newBestScores ?? bestScores;
        const total = Object.values(totals).reduce((sum, v) => sum + v, 0);
        appendSaveEntry(makeSaveEntry(title, dirs || '', total));
      }

      // 计时器停表检查：计时中且总分已达 675 → 立即停表（只记首次）。
      // 每次合法解出都检查：除「得分刷新把总分推过 675」外，还覆盖
      // 「总分已 675 的存档重置计时器后再解出第 0 题」——计时器启动瞬间即停（冻结在 00:00:00）
      if (getTimerStartMs() != null && getTimerStopMs() == null) {
        const totals = newBestScores ?? bestScores;
        const total = Object.values(totals).reduce((sum, v) => sum + v, 0);
        if (total >= TIMER_STOP_SCORE) markTimerStop(Date.now());
      }
    },
    [puzzle, mode, selectedSymbolId, selectedGroupId, bestScores, solvedTitles, savedAnswers]
  );

  // Recalculate score if selected symbol or group changes and puzzle is already solved
  useEffect(() => {
    // 只对真正的解法路径（>1 点）重算：点击起点重新划线时路径只剩 1 个点，
    // 若此时仍用旧的 valid 结果重算，会把 placementScore 重新写回，
    // 导致题板边框（白/黄）在重划时不消失
    if (validationResult?.valid && activePath.length > 1) {
      const activeFilter = selectedSymbolId || selectedGroupId;
      const scoreRes = calculatePlacementScore(puzzle, activePath, activeFilter);
      setPlacementScore(scoreRes);
    }
  }, [selectedSymbolId, selectedGroupId, validationResult?.valid, activePath, puzzle]);

  // Reset path
  const handleResetPath = useCallback(() => {
    setActivePath([]);
    setValidationResult(null);
    setPlacementScore(null);
  }, []);

  // 切换题目：换题 + 清空旧状态 + 恢复新题的保存解法全部同批提交，
  // 避免"旧解法残留"与"先清空再重画"的两帧闪烁
  const loadPuzzle = useCallback(
    (p: PuzzleDefinition) => {
      resetPuzzle(p);
      if (mode !== 'solve') {
        setActivePath([]);
        setValidationResult(null);
        setPlacementScore(null);
        return;
      }
      const dirs = savedAnswers[p.title];
      const start = p.starts[0] ?? { r: 0, c: 0 };
      const path = dirs ? directionsToPath(dirs, start, p.width, p.height) : [];
      if (path.length > 1) {
        const res = validatePuzzle(p, path);
        if (res.valid) {
          setActivePath(path);
          setValidationResult(res);
          setPlacementScore(calculatePlacementScore(p, path));
        } else {
          setActivePath([]);
          setValidationResult(null);
          setPlacementScore(null);
        }
      } else {
        setActivePath([]);
        setValidationResult(null);
        setPlacementScore(null);
      }
    },
    [savedAnswers, mode, resetPuzzle]
  );

  // 打开选关地图：先清空划线状态，再显示地图覆盖层。
  // 编辑模式有未保存修改时先确认（确认放弃后回退到基准版本，不会再被地图选关二次提示）
  const handleOpenMap = useCallback(() => {
    if (mode === 'edit' && isDirty) {
      if (!window.confirm(t('edDirtyConfirm'))) return;
      resetPuzzle(baseline ?? PRESET_PUZZLES[0]);
    }
    handleResetPath();
    setShowMap(true);
  }, [mode, isDirty, baseline, resetPuzzle, handleResetPath]);

  // 地图点选关卡：从地图进入题目默认处于解谜模式；编辑中未保存的修改先确认是否放弃
  const handleMapSelect = useCallback(
    (p: PuzzleDefinition) => {
      if (mode === 'edit') {
        if (isDirty && !window.confirm(t('edDirtyConfirm'))) return;
        setMode('solve');
      }
      loadPuzzle(p);
      setShowMap(false);
    },
    [mode, isDirty, loadPuzzle]
  );

  // —— 编辑器（谜题工坊）操作 ——

  // 保存当前关卡（题名用给定名）。返回校验错误码或成功
  const handleSaveCustom = useCallback(
    (rawName: string): SaveCustomResult => {
      const name = rawName.trim();
      const err = validateCustomTitle(name);
      if (err) return { ok: false, code: err };
      const existing = getCustomPuzzles().find((p) => p.title === name);
      // 覆盖已有同名自制关卡（且不是当前关卡的原名保存）→ 二次确认
      if (existing && name !== puzzle.title) {
        if (!window.confirm(t('edOverwriteConfirm', { t: name }))) {
          return { ok: false, code: 'cancelled' };
        }
      }
      const next = { ...puzzle, title: name };
      setCustomPuzzles(saveCustomPuzzle(next));
      resetPuzzle(next);
      return { ok: true };
    },
    [puzzle, resetPuzzle]
  );

  // 从关卡库删除当前正在编辑的关卡：画布保留为未保存草稿
  const handleDeleteCurrentCustom = useCallback(() => {
    if (!customPuzzles.some((p) => p.title === puzzle.title)) return;
    if (!window.confirm(t('edDeleteCurrentConfirm', { t: puzzle.title }))) return;
    setCustomPuzzles(deleteCustomPuzzle(puzzle.title));
    markDraft();
  }, [customPuzzles, puzzle.title, markDraft]);

  // 新建空白关卡（放弃未保存修改前先确认）
  const handleNewPuzzle = useCallback(() => {
    if (isDirty && !window.confirm(t('edDirtyConfirm'))) return;
    resetPuzzle(
      normalizePuzzle({
        title: t('edUntitled'),
        width: 4,
        height: 4,
        starts: [{ r: 4, c: 0 }],
        ends: [{ r: 0, c: 4, dir: 'up' }],
      })
    );
    resetToolColors();
    handleResetPath();
  }, [isDirty, resetPuzzle, handleResetPath, resetToolColors]);

  // 关卡库：打开
  const handleLibraryOpen = useCallback(
    (title: string) => {
      const target = customPuzzles.find((p) => p.title === title);
      if (!target) return;
      if (isDirty && !window.confirm(t('edDirtyConfirm'))) return;
      resetPuzzle(clonePuzzle(target));
      resetToolColors();
      handleResetPath();
      setShowLibrary(false);
    },
    [customPuzzles, isDirty, resetPuzzle, handleResetPath, resetToolColors]
  );

  // 关卡库：重命名（迁移以题名为键的记录；当前关卡跟着改名）
  const handleLibraryRename = useCallback(
    (oldTitle: string, rawNewName: string): RenameResult => {
      const newName = rawNewName.trim();
      const err = validateCustomTitle(newName);
      if (err) return { ok: false, code: err };
      if (newName === oldTitle) return { ok: true };
      if (getCustomPuzzles().some((p) => p.title === newName)) {
        return { ok: false, code: 'taken' };
      }
      renameTitleRecords(oldTitle, newName);
      setCustomPuzzles(renameCustomPuzzle(oldTitle, newName));
      // 同步内存中的进度状态（迁移后的记录）
      setBestScores(getBestScores());
      setSolvedTitles(getSolvedTitles());
      setSavedAnswers(getSavedAnswers());
      setRevealedMaxTitles(getRevealedMaxTitles());
      if (puzzle.title === oldTitle) {
        resetPuzzle({ ...puzzle, title: newName });
      }
      return { ok: true };
    },
    [puzzle, resetPuzzle]
  );

  // 关卡库：复制（唯一名「原名 副本」「原名 副本 2」…）
  const handleLibraryDuplicate = useCallback((title: string) => {
    const src = getCustomPuzzles().find((p) => p.title === title);
    if (!src) return;
    const suffix = t('edLibDuplicateSuffix');
    let name = `${title} ${suffix}`;
    let i = 2;
    while (PRESET_TITLES.has(name) || getCustomPuzzles().some((p) => p.title === name)) {
      name = `${title} ${suffix} ${i++}`;
    }
    setCustomPuzzles(saveCustomPuzzle({ ...clonePuzzle(src), title: name }));
  }, []);

  // 关卡库：删除（已获得的分数记录保留）
  const handleLibraryDelete = useCallback((title: string) => {
    if (!window.confirm(t('edDeleteCurrentConfirm', { t: title }))) return;
    setCustomPuzzles(deleteCustomPuzzle(title));
  }, []);

  // 导入单个谜题 JSON：校验后载入画布（未保存草稿）
  const handleImportSingle = useCallback(
    (raw: unknown): ImportSingleResult => {
      const res = validatePuzzleSeed(raw);
      if (!res.ok) return { ok: false, code: 'invalid', errors: res.errors };
      const titleErr = validateCustomTitle(res.puzzle.title);
      if (titleErr === 'preset') return { ok: false, code: 'preset', title: res.puzzle.title };
      if (titleErr) return { ok: false, code: titleErr };
      resetPuzzle(res.puzzle, true);
      resetToolColors();
      handleResetPath();
      return { ok: true };
    },
    [resetPuzzle, handleResetPath, resetToolColors]
  );

  // 导入谜题数组：逐项校验，合法的全部保存进关卡库（同名覆盖），并载入第一项
  const handleImportMany = useCallback(
    (items: unknown[]): ImportManyResult => {
      const errors: ImportManyResult['errors'] = [];
      let imported = 0;
      let first: PuzzleDefinition | null = null;
      let list = getCustomPuzzles();
      items.forEach((raw, i) => {
        const res = validatePuzzleSeed(raw);
        if (!res.ok) {
          errors.push({ index: i, error: { code: 'invalid', errors: res.errors } });
          return;
        }
        const titleErr = validateCustomTitle(res.puzzle.title);
        if (titleErr === 'preset') {
          errors.push({ index: i, error: { code: 'preset', title: res.puzzle.title } });
          return;
        }
        if (titleErr) {
          errors.push({ index: i, error: { code: titleErr } });
          return;
        }
        list = saveCustomPuzzle(res.puzzle);
        imported++;
        if (!first) first = res.puzzle;
      });
      setCustomPuzzles(list);
      if (first) {
        resetPuzzle(first);
        resetToolColors();
        handleResetPath();
      }
      return { imported, errors };
    },
    [resetPuzzle, handleResetPath, resetToolColors]
  );

  // 打开分享链接中的谜题（hashchange 或初始化）
  const openSharedPuzzle = useCallback(
    (p: PuzzleDefinition) => {
      if (mode === 'edit' && isDirty && !window.confirm(t('edDirtyConfirm'))) return;
      const next = withShareTitle(p);
      resetPuzzle(next, true);
      resetToolColors();
      handleResetPath();
      setShowMap(false);
      setShowSettings(false);
      setMode('edit');
    },
    [mode, isDirty, resetPuzzle, handleResetPath, resetToolColors]
  );

  // 回到做题模式：编辑模式下有未保存修改时先确认，并回退到基准版本
  // （避免改过的预设题被当作原题记录分数）
  const switchToSolve = useCallback(() => {
    if (mode === 'solve') return;
    if (mode === 'edit' && isDirty) {
      if (!window.confirm(t('edDirtyConfirm'))) return;
      resetPuzzle(baseline ?? PRESET_PUZZLES[0]);
    }
    setMode('solve');
  }, [mode, isDirty, baseline, resetPuzzle]);

  // 设置界面切换音效（与编辑工具栏的音效开关统一走同一 setter）
  const setSoundEnabled = useCallback((v: boolean) => {
    sound.enabled = v;
    setSoundEnabledState(v);
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled(!soundEnabled);
  }, [soundEnabled, setSoundEnabled]);

  // 隐藏计时器（全局设置，持久化）
  const handleToggleTimerHidden = useCallback(() => {
    setTimerHiddenState((prev) => {
      const next = !prev;
      persistTimerHidden(next);
      return next;
    });
  }, []);

  // 设置里切换/删除/导入/重置存档后，就地刷新当前槽的全部进度状态（不整页刷新）
  const handleSlotDataChanged = useCallback(() => {
    setBestScores(getBestScores());
    setSolvedTitles(getSolvedTitles());
    setSavedAnswers(getSavedAnswers());
    setRevealedMaxTitles(getRevealedMaxTitles());
    handleResetPath();
  }, [handleResetPath]);

  // 默认显示保存的解法：解码成路径画到题板，并判定其得分展示给玩家（无声音）
  const showSavedAnswer = useCallback(() => {
    const dirs = savedAnswers[puzzle.title];
    if (!dirs) return;
    const start = puzzle.starts[0] ?? { r: 0, c: 0 };
    const path = directionsToPath(dirs, start, puzzle.width, puzzle.height);
    if (path.length <= 1) return;
    setActivePath(path);
    const res = validatePuzzle(puzzle, path);
    if (res.valid) {
      const scoreRes = calculatePlacementScore(puzzle, path);
      setValidationResult(res);
      setPlacementScore(scoreRes);
    } else {
      setValidationResult(null);
      setPlacementScore(null);
    }
  }, [savedAnswers, puzzle]);

  // 进入编辑/试玩模式时总是清空划线；回到做题模式时恢复显示保存的解法
  useEffect(() => {
    if (mode === 'solve') {
      showSavedAnswer();
    } else {
      handleResetPath();
    }
  }, [mode, handleResetPath, showSavedAnswer]);

  // 进入编辑模式时重置各符号工具的颜色为默认；离开编辑模式时关闭编辑器弹层
  useEffect(() => {
    if (mode === 'edit') {
      resetToolColors();
    } else {
      setShowLibrary(false);
      setShowDataModal(false);
    }
  }, [mode, resetToolColors]);

  // 初始即通过分享链接打开：已进入编辑模式，清掉地址栏 hash
  useEffect(() => {
    if (initInfo.shared) clearPuzzleHash();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 地址栏 hash 变为 #puzzle=...（其他标签页/手动粘贴）→ 载入并进入编辑模式
  useEffect(() => {
    const onHashChange = () => {
      const p = readHashPuzzle();
      if (!p) return;
      clearPuzzleHash();
      openSharedPuzzle(p);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [openSharedPuzzle]);

  // 编辑模式下有未保存修改时，关闭/刷新页面前提示
  useEffect(() => {
    if (mode !== 'edit' || !isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [mode, isDirty]);

  // 全局快捷键（Escape / r 重置划线；Ctrl+E 切换编辑模式；编辑模式 Ctrl+Z / Ctrl+Shift+Z 撤销重做）
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || target?.isContentEditable) {
        return;
      }

      // 地图覆盖层打开时按键交给地图处理（Esc 关闭地图）
      if (showMap) return;

      // 编辑模式入口：Ctrl+E（macOS 为 Cmd+E）在解谜与编辑之间切换
      if ((e.ctrlKey || e.metaKey) && (e.key === 'e' || e.key === 'E')) {
        e.preventDefault();
        if (mode === 'solve') setMode('edit');
        else if (mode === 'edit') switchToSolve();
        else setMode('edit'); // 试玩 → 编辑
        return;
      }

      // 编辑模式：撤销 / 重做
      if (mode === 'edit' && (e.ctrlKey || e.metaKey)) {
        const k = e.key.toLowerCase();
        if (k === 'z') {
          e.preventDefault();
          if (e.shiftKey) redo();
          else undo();
          return;
        }
        if (k === 'y') {
          e.preventDefault();
          redo();
          return;
        }
      }

      if (e.code === 'Escape' || e.key === 'r') {
        handleResetPath();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleResetPath, showMap, mode, undo, redo, switchToSolve]);

  // 所有题目历史最高分之和（屏幕右上角总分）
  const totalBestScore = Object.values(bestScores).reduce((sum, v) => sum + v, 0);

  // 当前题在预设题库中的位置（用于屏幕左右边缘的切关按钮）
  const presetIdx = PRESET_PUZZLES.findIndex((p) => p.title === puzzle.title);

  // 行首关无左按钮；右按钮在本关解出（题板符号全对）后才出现，行末关的右按钮进入地图。
  // 行首/行末按预设顺序中相邻题的所属行判断，自动适配 E 附加行。仅做题模式显示
  const rowKey = rowKeyOf(puzzle.title);
  const isRowStart =
    presetIdx !== -1 &&
    (presetIdx === 0 || rowKeyOf(PRESET_PUZZLES[presetIdx - 1].title) !== rowKey);
  const isRowEnd =
    presetIdx !== -1 &&
    (presetIdx === PRESET_PUZZLES.length - 1 ||
      rowKeyOf(PRESET_PUZZLES[presetIdx + 1].title) !== rowKey);
  const showPrevButton = mode === 'solve' && presetIdx !== -1 && !isRowStart;
  const showNextButton =
    mode === 'solve' && presetIdx !== -1 && solvedTitles.includes(puzzle.title);

  // 关卡库条目（含最高分与是否解出）
  const libraryItems = useMemo(
    () =>
      customPuzzles.map((p) => ({
        puzzle: p,
        bestScore: bestScores[p.title],
        solved: solvedTitles.includes(p.title),
      })),
    [customPuzzles, bestScores, solvedTitles]
  );

  return (
    <div className="min-h-screen bg-slate-800 text-slate-100 flex flex-col selection:bg-amber-400 selection:text-slate-950">
      {/* 屏幕左上角：返回选关地图（大按钮方便点击，高度与右上角总分框一致）；试玩时隐藏 */}
      {!isPlaytest && (
        <button
          onClick={handleOpenMap}
          aria-label={t('backToMap')}
          className="fixed left-4 top-3 z-50 flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-600 bg-slate-800/90 text-slate-200 shadow-lg backdrop-blur-sm transition-colors hover:border-amber-400 hover:text-amber-300 md:h-24 md:w-24"
        >
          <Map className="h-8 w-8 md:h-14 md:w-14" />
        </button>
      )}

      {/* 比赛计时器：地图按钮右侧，解题与地图界面位置一致（z 高于地图层）；可在设置中隐藏 */}
      {!timerHidden && !isPlaytest && !isEditMode && (
        <div className="pointer-events-none fixed left-[92px] top-3 z-[85] flex h-16 items-center md:left-[124px] md:h-24">
          <CompetitionTimer />
        </div>
      )}

      {/* 屏幕右上角总分（试玩 / 编辑模式隐藏） */}
      {!isPlaytest && !isEditMode && (
        <div className="fixed top-3 right-4 z-50 flex items-baseline gap-2 rounded-xl border border-slate-800 bg-slate-800/90 px-2.5 py-1 text-slate-300 shadow-inner backdrop-blur-sm md:px-5 md:py-2">
          <span className="text-slate-500 text-xs md:text-lg">{t('total')}</span>
          <span className="text-amber-400 font-black text-2xl md:text-7xl leading-none">{totalBestScore}</span>
        </div>
      )}

      {/* 试玩横幅：提示不记录进度 + 结束试玩 */}
      {isPlaytest && (
        <div className="fixed top-3 left-1/2 z-[85] flex -translate-x-1/2 items-center gap-2 rounded-xl border border-slate-600 bg-slate-800/95 px-3 py-2 shadow-lg backdrop-blur-sm">
          <span className="whitespace-nowrap text-xs font-semibold text-slate-200 md:text-sm">
            {t('playtestBanner')}
          </span>
          <button
            onClick={() => setMode('edit')}
            className="whitespace-nowrap rounded-lg bg-amber-400 px-3 py-1 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-300 md:text-sm"
          >
            {t('exitPlaytest')}
          </button>
        </div>
      )}

      {/* 屏幕右下角：做题 / 编辑模式切换（编辑器入口）；试玩时隐藏 */}
      {!isPlaytest && (
        <div className="fixed bottom-4 right-4 z-40 flex items-center gap-1 rounded-xl border border-slate-600 bg-slate-800/90 p-1 shadow-lg backdrop-blur-sm">
          <button
            onClick={switchToSolve}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors md:text-sm ${
              !isEditMode
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'text-slate-300 hover:bg-slate-700 hover:text-slate-100'
            }`}
          >
            {t('solveMode')}
          </button>
          <button
            onClick={() => setMode('edit')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors md:text-sm ${
              isEditMode
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'text-slate-300 hover:bg-slate-700 hover:text-slate-100'
            }`}
          >
            {t('editMode')}
          </button>
        </div>
      )}

      {/* 屏幕最左/最右侧切关按钮：行首关无左按钮；右按钮在本关解出后才出现，
          行末关的右按钮改为进入地图；仅做题模式显示 */}
      {showPrevButton && (
        <button
          aria-label={t('prevLevel')}
          onClick={() => {
            loadPuzzle(PRESET_PUZZLES[presetIdx - 1]);
          }}
          className="fixed left-3 top-1/2 z-40 -translate-y-1/2 flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-600 bg-slate-800/90 text-slate-200 shadow-lg backdrop-blur-sm transition-colors hover:border-amber-400 hover:text-amber-300 md:h-24 md:w-24"
        >
          <ChevronLeft className="h-8 w-8 md:h-14 md:w-14" strokeWidth={2.5} />
        </button>
      )}
      {showNextButton && (
        <button
          aria-label={isRowEnd ? t('backToMap') : t('nextLevel')}
          onClick={() => {
            if (isRowEnd) {
              handleOpenMap();
            } else {
              loadPuzzle(PRESET_PUZZLES[presetIdx + 1]);
            }
          }}
          className="fixed right-3 top-1/2 z-40 -translate-y-1/2 flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-600 bg-slate-800/90 text-slate-200 shadow-lg backdrop-blur-sm transition-colors hover:border-amber-400 hover:text-amber-300 md:h-24 md:w-24"
        >
          <ChevronRight className="h-8 w-8 md:h-14 md:w-14" strokeWidth={2.5} />
        </button>
      )}

      {/* Main Workspace：做题模式居中；编辑模式紧跟顶栏（内容超高时正常整页滚动），
          底部为固定调色板留出空间 */}
      <main
        className={`relative flex-1 flex flex-col items-center justify-start max-w-6xl w-full mx-auto ${
          isEditMode ? 'px-2 pt-3 pb-48 md:px-3 md:pt-4' : 'p-3 md:p-5'
        }`}
      >
        {/* 编辑器工具栏（谜题工坊）：仅编辑模式渲染 */}
        {isEditMode && (
          <EditorToolbar
            puzzle={puzzle}
            isDirty={isDirty}
            canUndo={history.canUndo}
            canRedo={history.canRedo}
            isCustom={customPuzzles.some((p) => p.title === puzzle.title)}
            onUpdatePuzzle={commitPuzzle}
            onUndo={undo}
            onRedo={redo}
            onNew={handleNewPuzzle}
            onOpenLibrary={() => setShowLibrary(true)}
            onSaveCustom={handleSaveCustom}
            onDeleteCurrent={handleDeleteCurrentCustom}
            onOpenDataModal={() => setShowDataModal(true)}
            onPlaytest={() => setMode('playtest')}
          />
        )}

        {/* The Clean Puzzle Canvas：题板视觉中心定位在页面正中心（做题/编辑一致） */}
        <div className="w-full flex justify-center my-auto">
          <PuzzleCanvas
            puzzle={puzzle}
            isEditMode={isEditMode}
            selectedTool={selectedTool}
            selectedColor={selectedColor}
            polyominoShape={polyominoShape}
            triangleCount={triangleCount}
            rotatablePoly={rotatablePoly}
            negativePoly={negativePoly}
            blockRatio={blockRatio}
            onUpdatePuzzle={commitPuzzle}
            activePath={activePath}
            setActivePath={setActivePath}
            validationResult={validationResult}
            onValidatePath={handleValidatePath}
            placementScore={placementScore}
            selectedGroupId={selectedGroupId}
            onSelectGroupId={setSelectedGroupId}
            selectedSymbolId={selectedSymbolId}
            onSelectSymbolId={setSelectedSymbolId}
            showResonanceHeatmap={showResonanceHeatmap}
            setShowResonanceHeatmap={setShowResonanceHeatmap}
            bestScore={mode === 'solve' ? bestScores[puzzle.title] : undefined}
            maxEverReached={mode === 'solve' && revealedMaxTitles.includes(puzzle.title)}
          />
        </div>
      </main>

      {/* 编辑器：底部符号调色板（符号外观 + 上下文子选项） */}
      {isEditMode && (
        <EditorPalette
          puzzle={puzzle}
          selectedTool={selectedTool}
          setSelectedTool={setSelectedTool}
          selectedColor={selectedColor}
          setSelectedColor={setSelectedColor}
          toolColors={toolColors}
          triangleCount={triangleCount}
          setTriangleCount={setTriangleCount}
          polyominoShape={polyominoShape}
          setPolyominoShape={setPolyominoShape}
          rotatablePoly={rotatablePoly}
          setRotatablePoly={setRotatablePoly}
          negativePoly={negativePoly}
          setNegativePoly={setNegativePoly}
          blockRatio={blockRatio}
          setBlockRatio={setBlockRatio}
          onUpdatePuzzle={commitPuzzle}
        />
      )}

      {/* 编辑器：关卡库抽屉 */}
      {isEditMode && (
        <EditorLibraryPanel
          open={showLibrary}
          items={libraryItems}
          currentTitle={puzzle.title}
          onClose={() => setShowLibrary(false)}
          onOpen={handleLibraryOpen}
          onRename={handleLibraryRename}
          onDuplicate={handleLibraryDuplicate}
          onDelete={handleLibraryDelete}
        />
      )}

      {/* 编辑器：导入/导出弹窗 */}
      {isEditMode && (
        <EditorImportExportModal
          open={showDataModal}
          puzzle={puzzle}
          customPuzzles={customPuzzles}
          onClose={() => setShowDataModal(false)}
          onImportSingle={handleImportSingle}
          onImportMany={handleImportMany}
        />
      )}

      {/* 选关地图覆盖层 */}
      {showMap && (
        <LevelMap
          puzzles={PRESET_PUZZLES}
          bestScores={bestScores}
          savedAnswers={savedAnswers}
          solvedTitles={solvedTitles}
          onSelect={handleMapSelect}
          onClose={() => setShowMap(false)}
          focusTitle={puzzle.title}
          onOpenSettings={() => setShowSettings(true)}
          escDisabled={showSettings}
        />
      )}

      {/* 设置界面覆盖层（地图之上） */}
      {showSettings && (
        <SettingsOverlay
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          timerHidden={timerHidden}
          onToggleTimerHidden={handleToggleTimerHidden}
          onSlotChanged={handleSlotDataChanged}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
