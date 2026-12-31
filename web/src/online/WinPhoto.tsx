// 获胜方合影：结束时赢的人穿着装扮站在一起。玩家和说书人的结算页、存成的结算图都有。赢的人里没有一个穿装扮的就不放
import { useState } from 'react'
import type { FinalInfo, Winner } from '../net/protocol'
import { dressed, type CrowdPerson } from '../account/crowd'
import { LazyCrowd, LazyZoom } from '../account/LazyAvatar'

/** 赢的人。results 没有时（说书人本机的存档）按角色的阵营算 */
export function winnersOf(winner: Winner, results: boolean[] | undefined, roles: FinalInfo['roles'], names: string[], avatars?: string[]): CrowdPerson[] {
  const won = results?.length ? results : (roles ?? []).map((r) => !!r && !!r.evil === (winner === 'evil'))
  const people = won.flatMap((x, seat) => (x ? [{ seat, name: names[seat]?.trim() ?? '', avatar: avatars?.[seat] || undefined }] : []))
  return people.some((p) => dressed(p.avatar)) ? people : []
}
export const winScene = (winner: Winner) => (winner === 'evil' ? 'blood' : 'sunrise')

export function WinPhoto({ winner, people }: { winner: Winner; people: CrowdPerson[] }) {
  const [open, setOpen] = useState<CrowdPerson | null>(null)
  if (!people.length) return null
  return (
    <>
      <LazyCrowd people={people} bg={winScene(winner)} live onPick={setOpen} max={118} style={{ animation: 'st-rise .4s cubic-bezier(.2,.8,.2,1)' }} />
      {open ? <LazyZoom avatar={open.avatar} name={open.name} onClose={() => setOpen(null)} /> : null}
    </>
  )
}
