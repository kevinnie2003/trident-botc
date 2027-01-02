---
paths:
  - "web/src/{home,learn,tutorial,roles,screens,maker}/**"
  - "web/src/game/{scriptLibrary,librarySets,roleCatalog}.ts"
  - "web/public/**"
  - "web/vite.config.ts"
  - "relay/src/library.ts"
  - "tools/library/**"
---

# 主网站、剧本库、剧本工坊、离线

- `manifest.webmanifest` 的 `id` 不要改，改了装过的会变成另一个 app。
- 手机底栏是首页、剧本、对局、社区、我的。角色大全在“剧本”的标题上切换，战绩和说书记录只在“对局”。加一页要同时改 `SiteTopBar` 的 `PATHS`、`vite.config.ts` 的 `HOME_PAGES`、`sw.js` 的 `PAGES`。剧本库手机上一行三个。
- 社区是一条动态流（用户 2027-01-02 从两个方案里挑的）：白底、细线分开，不用一张张卡片、不用彩色标签，列表里就能点赞、报名。电脑上左边列表、右边帖子。图墙那个方案没选，别改回卡片。
- 根目录的 `sw.js` 范围盖住整个站，只处理主网站的路由，别的一律不碰。页面里用 `offline.ts` 的 `activeWorker(scope)`，不要用 `navigator.serviceWorker.ready`。
- 图标全站只有一个，源文件 `docs/icon/h-site.svg`，用 `tools/readme-images/icons.mjs` 导出。
- 手机首页整页是夜景（浅色模式也是，用户选的），颜色用 `home/nightParts.tsx` 的 `NIGHT_VARS`；钟楼、月亮画在 `home/TownNight.tsx`，月亮在钟楼右边、不被卡片挡住。玩家和说书人两块卡片一样显眼。
- 手机底栏是液态玻璃（`ui/glass.tsx`）。iPhone 的浏览器不认 `backdrop-filter` 里的 SVG 滤镜，写了会整块不模糊，所以边缘折射只给 Chrome。
- 首页的标题字体 `title.woff2` 切过字，改标题要重新切。
- 界面改了位置，新手教程（`tutorial/demo.ts`）圈的地方要跟着看一遍。规则教程强调这是逻辑游戏，不盘场外。
- 相克有两种写法（单独一条 `a jinxed`，和写在角色身上的 `jinxes`），读和写都要顾到。
- 百科只放链接，不搬内容：钟楼百科归集石和 TPI 所有，奥德赛百科是作者的语雀，都没写可以转载。百科出了新角色跑 `node tools/library/wiki.mjs`。
- 剧本图逐项对齐用户另一个仓库 botc-script-sheet 的 classic。有意不同的不要改回去：logo 放进标题区，夜晚图标大一些，没写作者就不写。
- 剧本库的“最新”按剧本发布的时间排（博物馆那一期的日期），过客、小鸭鸭的原创按第一次加进剧本库的时间。加了一批旧剧本以后要跑 `tools/library/dates.mjs`。
- 剧本库的“B站”按“钟楼剧本博物馆”那一期的点赞数排，没有的放最后。数字不会自己更新，导入新剧本时照 `tools/library/likes.mjs` 里写的更新一次。评论数拿不全，不用。
- 往剧本库加了一批剧本以后，跑一次 `tools/library/icons.mjs` 再部署中转。作者不同意公开的，删掉以后还要写进 `import.mjs` 的 `OLD`，不然再导入又回来了。
- 剧本库的“开过 N 局”只算结束了的局，开局不算。剧本评分只有登录了、用它玩完过一局的说书人和玩家能打，一人一票可以改，只公开平均分和人数。
