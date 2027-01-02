---
paths:
  - "web/src/**/*.tsx"
  - "web/src/theme.css"
  - "web/src/index.css"
  - "web/src/i18n/**"
---

# 界面和中英文

- 主网站和剧本工坊在 1240 宽以上、用鼠标的是电脑版（`ui/desktop.ts` 的 `useDesktop`）：左侧导航，剧本库、角色大全左边列表右边详情，悬停和滚动条的样式在 `home/desktop.css`，只管 `.desk` 里面。手机和 iPad 的排法不跟着动。
- 玩家页的电脑版（普通房间和 AI 说书共用 `player/SeatDock.tsx`）：右边固定一栏放私信、群聊、笔记、玩家、角色，就是手机那几页不传 `onClose`。所以这几页的 `onClose` 是可选的，没有时不画关闭按钮、不写 `useBackLayer`；里面判断窄不窄用 `useCompact`（认得右边那栏），弹层用 `useScreenCompact`。教程里不开这一栏。
- 改版、画图先出截图给用户看，先手机（375 宽），再大屏。不要往最早参考的那个 iPad app 靠。
- 浅色是中性浅灰底、白卡片，深色是纯黑底加不带色偏的深灰卡片，系统圆体。只有标题和要强调的字加粗（`ui/kit.tsx` 统一减了一档）。深色下浮在页面上的面板、菜单、弹框加 `st-raised`，不然和背后分不开。选中、主要按钮、强调色一律黑白，按钮和卡片都没有框。酒红、暗金、暖铜、蓝绿、粗黑框、整块饱和的阵营色用户都不要。
- 阵营色只用在字、细框和浅底，从 `game/teams.ts` 拿。爪牙橙、恶魔深酒红，别再调近。浅色在 `ui/lightVars.ts`、`ai/RecapStory.tsx`、各张分享图里各另写了一份，要一起改。
- 返回、关闭、选项菜单用 `ui/ActionSheet.tsx` 的 `BackBar`、`RoundButton`、`CloseButton`、`ActionSheet`，开关用 `SwitchRow`。自己画的关闭按钮加 `data-close`，说书人在电脑上按 Esc、数字键（`town/shortcuts.tsx`）靠它关。
- 大块功能用到才下载：说书人页 `ui/lazyPart.tsx`，玩家页 `player/lazyParts.tsx`。读取中和断网用 `ui/LoadState.tsx`。
- 主网站、玩家页里盖在同一个网址上的层，都要写 `useBackLayer`（`ui/backLayer.ts`），滑动返回才只退一层。点进去的页面用 `useCoverTabs`（`home/tabBar.ts`）收起底栏。
- 要输中文的框用 `ui/PlainTextArea`，截长度用它的 `maxLength`，别在 onChange 里改内容，iPhone 拼字会断。
- 行内文字调淡用 `color-mix(in srgb, currentColor 60%, transparent)`，别用 `opacity`，Safari 会裁掉加粗字的最右一笔。
- 中英文：变量 `t('{n}号', { n })`，单复数 `{n:game|games}`，同一句中文要两种英文写 `t('角色能力##顶栏')`，故意不翻的行尾写 `// i18n-ignore`。剧本 JSON、AI 提示词、`game/builtins.ts` 不翻，存下来或拿来比较的值只在显示时翻。中转的错误文字翻在 `en/relay.ts`。
- 会存成图的界面（年度总结、结算图、战绩图、复盘长图）外圈和光晕不用 `box-shadow`，iPhone 存图会画偏，用真的圆环、渐变或 `outline`。
