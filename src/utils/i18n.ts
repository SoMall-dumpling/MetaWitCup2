/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';

export type Lang = 'zh' | 'en';

const LANG_KEY = 'witness_lang';

let current: Lang = 'zh';
try {
  if (typeof window !== 'undefined' && localStorage.getItem(LANG_KEY) === 'en') {
    current = 'en';
  }
} catch {
  /* ignore */
}

const listeners = new Set<() => void>();

export function setLang(lang: Lang): void {
  if (current === lang) return;
  current = lang;
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* ignore */
  }
  listeners.forEach((f) => f());
}

/** 订阅语言变化：语言切换时触发所在组件重渲染 */
export function useLang(): Lang {
  const [lang, setLangState] = useState<Lang>(current);
  useEffect(() => {
    const f = () => setLangState(current);
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  return lang;
}

const STRINGS = {
  max: { zh: '最大', en: 'Max' },
  bonusPrefix: { zh: '奖励+', en: 'Bonus +' },
  threshold: { zh: '计分下限', en: 'Threshold' },
  target: { zh: '计分上限', en: 'Target' },
  total: { zh: '总分：', en: 'Total: ' },
  sound: { zh: '音效', en: 'Sound Effects' },
  theme: { zh: '主题', en: 'Theme' },
  themeDark: { zh: '暗色', en: 'Dark' },
  themeLight: { zh: '亮色', en: 'Light' },
  exportSave: { zh: '导出存档', en: 'Export Save' },
  credits: { zh: '制作人员', en: 'Credits' },
  creditsPlanning: { zh: '策划', en: 'Director' },
  creditsDev: { zh: '开发', en: 'Development' },
  creditsPuzzle: { zh: '谜题设计', en: 'Puzzle Design' },
  creditsVisual: { zh: '视觉设计', en: 'Visual Design' },
  creditsTesters: { zh: '测试者（按名字排序）', en: 'Testers (sorted by name)' },
  creditsThanks: { zh: '特别感谢', en: 'Special Thanks' },
  solveMode: { zh: '解谜模式', en: 'Solve Mode' },
  editMode: { zh: '编辑模式', en: 'Edit Mode' },

  // ---------- App ----------
  backToMap: { zh: '返回地图', en: 'Back to map' },
  prevLevel: { zh: '上一关', en: 'Previous puzzle' },
  nextLevel: { zh: '下一关', en: 'Next puzzle' },
  playtestBanner: { zh: '试玩模式（不记录分数与进度）', en: 'Playtest — nothing is recorded' },
  exitPlaytest: { zh: '结束试玩', en: 'Exit playtest' },

  // ---------- 编辑器：文件操作 ----------
  edNew: { zh: '新建', en: 'New' },
  edLibrary: { zh: '关卡库', en: 'Library' },
  edSave: { zh: '保存', en: 'Save' },
  edDelete: { zh: '删除', en: 'Delete' },
  edData: { zh: '导入/导出', en: 'Import/Export' },
  edUndo: { zh: '撤销', en: 'Undo' },
  edRedo: { zh: '重做', en: 'Redo' },
  edPlaytest: { zh: '试玩', en: 'Playtest' },
  edDirty: { zh: '未保存', en: 'Unsaved' },
  edSaved: { zh: '已保存', en: 'Saved' },
  edTitlePlaceholder: { zh: '关卡标题', en: 'Puzzle title' },
  edUntitled: { zh: '我的关卡', en: 'My Puzzle' },
  edSharedSuffix: { zh: '分享', en: 'shared' },
  edOverwriteConfirm: { zh: '已存在同名自制关卡「{t}」，覆盖它吗？', en: 'A custom puzzle named "{t}" already exists. Overwrite it?' },
  edDirtyConfirm: { zh: '当前关卡有未保存的修改，继续将丢弃这些修改。确定继续吗？', en: 'This puzzle has unsaved changes that will be discarded. Continue?' },
  edDeleteCurrentConfirm: { zh: '确定从关卡库删除「{t}」吗？（已获得的分数记录会保留）', en: 'Delete "{t}" from the library? (Score records are kept)' },

  // ---------- 编辑器：设置行 ----------
  edWidth: { zh: '宽', en: 'Width' },
  edHeight: { zh: '高', en: 'Height' },
  edBaseline: { zh: '计分下限', en: 'Threshold' },
  edTarget: { zh: '计分上限', en: 'Target' },
  edMax: { zh: '最大可能得分', en: 'Max score' },
  edShowMax: { zh: '显示最大', en: 'Show max' },
  edBonus: { zh: '满分奖励', en: 'Bonus' },
  edNone: { zh: '无', en: 'none' },
  edTargetMaxExclusive: { zh: '与计分上限互斥，先清空计分上限', en: 'Exclusive with target — clear target first' },

  // ---------- 编辑器：工具 ----------
  edToolStartEnd: { zh: '起点/出口', en: 'Start/Exit' },
  edToolBroken: { zh: '阻断缺口', en: 'Broken edge' },
  edToolDot: { zh: '六边形点', en: 'Dot' },
  edToolSquare: { zh: '方块', en: 'Square' },
  edToolStar: { zh: '八角星', en: 'Star' },
  edToolTriangle: { zh: '三角形', en: 'Triangle' },
  edToolPolyomino: { zh: '多联骨牌', en: 'Polyomino' },
  edToolCancellation: { zh: '消除符号', en: 'Cancellation' },
  edColors: { zh: '颜色', en: 'Color' },
  edColor_black: { zh: '黑', en: 'Black' },
  edColor_white: { zh: '白', en: 'White' },
  edColor_orange: { zh: '橙', en: 'Orange' },
  edColor_magenta: { zh: '品红', en: 'Magenta' },
  edColor_cyan: { zh: '青', en: 'Cyan' },
  edColor_green: { zh: '绿', en: 'Green' },
  edColor_yellow: { zh: '黄', en: 'Yellow' },
  edColor_blue: { zh: '蓝', en: 'Blue' },
  edTriangleCount: { zh: '接触边数', en: 'Edges touched' },
  edPolyShape: { zh: '骨牌形状', en: 'Shape' },
  edPolyPresets: { zh: '预设', en: 'Presets' },
  edPolyRotatable: { zh: '可旋转', en: 'Rotatable' },
  edPolyNegative: { zh: '空心', en: 'Hollow' },
  edBlockRatio: { zh: '块大小', en: 'Block size' },
  edClearSymbols: { zh: '清空所有符号', en: 'Clear all symbols' },
  edClearConfirm: { zh: '再次点击确认清空', en: 'Click again to confirm' },

  // ---------- 编辑器：题板外符号组 ----------
  edGroupsEmpty: { zh: '选择一个符号工具，再点击「新建符号组」', en: 'Pick a symbol tool, then click "New group"' },
  edAddGroup: { zh: '新建符号组', en: 'New group' },
  edAddGroupHint: { zh: '请先选择一个符号工具（方块/八角星/三角形/骨牌/消除）', en: 'Pick a symbol tool first (square/star/triangle/polyomino/cancellation)' },
  edAddSymbolToGroup: { zh: '按当前工具配置添加一个符号', en: 'Add a symbol built from the current tool' },
  edGroupN: { zh: '组 {n}', en: 'Group {n}' },
  edDeleteGroup: { zh: '删除该组', en: 'Delete group' },
  edDeleteSymbol: { zh: '删除该符号', en: 'Delete symbol' },

  // ---------- 编辑器：保存 / 关卡库 / 导入导出 ----------
  edSaveModalTitle: { zh: '保存到关卡库', en: 'Save to library' },
  edSaveModalHint: { zh: '起个名字，关卡保存在浏览器本地，可在关卡库里随时打开', en: 'Name it; it is stored locally and can be reopened from the library' },
  edSaveConfirm: { zh: '保存', en: 'Save' },
  edCancel: { zh: '取消', en: 'Cancel' },
  edOk: { zh: '确定', en: 'OK' },
  edErrEmpty: { zh: '名称不能为空', en: 'Name cannot be empty' },
  edErrWhitespace: { zh: '名称不能包含空格', en: 'Name cannot contain spaces' },
  edErrPreset: { zh: '不能与预设关卡同名', en: 'Cannot use a preset puzzle name' },
  edErrTaken: { zh: '已有同名自制关卡', en: 'A custom puzzle with this name exists' },
  edLibTitle: { zh: '关卡库', en: 'Puzzle Library' },
  edLibCount: { zh: '{n} 个自制关卡', en: '{n} custom puzzles' },
  edLibEmpty: { zh: '还没有自制关卡，先在编辑器里保存一个吧', en: 'No custom puzzles yet — save one from the editor first' },
  edLibOpen: { zh: '打开', en: 'Open' },
  edLibRename: { zh: '重命名', en: 'Rename' },
  edLibDuplicate: { zh: '复制', en: 'Duplicate' },
  edLibDelete: { zh: '删除', en: 'Delete' },
  edLibDuplicateSuffix: { zh: '副本', en: 'copy' },
  edLibBest: { zh: '最高 {s} 分', en: 'Best {s}' },
  edLibUnsolved: { zh: '未解', en: 'Unsolved' },
  edIeTitle: { zh: '导入 / 导出', en: 'Import / Export' },
  edIeExport: { zh: '导出', en: 'Export' },
  edIeImport: { zh: '导入', en: 'Import' },
  edIeExportHintJson: { zh: '复制下方 JSON，或下载为文件', en: 'Copy the JSON below, or download it as a file' },
  edIeExportHintTs: { zh: '可直接粘贴进 src/presets/index.ts', en: 'Paste straight into src/presets/index.ts' },
  edIeCopyCurrent: { zh: '复制当前关卡', en: 'Copy current' },
  edIeCopyAll: { zh: '复制全部自制关卡（{n}）', en: 'Copy all custom puzzles ({n})' },
  edIeDownload: { zh: '下载文件', en: 'Download' },
  edIeImportHint: { zh: '粘贴 JSON：单个对象载入画布（未保存），数组全部保存进关卡库', en: 'Paste JSON: a single object loads onto the canvas (unsaved); an array saves every puzzle to the library' },
  edIeImportPlaceholder: { zh: '粘贴单个关卡或关卡数组 JSON…', en: 'Paste a puzzle or an array of puzzles as JSON…' },
  edIeImportBtn: { zh: '导入', en: 'Import' },
  edIeBadJson: { zh: 'JSON 解析失败：{msg}', en: 'Invalid JSON: {msg}' },
  edIeImportMany: { zh: '已导入 {n} 个关卡', en: 'Imported {n} puzzles' },
  edIeImportErrors: { zh: '有 {n} 项未导入：', en: '{n} items skipped:' },
  edIeErrItem: { zh: '第 {n} 项：{msg}', en: 'Item {n}: {msg}' },
  edIeErrPresetTitle: { zh: '「{t}」与预设关卡同名', en: '"{t}" clashes with a preset title' },
  edIeCopied: { zh: '已复制', en: 'Copied' },
  edIeCopyFailed: { zh: '复制失败，请手动全选复制', en: 'Copy failed — select all and copy manually' },
  edIeErr_title: { zh: '缺少标题', en: 'missing title' },
  edIeErr_size: { zh: '网格尺寸必须是 1–8 的整数', en: 'grid size must be integers 1–8' },
  edIeErr_starts: { zh: '起点数据不合法', en: 'invalid starts' },
  edIeErr_ends: { zh: '出口数据不合法', en: 'invalid ends' },
  edIeErr_symbols: { zh: '符号数据不合法', en: 'invalid symbols' },
  edIeErr_symmetry: { zh: '对称模式不合法', en: 'invalid symmetry' },
  edIeErr_json: { zh: '不是有效的谜题对象', en: 'not a valid puzzle object' },

  // ---------- 设置界面 ----------
  back: { zh: '返回', en: 'Back' },
  setDisplay: { zh: '显示', en: 'Display' },
  setSave: { zh: '存档', en: 'Save Data' },
  setTimerSettings: { zh: '计时器', en: 'Timer' },
  setTimerShow: { zh: '显示', en: 'Show' },
  setTimerHide: { zh: '隐藏', en: 'Hide' },
  setOn: { zh: '开', en: 'On' },
  setOff: { zh: '关', en: 'Off' },
  setSlots: { zh: '存档槽', en: 'Save Slots' },
  setSlotN: { zh: '存档槽 {n}', en: 'Slot {n}' },
  setSlotSummary: { zh: '总分 {score} · 已解 {solved} 题', en: 'Total {score} · {solved} solved' },
  setSlotTime: { zh: '用时 {t}', en: 'Time {t}' },
  setSlotSwitch: { zh: '切换', en: 'Switch' },
  setSlotDelete: { zh: '删除', en: 'Delete' },
  setSlotDeleteConfirm: { zh: '确定删除存档槽 {n} 的全部进度吗？此操作不可恢复。', en: 'Delete all progress in slot {n}? This cannot be undone.' },
  setImportSave: { zh: '导入存档', en: 'Import Save' },
  setImportConfirm: { zh: '导入 {score} 分、已解 {solved} 题到存档槽 {n}：将覆盖该槽现有进度并切换到该槽。确定吗？', en: 'Import {score} points, {solved} solved into slot {n}: its current progress will be overwritten and you will switch to it. Continue?' },
  setImportNoChecksum: { zh: '文件没有校验位，未校验', en: 'No checksum line in the file' },
  setImportBadLines: { zh: '{n} 行无法解析，将跳过', en: '{n} lines cannot be parsed and will be skipped' },
  setImportErrChecksum: { zh: '校验位不匹配，文件可能已损坏或被修改', en: 'Checksum mismatch — the file may be corrupted or modified' },
  setImportErrFormat: { zh: '文件里没有可解析的存档记录', en: 'No valid save records found in the file' },
  setImportErrEmpty: { zh: '文件是空的', en: 'The file is empty' },
  setImportErrRead: { zh: '读取文件失败', en: 'Failed to read the file' },
  setResetTimer: { zh: '重置计时器', en: 'Reset Timer' },
  setResetTimerConfirm: { zh: '计时器将归零，并在再次解出第 0 题后重新开始计时（总分已满 675 时会立即停表）。确定吗？', en: 'The timer will reset to zero and restart after solving puzzle 0 again (it stops immediately if the total is already 675). Continue?' },
} as const;

export type StringKey = keyof typeof STRINGS;

export function t(key: StringKey, params?: Record<string, string | number>): string {
  let s: string = STRINGS[key][current];
  if (params) {
    for (const k of Object.keys(params)) {
      s = s.replaceAll(`{${k}}`, String(params[k]));
    }
  }
  return s;
}
