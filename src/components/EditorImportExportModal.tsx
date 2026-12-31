/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { PuzzleDefinition } from '../types/puzzle';
import { t, useLang, StringKey } from '../utils/i18n';
import { puzzleToTsLiteral, puzzlesToTsLiteral } from '../utils/tsLiteral';
import { ImportSingleResult, ImportManyResult, ImportItemError } from '../utils/puzzleEdit';
import { Copy, Download, Upload, X } from 'lucide-react';

interface EditorImportExportModalProps {
  open: boolean;
  puzzle: PuzzleDefinition;
  customPuzzles: PuzzleDefinition[];
  onClose: () => void;
  onImportSingle: (raw: unknown) => ImportSingleResult;
  onImportMany: (items: unknown[]) => ImportManyResult;
}

// 复制到剪贴板（失败时退回 execCommand）
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function downloadText(filename: string, text: string, mime: string): void {
  try {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error('Download failed', err);
  }
}

// 导入错误 → 展示文案
function describeImportError(err: ImportItemError): string {
  if (err.code === 'preset') return t('edIeErrPresetTitle', { t: err.title });
  if (err.code === 'invalid') {
    return err.errors.map((c) => t(`edIeErr_${c}` as StringKey)).join('; ');
  }
  return t(err.code === 'empty' ? 'edErrEmpty' : 'edErrWhitespace');
}

// 谜题数据导入 / 导出弹窗：JSON / TS 字面量导出（复制、下载），JSON 导入（单个进画布、数组入库）
export const EditorImportExportModal: React.FC<EditorImportExportModalProps> = ({
  open,
  puzzle,
  customPuzzles,
  onClose,
  onImportSingle,
  onImportMany,
}) => {
  useLang();
  const [fmt, setFmt] = useState<'json' | 'ts'>('json');
  const [importText, setImportText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [copied, setCopied] = useState<'current' | 'all' | null>(null);

  // 关闭时清空导入区
  useEffect(() => {
    if (!open) {
      setImportText('');
      setFeedback(null);
      setErrors([]);
      setCopied(null);
    }
  }, [open]);

  if (!open) return null;

  const currentText =
    fmt === 'ts' ? puzzleToTsLiteral(puzzle) : JSON.stringify(puzzle, null, 2);
  const allText =
    fmt === 'ts' ? puzzlesToTsLiteral(customPuzzles) : JSON.stringify(customPuzzles, null, 2);

  const doCopy = async (which: 'current' | 'all') => {
    const ok = await copyText(which === 'current' ? currentText : allText);
    if (ok) {
      setCopied(which);
      setTimeout(() => setCopied(null), 2000);
    } else {
      setFeedback(t('edIeCopyFailed'));
    }
  };

  const doDownload = () => {
    const safeTitle = puzzle.title.replace(/[\\/:*?"<>|\s]+/g, '_') || 'puzzle';
    if (fmt === 'json') {
      downloadText(`${safeTitle}.json`, currentText, 'application/json;charset=utf-8');
    } else {
      downloadText(`${safeTitle}.ts`, currentText, 'text/plain;charset=utf-8');
    }
  };

  const handleImport = () => {
    setFeedback(null);
    setErrors([]);
    let parsed: unknown;
    try {
      parsed = JSON.parse(importText);
    } catch (err) {
      setFeedback(t('edIeBadJson', { msg: (err as Error).message }));
      return;
    }

    if (Array.isArray(parsed)) {
      const res = onImportMany(parsed);
      const errList = res.errors.map(({ index, error }) =>
        t('edIeErrItem', { n: index + 1, msg: describeImportError(error) })
      );
      if (errList.length > 0) {
        setErrors(errList);
        if (res.imported > 0) setFeedback(t('edIeImportMany', { n: res.imported }));
      } else {
        // 全部成功：关闭弹窗看结果
        onClose();
      }
      if (res.imported > 0) setImportText('');
    } else {
      const res = onImportSingle(parsed);
      if (res.ok) {
        onClose();
      } else {
        setErrors([describeImportError(res)]);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        {/* 头部 */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
          <span className="text-base font-bold text-slate-100">{t('edIeTitle')}</span>
          <button
            onClick={onClose}
            aria-label={t('edCancel')}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {/* 导出 */}
          <div className="mb-1 flex items-center justify-between">
            <span className="text-sm font-bold text-amber-300">{t('edIeExport')}</span>
            <div className="flex gap-1 rounded-lg bg-slate-800 p-1">
              <button
                onClick={() => setFmt('json')}
                className={`rounded-md px-3 py-1 text-xs font-semibold ${
                  fmt === 'json' ? 'bg-slate-950 text-slate-100' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                JSON
              </button>
              <button
                onClick={() => setFmt('ts')}
                className={`rounded-md px-3 py-1 text-xs font-semibold ${
                  fmt === 'ts' ? 'bg-slate-950 text-slate-100' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                index.ts
              </button>
            </div>
          </div>
          <p className="mb-2 text-xs text-slate-400">
            {fmt === 'ts' ? t('edIeExportHintTs') : t('edIeExportHintJson')}
          </p>
          <textarea
            rows={7}
            readOnly
            value={currentText}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-200 focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              onClick={() => doCopy('current')}
              className="flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
            >
              <Copy className="h-3.5 w-3.5" />
              {copied === 'current' ? t('edIeCopied') : t('edIeCopyCurrent')}
            </button>
            {customPuzzles.length > 0 && (
              <button
                onClick={() => doCopy('all')}
                className="flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-400/20 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-400/30"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied === 'all'
                  ? t('edIeCopied')
                  : t('edIeCopyAll', { n: customPuzzles.length })}
              </button>
            )}
            <button
              onClick={doDownload}
              className="flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              {t('edIeDownload')}
            </button>
          </div>

          {/* 导入 */}
          <div className="mt-5 border-t border-slate-800 pt-4">
            <div className="mb-1 text-sm font-bold text-amber-300">{t('edIeImport')}</div>
            <p className="mb-2 text-xs text-slate-400">{t('edIeImportHint')}</p>
            <textarea
              rows={5}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={t('edIeImportPlaceholder')}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-amber-400"
            />
            {feedback && <p className="mt-2 text-xs font-semibold text-emerald-400">{feedback}</p>}
            {errors.length > 0 && (
              <div className="mt-2 rounded-lg border border-red-900/60 bg-red-950/30 p-2">
                <p className="text-xs font-semibold text-red-400">
                  {t('edIeImportErrors', { n: errors.length })}
                </p>
                <ul className="mt-1 list-disc pl-4 text-xs text-red-300">
                  {errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="mt-3 flex justify-end gap-2">
              <button
                onClick={onClose}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-400 hover:text-slate-100"
              >
                {t('edCancel')}
              </button>
              <button
                onClick={handleImport}
                disabled={!importText.trim()}
                className="flex items-center gap-1 rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Upload className="h-3.5 w-3.5" />
                {t('edIeImportBtn')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
