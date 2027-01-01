// 线上局地点的名字
import { t } from '../i18n'
import type { Place } from '../net/remote'

const NAMES: Record<Place, () => string> = {
  tavern: () => t('酒馆'), library: () => t('图书馆'), church: () => t('教堂'), dock: () => t('码头'), grave: () => t('墓园'), garden: () => t('花园'),
  mill: () => t('磨坊'), market: () => t('集市'), bakery: () => t('面包房'), stable: () => t('马厩'), forge: () => t('铁匠铺'), tower: () => t('钟楼'),
}
/** null 是广场 */
export const placeName = (p: Place | null) => (p ? NAMES[p]() : t('广场'))
