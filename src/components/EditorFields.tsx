/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';

// 编辑器输入控件：均为本地草稿，失焦/回车才提交（避免逐键生成撤销记录）

// 隐藏数字输入框原生的上下微调箭头（[appearance:textfield] + 隐藏 webkit spin button）
const inputBaseCls =
  'rounded-md bg-slate-800/80 border border-slate-700 px-2 py-0.5 font-mono text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-400 disabled:opacity-40 disabled:cursor-not-allowed [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none';

export const NumberField: React.FC<{
  value: number | undefined;
  onCommit: (v: number | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  title?: string;
  className?: string;
}> = ({ value, onCommit, placeholder, disabled, title, className }) => {
  const [draft, setDraft] = useState(value == null ? '' : String(value));
  useEffect(() => {
    setDraft(value == null ? '' : String(value));
  }, [value]);
  const commit = () => {
    const raw = draft.trim();
    if (raw === '') {
      if (value !== undefined) onCommit(undefined);
      return;
    }
    const n = Number(raw);
    if (!Number.isFinite(n)) {
      setDraft(value == null ? '' : String(value));
      return;
    }
    const v = Math.max(0, Math.floor(n));
    if (v !== value) onCommit(v);
    setDraft(String(v));
  };
  return (
    <input
      type="number"
      min={0}
      step={1}
      title={title}
      disabled={disabled}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
      className={`${inputBaseCls} ${className ?? 'w-16 text-xs'}`}
    />
  );
};

// 骨牌块大小比例输入（0.04–0.5，默认 0.16）
export const RatioField: React.FC<{
  value: number | undefined;
  onCommit: (v: number | undefined) => void;
  placeholder?: string;
  title?: string;
  className?: string;
}> = ({ value, onCommit, placeholder, title, className }) => {
  const [draft, setDraft] = useState(value == null ? '' : String(value));
  useEffect(() => {
    setDraft(value == null ? '' : String(value));
  }, [value]);
  const commit = () => {
    const raw = draft.trim();
    if (raw === '') {
      if (value !== undefined) onCommit(undefined);
      return;
    }
    const n = Number(raw);
    if (!Number.isFinite(n)) {
      setDraft(value == null ? '' : String(value));
      return;
    }
    const v = Math.min(0.5, Math.max(0.04, Math.round(n * 100) / 100));
    if (v !== value) onCommit(v);
    setDraft(String(v));
  };
  return (
    <input
      type="number"
      min={0.04}
      max={0.5}
      step={0.01}
      title={title}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
      className={`${inputBaseCls} ${className ?? 'w-20 text-xs'}`}
    />
  );
};

// 文本输入：本地草稿，失焦/回车提交
export const CommitTextField: React.FC<{
  value: string;
  onCommit: (v: string) => void;
  placeholder?: string;
  title?: string;
  className?: string;
  allowEmpty?: boolean;
}> = ({ value, onCommit, placeholder, title, className, allowEmpty }) => {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    setDraft(value);
  }, [value]);
  const commit = () => {
    const v = draft.trim();
    if (v === '' && !allowEmpty) {
      setDraft(value);
      return;
    }
    if (v !== value) onCommit(v);
    else setDraft(value);
  };
  return (
    <input
      type="text"
      value={draft}
      title={title}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') setDraft(value);
      }}
      className={className}
    />
  );
};
