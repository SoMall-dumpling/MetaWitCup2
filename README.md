# MetaWitCup2

这是一个基于《见证者》*The Witness* 的饭制游戏，基于原游戏的四大规则，探索它们在一个特殊的元计分规则下的表现。

## 游玩

- 在线：https://somall-dumpling.github.io/MetaWitCup2/ · [English](https://somall-dumpling.github.io/MetaWitCup2/MetaWitCup2_en.html)
- 单文件下载：[MetaWitCup2.html](MetaWitCup2.html)（中文默认）· [MetaWitCup2_en.html](MetaWitCup2_en.html)（英文默认）
  下载后双击即玩，不需要服务器；游戏内设置随时可切换中英文。

全游戏共 5 章 52 题，1~4 章分别探索元机制与见证者中某个符号的碰撞，5 章则是理解各个符号的运作逻辑后的进阶练习。满分为 675 分。

## 编辑器

右下角可切换解谜模式与编辑模式。编辑模式支持最大 8×8 题板，除四个基础符号之外还支持抗体、路径点。制作的关卡可以导出，或保存在本地反复游玩。

## 设置与存档

设置里有语言、主题、音效、计时器（显示/隐藏与重置）；存档有 4 个本地存档槽，每个槽可导出、导入、删除。

## 比赛结果

比赛已结束。仅 02:00:00 内解出的题目计分；达到 675 后按剩余完整分钟每分 +10。
最终排名：[比赛排名.md](比赛排名.md) · [比赛排名.xlsx](比赛排名.xlsx)

## 构建

```bash
npm install
npm run dev        # 本地开发（vite，端口 3000）
npm run package    # 生成单文件 MetaWitCup2.html
npm run sync-docs  # 同步单文件到 docs/（GitHub Pages 发布目录）
npm run score      # 可选：从 MetaWitCup2Saves/ 重新生成比赛排名
```

英文版：把 `src/utils/i18n.ts` 的默认语言改为 `'en'`、`index.html` 的 `<title>` 改为 `MetaWitCup2`，`npm run package` 后把 `MetaWitCup2.html` 复制为 `MetaWitCup2_en.html`，改回后再打包一次。

制作人员见游戏内 设置 → 制作人员。License：[Apache-2.0](LICENSE)

---

## English

A fan-made game based on *The Witness*. Built on the original game's four core rules, it explores how they behave under a special meta-scoring rule.

### Play

- Online: https://somall-dumpling.github.io/MetaWitCup2/MetaWitCup2_en.html · [中文](https://somall-dumpling.github.io/MetaWitCup2/)
- Single-file download: [MetaWitCup2_en.html](MetaWitCup2_en.html) (English default) · [MetaWitCup2.html](MetaWitCup2.html) (Chinese default)
  Double-click to play — no server needed; the language can be switched anytime in Settings.

52 puzzles across 5 chapters. Chapters 1–4 each explore the interaction between the meta mechanic and one of the Witness symbols; chapter 5 is advanced practice once you understand how every symbol works. Maximum score: 675.

### Editor

Switch between Solve Mode and Edit Mode in the bottom-right corner. The editor supports boards up to 8×8 and, besides the four base symbols, also supports cancellation and path dots. Puzzles you make can be exported, or saved locally to play again and again.

### Settings & Saves

Settings include language, theme, sound, and the timer (show/hide, reset); there are 4 local save slots, each of which can be exported, imported, or deleted.

### Competition Results

The competition has ended. Only puzzles solved within 02:00:00 count; after reaching 675, each full remaining minute adds +10.
Final standings: [比赛排名.md](比赛排名.md) · [比赛排名.xlsx](比赛排名.xlsx)

### Build

```bash
npm install
npm run dev        # local dev server (vite, port 3000)
npm run package    # build the single-file MetaWitCup2.html
npm run sync-docs  # copy the single files into docs/ (GitHub Pages)
npm run score      # optional: regenerate standings from MetaWitCup2Saves/
```

English build: change the default language in `src/utils/i18n.ts` to `'en'` and the `<title>` in `index.html` to `MetaWitCup2`, run `npm run package`, copy `MetaWitCup2.html` to `MetaWitCup2_en.html`, then revert and package once more.

Credits are in-game under Settings → Credits. License: [Apache-2.0](LICENSE)
