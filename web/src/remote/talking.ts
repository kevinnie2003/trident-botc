// 内置语音里谁在说话、谁关着麦克风（net/voice 更新），小镇和地点里画出来。座位号，说书人是 -1
import { create } from 'zustand'

export const useTalking = create<{ say: ReadonlySet<number>; muted: ReadonlySet<number>; /** 加入了语音才有：退出 */ leave: (() => void) | null }>(() => ({ say: new Set(), muted: new Set(), leave: null }))
