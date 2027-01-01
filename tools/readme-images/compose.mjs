// 把截图排成 README 用的图：白底、大标题、小字说明、下面是设备
import { chromium } from 'playwright-core'
import { writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { appleLikeCSS, serveWindowsNoto } from './appleFonts.mjs'

// 截图在 shots/ 里（shots.mjs 拍的）；用 file:// 地址，Windows 路径也能用
// README_LANG=en 排英文版：截图用 shots-en/，输出到 docs/images/en/
const EN = process.env.README_LANG === 'en'
const dir = pathToFileURL(resolve(EN ? 'shots-en' : 'shots')).href
const out = process.env.OUT || resolve(EN ? '../../docs/images/en' : '../../docs/images') + '/'
mkdirSync(out, { recursive: true })
const ipad = (src, w = 1080) => `<div class="ipad"><img src="${dir}/${src}" style="width:${w}px"></div>`
const phone = (src, w = 380) => `<div class="phone"><img src="${dir}/${src}" style="width:${w}px"></div>`
// 电脑上的浏览器：深色框，顶上一条带三个圆点的标题栏
const mac = (src, w = 1100) => `<div class="mac"><div class="bar"><i></i><i></i><i></i></div><img src="${dir}/${src}" style="width:${w}px"></div>`
// 剧本图：没有设备框，纸张带阴影
const sheet = (src, w = 470) => `<div class="sheet"><img src="${dir}/${src}" style="width:${w}px"></div>`
// 长图（AI 复盘、年度总结）截一段：从 from（0 到 1，整张图的比例）开始
const strip = (src, from, w = 470, h = 860) => `<div class="strip" style="width:${w}px;height:${h}px"><img src="${dir}/${src}" data-from="${from}" style="width:${w}px"></div>`

// 英文版的标题和说明，按文件名对上
const english = {
  'home.jpg': ['Trident', 'Grimoire, phone play, script library and maker, and tutorials'],
  'library.jpg': ['Script library', 'Over a thousand scripts to search, filter, and sort by rating, with every character previewed'],
  'maker.jpg': ['Script maker', 'Pick or write characters, arrange the night order, and preview the sheet as you go'],
  'sheets.jpg': ['Script sheets', 'Classic style in seven color palettes and nine title styles, from any script JSON'],
  'learn.jpg': ['Beginner rules', 'Nine chapters with interactive examples and a short quiz at the end'],
  'tutorial.jpg': ['Interactive walkthrough', 'Practice step by step in a demo room, on the real player screens'],
  'grimoire.jpg': ['Mobile Grimoire', 'Run the whole game one-handed, with seats as cards, a circle, a list, or official-style tokens'],
  'start.jpg': ['Setup and drawing', 'Pick a script, choose the characters, and pass the phone around to draw'],
  'night.jpg': ['Night phase', 'Only in-play characters; tap a row to wake them, with first-night info written for you'],
  'tablet.jpg': ['Tablet and desktop', 'Seats, night order, and nominations side by side on one screen'],
  'online.jpg': ['Trident Online', 'Players join with the room code and receive night info on their phones'],
  'choose.jpg': ['Night choices', 'Set what can be chosen, and players pick players or characters on their phone'],
  'whisper.jpg': ['Messages and group chats', 'Every seat in one list, with word tiles for quick replies'],
  'record.jpg': ['Recording to text', 'Table talk is transcribed during the day, for review and for the AI recap'],
  'player-night.jpg': ['Information and choices', 'Choose players, read your info, and hold to see your character'],
  'player-day.jpg': ['Player notes', 'Free-form text and your own grimoire, a lock for your character, and every ability at hand'],
  'town.jpg': ['Town square', 'Everyone stands in a circle in their own outfit, by day, at a nomination, and at night'],
  'look.jpg': ['Outfits', 'Two art styles, unlocked by playing, by achievements, or from free draws'],
  'aist.jpg': ['AI Storyteller', 'No human Storyteller needed: the AI runs the night, and nominations and votes happen on phones'],
  'recap.jpg': ['AI recap', 'The story of each night and day, key nominations, MVPs, and a line for every player'],
  'year.jpg': ['Year in review', 'Your title of the year, every game, achievements, outfits, and best tablemate'],
  'community.jpg': ['Community', 'Find a game, show an outfit, and share games and scripts'],
  'ending.jpg': ['Results and recaps', 'The result, an MVP vote, a Storyteller rating, and the recap on every phone'],
  'perf.jpg': ['Performance summary', 'Choices, info, nominations, and votes by night and day, with the whole table on one chart'],
  'stats.jpg': ['Player stats', 'Sign in to record win rate, votes, MVPs, and achievements for every game'],
  'me.jpg': ['Games and profile', 'Games, stats, outfits, and friends, plus how to add the site to your home screen'],
}
// 主网站在前（首页、剧本库、工坊、新手），后面是说书人和玩家；手机说书是主力，说书人这边几乎都拍手机，平板只留一张
const slides = [
  ['home.jpg', '三叉戟', '血染钟楼万能工具：说书人魔典、玩家联机、剧本库、剧本工坊与新手教程', mac('home-wide.png', 1060) + phone('home-phone.png', 330)],
  ['library.jpg', '剧本库', '上千份剧本，支持检索、筛选与按评分排序，可预览全部角色', phone('lib-list.png') + phone('lib-script.png') + phone('lib-script-2.png')],
  ['maker.jpg', '剧本工坊', '选取或创建角色，调整夜晚顺序，右侧实时预览剧本图', mac('maker-wide.png', 1320)],
  ['sheets.jpg', '剧本图', '经典版式，七种配色与九种标题样式，任意剧本 JSON 均可生成', sheet('sheet-a.png') + sheet('sheet-b.png') + sheet('sheet-c.png')],
  ['learn.jpg', '新手规则', '共九章，每章配有可交互示例，最后附小测验', mac('rules-wide.png', 1060) + phone('rules-phone.png', 330)],
  ['tutorial.jpg', '互动教程', '在演示房间中，按真实界面逐步操作', phone('tut-picker.png') + phone('tour-06.png') + phone('tour-07.png')],
  ['grimoire.jpg', '移动端魔典', '单手完成带局，座位支持卡片、圆桌、名册与官方魔典四种摆法', phone('phone-cards.png', 310) + phone('phone-ring.png', 310) + phone('phone-ledger.png', 310) + phone('phone-token.png', 310)],
  ['start.jpg', '开局与配板', '选择剧本并完成配板，再传递手机供玩家抽牌', phone('lib-start.png') + phone('phone-setup.png')],
  ['night.jpg', '夜晚流程', '仅展示在场角色，点击即可唤醒，首夜信息自动生成', phone('phone-mark.png') + phone('phone-draft.png')],
  ['tablet.jpg', '平板与电脑', '座位、夜晚顺序与提名投票同屏展示', ipad('ipad-night.png')],
  ['online.jpg', '三叉戟联机', '玩家输入房间号入座，夜间信息直达手机', phone('phone-room.png') + phone('p-seat.png')],
  ['choose.jpg', '夜间选人', '说书人设定可选范围，玩家在手机上选择玩家或角色', phone('phone-choose.png') + phone('p-choose-role.png')],
  ['whisper.jpg', '私信与群聊', '汇总各座位消息，点击词块即可组成回复', phone('phone-whispers.png') + phone('phone-chat.png')],
  ['record.jpg', '录音转文字', '白天公聊自动转写为文字，供复盘查阅与 AI 参考', phone('phone-record.png') + phone('phone-talk.png')],
  ['player-night.jpg', '接收信息', '夜间在手机上选择目标、接收信息，长按查看自身角色', phone('p-choose.png') + phone('p-info.png') + phone('p-role.png')],
  ['player-day.jpg', '玩家笔记', '文字记录与自己的魔典，身份可锁定，角色能力随时查阅', phone('p-day-locked.png', 310) + phone('p-notes.png', 310) + phone('p-notes-circle.png', 310) + phone('p-script.png', 310)],
  ['town.jpg', '小镇', '玩家穿着各自的装扮围成一圈，白天、提名与夜晚同步变化', phone('p-town.png') + phone('p-trial.png') + phone('p-town-night.png')],
  ['look.jpg', '装扮', 'Q 版与像素两种画风，通过对局、成就与免费抽卡解锁', phone('look-wardrobe.png') + phone('look-pixel.png') + phone('look-draw.png')],
  ['aist.jpg', 'AI 说书', '无需真人说书，夜晚由 AI 主持，提名与投票在手机上完成', phone('aist-lobby.png') + phone('aist-nominate.png') + phone('aist-vote.png')],
  ['recap.jpg', 'AI 复盘', '逐日逐夜讲述经过，附关键提名、双方 MVP 与玩家点评', strip('recap.png', 0) + strip('recap.png', 0.36) + strip('recap.png', 0.72)],
  ['year.jpg', '年度总结', '年度称号、全部对局、成就、装扮与最佳同桌', strip('year.png', 0) + strip('year.png', 0.55)],
  ['community.jpg', '社区', '发起组局，展示装扮，分享对局与剧本', phone('community-list.png') + phone('community-post.png')],
  ['ending.jpg', '结算与复盘', '同步公布胜负，评选 MVP、评价说书人，复盘发送至每位玩家', phone('phone-review.png') + phone('p-win.png') + phone('p-lose.png')],
  ['perf.jpg', '结算表现', '逐日逐夜回顾选择、信息、提名与投票，全场表现一图呈现', phone('p-perf-mine.png') + phone('p-perf-all.png')],
  ['stats.jpg', '个人战绩', '登录后自动记录胜率、提名投票与 MVP，并解锁成就', phone('p-stats.png') + phone('p-badges.png') + phone('p-end-badges.png')],
  ['me.jpg', '对局与个人中心', '集中管理对局、战绩、装扮与好友，并可将网站添加到主屏幕', phone('games-phone.png') + phone('me-phone.png') + phone('install.png')],
]

// Windows 上没有圆体：标题用思源黑体加一圈圆角描边，看着接近圆体；说明用思源黑体
const WIN = process.platform === 'win32'
if (WIN) await serveWindowsNoto()
const heading = (title) => (WIN
  ? `<svg class="title" width="1500" height="134"><text x="750" y="102" text-anchor="middle">${title}</text></svg>`
  : `<h1>${title}</h1>`)
const winCSS = () => `${appleLikeCSS()}
  html body { font-family: ${EN ? "" : "\"Mock Quotes\", "}"Mock Rounded", "Mock CJK", sans-serif; }
  .title { margin: 74px 0 14px; } .title text { font-size: 92px; font-weight: ${EN ? 700 : 400}; letter-spacing: 2px; fill: #111; ${EN ? '' : 'stroke: #111; stroke-width: 4.5px; stroke-linejoin: round; stroke-linecap: round;'} }`
const page = (title, sub, devices) => `<!doctype html><html><head><meta charset="utf-8"><style>
  body { margin: 0; width: 1600px; height: 1200px; background: #fff; font-family: '.SF NS Rounded', 'Yuanti SC', 'Arial Rounded MT Bold', 'YouYuan', 'Nowar Rounded CN', sans-serif; color: #111;
    display: flex; flex-direction: column; align-items: center; }
  h1 { font-size: 92px; font-weight: 700; margin: 80px 0 18px; letter-spacing: 2px; }
  p { font-size: 32px; color: #6b6b6b; margin: 0 0 56px; font-weight: 400; }
  .row { display: flex; gap: 44px; align-items: center; }
  .ipad { background: #1d1d1f; border-radius: 46px; padding: 24px; box-shadow: 0 30px 70px rgba(0,0,0,.16); }
  .ipad img { display: block; border-radius: 20px; }
  .phone { background: #1d1d1f; border-radius: 54px; padding: 13px; box-shadow: 0 30px 70px rgba(0,0,0,.16); }
  .phone img { display: block; border-radius: 42px; }
  .mac { background: #1d1d1f; border-radius: 22px; padding: 0 12px 12px; box-shadow: 0 30px 70px rgba(0,0,0,.16); }
  .mac .bar { height: 34px; display: flex; align-items: center; gap: 9px; padding-left: 6px; }
  .mac .bar i { width: 12px; height: 12px; border-radius: 50%; background: #5a5a5e; }
  .mac img { display: block; border-radius: 8px; }
  .strip { overflow: hidden; border-radius: 26px; box-shadow: 0 24px 60px rgba(0,0,0,.2); } .strip img { display: block; }
  .sheet img { display: block; border-radius: 10px; box-shadow: 0 24px 60px rgba(0,0,0,.2); }
${WIN ? winCSS() : ''}</style></head><body>${heading(title)}<p>${sub}</p><div class="row">${devices}</div></body></html>`

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, headless: true } : { channel: 'chrome', headless: true })
const p = await browser.newPage({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: 1 })
// node compose.mjs start.jpg 只出这一张
const only = process.argv.slice(2)
for (const [name, zhTitle, zhSub, devices] of slides.filter(([n]) => only.length === 0 || only.includes(n))) {
  const [title, sub] = EN ? english[name] : [zhTitle, zhSub]
  const file = resolve(`slide-${EN ? 'en-' : ''}${name}.html`)
  writeFileSync(file, page(title, sub, devices))
  await p.goto(pathToFileURL(file).href)
  await p.evaluate(async () => { await document.fonts.ready })
  await p.evaluate(() => { for (const i of document.querySelectorAll('img[data-from]')) i.style.marginTop = `${-Math.min(i.height - i.parentElement.clientHeight, i.height * i.dataset.from)}px` })
  await p.waitForTimeout(300)
  await p.screenshot({ path: out + name, type: 'jpeg', quality: 82 })
  console.log('ok', name)
}
await browser.close()
