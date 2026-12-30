// 阵营名和颜色
import { t } from '../../i18n'
import type { Side } from '../types'

export const sideName = (s: Side) => (s === 'evil' ? t('邪恶') : t('善良'))
export const sideInk = (s: Side) => (s === 'evil' ? 'var(--inkDemon)' : 'var(--inkTownsfolk)')
