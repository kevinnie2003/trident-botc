import { useMemo, useState, type CSSProperties } from 'react'
import { usePlayer } from '../net/player'
import { LazyCrowd, LazyZoom } from '../account/LazyAvatar'
import { dressed, type CrowdPerson } from '../account/crowd'

/** 开局前的小镇广场：入座的人穿着装扮站在一起，陆续到齐。发了角色就收起；没人穿装扮时不显示 */
export function TownSquare({ fill, style }: { fill?: boolean; style?: CSSProperties }) {
  const seats = usePlayer((s) => s.room?.seats)
  const [zoom, setZoom] = useState<CrowdPerson | null>(null)
  const people = useMemo(() => (seats ?? []).flatMap((s, seat) => (s.taken ? [{ seat, name: s.name, avatar: s.avatar }] : [])), [seats])
  if (!people.some((p) => dressed(p.avatar))) return null
  return (
    <>
      <LazyCrowd people={people} bg="dusk" fill={fill} max={118} live onPick={setZoom} style={style} />
      {zoom ? <LazyZoom avatar={zoom.avatar} name={zoom.name} onClose={() => setZoom(null)} /> : null}
    </>
  )
}
