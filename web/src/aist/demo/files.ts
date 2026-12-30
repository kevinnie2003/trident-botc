// 试玩页在 claude.ai 的沙盒里，网页自己不能下载、不能调系统分享：存图改走页面自带的下载功能
type Save = { save: (x: { filename: string; data: Blob }) => Promise<unknown> }
type Host = { claude?: { use?: (name: string) => Promise<unknown> } }

const blobs = new Map<string, Blob>()
const { createObjectURL } = URL
URL.createObjectURL = (x: Blob | MediaSource) => { const url = createObjectURL.call(URL, x); if (x instanceof Blob) blobs.set(url, x); return url }
try { Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true }) } catch { /* 改不了就照原来的 */ }

const { click } = HTMLAnchorElement.prototype
HTMLAnchorElement.prototype.click = function () {
  const data = blobs.get(this.href), filename = this.download
  if (!data || !filename) { click.call(this); return }
  void ((window as unknown as Host).claude?.use?.('downloads') ?? Promise.resolve(null))
    .then((d) => (d ? (d as Save).save({ filename, data }) : click.call(this))).catch(() => { /* 没有同意保存 */ })
}
