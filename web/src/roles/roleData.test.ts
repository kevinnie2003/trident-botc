// 角色大全：搜索的顺序、按类型和哪一套筛、补上官方的传奇角色、相克两边都找得到
import { describe, expect, it } from 'vitest'
import type { CatalogRole } from '../game/roleCatalog'
import { exactRole, findRole, jinxesOf, listed, roleQuery, searchRoles, withBuiltins } from './roleData'

const role = (name: string, team: string, ability = '', uses = 5): CatalogRole => ({ name, team, ability, image: '', uses })
const roles = [role('占卜师', 'townsfolk', '得知是否有恶魔'), role('小恶魔', 'demon', '每个夜晚选择一名玩家'), role('恶魔猎人', 'townsfolk'), role('恶魔', 'demon'), role('可选规则', 'fabled'), role('自创奇遇', 'loric')]

describe('角色大全', () => {
  it('名字一样的在前，然后是开头、中间有的，最后是能力里有的', () => {
    expect(searchRoles(roles, '恶魔', '', '').map((r) => r.name)).toEqual(['恶魔', '恶魔猎人', '小恶魔', '占卜师'])
  })
  it('按类型、哪一套筛，奇遇算在传奇里', () => {
    expect(searchRoles(roles, '', 'demon', '').map((r) => r.name)).toEqual(['小恶魔', '恶魔'])
    expect(searchRoles(roles, '', 'fabled', '').map((r) => r.name)).toEqual(['可选规则', '自创奇遇'])
    expect(searchRoles(roles, '', '', 'official').map((r) => r.name)).toEqual(['占卜师', '小恶魔'])
  })
  it('补上总表里没有的官方传奇角色；没在搜时不列剧本作者写成传奇角色的说明', () => {
    const all = withBuiltins([role('失败的上帝', 'fabled', '', 9), role('可选规则', 'fabled')])
    expect(all.filter((r) => r.name === '失败的上帝')).toHaveLength(1)
    expect(all.some((r) => r.name === '灯神')).toBe(true)
    expect(all.filter(listed).some((r) => r.name === '可选规则')).toBe(false)
  })
  it('同名的先找同类型的；相克从哪一边都找得到', () => {
    const two = [role('杂技演员', 'townsfolk'), role('杂技演员', 'outsider')]
    expect(findRole(two, '杂技演员', 'outsider')?.team).toBe('outsider')
    expect(findRole(two, '杂技演员')?.team).toBe('townsfolk')
    const j = [{ a: '甲', b: '乙', text: 'x', uses: 1 }, { a: '丙', b: '甲', text: 'y', uses: 12 }]
    expect(jinxesOf([], j, role('乙', 'demon'))).toEqual([{ name: '甲', text: 'x', uses: 1 }])
    // 写过的剧本多的在前
    expect(jinxesOf([], j, role('甲', 'demon')).map((x) => x.name)).toEqual(['丙', '乙'])
  })
  it('同名的两个角色：相克各是各的，网址里分得开', () => {
    const minion = role('双生花', 'minion', '你以为你是镇民', 14), townsfolk = role('双生花', 'townsfolk', '得知四个角色', 1), typo = role('双生花', 'outsider', '你以为你是 镇民', 1)
    const all = [minion, townsfolk, typo]
    const j = [{ a: '戏子', b: '双生花', text: 'x', uses: 1 }, { a: '双生花', b: '丙', text: 'y', uses: 1, aTeam: 'townsfolk' }]
    expect(jinxesOf(all, j, minion).map((x) => x.name)).toEqual(['戏子'])
    expect(jinxesOf(all, j, townsfolk).map((x) => x.name)).toEqual(['丙'])
    // 能力一样、只是类型写得不同的，还是用得最多的那个
    expect(jinxesOf(all, j, typo).map((x) => x.name)).toEqual(['戏子'])
    // 从另一边看，点过去的是写明的那个
    expect(jinxesOf(all, j, role('丙', 'demon')).map((x) => exactRole(all, x.name, x.team)?.team)).toEqual(['townsfolk'])
    const params = (r: CatalogRole) => Object.fromEntries(new URLSearchParams(roleQuery(all, r)))
    expect(params(minion)).toEqual({ role: '双生花' })
    expect(params(townsfolk)).toEqual({ role: '双生花', team: 'townsfolk' })
    expect(exactRole([minion], '双生花', 'townsfolk')).toBeUndefined()
  })
})
