// 滑动返回（浏览器的返回键）只退一层（2026-12-22 用户要的）：主网站里点开一份剧本、战绩里的一局，玩家页里打开的私信、笔记，这些只是在同一个网址上盖一层，
// 不告诉浏览器的话，从屏幕左边一滑就退到了上一个网址（首页，玩家页是直接离开了房间）。这里每盖一层加一条历史，滑回去就关最上面那一层，和点左上角的“返回”一样；
// 点“返回”关掉的，那条历史也跟着退掉。只在主网站和玩家页开（home/HomeApp.tsx、player/boot.tsx 的 startBackLayers），魔典和工坊里 useBackLayer 什么都不做。
// 历史的 state 里记着这个网址上盖了几层（layers），每次对一下：历史比开着的层少就补，多就退，所以同时关一层开一层、连着关几层都对得上
// 退掉的那条还留在浏览器的“前进”里，从屏幕右边一滑，关掉的那一页会露出来又弹回去（用户 2026-12-31 在玩家页碰到）。页面删不掉“前进”，只有加一条新的才会清掉：
// 玩家页（noForward）全关掉以后加一条一样的垫着（spare），历史里只会多这一条，离开房间时滑到它下面那条就接着往外退。
// 主网站不垫：在几栏之间滑动返回很常用，多一条会先滑出同一页
import { useLayoutEffect, useRef } from 'react'

interface Layer { path: string; close: () => void; leave?: () => void }
type Win = Pick<Window, 'location' | 'history' | 'addEventListener' | 'setTimeout'>

export function backLayers(win: Win, noForward = false) {
  const stack: Layer[] = []
  const here = () => {
    const s = win.history.state as { layers?: number; spare?: boolean } | null
    return { path: win.location.pathname, depth: Number(s?.layers) || 0, spare: !!s?.spare }
  }
  let at = here()
  let queued = false
  // 自己退的历史，还没到：到了只当对上了，不关东西
  let going = false
  // 往回退过，“前进”里还有东西
  let ahead = false
  const go = (n: number) => { going = true; win.history.go(n) }
  const push = (state: object, url: string) => { win.history.pushState(state, '', url); ahead = false }

  const run = () => {
    queued = false
    if (going) return
    at = here()
    const open = stack.filter((l) => l.path === at.path)
    for (let i = at.depth; i < open.length; i++) {
      const url = win.location.href
      open[i].leave?.()
      push({ layers: i + 1, ...(at.spare ? { spare: true } : {}) }, url)
    }
    const extra = at.depth - open.length
    at = { ...at, depth: open.length }
    if (extra > 0) go(-extra)
    // 都关了：已经垫过的先退到它下面，再重新垫一条，“前进”就空了
    else if (noForward && ahead && !open.length) {
      if (at.spare) go(-1)
      else { push({ layers: 0, spare: true }, win.location.href); at = here() }
    }
  }
  /** 等这一轮界面都更新完了再对 */
  const sync = () => { if (!queued) { queued = true; win.setTimeout(run) } }

  win.addEventListener('popstate', () => {
    const was = at
    at = here()
    ahead = true
    if (going) { going = false; sync(); return }
    const open = stack.filter((l) => l.path === at.path)
    if (at.depth < open.length) {
      for (const l of open.slice(at.depth).reverse()) l.close()
      // 没关成的（换成了另一层、先问要不要关）再补一条历史
      sync()
    } else if (at.depth > open.length) sync()
    // 刷新过的页面，上一条历史里的那一层已经不在了；或者退到了垫的那条下面：这一下什么都没变，再退一条
    else if (was.path === at.path && (at.depth < was.depth || (was.spare && !at.spare))) win.history.back()
  })

  return {
    sync,
    /** 关最上面那一层，没有就返回 false */
    closeTop() {
      const top = stack.filter((l) => l.path === win.location.pathname).pop()
      top?.close()
      return !!top
    },
    add(close: () => void, leave?: () => void, path = win.location.pathname) {
      const layer: Layer = { path, close, leave }
      stack.push(layer)
      sync()
      return () => { stack.splice(stack.indexOf(layer), 1); sync() }
    },
  }
}

let layers: ReturnType<typeof backLayers> | null = null
export function startBackLayers(noForward = false) { layers ??= backLayers(window, noForward) }
/** 自己换了网址（点标签栏）以后叫一次：那一栏里还开着的层也要能一层层退 */
export const syncBackLayers = () => layers?.sync()
/** 电脑上按 Esc：和滑动返回一样只关最上面那一层 */
export const closeTopLayer = () => layers?.closeTop() ?? false

/**
 * open 时算盖了一层，滑动返回就调用 close。leave：盖上之前收拾下面那一页的网址（比如去掉 ?script=）。
 * path：盖在哪个网址上，不写就是现在这个；取到东西才打开的要写，等的时候人可能已经去了别的栏
 */
export function useBackLayer(open: boolean, close: () => void, leave?: () => void, path?: string) {
  const latest = useRef({ close, leave })
  useLayoutEffect(() => { latest.current = { close, leave } })
  useLayoutEffect(() => (open ? layers?.add(() => latest.current.close(), () => latest.current.leave?.(), path) : undefined), [open, path])
}
