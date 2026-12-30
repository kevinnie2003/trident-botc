// 角色资料里的百科链接：钟楼百科、奥德赛百科（作者的语雀）、英文官方百科。只链过去，不搬内容（钟楼百科归集石和 TPI 所有，奥德赛也没写可以转载）。
// 哪些角色有页面在 wikiPages.json，由 tools/library/wiki.mjs 生成
import type { CatalogRole } from '../game/roleCatalog'
import { isOfficialRole, plain } from '../game/librarySets'
import { sameName } from '../game/scriptLibrary'
import { t } from '../i18n'
import { exactRole } from './roleData'
import pages from './wikiPages.json'

const clocktower: Record<string, string[]> = pages.clocktower
const odyssey: Record<string, Record<string, string>> = pages.odyssey

const pairs = (s: string) => { const x = s.replace(/[^\p{L}\p{N}]/gu, ''); return new Set([...x].slice(1).map((c, i) => x[i] + c)) }
/** 两段能力是不是同一个角色的（措辞不同也算）：相邻两个字的组合有没有三成半一样。拿整个剧本库对过，旧版的告密者、暴乱、寡妇还认得出 */
function alike(a: string, b: string): boolean {
  const x = pairs(a), y = pairs(b)
  return [...x].filter((k) => y.has(k)).length * 2 >= (x.size + y.size) * 0.35
}

/** 这个角色的百科页面，没有就是 null。roles 是总表：同名同类型、能力却是另一个角色的（剧本作者自己写的）不给链接。传奇、奇遇常被加上这个剧本的规则，不比能力 */
export function wikiLink(roles: CatalogRole[], role: Pick<CatalogRole, 'name' | 'team' | 'ability'>): { label: string; url: string } | null {
  const { name, ability } = role
  if (/^[\x20-\x7e]+$/.test(name)) return isOfficialRole(name) ? { label: t('官方百科'), url: `https://wiki.bloodontheclocktower.com/${encodeURIComponent(name.trim().replace(/ /g, '_'))}` } : null
  const team = role.team === 'loric' ? 'fabled' : role.team
  const find = (names: string[]) => names.find((n) => sameName(n, name)) ?? names.find((n) => sameName(n, plain(name)))
  const slugs = odyssey[team] ?? {}
  const official = find(clocktower[team] ?? [])
  const page = official ?? find(Object.keys(slugs))
  const known = page && exactRole(roles, page, role.team)
  if (!page || (team !== 'fabled' && known && !alike(known.ability, ability))) return null
  return official
    ? { label: t('钟楼百科'), url: `https://clocktower-wiki.gstonegames.com/index.php?title=${encodeURIComponent(official)}` }
    : { label: t('奥德赛百科'), url: `https://www.yuque.com/u48069482/taiyi/${slugs[page]}` }
}
