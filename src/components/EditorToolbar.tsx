/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { PuzzleDefinition } from '../types/puzzle';
import { t, useLang, StringKey } from '../utils/i18n';
import { sound } from '../utils/audio';
import { validateCustomTitle, SaveCustomResult } from '../utils/puzzleEdit';
import { CommitTextField } from './EditorFields';
import {
  Plus,
  Save,
  Trash2,
  Undo2,
  Redo2,
  Play,
  Library,
  FileJson,
} from 'lucide-react';

interface EditorToolbarProps {
  puzzle: PuzzleDefinition;
  isDirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  isCustom: boolean;
  onUpdatePuzzle: (updated: PuzzleDefinition) => void;
  onUndo: () => void;
  onRedo: () => void;
  onNew: () => void;
  onOpenLibrary: () => void;
  onSaveCustom: (name: string) => SaveCustomResult;
  onDeleteCurrent: () => void;
  onOpenDataModal: () => void;
  onPlaytest: () => void;
}

const btnBase =
  'flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors';
const btnDefault = `${btnBase} border border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-slate-100 disabled:opacity-40 disabled:cursor-not-allowed`;
const btnPrimary = `${btnBase} border border-amber-500/40 bg-amber-500/10 text-amber-300 font-semibold hover:bg-amber-500/20 disabled:opacity-40 disabled:cursor-not-allowed`;
const btnDanger = `${btnBase} border border-slate-700 bg-slate-800/80 text-slate-400 hover:text-red-400 hover:bg-red-950/30`;

const saveErrorKey = (code: 'empty' | 'whitespace' | 'preset'): StringKey =>
  code === 'empty' ? 'edErrEmpty' : code === 'whitespace' ? 'edErrWhitespace' : 'edErrPreset';

// 编辑器顶栏（单行）：文件操作（新建/关卡库/保存/另存为/删除/导入导出/分享）
// + 撤销重做 + 试玩 + 网格尺寸 + 标题/保存状态。
// 计分规则在右侧得分条上直接编辑；符号/工具在屏幕底部调色板（EditorPalette）
export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  puzzle,
  isDirty,
  canUndo,
  canRedo,
  isCustom,
  onUpdatePuzzle,
  onUndo,
  onRedo,
  onNew,
  onOpenLibrary,
  onSaveCustom,
  onDeleteCurrent,
  onOpenDataModal,
  onPlaytest,
}) => {
  useLang();
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveError, setSaveError] = useState<StringKey | null>(null);

  // 保存：当前题名合法则直接原名保存；否则走「另存为」弹窗
  const handleSaveClick = () => {
    const err = validateCustomTitle(puzzle.title);
    if (err) {
      setSaveName('');
      setSaveError(null);
      setShowSaveModal(true);
      return;
    }
    const res = onSaveCustom(puzzle.title);
    if (res.ok) sound.playTick(1.2);
  };

  const confirmSaveModal = () => {
    const res = onSaveCustom(saveName);
    if (res.ok) {
      setShowSaveModal(false);
      sound.playTick(1.2);
      return;
    }
    if (res.code === 'cancelled') return; // 覆盖确认被取消：留在弹窗
    setSaveError(saveErrorKey(res.code));
  };

  return (
    <div className="flex w-full flex-col px-2 md:px-4">
      {/* 单行顶栏 */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 pb-2 pl-20 md:pl-28">
        <button className={btnDefault} onClick={onNew} title={t('edNew')}>
          <Plus className="h-4 w-4" />
          <span>{t('edNew')}</span>
        </button>
        <button className={btnDefault} onClick={onOpenLibrary} title={t('edLibrary')}>
          <Library className="h-4 w-4" />
          <span>{t('edLibrary')}</span>
        </button>
        <button className={btnPrimary} onClick={handleSaveClick} title={t('edSave')}>
          <Save className="h-4 w-4" />
          <span>{t('edSave')}</span>
        </button>
        {isCustom && (
          <button className={btnDanger} onClick={onDeleteCurrent} title={t('edDelete')}>
            <Trash2 className="h-4 w-4" />
            <span>{t('edDelete')}</span>
          </button>
        )}
        <button className={btnDefault} onClick={onOpenDataModal} title={t('edData')}>
          <FileJson className="h-4 w-4" />
          <span>{t('edData')}</span>
        </button>

        <span className="mx-1 h-5 w-px bg-slate-700" />

        <button className={btnDefault} disabled={!canUndo} onClick={onUndo} title="Ctrl+Z">
          <Undo2 className="h-4 w-4" />
          <span>{t('edUndo')}</span>
        </button>
        <button className={btnDefault} disabled={!canRedo} onClick={onRedo} title="Ctrl+Shift+Z">
          <Redo2 className="h-4 w-4" />
          <span>{t('edRedo')}</span>
        </button>

        <span className="mx-1 h-5 w-px bg-slate-700" />

        <button className={btnPrimary} onClick={onPlaytest} title={t('edPlaytest')}>
          <Play className="h-4 w-4" />
          <span>{t('edPlaytest')}</span>
        </button>


        {/* 标题 + 保存状态 */}
        <div className="ml-auto flex items-center gap-2">
          <span
            className={`whitespace-nowrap text-xs font-semibold ${
              isDirty ? 'text-amber-400' : 'text-slate-500'
            }`}
          >
            {isDirty ? t('edDirty') : t('edSaved')}
          </span>
          <CommitTextField
            value={puzzle.title}
            onCommit={(v) => onUpdatePuzzle({ ...puzzle, title: v })}
            placeholder={t('edTitlePlaceholder')}
            title={t('edTitlePlaceholder')}
            className="w-32 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-semibold text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-400"
          />
        </div>
      </div>

      {/* 保存 / 另存为弹窗 */}
      {showSaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
            <h3 className="text-base font-bold text-slate-100 mb-1.5 flex items-center gap-2">
              <Save className="h-4 w-4 text-amber-400" />
              <span>{t('edSaveModalTitle')}</span>
            </h3>
            <p className="text-xs text-slate-400 mb-3">{t('edSaveModalHint')}</p>
            <input
              type="text"
              autoFocus
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-400"
              value={saveName}
              onChange={(e) => {
                setSaveName(e.target.value);
                setSaveError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') confirmSaveModal();
              }}
              placeholder={t('edTitlePlaceholder')}
            />
            {saveError && <p className="mt-1.5 text-xs font-semibold text-red-400">{t(saveError)}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setShowSaveModal(false)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-400 hover:text-slate-100"
              >
                {t('edCancel')}
              </button>
              <button
                onClick={confirmSaveModal}
                className="rounded-lg bg-amber-400 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
              >
                {t('edSaveConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
