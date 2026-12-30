import { describe, expect, it } from 'vitest'
import { noteFontSize, nowrapParts, sectionRows, STRIP, stripTop } from './sheetLayout'
import { titleStyleOf } from './sheetTitle'
import { blankRole, type DraftRole } from './draft'
import { draftToScript, scriptToDraft } from './convert'
import { newDraft, sheetPlayers } from './draft'

const roles = (spec: Partial<Record<DraftRole['team'], number>>) =>
  Object.entries(spec).flatMap(([team, n]) => Array.from({ length: n }, (_, i) => ({ ...blankRole(team as DraftRole['team'], []), name: `${team}${i}`, key: `${team}${i}` })))

describe('剧本图的排法（和 botc-script-sheet 一致）', () => {
  it('只有一个恶魔、紧跟一个传奇角色时并排', () => {
    expect(sectionRows(roles({ townsfolk: 3, outsider: 1, minion: 1, demon: 1, fabled: 1 }))).toEqual([['townsfolk'], ['outsider'], ['minion'], ['demon', 'fabled']])
  })
  it('中间隔着旅行者、或者恶魔不止一个，不并排', () => {
    expect(sectionRows(roles({ demon: 1, traveler: 2, fabled: 1 }))).toEqual([['demon'], ['traveler'], ['fabled']])
    expect(sectionRows(roles({ demon: 2, fabled: 1 }))).toEqual([['demon'], ['fabled']])
  })
  it('奇遇和传奇都在时放到最后并排，奇遇在左', () => {
    expect(sectionRows(roles({ demon: 2, traveler: 1, fabled: 2, loric: 1 }))).toEqual([['demon'], ['traveler'], ['loric', 'fabled']])
  })
  it('特殊规则短的放右上角纸卷，长的放到正文末尾', () => {
    expect(noteFontSize([])).toBe(0)
    expect(noteFontSize([{ name: '负伤', text: '受伤的人不能提名。' }])).toBe(12.5)
    expect(noteFontSize([{ name: '长规则', text: '很长的规则'.repeat(80) }])).toBe(0)
  })
  it('两侧夜晚顺序从同一高度起排，图标多的一侧上下居中；太多时从最上面起', () => {
    expect(stripTop([10, 6])).toBe(416)
    expect(stripTop([6, 10])).toBe(416)
    expect(stripTop([14, 12])).toBe(314)
    expect(stripTop([18, 14])).toBe(STRIP.y)
    expect(stripTop([26, 20])).toBe(STRIP.y)
  })
  it('“夜晚*”、“[+0~2”切出来，不从中间断行', () => {
    expect(nowrapParts('每个夜晚*，你要选择')).toEqual(['每个夜', '晚*', '，你要选择'])
    expect(nowrapParts('[+0~2村夫]')).toEqual(['', '[+0~2', '村夫]'])
    expect(nowrapParts('[-1外来者]')).toEqual(['', '[-1', '外来者]'])
    expect(nowrapParts('每个夜晚，你会得知')).toEqual(['每个夜晚，你会得知'])
  })
  it('标题样式按剧本名挑，和那边的 crc32 一样；写了编号用编号', () => {
    expect(['暗流涌动', '股掌之上', '穷境求生 V1.0', '测试剧本'].map((n) => titleStyleOf(n))).toEqual([0, 5, 2, 8])
    expect(titleStyleOf('暗流涌动', 3)).toBe(2)
  })
  it('剧本里写的英文名留着，导出时写回去', () => {
    const d = scriptToDraft([{ id: '_meta', name: 'x' }, { id: 'a', name: '洗衣妇', englishName: 'Washerwoman', team: 'townsfolk', ability: '能力' }], newDraft())
    expect(d.roles[0].englishName).toBe('Washerwoman')
    expect(draftToScript(d).find((x) => x.name === '洗衣妇')?.englishName).toBe('Washerwoman')
  })
  it('支持人数按角色数量写，填过的用填的，清空就不写', () => {
    const of = (townsfolk: number, outsider: number, minion: number, demon: number, players?: string) =>
      sheetPlayers({ roles: roles({ townsfolk, outsider, minion, demon }), sheet: { theme: 'olive', font: 'serif', players } })
    expect([of(6, 2, 2, 1), of(6, 2, 2, 2), of(7, 3, 2, 1), of(6, 3, 4, 2)]).toEqual(['5-6', '5-6', '5-6', '5-6'])
    expect([of(10, 3, 3, 2), of(10, 4, 4, 1), of(11, 3, 3, 2)]).toEqual(['7-9', '7-9', '7-9'])
    expect([of(13, 4, 4, 4), of(12, 4, 4, 1), of(11, 8, 4, 1), of(6, 6, 6, 6), of(6, 0, 0, 6), of(0, 0, 0, 0)]).toEqual(Array(6).fill('7-15'))
    expect([of(6, 2, 2, 1, '5-7'), of(6, 2, 2, 1, '')]).toEqual(['5-7', ''])
  })
})
