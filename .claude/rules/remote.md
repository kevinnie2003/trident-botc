---
paths:
  - "web/src/remote/**"
  - "web/src/net/{remote,hostRemote,rtcBus}.ts"
  - "web/src/online/RemoteHost.tsx"
  - "relay/src/{remote,voice}.ts"
  - "relay/test/{remote,voice}.test.ts"
---

# 线上游玩（不在一个地方的局）

- 普通说书和 AI 说书都能开，用同一套（`net/remote.ts` 的规则中转和网页共用）。不做匹配找人。
- 内置语音和线上是分开的两个开关：大家用 Zoom 之类时照样能去地点私聊、提名、举手。语音服务没配好、额度用完时，别的功能不能受影响。
- 谁听得到谁由中转按地点给声音（`hears`），不是只在网页上静音；夜里只有说书人单独叫的那个人听得到。入夜、天亮时单独通话自动挂断。
- 地点可以锁门，说书人和被里面的人邀请的玩家不受门锁限制。谁在哪个地点所有人都看得到，里面说了什么看不到。
- 提名阶段所有人回广场，只有提名的两人和说书人准许的人能说话。
- 语音走 Cloudflare Realtime（收费按流量，没有上限），每月用量在 `voice.ts` 里自己限（`VOICE_LIMIT`）。密钥只在中转（`CALLS_APP_ID`、`CALLS_APP_SECRET`），没配就没有内置语音这一项。
- 全员录音：每台手机只录自己的麦克风，所以说话人一定对。没说话时不传（每人都传整段空白会把转写额度用光），和线下录音“每一段都交出去”不一样。开着内置语音时不再另外录公聊、私聊，免得抢麦克风。
- 本地试语音要一个假的语音服务：中转加 `--var CALLS_APP_ID:x --var CALLS_APP_SECRET:x --var CALLS_URL:<地址>`，地址照 Cloudflare Realtime 的接口回话。
