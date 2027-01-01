// 手机上滑动时不算点击。iPhone 的 Safari 判定“点”比较松：手指挪了一小段但页面没滚起来，
// 或者列表还在滑、按住让它停下，松手都会发 click，不小心就点开了剧本。
const MOVE = 10
/** 按下前这么久以内还在滚，就当是按住让它停下 */
const ROLLING_MS = 90
/** 松手后这么久以内来的 click 才算这次触摸的 */
const CLICK_MS = 700

export function scrollGuard(now: () => number = () => performance.now()) {
  let x = 0, y = 0, slid = false, endedAt = -Infinity, touched: Node | null = null
  let last: { el: Node; at: number } | null = null
  return {
    start(px: number, py: number, el: Node) { x = px; y = py; touched = el; slid = !!last && now() - last.at < ROLLING_MS && last.el.contains(el) },
    move(px: number, py: number) { if (Math.hypot(px - x, py - y) > MOVE) slid = true },
    end() { touched = null; endedAt = now() },
    /** 只管手指下面的那个列表：别处自己滚的（比如抽卡页的图标条）不影响点按钮 */
    scroll(el: Node) { last = { el, at: now() }; if (touched && el.contains(touched)) slid = true },
    /** 这次 click 要不要拦下；拦过一次就不再拦 */
    blocks() { const b = slid && now() - endedAt < CLICK_MS; slid = false; return b },
  }
}

export function installScrollGuard() {
  const g = scrollGuard()
  const o = { capture: true, passive: true }
  // 多指的（缩放）当成滑动
  addEventListener('touchstart', (e) => { const p = e.touches[0]; g.start(p.clientX, p.clientY, e.target as Node); if (e.touches.length > 1) g.move(Infinity, Infinity) }, o)
  addEventListener('touchmove', (e) => { const p = e.touches[0]; g.move(p.clientX, p.clientY) }, o)
  addEventListener('touchend', () => g.end(), o)
  addEventListener('touchcancel', () => g.end(), o)
  addEventListener('scroll', (e) => g.scroll(e.target as Node), o)
  // detail 是 0 的是键盘和读屏点的，不拦
  addEventListener('click', (e) => { if (e.detail && g.blocks()) { e.preventDefault(); e.stopPropagation() } }, true)
}
