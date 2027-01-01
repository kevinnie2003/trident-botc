// 把播报的句子和文件名写成一份清单给 make.py，删掉不再用的录音。用法见 README.md
import { existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { clipName, LINES } from '../../web/src/ui/voiceLines.ts'

const names = new Map(LINES.map((l) => [l, clipName(l)])), keep = new Set([...names.values()].map((n) => `${n}.mp3`))
if (new Set(names.values()).size !== LINES.length) throw new Error('有重复的句子或重名的文件')
for (const v of ['f', 'm']) {
  const dir = resolve(import.meta.dirname, '../../web/public/voice', v)
  for (const f of existsSync(dir) ? readdirSync(dir) : []) if (!keep.has(f)) rmSync(resolve(dir, f))
}
writeFileSync(process.argv[2], JSON.stringify([...names]))
console.log(`${LINES.length} 句`)
