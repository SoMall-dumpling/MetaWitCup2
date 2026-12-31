/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Download, Upload, Trash2, TimerReset } from 'lucide-react';
import {
  getAllSlotSummaries,
  SlotSummary,
  getActiveSlot,
  setActiveSlot,
  deleteSlot,
  exportSaveText,
  parseSaveText,
  computeImportSummary,
  writeImportToSlot,
  clearSlotTimer,
} from '../utils/storage';
import { PRESET_PUZZLES } from '../presets';
import { t, useLang, setLang, Lang, StringKey } from '../utils/i18n';
import { useTheme, setTheme, Theme } from '../utils/theme';

// 制作人员栏目：六个副标题，人名显示在副标题下方；namesEn 为该栏目在英文下的名字
// （未提供时沿用中文名单）。测试者按首字母排序（英文在前，中文按拼音）
const CREDIT_SECTIONS: Array<{ key: StringKey; names: string[]; namesEn?: string[] }> = [
  { key: 'creditsPlanning', names: ['小汤圆'], namesEn: ['SoMall-dumpling'] },
  { key: 'creditsDev', names: ['Deepseek'] },
  { key: 'creditsPuzzle', names: ['小汤圆'], namesEn: ['SoMall-dumpling'] },
  { key: 'creditsVisual', names: ['小汤圆'], namesEn: ['SoMall-dumpling'] },
  {
    key: 'creditsTesters',
    names: [
      'alith',
      'Alxv',
      'flâneur',
      'glass',
      'Lazy_Labs',
      'Lion Almighty',
      'Pioooooo',
      'Porridge',
      'seleclipse',
      'Smalive',
      '玻璃瓶里的猫',
      '小大圣',
      '御龙之影',
      '怎苏昂',
    ],
  },
  {
    key: 'creditsThanks',
    names: ['NOVA丶大头力 提供赞助', 'Alith 提供赞助', 'xxuurruuii 提供体验优化'],
    namesEn: ["NOVA丶大头力's sponsorship", "Alith's sponsorship", "xxuurruuii's QoL optimization"],
  },
];

const fmtClock = (sec: number): string => {
  const s = Math.max(0, Math.floor(sec));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
};

