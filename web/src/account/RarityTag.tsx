// 稀有度的小标：tag 是带字的，gem 是小图角上的一颗
import { rounded } from '../ui/kit'
import { RARITY_COLOR, RARITY_NAME, type Rarity } from './lookRarity'

export function RarityTag({ rarity, size = 12 }: { rarity: Rarity; size?: number }) {
  return <span style={{ ...rounded(size, 900), display: 'inline-block', padding: '2px 7px', borderRadius: 999, background: RARITY_COLOR[rarity], color: '#fff', lineHeight: 1.25, whiteSpace: 'nowrap', flexShrink: 0 }}>{RARITY_NAME[rarity]()}</span>
}
export function RarityGem({ rarity }: { rarity: Rarity }) {
  if (!rarity) return null
  return <span aria-label={RARITY_NAME[rarity]()} role="img" style={{ position: 'absolute', left: 8, top: 8, width: 11, height: 11, borderRadius: 3, transform: 'rotate(45deg)', background: RARITY_COLOR[rarity], boxShadow: '0 0 0 2px rgba(255,255,255,.92), 0 1px 4px rgba(0,0,0,.4)' }} />
}
