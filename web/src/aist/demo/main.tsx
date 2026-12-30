// 试玩局的入口。用 scripts/build-aist-demo.mjs 打包成一个网页文件，不进网站
import './storage'
import './files'
import '../../index.css'
import { createRoot } from 'react-dom/client'
import { loadGameData } from '../../game/loadScript'
import { toScript } from '../setup'
import { App } from './App'
import { loadTrial } from './game'
import { troublePlans } from './plans'

const raw: unknown = JSON.parse(document.getElementById('script-data')!.textContent!)
const script = toScript(loadGameData(raw as Parameters<typeof loadGameData>[0]))
loadTrial()
createRoot(document.getElementById('root')!).render(<App script={script} plans={troublePlans(script)} />)
