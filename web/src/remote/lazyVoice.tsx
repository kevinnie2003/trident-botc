// 内置语音用到才下载（Voice.tsx）。房间没开内置语音的什么都不画
import type { ComponentProps } from 'react'
import { useHost } from '../net/host'
import { usePlayer } from '../net/player'
import { lazyPart } from '../ui/lazyPart'
import type { VoiceJoin, VoiceMic } from './Voice'

const Join = lazyPart<ComponentProps<typeof VoiceJoin>>(() => import('./Voice').then((m) => m.VoiceJoin), { silent: true })
const Mic = lazyPart<ComponentProps<typeof VoiceMic>>(() => import('./Voice').then((m) => m.VoiceMic), { silent: true })
const Cell = lazyPart<object>(() => import('./Voice').then((m) => m.VoiceCell), { silent: true })

export function PlayerJoin({ bare }: { bare?: boolean }) { return usePlayer((s) => s.seat >= 0 && !!s.room?.remote?.voice) ? <Join bare={bare} /> : null }
export function PlayerMicCell() { return usePlayer((s) => s.seat >= 0 && !!s.room?.remote?.voice) ? <Cell /> : null }
export function PlayerMic() { return usePlayer((s) => s.seat >= 0 && !!s.room?.remote?.voice) ? <Mic /> : null }
/** 说书人加入语音，已经在里面就不动 */
export const joinAsHost = () => { void import('./Voice').then((m) => m.joinAsHost()).catch(() => {}) }
export function HostJoin({ bare }: { bare?: boolean }) { return useHost((s) => !!s.room?.remote?.voice) ? <Join host bare={bare} /> : null }
export function HostMic() { return useHost((s) => !!s.room?.remote?.voice) ? <Mic size={36} radius={12} /> : null }
