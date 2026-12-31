// 头像放大到全屏：穿了装扮的看全身，做他选的动作，宠物能点；图标头像放大。点任意地方关闭
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import { useBackLayer } from '../ui/backLayer'
import { SFIcon } from '../ui/SFIcon'
import { Avatar } from './avatars'
import { TALL } from './crowd'
import { decodeLook, isLook } from './look'
import { LookScene } from './LookFigure'
import { MoveFigure } from './MoveFigure'

export function AvatarZoom({ avatar, name, onClose }: { avatar?: string | null; name: string; onClose: () => void }) {
  useBackLayer(true, onClose)
  const look = decodeLook(avatar), moves = !!look && (look.move !== 'none' || look.pet !== 'none')
  return createPortal(
    // 点击不传给下面那一层：它们点背景也会关
    <div role="dialog" aria-label={name} onClick={(e) => { e.stopPropagation(); onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 1200, overflow: 'hidden', background: '#111', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'st-fade .2s ease-out' }}>
      {isLook(avatar) ? (
        <>
          <div style={{ position: 'absolute', inset: 0 }}><LookScene code={avatar!} part="bg" /></div>
          <div style={{ position: 'absolute', inset: 'calc(env(safe-area-inset-top) + 64px) 0 0', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
            {moves ? <MoveFigure code={avatar!} size={Math.floor(Math.min(window.innerWidth, (window.innerHeight - 64) / TALL))} live pets /> : <LookScene code={avatar!} part="man" />}
          </div>
        </>
      ) : <Avatar avatar={avatar} name={name} size={Math.min(420, window.innerWidth - 56, window.innerHeight - 160)} filled />}
      <button data-close aria-label={t('关闭')} style={{ position: 'absolute', right: 14, top: 'calc(env(safe-area-inset-top) + 14px)', width: 42, height: 42, borderRadius: '50%', background: 'rgba(0,0,0,.45)', color: '#fff', display: 'grid', placeItems: 'center' }}>
        <SFIcon name="xmark" size={17} weight="bold" />
      </button>
    </div>,
    document.body,
  )
}
