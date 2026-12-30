// 百科链接：官方角色去钟楼百科，奥德赛去作者的语雀，英文角色去官方百科；同名的别的角色不给
import { describe, expect, it } from 'vitest'
import type { CatalogRole } from '../game/roleCatalog'
import { wikiLink } from './wiki'

const role = (name: string, team: string, ability: string): CatalogRole => ({ name, team, ability, uses: 5 })
const seer = role('占卜师', 'townsfolk', '每个夜晚，你要选择两名玩家：你会得知他们之中是否有恶魔。')
const flower = role('双生花', 'minion', '你以为你是一个镇民角色，但其实你不是。')
const all = [seer, flower, role('双生花', 'townsfolk', '你会得知四个不同类型的角色。')]
const url = (r: CatalogRole) => { const l = wikiLink(all, r); return l && decodeURIComponent(l.url) }

describe('百科链接', () => {
  it('官方角色去钟楼百科，奥德赛去语雀', () => {
    expect(url(seer)).toBe('https://clocktower-wiki.gstonegames.com/index.php?title=占卜师')
    expect(url(flower)).toMatch(/^https:\/\/www\.yuque\.com\/u48069482\/taiyi\/\w+$/)
  })
  it('类型不同的同名角色不给，能力是另一个角色的也不给', () => {
    expect(url(all[2])).toBeNull()
    expect(url(role('占卜师', 'townsfolk', '每个白天，你可以公开猜一名玩家的星座。'))).toBeNull()
    expect(url(role('自创角色', 'townsfolk', '能力'))).toBeNull()
  })
  it('能力只是措辞不同、名字带记号的还是同一个，奇遇算传奇', () => {
    expect(url(role('▲占卜师', 'townsfolk', '每个夜晚，选择两名玩家：你会得知他们之中是否有恶魔。'))).toContain('title=占卜师')
    expect(url(role('诺·达鲺', 'demon', '能力'))).toContain('title=诺-达鲺')
    expect(url(role('园丁', 'loric', '能力'))).toContain('title=园丁')
    const djinn = role('灯神', 'fabled', '使用灯神的相克规则。所有玩家都会知道其内容。')
    expect(wikiLink([djinn], { ...djinn, ability: '宣布调查员和维齐尔的相克规则' })?.url).toContain('title=')
  })
  it('英文官方角色去英文百科，英文的自创角色没有', () => {
    expect(url(role("Devil's Advocate", 'minion', 'Each night…'))).toBe("https://wiki.bloodontheclocktower.com/Devil's_Advocate")
    expect(url(role('My Homebrew', 'minion', 'Each night…'))).toBeNull()
  })
})
