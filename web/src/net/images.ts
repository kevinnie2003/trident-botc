// 聊天里的图片（私信、群聊、旁观聊天）：发的人先在手机上缩小、压成 JPEG，传到房间里（POST /rooms/<房间号>/img），再发带编号的消息。
// 图只存在房间里，跟房间一起删，不进存档、复盘和账号。中转也用这个文件：收图时照这里的上限和格式查。测试在 images.test.ts

/** 一个房间最多几张、一张最多多少字（base64，约 450 KB） */
export const MAX_IMAGES = 120
export const IMAGE_TEXT = 620_000
/** 缩到最长边多少像素 */
export const IMAGE_SIDE = 1440

export interface StoredImage { id: string; w: number; h: number; /** 图片内容，JPEG 的 base64，前面没有 data: */ data: string }

const side = (v: unknown) => (Number.isFinite(v) && (v as number) >= 1 && (v as number) <= 4000 ? Math.round(v as number) : 0)

/** 收到的图片：只要 JPEG，格式不对、太大都不收 */
export function cleanImage(raw: unknown): StoredImage | null {
  const b = raw as Partial<Record<keyof StoredImage, unknown>> | null
  if (!b || typeof b !== 'object' || typeof b.id !== 'string' || typeof b.data !== 'string') return null
  const w = side(b.w), h = side(b.h)
  // JPEG 开头的三个字节 FF D8 FF 写成 base64 就是 /9j/
  if (!/^[\w-]{8,64}$/.test(b.id) || !w || !h || b.data.length > IMAGE_TEXT || !b.data.startsWith('/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(b.data)) return null
  return { id: b.id, w, h, data: b.data }
}

/** 显示多大：按原来的比例，不超过 max，太扁太长的裁掉一些（点开看全图） */
export function shownSize(w: number, h: number, max = 220): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(w, h))
  return { width: Math.max(72, Math.round(w * k)), height: Math.max(56, Math.round(h * k)) }
}
