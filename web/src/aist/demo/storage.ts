// 页面放在别的地方打开时 localStorage 可能不让用：换成内存里的一份。要在别的模块之前加载
import { swapToMemoryStorage } from '../../net/memoryStorage'

try { localStorage.setItem('aist-test', '1'); localStorage.removeItem('aist-test') } catch {
  if (!swapToMemoryStorage()) {
    const data = new Map<string, string>()
    try { Object.defineProperty(window, 'localStorage', { configurable: true, value: { get length() { return data.size }, key: (i: number) => [...data.keys()][i] ?? null, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v) }, removeItem: (k: string) => { data.delete(k) }, clear: () => data.clear() } }) } catch { /* 刷新后重新开始 */ }
  }
}
// 浅色深色：看页面的地方会在根元素上写 data-theme；没写就跟系统
const root = document.documentElement
const dark = matchMedia('(prefers-color-scheme: dark)')
let own = ''
const follow = () => { if (!root.dataset.theme || root.dataset.theme === own) root.dataset.theme = own = dark.matches ? 'dark' : 'light' }
follow()
dark.addEventListener('change', follow)
new MutationObserver(follow).observe(root, { attributes: true, attributeFilter: ['data-theme'] })
