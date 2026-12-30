<p align="center">
  <img src="docs/images/icon.png" width="128" alt="三叉戟图标" />
</p>

<h1 align="center">三叉戟·血染钟楼万能工具</h1>

<p align="center">线下玩《血染钟楼》的一整套网页工具：说书人用手机带局，玩家用手机收夜晚信息，上千份剧本随便挑，自己做剧本、学规则也都在这里。</p>

<p align="center">
  <a href="https://tridentbotc.com/"><b>打开 tridentbotc.com</b></a>
  &nbsp;·&nbsp;
  <a href="README.en.md">English</a>
</p>

![三叉戟](docs/images/home.jpg)

无需安装，打开网址即可在手机、平板与电脑浏览器中使用。首页提供两个核心入口：玩家输入房间号加入对局，说书人点击“开始说书”选择剧本并开局。

## 说书人

### 移动端魔典

单手即可完成带局操作：上方展示座位状态，下方切换夜晚顺序与提名投票。座位支持卡片、圆桌与名册三种视图，点击角色名即可查看能力，绝大多数操作支持撤销。

![移动端魔典](docs/images/grimoire.jpg)

### 开局与配板

可从剧本库选择剧本，导入剧本 JSON，或上传剧本图片由 AI 自动识别。支持手动配板与 AI 辅助配板，随后可传递设备供玩家抽牌，也可一键随机分配。

![开局与配板](docs/images/start.jpg)

### 夜晚流程

夜晚顺序仅展示在场角色，点击对应行即可唤醒，中毒、醉酒等标记一目了然。首夜爪牙与恶魔信息根据当前魔典自动生成，并已适配罂粟种植者、疯子、魔术师等特殊角色。

![夜晚顺序](docs/images/night.jpg)

在平板与电脑端，座位、夜晚顺序与提名投票可在同一屏幕内协同展示。

![平板与电脑端视图](docs/images/tablet.jpg)

### 三叉戟联机

创建联机房间后，玩家在手机端输入房间号即可入座。夜间信息与行动请求直达玩家手机，无需闭眼并降低场外信息风险；白天讨论、提名与投票仍在线下进行。

![三叉戟联机](docs/images/online.jpg)

“让他选”支持按能力自动预设目标人数、角色范围及限制条件（如能否选择自己或已死亡玩家）。玩家提交后，说书人点击即可在魔典中应用对应标记。

![夜间选人](docs/images/choose.jpg)

私信列表汇总各座位往来消息与群聊记录，支持通过常用词块快速组合回复。

![私信与群聊](docs/images/whisper.jpg)

### 录音转文字

白天开启录音后，公聊约每 30 秒自动转写为文字并记入本局记录，便于复盘查阅及 AI 复盘参考。音频不留存于设备，开始录音前请提前告知在场玩家。

![录音转文字](docs/images/record.jpg)

### 结算与复盘

结束游戏并选择胜方后，各玩家手机同步显示胜负与复盘时间线，并支持评选本局 MVP 及匿名评价说书人。对局自动存档，登录后可云端同步并跨设备接续。

![结算与复盘](docs/images/ending.jpg)

## 玩家

### 接收信息与笔记

入座后夜间通过手机选择目标与接收信息，长按按钮方可查看自身角色。笔记仅保存在当前设备，支持文字记录与座位圆盘标记（阵营倾向与宣称身份）。

![接收夜间信息](docs/images/player-night.jpg)

![玩家笔记](docs/images/player-day.jpg)

### 结算表现与战绩

结算页按昼夜时间线回顾个人行动与全场态势。登录后自动记录每局战绩，涵盖胜率、MVP 次数与两百余项成就。

![结算表现](docs/images/perf.jpg)

![个人战绩](docs/images/stats.jpg)

### 个人中心

头像、战绩、好友与通知设置集中管理于“我的”页面。同局完成对局的已登录玩家自动成为好友，点击即可加入好友所在房间。

![个人中心](docs/images/me.jpg)

## 剧本与角色工具

### 剧本库

收录上千份剧本，涵盖官方、比赛优选与社区上传作品。支持按名称、作者与角色检索，按标签及角色集筛选，按评分、热度与上传时间排序；可预览全部角色、收藏与分享链接，登录后支持上传剧本。不确定选择时可使用“AI 选”。

![剧本库](docs/images/library.jpg)

### 角色大全

检索任意角色即可查看能力说明、夜晚唤醒提示、相克规则及收录该角色的剧本。对局中点击“全部角色能力”同样可随时查阅。

### 剧本工坊

无需手写 JSON：可从角色总表中选取或创建原创角色，通过拖拽调整夜晚顺序。完成后可直接开局、导出 JSON 或上传至剧本库。

![剧本工坊](docs/images/maker.jpg)

### 剧本图生成

采用经典版式，内置七种配色与九种标题样式，支持从剧本工坊、剧本库或本地 JSON 直接导出。

![剧本图](docs/images/sheets.jpg)

如仅持有剧本图片，可使用“图片生成剧本”由 AI 识别角色与能力，并自动匹配剧本库中的图标与夜晚提示。

## 新手引导

