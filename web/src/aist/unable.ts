// AI 说书做不到的角色，有这种角色的剧本暂时不能用（2026-12-29 用户定的），选剧本时就列出来：
// 要听玩家说了什么（疯狂、秘密短语、公开宣读、谁没回答提问），要看现场（演出、鼓掌、约会、决斗），要改座位、分区域。
// 许愿的（巫师）也不做：愿望什么都能写，多半超出程序能做的事；失忆者能做，能力由 AI 照着能判的写
// 能力文字看不出来的，由 AI 读剧本时补上（RolePlan.cannot）。剧本库也用，别引用别的
import type { Character } from '../game/types'

const TEAMS = ['townsfolk', 'outsider', 'minion', 'demon']
const HEAR = /疯狂|说出|说过|喊出|大喊|高喊|念出|吟诵|宣读|提及|发言|说话|说谎|赞美|沉默|合唱|喵喵|\bmad(?:ness|ly)?\b|\bsays?\b/i // i18n-ignore
const SEE = /演出|鼓掌|约会|决斗|见证|违约|留下的线索|空座位|(?:处于|处在|所处|一个|二个|两个|哪个).{0,4}区域|区域的数量|如果你在(?:乱葬岗|氓阴镇|黑水河|封禅台)/ // i18n-ignore
const WISH = /许愿|愿望|\bwish/i // i18n-ignore
/** 真心人：说书人在手机上分别问两个人就行，不用在旁边听 */
const ASKED = /邀请说书人见证你与一名玩家互通角色，(?:随后你会私下得知|说书人会秘密告诉你)是否有人说谎/ // i18n-ignore
export const isUnable = (ability: string) => { const a = ability.replace(ASKED, ''); return HEAR.test(a) || SEE.test(a) || WISH.test(a) }
/** 旅行者里手机上走不了的：换座位，改投票办法和死人票的，只让说书人提名的，处决以后接着提名的，看表现的，能力到黎明要收回的 */
const TRAVEL = /换座位|只有.{0,10}投票|投票标记|只有说书人|(?:再次|继续)发起提名|有趣|直到下个黎明|swap|vote token|only you|only the storyteller|funny|nominate again|until dawn/i // i18n-ignore
export const canTravel = (ability: string) => !!ability && !isUnable(ability) && !TRAVEL.test(ability)
export const unableRoles = (roles: readonly Pick<Character, 'name' | 'team' | 'ability'>[]) => roles.filter((c) => TEAMS.includes(c.team) && isUnable(c.ability)).map((c) => c.name)
