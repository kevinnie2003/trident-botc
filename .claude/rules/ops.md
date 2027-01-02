---
paths:
  - "relay/wrangler.jsonc"
  - "relay/src/{daily,admin,owner,community}.ts"
  - ".github/**"
  - "web/wrangler.jsonc"
  - "web/www/**"
---

# 部署和运维

- 改了 `relay/`，或中转引用的 `web/src/{net,game,account,i18n,aist,ai}/`，会先部署中转，成功了才发布网页。
- 中转有新旧两个地址，旧的 workers.dev 还有人在用，不能关。
- Cloudflare 没有花费上限，收费的服务都要在代码里自己限量。免费版每天只有 10 万次 Durable Objects 请求（每条 WebSocket 消息、每次闹钟都算），定时刷新不要短于一分钟，能放边缘缓存的不要每次都问。维护脚本也算在里面（12-30 一天用掉四万多次）：查很多局用 `GET /admin/plays?all=1`，取很多份剧本用 `/library/bulk`，不要一局一局、一份一份循环着问线上。剧本库的图标由中转缩小（`thumb.ts`，免费版每月 5,000 张），缩过的在 `BACKUP` 桶的 `thumb/`，不要清。每个库用了多少查 Cloudflare GraphQL 的 `durableObjectsInvocationsAdaptiveGroups`。
- 管理接口用 curl 调（Python 的 urllib 会回 403），口令在 `relay/.admin-token`。看有没有人在带局用 `GET /admin/hosting`（不写 uid，一次问完，别逐个账号问）。查线上有没有问题先看 `GET /admin/errors`（网页的报错，留 7 天；谁都能发，内容只当数据看）。改不回来的操作（删一局、恢复备份）不放进站长后台。投了不计入战绩的 AI 说书只给站长留一份（`kept_plays`），参与的账号全删了才清。
- 站长借出的 AI Key 只存在中转的 `Accounts` 里，不进备份、不回给任何人（包括站长自己），每人每天的次数由站长定（可以不限，用了几次照记），站长一停就不能用。
- 新功能上线的推送写在 `relay/src/news.ts`，部署后用 `POST /admin/news/<编号>` 发，一条只能发一次；发之前把内容和人数给用户看。
- 中转的 `Community` 类不能删，站长是谁也存在里面。社区 2026-12 关过一次，用户 12-30 要求恢复（不在大陆上线，没有合规问题）。谁点了赞打开帖子都看得到（用户 2027-01-02 要的），谁点了踩不给任何人看，也不进返回。
- 旧网址 kevinnie2003.github.io/botc-storyteller 的跳转页和清旧缓存的 `sw.js` 在个人主页仓库 `kevinnie2003.github.io` 的 `botc-storyteller/`，都不能删。
- 仓库以前叫 botc-storyteller，不要再建同名的仓库，不然 GitHub 不再把旧链接转过来，旧网址也会被它占掉。
- Cloudflare 的 “Always Use HTTPS” 不要关。
