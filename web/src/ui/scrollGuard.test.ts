import { expect, it } from 'vitest'
import { scrollGuard } from './scrollGuard'

const button = { contains: (x: unknown) => x === button } as unknown as Node
const list = { contains: (x: unknown) => x === button } as unknown as Node, other = { contains: () => false } as unknown as Node

const at = () => { let t = 1000; return { g: scrollGuard(() => t), wait: (ms: number) => { t += ms } } }

it('正常点一下不拦，手指抖几个像素也不拦', () => {
  const { g, wait } = at()
  g.start(100, 100, button); wait(80); g.move(104, 103); g.end()
  expect(g.blocks()).toBe(false)
})
it('手指移动过就不算点，下一次正常点照常', () => {
  const { g, wait } = at()
  g.start(100, 100, button); g.move(100, 130); g.move(101, 102); g.end(); wait(10)
  expect(g.blocks()).toBe(true)
  wait(300); g.start(100, 100, button); g.end()
  expect(g.blocks()).toBe(false)
})
it('列表还在滑时按住让它停下，不算点；停了一会儿再点照常', () => {
  const { g, wait } = at()
  g.scroll(list); wait(20); g.start(50, 50, button); wait(60); g.end()
  expect(g.blocks()).toBe(true)
  wait(200); g.start(50, 50, button); g.end()
  expect(g.blocks()).toBe(false)
})
it('滑完没有发 click，过一会儿用鼠标点不受影响', () => {
  const { g, wait } = at()
  g.start(0, 0, button); g.move(0, 90); g.end(); wait(2000)
  expect(g.blocks()).toBe(false)
})
it('别处的列表自己在滚，不影响点这个按钮', () => {
  const { g, wait } = at()
  g.scroll(other); wait(20); g.start(50, 50, button); g.scroll(other); g.end()
  expect(g.blocks()).toBe(false)
})