新手规则共九章，每章均配有可交互示例，最后附一份小测验。

![新手规则](docs/images/learn.jpg)

另有两套基于真实界面的分步教程：玩家在演示房间中练习，说书人在演示小镇中练习。全程不联网，也不产生存档。

![互动演示教程](docs/images/tutorial.jpg)

## AI 功能

AI 功能使用用户自备 API Key：在“AI 设置”中选择服务商并填写 Key 与模型，支持 Claude、DeepSeek、OpenAI、Gemini、OpenRouter 及任意 OpenAI 兼容接口。Key 仅保存在本地浏览器，不会上传至账号；唯一例外是在联机房间内使用自有 OpenAI Key 进行录音转文字时，Key 将暂存于当前房间并随房间销毁一并清除。未配置 Key 时仍可正常使用全部非 AI 功能。

- **AI 配板**：按剧本与人数自动生成配板，支持保留指定角色后补齐、按要求局部调整（如“换掉酒鬼”）及对现有配板进行点评；抽牌后可继续自动安排醉酒、红鲱鱼与恶魔伪装。
- **AI 助手**：对局中随时提问，结合当前魔典、完整记录、录音转写与群聊内容作答；建议发给玩家的话可一键发送至对应手机。
- **夜晚信息**：联机房间开启时，每晚自动起草各玩家待发信息并标明真假与依据（例如“涡流在场，但 5号僧侣保护了他”），经说书人确认后发送。
- **AI 复盘**：对局结束后生成复盘长图，包含关键转折与双方 MVP。如说书人未配置 AI，玩家亦可使用自有 Key 代为生成。
- **录音校对**：对局结束后更正转写中听错的角色名、玩家昵称与术语，原文保留可对比。
- **AI 选剧本**：输入偏好要求，从剧本库中推荐三份剧本并说明理由。
- **图片生成剧本**：识别剧本图片并提取角色、能力与夜晚顺序。
- **剧本工坊 AI 辅助**：根据能力自动补全夜晚提示与标记，支持使用 OpenAI Key 生成图标与 Logo。

## 其他特性

- **添加到主屏幕**：支持作为 PWA 添加至手机主屏幕，全屏打开并接收通知，未结束的房间与对局可直接接续。首次访问首页时提供引导步骤。
- **账号与同步**：支持 Google 登录与邮箱验证码登录。说书人存档与 AI 复盘自动云端同步，玩家对局自动计入战绩；不登录亦可正常使用，账号可随时注销删除。
- **离线可用**：首次访问加载后，非联机模式下的线下带局无需网络连接。
- **双语界面**：默认简体中文，可在“我的”页面切换为 English。

## 开发

- `web/`：前端应用（Vite + React），推送至 `main` 分支后自动部署。详见 [web/README.md](web/README.md)。
- `relay/`：联机中转与账号服务，基于 Cloudflare Workers 构建。详见 [relay/README.md](relay/README.md)。
- `tools/readme-images/`：README 截图生成脚本。

## 致谢

本项目最早参考 [txstc55](https://github.com/txstc55) 的 [storytellerplus](https://github.com/txstc55/storytellerplus)（说书人普拉斯，iPad 应用）制作，在此谨致谢意。

原网页版仓库为 [kevinnie2003/storytellerplus](https://github.com/kevinnie2003/storytellerplus)，旧地址会自动跳转至当前站点。

英文版官方角色文本与图标来自 The Pandemonium Institute 公开给社区工具作者的资源（[botc-release](https://github.com/ThePandemoniumInstitute/botc-release)），依据 [Community Created Content Policy](https://bloodontheclocktower.com/pages/community-created-content-policy) 使用。

成就徽章图标来自 [game-icons.net](https://game-icons.net)（Lorc、Delapouite 等作者），依据 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) 使用。

剧本图采用思源宋体（Noto Serif SC，Google 与 Adobe），标题字体采用马善政毛笔楷书、站酷小薇、志莽行书、站酷庆科黄油体、龙藏体与站酷快乐体（均来自 [Google Fonts](https://fonts.google.com)），依据 [SIL Open Font License 1.1](https://openfontlicense.org) 使用。版式参考 [botc-script-sheet](https://github.com/kevinnie2003/botc-script-sheet) 经典风格。

本项目沿用原项目的 [CC BY-NC 4.0](LICENSE) 许可协议：允许分享与修改，但须保留署名且不得用于商业用途。

## 免责声明 / Disclaimer

- 本应用为非官方第三方工具，与 Blood on the Clocktower 及其官方制作方无任何隶属、授权、赞助或认可关系。
- 本应用仅用于个人娱乐与教学目的，旨在协助线下对局进行，不得用于任何商业用途。
- 应用中所涉及的游戏名称、图像、角色及其他相关素材，其版权与商标均归原版权方所有。
- 为支持读取官方英文剧本，本应用内置了 TPI 公开给社区工具作者的英文角色文本，除此之外不包含游戏素材。所有图像均在运行时从原始来源加载，仅作缓存以支持离线显示，不进行再分发。README 中的截图仅用于说明与演示。
- 上述素材仅用于说明、演示与非营利目的，符合合理使用（Fair Use）原则。
