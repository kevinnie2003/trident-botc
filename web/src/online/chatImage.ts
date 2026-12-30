// 聊天里发、收图片：选好的图先缩小压成 JPEG，传到房间，再发带编号的消息（net/images.ts）。
// 收到的按编号下载一次，记在内存里；说书人、玩家、旁观的人用各自的口令取，只取得到自己看得到的
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { IMAGE_SIDE, IMAGE_TEXT, type StoredImage } from '../net/images'
import type { ChatImage } from '../net/protocol'
import { imageAccess } from '../net/imageAccess'
import { relayURL } from '../net/relay'
import { showAlert } from '../ui/Alert'
import { uuid } from '../game/uuid'

/** 图片编号 → 本机能显示的网址；下载过一次就一直用 */
const urls = new Map<string, string>()
const loading = new Map<string, Promise<string>>()

const toBlob = (canvas: HTMLCanvasElement, q: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', q))
const toBase64 = (blob: Blob) => new Promise<string>((done, fail) => {
  const r = new FileReader()
  r.onload = () => done(String(r.result).replace(/^[^,]*,/, ''))
  r.onerror = () => fail(new Error('read'))
  r.readAsDataURL(blob)
})

/** 缩到最长边 1440，压到传得上去的大小；读不了的（不是图片）是 null */
async function shrink(file: Blob): Promise<{ image: StoredImage; url: string } | null> {
  const src = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = src
    await img.decode()
    for (let side = IMAGE_SIDE, q = 0.82; side > 300; side = Math.round(side * 0.75), q = Math.max(0.6, q - 0.08)) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.naturalWidth * k))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * k))
      const g = canvas.getContext('2d')
      if (!g) return null
      // JPEG 没有透明，透明的地方垫白
      g.fillStyle = '#fff'
      g.fillRect(0, 0, canvas.width, canvas.height)
      g.drawImage(img, 0, 0, canvas.width, canvas.height)
      const blob = await toBlob(canvas, q)
      if (!blob) return null
      const data = await toBase64(blob)
      if (data.length <= IMAGE_TEXT) return { image: { id: uuid(), w: canvas.width, h: canvas.height, data }, url: URL.createObjectURL(blob) }
    }
    return null
  } catch { return null } finally { URL.revokeObjectURL(src) }
}

/** 传上去；成功返回空字符串，不然是中转的错误文字 */
async function upload(image: StoredImage): Promise<string> {
  const { code, token } = imageAccess()
  if (!code || !token) return '网络连接失败' // i18n-ignore 中转的错误文字，显示时翻
  try {
    const res = await fetch(`${relayURL()}/rooms/${code}/img`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(image), signal: AbortSignal.timeout(60_000),
    })
    if (res.ok) return ''
    return ((await res.json().catch(() => null)) as { error?: string } | null)?.error || '上传失败' // i18n-ignore
  } catch { return '网络连接失败' } // i18n-ignore
}

/**
 * 发一张图：压缩、上传，传好了才叫 send 发带编号的消息。busy 是正在传（显示“发送中”），传失败弹框，可以重试
 */
async function sendImage(file: Blob, send: (image: ChatImage) => void, busy: (preview: ChatImage | null) => void) {
  const made = await shrink(file)
  if (!made) {
    showAlert({ title: t('无法读取此图片'), message: t('请换一张图片重试。'), buttons: [{ label: t('好') }] })
    return
  }
  const { image, url } = made
  const pic: ChatImage = { id: image.id, w: image.w, h: image.h }
  urls.set(image.id, url)
  const go = async () => {
    busy(pic)
    const error = await upload(image)
    busy(null)
    if (!error) { send(pic); return }
    showAlert({ title: t('图片发送失败'), message: t(error), buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('重试'), action: () => { void go() } }] })
  }
  await go()
}

/** 聊天页用：sendPic 发一张图，uploading 是正在传的那张（和“发送中”的排在一起） */
export function useSendImage(send: (image: ChatImage) => void) {
  const [uploading, setUploading] = useState<ChatImage | null>(null)
  return {
    sendPic: (file: Blob) => { void sendImage(file, send, setUploading) },
    uploading: uploading ? [{ id: `up-${uploading.id}`, text: '', img: uploading }] : [],
  }
}

function load(id: string): Promise<string> {
  const old = loading.get(id)
  if (old) return old
  const p = (async () => {
    const { code, token } = imageAccess()
    const res = await fetch(`${relayURL()}/rooms/${code}/img/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) throw new Error(String(res.status))
    const { data } = await res.json() as { data: string }
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
    const url = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }))
    urls.set(id, url)
    return url
  })()
  loading.set(id, p)
  // 没下载成的下次再试
  void p.catch(() => loading.delete(id))
  return p
}

/** 这张图的网址；'' 是正在下载，null 是取不到（again 再试一次） */
export function useChatImage(id: string): [url: string | null, again: () => void] {
  const [url, setUrl] = useState<string | null>(() => urls.get(id) ?? '')
  const [tries, setTries] = useState(0)
  useEffect(() => {
    const have = urls.get(id)
    if (have) { setUrl(have); return }
    let alive = true
    setUrl('')
    load(id).then((u) => { if (alive) setUrl(u) }, () => { if (alive) setUrl(null) })
    return () => { alive = false }
  }, [id, tries])
  return [url, () => setTries((n) => n + 1)]
}
