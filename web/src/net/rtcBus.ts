// 内置语音（voice.ts）用到才下载，房间的回音先经过这里
import type { RtcReply } from './protocol'

export const rtcBus: { reply: (r: RtcReply) => void } = { reply: () => {} }
