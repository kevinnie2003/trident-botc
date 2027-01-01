import { useMemo, useState, type CSSProperties } from 'react'
import { usePlayer } from '../net/player'
import { LazyCrowd, LazyZoom } from '../account/LazyAvatar'
import { dressed, type CrowdPerson } from '../account/crowd'
import { tellerOf, useTellerAvatar } from './teller'
import { GiftLayer } from '../ui/GiftLayer'
import { playerAvatar } from './RoomRules'
import { t } from '../i18n'

// 每个座位上的人是什么时候看到的：刚来的演一遍登场特效，翻到别的页再回来不重演
const seen = new Map<string, number>()
const ARRIVE_MS = 4000
function arrivals(code: string, people: CrowdPerson[], me: number): Set<number> {
  const now = Date.now(), first = !seen.has(code)
  if (first) { seen.clear(); seen.set(code, now) }
  const key = (p: CrowdPerson) => `${code} ${p.seat} ${p.name}`
  // 我进来时已经坐着的人不演，只演我自己
  for (const p of people) if (!p.empty && !seen.has(key(p))) seen.set(key(p), first && p.seat !== me ? 0 : now)
  return new Set(people.filter((p) => !p.empty && now - seen.get(key(p))! < ARRIVE_MS).map((p) => p.seat))
}

/** 开局前的小镇广场：入座的人穿着装扮站在一起，陆续到齐，点宠物会动。发了角色就收起；没人穿装扮时不显示 */
export function TownSquare({ fill, bare, onSeat, onPerson, style }: { /** 空位子也画出来，点了换过去 */ onSeat?: (seat: number) => void; /** 点别人做什么，不给就是看装扮 */ onPerson?: (p: CrowdPerson, zoom: () => void) => void; fill?: boolean; /** 页面底下已经铺了小镇 */ bare?: boolean; style?: CSSProperties }) {
  const seats = usePlayer((s) => s.room?.seats), code = usePlayer((s) => s.code), me = usePlayer((s) => s.seat)
  const [zoom, setZoom] = useState<CrowdPerson | null>(null)
  const people = useMemo(() => (seats ?? []).flatMap((s, seat): CrowdPerson[] => (s.taken ? [{ seat, name: s.name, avatar: s.avatar }] : onSeat ? [{ seat, name: t('空'), empty: true }] : [])), [seats, onSeat])
  // 开局前说书人也站在里面，AI 说书的房间没有
  const teller = useTellerAvatar(), ai = usePlayer((s) => !!s.room?.aist), all = useMemo(() => (ai ? people : [...people, tellerOf(teller)]), [people, teller, ai])
  const arrived = useMemo(() => arrivals(code ?? '', people, me), [code, people, me])
  if (!onSeat && !people.some((p) => dressed(p.avatar))) return null
  const pick = (p: CrowdPerson) => { if (p.empty) onSeat?.(p.seat); else if (onPerson && p.seat !== me) onPerson(p, () => setZoom(p)); else setZoom(p) }
  return (
    <>
      <LazyCrowd stage people={all} arrived={arrived} bg={bare ? undefined : 'dusk'} fill={fill} max={118} live onPick={pick} pickable={(p) => !!p.empty || dressed(p.avatar) || (!!onPerson && p.seat !== me)} style={style} />
      <GiftLayer me={me} avatarOf={playerAvatar} deadOf={() => false} />
      {zoom ? <LazyZoom avatar={zoom.avatar} name={zoom.name} onClose={() => setZoom(null)} /> : null}
    </>
  )
}
