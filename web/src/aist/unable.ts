// AI 说书做不到的角色。剧本照样能开，这些角色不配进本局，开局前告诉玩家（2026-12-30 用户改的，以前是整份剧本不能用）：
// 要听玩家说了什么（疯狂、秘密短语、公开宣读、谁没回答提问），要看现场（演出、鼓掌、约会、决斗），要改座位、分区域。
// 许愿的（巫师）也不做：愿望什么都能写，多半超出程序能做的事；失忆者能做，能力由 AI 照着能判的写
// 还有要看动作的（握手、笑、非语言交流、喝酒）。公开声称、公开猜测的不算，玩家自己点“发动能力”；炸弹人的手指用手机限时投票（用户 2027-01-02 定的）。
// 能力文字看不出来的，由 AI 读剧本时补上（RolePlan.cannot）。剧本库也用，别引用别的
import type { Character } from '../game/types'

const TEAMS = ['townsfolk', 'outsider', 'minion', 'demon']
const HEAR = /疯狂|说出|说过|喊出|大喊|高喊|念出|吟诵|宣读|提及|发言|说话|说谎|赞美|沉默|合唱|喵喵|(?:有没有|是否)撒谎|如实回答|是否公开(?:声称|宣称|声明)|他公开(?:声称|宣称|声明)|名邪恶玩家公开声明|泄露|窃窃私语|\bmad(?:ness|ly)?\b|\bsays?\b/i // i18n-ignore
const SEE = /演出|鼓掌|约会|决斗|见证|违约|留下的线索|空座位|握手|如果你笑|当你笑|非语言交流|张照片|喝[^。]{0,3}杯|侍酒|发出声音|禁言|模仿他|联欢|问候你|(?:夜晚|黄昏后|闭眼)举手|绕口令|魔典.{0,4}给说书人|出示你标记的魔典|恐怖图片|(?:处于|处在|所处|一个|二个|两个|哪个).{0,4}区域|区域的数量|如果你在(?:乱葬岗|氓阴镇|黑水河|封禅台)/ // i18n-ignore
const WISH = /许愿|愿望|\bwish/i // i18n-ignore
/** 真心人：说书人在手机上分别问两个人就行，不用在旁边听 */
const ASKED = /邀请说书人见证你与一名玩家互通角色，(?:随后你会私下得知|说书人会秘密告诉你)是否有人说谎/ // i18n-ignore
export const isUnable = (ability: string) => { const a = ability.replace(ASKED, ''); return HEAR.test(a) || SEE.test(a) || WISH.test(a) }
/** 旅行者里手机上走不了的：换座位，改投票办法和死人票的，只让说书人提名的，处决以后接着提名的，看表现的，能力到黎明要收回的 */
const TRAVEL = /换座位|只有.{0,10}投票|投票标记|只有说书人|(?:再次|继续)发起提名|有趣|直到下个黎明|swap|vote token|only you|only the storyteller|funny|nominate again|until dawn/i // i18n-ignore
export const canTravel = (ability: string) => !!ability && !isUnable(ability) && !TRAVEL.test(ability)
export const unableRoles = (roles: readonly Pick<Character, 'name' | 'team' | 'ability'>[]) => roles.filter((c) => TEAMS.includes(c.team) && isUnable(c.ability)).map((c) => c.name)

/** 去掉 out 里的角色以后，哪一类不够 need（镇民、外来者、爪牙、恶魔各几张）。剧本自己本来就没写够的不管，配板时照剧本的规则来 */
export const lacking = (roles: readonly Pick<Character, 'name' | 'team'>[], out: readonly string[], need: readonly number[]) => TEAMS.some((team, i) => {
  const all = roles.filter((c) => c.team === team), left = all.filter((c) => !out.includes(c.name)).length
  return left < all.length && left < need[i]
})
/** 去掉做不到的角色以后，连 5 个人都配不出来的剧本才开不了 */
export const cannotOpen = (roles: readonly Pick<Character, 'name' | 'team' | 'ability'>[]) => lacking(roles, unableRoles(roles), [3, 0, 1, 1])