// 分段开关（与语言/主题切换同款样式）：
// tone=on 选中为琥珀黄；tone=off 选中为灰色（slate 变量随主题自动翻转，亮/暗色各自成立）
const Segmented: React.FC<{
  options: Array<{ id: string; label: string; selected: boolean; tone: 'on' | 'off' }>;
  onSelect: (id: string) => void;
}> = ({ options, onSelect }) => (
  <div className="flex gap-1 rounded-lg bg-slate-800 p-1">
    {options.map((o) => (
      <button
        key={o.id}
        onClick={() => onSelect(o.id)}
        className={`rounded-md px-3 py-1 text-sm font-semibold transition-colors ${
          o.selected
            ? o.tone === 'on'
              ? 'bg-amber-400 text-slate-950'
              : 'bg-slate-600 text-slate-100'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        {o.label}
      </button>
    ))}
  </div>
);

interface SettingsOverlayProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  timerHidden: boolean;
  onToggleTimerHidden: () => void;
  onSlotChanged: () => void; // 切换/删除/导入/重置后通知 App 就地刷新当前槽进度
  onClose: () => void;
}

// 设置界面：覆盖在选关地图之上。两列布局：左列显示（语言/主题/音效/计时器），
// 右列存档（存档槽：每槽一行，行内完成 切换/导出/导入/删除），下方制作人员。
// 打开期间按下 Esc 只关闭本界面（地图层保持打开）
export const SettingsOverlay: React.FC<SettingsOverlayProps> = ({
  soundEnabled,
  onToggleSound,
  timerHidden,
  onToggleTimerHidden,
  onSlotChanged,
  onClose,
}) => {
  const lang = useLang(); // 语言切换时重渲染本界面文案
  const theme = useTheme(); // 主题切换时重渲染切换按钮选中态
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importSlotRef = useRef<number>(getActiveSlot());
  const [slots, setSlots] = useState<SlotSummary[]>(() => getAllSlotSummaries());
  const activeSlot = getActiveSlot();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // 槽数据变化后就地刷新：摘要列表重算 + 通知 App 同步进度状态（不整页刷新，留在设置界面）
  const refresh = () => {
    setSlots(getAllSlotSummaries());
    onSlotChanged();
  };

  // 导出指定槽的存档（savegame.save / savegame-slotN.save）
  const handleSlotExport = (slot: number) => {
    const content = exportSaveText(slot);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = slot === activeSlot ? 'savegame.save' : `savegame-slot${slot}.save`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // 点击某槽的「导入」：记住目标槽并打开文件选择框
  const handleSlotImportClick = (slot: number) => {
    importSlotRef.current = slot;
    fileInputRef.current?.click();
  };

  // 导入存档到指定槽：读文件 → 校验 → 展示摘要并确认 → 覆盖该槽并切换过去 → 刷新
  const handleImportFile = async (file: File, slot: number) => {
    try {
      const text = await file.text();
      const res = parseSaveText(text);
      if (!res.ok) {
        window.alert(
          res.error === 'checksum'
            ? t('setImportErrChecksum')
            : res.error === 'empty'
              ? t('setImportErrEmpty')
              : t('setImportErrFormat')
        );
        return;
      }
      const summary = computeImportSummary(res.parsed, PRESET_PUZZLES);
      const lines = [
        t('setImportConfirm', {
          score: summary.totalScore,
          solved: summary.solved.length,
          n: slot,
        }),
      ];
      if (!res.parsed.hasChecksum) lines.push(t('setImportNoChecksum'));
      if (res.parsed.badLines.length > 0) {
        lines.push(t('setImportBadLines', { n: res.parsed.badLines.length }));
      }
      if (!window.confirm(lines.join('\n'))) return;
      writeImportToSlot(slot, summary, res.parsed.logText);
      setActiveSlot(slot);
      refresh();
    } catch {
      window.alert(t('setImportErrRead'));
    }
  };

  // 点击非当前存档槽即切换（无确认弹窗，切换后留在设置界面）
  const handleSlotSwitch = (n: number) => {
    if (n === activeSlot) return;
    setActiveSlot(n);
    refresh();
  };

  const handleSlotDelete = (n: number) => {
    if (!window.confirm(t('setSlotDeleteConfirm', { n }))) return;
    deleteSlot(n);
    refresh();
  };

  const handleResetTimer = () => {
    if (!window.confirm(t('setResetTimerConfirm'))) return;
    clearSlotTimer();
    refresh();
  };

  const cardCls =
    'flex h-20 items-center justify-between rounded-2xl border border-slate-700 bg-slate-900/90 px-6 shadow-lg';
  const sectionCls = 'px-1 text-xs font-bold uppercase tracking-widest text-slate-500';
  const slotIconBtnCls =
    'flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 text-slate-300 transition-colors hover:border-slate-500 hover:bg-slate-600/50 hover:text-slate-100';
  const slotDeleteBtnCls =
    'flex h-7 w-7 items-center justify-center rounded-lg border border-red-500/60 text-red-400 transition-colors hover:border-red-400 hover:bg-red-500/25';

  return (
    <div className="fixed inset-0 z-[90] flex flex-col items-center overflow-y-auto bg-slate-950 select-none">
      {/* 返回按钮（左上角：与地图上的设置按钮同款同尺寸，仅符号；fixed 使滚动时保持可见） */}
      <button
        onClick={onClose}
        aria-label={t('back')}
        className="fixed left-4 top-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-600 bg-slate-800/90 text-slate-200 shadow-lg backdrop-blur-sm transition-colors hover:border-amber-400 hover:text-amber-300 md:h-24 md:w-24"
      >
        <ChevronLeft className="h-8 w-8 md:h-14 md:w-14" strokeWidth={2.5} />
      </button>

      <div className="mt-24 w-full max-w-5xl px-6 pb-10 md:mt-32">
        {/* 两列：左「显示」 / 右「存档」 */}
        <div className="grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">
          {/* ============ 左列：显示 ============ */}
          <div className="flex flex-col gap-3">
            <div className={sectionCls}>{t('setDisplay')}</div>

            {/* 中英切换 */}
            <div className={cardCls}>
              <span className="text-xl font-semibold text-slate-100">语言 / Language</span>
              <div className="flex gap-1 rounded-lg bg-slate-800 p-1">
                {(['zh', 'en'] as Lang[]).map((l) => (
                  <button
                    key={l}
                    onClick={() => setLang(l)}
                    className={`rounded-md px-3 py-1 text-sm font-semibold transition-colors ${
                      lang === l
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {l === 'zh' ? '中文' : 'English'}
                  </button>
                ))}
              </div>
            </div>

            {/* 暗色/亮色主题切换（玩家优化版方案：暗色为默认） */}
            <div className={cardCls}>
              <span className="text-xl font-semibold text-slate-100">{t('theme')}</span>
              <div className="flex gap-1 rounded-lg bg-slate-800 p-1">
                {(['dark', 'light'] as Theme[]).map((th) => (
                  <button
                    key={th}
                    onClick={() => setTheme(th)}
                    className={`rounded-md px-3 py-1 text-sm font-semibold transition-colors ${
                      theme === th
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t(th === 'dark' ? 'themeDark' : 'themeLight')}
                  </button>
                ))}
              </div>
            </div>

            {/* 音效：关/开（关：灰色选中态；开在右侧） */}
            <div className={cardCls}>
              <span className="text-xl font-semibold text-slate-100">{t('sound')}</span>
              <Segmented
                options={[
                  { id: 'off', label: t('setOff'), selected: !soundEnabled, tone: 'off' },
                  { id: 'on', label: t('setOn'), selected: soundEnabled, tone: 'on' },
                ]}
                onSelect={(id) => {
                  const want = id === 'on';
                  if (want !== soundEnabled) onToggleSound();
                }}
              />
            </div>

            {/* 计时器：隐藏/显示（隐藏：灰色选中态；显示在右侧，默认显示）+ 重置计时器（小按钮） */}
            <div className={cardCls}>
              <div className="flex items-center gap-2.5">
                <span className="text-xl font-semibold text-slate-100">{t('setTimerSettings')}</span>
                <button
                  onClick={handleResetTimer}
                  className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-xs font-semibold text-slate-400 transition-colors hover:border-amber-400 hover:text-amber-300"
                >
                  <TimerReset className="h-3.5 w-3.5" />
                  {t('setResetTimer')}
                </button>
              </div>
              <Segmented
                options={[
                  { id: 'hide', label: t('setTimerHide'), selected: timerHidden, tone: 'off' },
                  { id: 'show', label: t('setTimerShow'), selected: !timerHidden, tone: 'on' },
                ]}
                onSelect={(id) => {
                  const wantHidden = id === 'hide';
                  if (wantHidden !== timerHidden) onToggleTimerHidden();
                }}
              />
            </div>
          </div>

          {/* ============ 右列：存档 ============ */}
          <div className="flex flex-col gap-3">
            <div className={sectionCls}>{t('setSave')}</div>

            {/* 存档槽列表：每槽一行，行内完成 切换 / 导出 / 导入 / 删除。
                卡片弹性撑满右列（与左列「显示」等高，两列底边对齐），各行随之等分伸展 */}
            <div className="flex flex-1 flex-col rounded-2xl border border-slate-700 bg-slate-900/90 p-4 shadow-lg">
              <div className="mb-2 px-1 text-sm font-semibold text-slate-300">{t('setSlots')}</div>
              <div className="flex flex-1 flex-col gap-2">
                {slots.map((s) => (
                  <div
                    key={s.slot}
                    onClick={() => {
                      if (!s.active) handleSlotSwitch(s.slot);
                    }}
                    title={s.active ? undefined : t('setSlotSwitch')}
                    className={`flex flex-1 items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                      s.active
                        ? 'border-amber-400/60 bg-amber-500/10'
                        : 'cursor-pointer border-slate-800 bg-slate-950/50 hover:border-slate-600 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-100">
                        {t('setSlotN', { n: s.slot })}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400">
                        {t('setSlotSummary', { score: s.totalScore, solved: s.solvedCount })}
                        {s.timerElapsedSec != null && (
                          <> · {t('setSlotTime', { t: fmtClock(s.timerElapsedSec) })}</>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSlotExport(s.slot);
                        }}
                        title={t('exportSave')}
                        aria-label={t('exportSave')}
                        className={slotIconBtnCls}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSlotImportClick(s.slot);
                        }}
                        title={t('setImportSave')}
                        aria-label={t('setImportSave')}
                        className={slotIconBtnCls}
                      >
                        <Upload className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSlotDelete(s.slot);
                        }}
                        title={t('setSlotDelete')}
                        aria-label={t('setSlotDelete')}
                        className={slotDeleteBtnCls}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 隐藏的文件选择框：目标槽由 handleSlotImportClick 写入 importSlotRef */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".save,.txt,text/plain"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void handleImportFile(file, importSlotRef.current);
              }}
            />
          </div>
        </div>

        {/* 制作人员：标题 + 六个栏目（多列排布） */}
        <div className="mt-10 flex flex-col items-center gap-6 pb-10">
          <div className="text-3xl font-black text-slate-100">{t('credits')}</div>
          <div className="grid w-full grid-cols-2 gap-x-8 gap-y-6 md:grid-cols-3">
            {CREDIT_SECTIONS.map((s) => {
              const names = lang === 'en' && s.namesEn ? s.namesEn : s.names;
              return (
                <div key={s.key} className="flex flex-col items-center gap-1 text-center">
                  <div className="text-lg font-bold text-slate-300">{t(s.key)}</div>
                  {names.length > 0 && (
                    <div
                      className={
                        names.length > 6
                          ? 'grid grid-cols-2 gap-x-4 gap-y-0.5 text-base text-slate-400'
                          : 'flex flex-col items-center gap-0.5 text-base text-slate-400'
                      }
                    >
                      {names.map((n) => (
                        <div key={n}>{n}</div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
