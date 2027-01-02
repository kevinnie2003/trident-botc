/** 扔道具的动画（GiftLayer.tsx、装扮页的道具预览） */
export const GIFT_CSS = `
@keyframes gift-fly { from { translate: var(--dx) var(--dy); rotate: -260deg; scale: .7 } to { translate: 0 0; rotate: 0deg; scale: 1 } }
@keyframes gift-hop { from { opacity: 1; translate: var(--dx) var(--dy) } 50% { opacity: 1; translate: calc(var(--dx) / 2) calc(var(--dy) / 2 - 64px) } to { opacity: 1; translate: 0 0 } }
@keyframes gift-spin { to { rotate: 720deg } }
@keyframes gift-drop { from { opacity: 1; translate: var(--dx) var(--dy) } to { opacity: 1; translate: 0 0 } }
@keyframes gift-hide { to { visibility: hidden } }
@keyframes gift-land { 0% { opacity: 0; scale: .3 } 12% { opacity: 1; scale: 1.12 } 20% { scale: 1 } 75% { opacity: 1; translate: 0 0 } 100% { opacity: 0; translate: 0 10px } }
@keyframes gift-puff { 0% { opacity: 0; scale: .3 } 18% { opacity: 1; scale: 1.08 } 55% { opacity: 1; scale: 1 } 100% { opacity: 0; scale: 1.25 } }
@keyframes gift-steam { 0% { opacity: 0; translate: 0 8px } 35% { opacity: .85 } 100% { opacity: 0; translate: 0 -12px } }
@keyframes gift-stick { from { opacity: 0; scale: .3 } to { opacity: 1; scale: 1 } }
@keyframes gift-who { 0% { opacity: 0; scale: .7 } 9%, 86% { opacity: 1; scale: 1 } 100% { opacity: 0; scale: .96 } }
@keyframes gift-ask { 0% { opacity: 0; scale: .8 } 3%, 96% { opacity: 1; scale: 1 } 100% { opacity: 0; scale: .96 } }
@keyframes gift-line { 0% { opacity: 0; translate: 0 -8px } 8%, 80% { opacity: 1; translate: 0 0 } 100% { opacity: 0 } }
`
