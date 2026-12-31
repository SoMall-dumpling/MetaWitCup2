/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { PuzzleDefinition } from '../types/puzzle';
import { t, useLang, StringKey } from '../utils/i18n';
import { RenameResult } from '../utils/puzzleEdit';
import { X, Pencil, Copy, FolderOpen, Trash2, Check } from 'lucide-react';

interface LibraryItem {
  puzzle: PuzzleDefinition;
  bestScore?: number;
  solved: boolean;
}

interface EditorLibraryPanelProps {
  open: boolean;
  items: LibraryItem[];
  currentTitle: string;
  onClose: () => void;
  onOpen: (title: string) => void;
  onRename: (oldTitle: string, newTitle: string) => RenameResult;
  onDuplicate: (title: string) => void;
  onDelete: (title: string) => void;
}

const renameErrorKey = (code: 'empty' | 'whitespace' | 'preset' | 'taken'): StringKey =>
  code === 'empty'
    ? 'edErrEmpty'
    : code === 'whitespace'
      ? 'edErrWhitespace'
      : code === 'preset'
        ? 'edErrPreset'
        : 'edErrTaken';

// 自制关卡库抽屉：列出全部自制关卡，可打开 / 重命名 / 复制 / 删除
export const EditorLibraryPanel: React.FC<EditorLibraryPanelProps> = ({
  open,
  items,
  currentTitle,
  onClose,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
}) => {
  useLang();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameError, setRenameError] = useState<StringKey | null>(null);

  useEffect(() => {
    if (!open) {
      setRenaming(null);
      setRenameError(null);
    }
  }, [open]);

  if (!open) return null;

  const startRename = (title: string) => {
    setRenaming(title);
    setRenameDraft(title);
    setRenameError(null);
  };

  const confirmRename = () => {
    if (renaming == null) return;
    const res = onRename(renaming, renameDraft);
    if (res.ok) {
      setRenaming(null);
      setRenameError(null);
    } else {
      setRenameError(renameErrorKey(res.code));
    }
  };

  return (
    <div className="fixed inset-0 z-[70]" onClick={onClose}>
      <div
        className="absolute right-0 top-0 flex h-full w-full max-w-sm flex-col border-l border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 头部 */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-bold text-slate-100">{t('edLibTitle')}</span>
            <span className="text-xs text-slate-500">{t('edLibCount', { n: items.length })}</span>
          </div>
          <button
            onClick={onClose}
            aria-label={t('edCancel')}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 列表 */}
        <div className="flex-1 overflow-y-auto px-3 py-3">
          {items.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-500">
              {t('edLibEmpty')}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {items.map(({ puzzle, bestScore, solved }) => {
                const isCurrent = puzzle.title === currentTitle;
                const isRenaming = renaming === puzzle.title;
                return (
                  <div
                    key={puzzle.title}
                    className={`rounded-xl border p-2.5 ${
                      isCurrent
                        ? 'border-amber-400/60 bg-amber-500/10'
                        : 'border-slate-700 bg-slate-800/60'
                    }`}
                  >
                    {isRenaming ? (
                      <div>
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => {
                            setRenameDraft(e.target.value);
                            setRenameError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') confirmRename();
                            if (e.key === 'Escape') setRenaming(null);
                          }}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-400"
                        />
                        {renameError && (
                          <p className="mt-1 text-xs font-semibold text-red-400">{t(renameError)}</p>
                        )}
                        <div className="mt-2 flex justify-end gap-1.5">
                          <button
                            onClick={() => setRenaming(null)}
                            className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-400 hover:text-slate-100"
                          >
                            {t('edCancel')}
                          </button>
                          <button
                            onClick={confirmRename}
                            className="flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1 text-xs font-bold text-slate-950 hover:bg-amber-300"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {t('edOk')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-slate-100">
                            {puzzle.title}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-slate-500">
                            {puzzle.width}×{puzzle.height}
                          </span>
                          {solved && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {bestScore != null
                            ? t('edLibBest', { s: bestScore })
                            : t('edLibUnsolved')}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <button
                            onClick={() => onOpen(puzzle.title)}
                            className="flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-300"
                          >
                            <FolderOpen className="h-3.5 w-3.5" />
                            {t('edLibOpen')}
                          </button>
                          <button
                            onClick={() => startRename(puzzle.title)}
                            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-700 hover:text-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            {t('edLibRename')}
                          </button>
                          <button
                            onClick={() => onDuplicate(puzzle.title)}
                            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-700 hover:text-slate-100"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            {t('edLibDuplicate')}
                          </button>
                          <button
                            onClick={() => onDelete(puzzle.title)}
                            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-xs font-medium text-slate-400 transition-colors hover:bg-red-950/40 hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {t('edLibDelete')}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
