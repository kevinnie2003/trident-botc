/** 扔道具的动画（GiftLayer.tsx、装扮页的道具预览） */
export const GIFT_CSS = `
@keyframes gift-fly { from { translate: var(--dx) var(--dy); rotate: -260deg; scale: .7 } to { translate: 0 0; rotate: 0deg; scale: 1 } }
@keyframes gift-hide { to { visibility: hidden } }
@keyframes gift-land { 0% { opacity: 0; scale: .3 } 12% { opacity: 1; scale: 1.12 } 20% { scale: 1 } 75% { opacity: 1; translate: 0 0 } 100% { opacity: 0; translate: 0 10px } }
@keyframes gift-stick { from { opacity: 0; scale: .3 } to { opacity: 1; scale: 1 } }
@keyframes gift-who { 0% { opacity: 0; scale: .7 } 9%, 86% { opacity: 1; scale: 1 } 100% { opacity: 0; scale: .96 } }
@keyframes gift-line { 0% { opacity: 0; translate: 0 -8px } 8%, 80% { opacity: 1; translate: 0 0 } 100% { opacity: 0 } }
`
