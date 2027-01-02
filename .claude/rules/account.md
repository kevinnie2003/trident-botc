---
paths:
  - "web/src/account/**"
  - "web/src/net/{account,accountSync,playDetail,playMetrics}.ts"
  - "web/src/game/{cloudSync,persistence,savedBy}.ts"
  - "relay/src/{accounts,accountRoutes}.ts"
---

# 账号、同步、战绩、成就

- 邮箱只发给本人，账号编号不给别的用户。好友看不到单局复盘和同桌是谁，要在中转里就不给，不能只在界面上藏。
- 旧的存档不能盖掉新的，没结束的不能盖掉结束了的。换了账号登录，另一个账号的局先问再传。
- 战绩按结束那一刻的座位记，结束后才坐下的不算。
- `playMetrics.ts` 加了新的项，把 `PERF_VERSION`、`HOSTED_VERSION` 加一，旧战绩才会重算。
- `achievements.ts`、`stats.ts` 中转也用，不能引用 React 和界面，算时间用 `localTime`。
- 成就达成一次就算，不记次数、不重复弹（用户 2026-12-28 定的）。达成百分比按所有有战绩的账号算，只给人数。
- 改了成就，在 `web` 跑 `npx vitest run -u` 更新 `docs/achievements.md`。分级的一律四级，门槛最多 100。加了角色成就要写进 `badgeLook.ts` 的 `TEAM_IDS`。
- 头像只能选 Q 版和像素；图标头像不再给选，还在用的人照常显示，画（`avatars.tsx`）和编号都不能删。装扮每个列表的顺序（`look.ts`，顺序就是存下的编号）不能改，只往后加。
- 装扮只有 Q 版和像素两种画风（用户 12-30 选的），同一套东西，可以随时换。过去的战绩都算解锁，不做限时的，没解锁的能试穿不能保存，中转存的时候再核对。
- 装扮分普通、稀有、史诗、传说（`lookRarity.ts`，按解锁难度算）。晒装扮的帖子和年度总结里存的是发的那一刻穿的，由中转填，不认网页发来的。
- 特效只在大图上动，列表里的小头像不动，夜里只有床和呼吸慢慢动，压得很暗。装扮那串字后面接着头像范围、头像框、动作、死亡、登场、提名、被提名、举手特效、床、名牌、气泡、MVP 舞台，以后加部位再往后接。聊天页不带装扮清单，按位置直接读气泡（`online/chatSkin.ts`）；名牌只换平时的底色，自己、死人、投票时的底色照旧；说书人的窗口里只换他自己的气泡，玩家发来的还用颜色区分私信和群聊。头像框有哪套传说就能戴哪个，另有几个由分级成就的最高一级送（`lookAwardFrames.ts`），穿什么都行，也能不戴，不算进解锁了几件。死后的样子不做成装扮，认不出是谁（用户定的）。按昵称画的宠物用 `POST /admin/users/<编号>/gift` 送给本人，别人靠抽。给所有人送碎片用 `POST /admin/users/<编号>/shards`，一批一个名字，不会重复给；新账号的那批叫 `welcome`。抽卡（`DrawPage.tsx`、动画 `DrawStage.tsx`）一直是暗底整屏，规则和卡池放第二层。用户 12-30 定的：不花钱、不限时、公开概率、有保底，成就解锁的装扮不进卡池。抽卡券的张数、概率、保底都在 `drawPool.ts`：新手 20 张，参加或主持一局 1 张，MVP 再加 1 张，成就 1 张、稀有的 2 张，上线前的局和成就也补。嫌抽不到时不送券，把碎片兑换调低、多做免费的，以前多花的碎片自动补差价（用户 12-31 定的）。
- 动作、死亡特效、登场特效免费的够多了，再加的都要抽、不加免费的；提名、被提名、举手特效、床和后面三样以免费和容易达成的成就为主，抽卡的稀有、史诗各一款；道具多数要抽，少数免费或靠成就，传说只留给整套（清单在 `look.ts`、`giftItems.ts`，画在 `lookMoves.ts`、`lookEffects.tsx`、`lookEffectsMore.tsx`、`NominateFx.tsx`、`RaiseFx.tsx`、`Bed.tsx`、`Plate.tsx`、`MvpArt.tsx`、`ui/GiftArt.tsx`、`GiftScenes.tsx`）；要解锁的道具、动作由中转核对，对局里能做的动作是免费的、换上的和解锁了的。搭配最多存 12 套，点一下直接换上。装扮页分两级：上面固定五大类（一屏放得下），下面是细分，获胜时演的就是他选的动作，不另外分一类（用户 2027-01-02 定的），以后加部位放进某一大类（`Wardrobe.tsx` 的 `NAV`）。
- 加装扮：`look.ts` 加一项、`lookArt.ts` 画 Q 版（传说套装每套六件，头像框、宠物另算；抽卡的画在 `lookPoolArt2.ts` 到 `lookPoolArt4.ts`、`lookSetArt2.ts`、`lookSetArt3.ts`、`lookVoltArt.ts`、`lookSetHair.ts`，很难的成就送的在 `lookAwardArt.ts`，重画过的史诗、传说在 `lookUpgradeArt.ts`；稀有度越高画得越要有气派，在夜景上一眼认得出；翅膀、手里的东西不能画出 0 到 200，登场时没有背景会被切平），跑 `node tools/looks/pixel.cjs` 生成像素版（脸在那个脚本里手画）；没用 `@c` 的衣服、帽子还要在 `lookTint.ts` 写主色，才能换色。
- 年度总结只算到开放那一刻，第一次打开时把定稿存进账号（`yearSaved.ts`），以后怎么改都不变；算错了用 `DELETE /admin/users/<编号>/year` 删掉重算。明年改 `REVIEW_YEAR`、`REVIEW_TUCKED`，往 `OPENS` 加一年（旧的别删），再改 `relay/wrangler.jsonc` 里那条 cron。
