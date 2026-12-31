// Builds desktop/plugin.js for one retro shell theme.
// Usage: node build.mjs   (run in the repository root)
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const shared = path.resolve(here, 'src/shared')
const cfg = JSON.parse(fs.readFileSync(path.join(here, 'theme.json'), 'utf8'))
const assets = JSON.parse(execFileSync('python3', [path.join(shared, 'assets.py'), cfg.theme, JSON.stringify(cfg.limits || {})], { encoding: 'utf8', maxBuffer: 64 << 20 }))
const font = p => fs.readFileSync(p).toString('base64')
const fontPath = path.join(here, 'src/fonts/FSEX302.woff2')

let css = fs.readFileSync(path.join(shared, 'base.css'), 'utf8') + '\n' + fs.readFileSync(path.join(here, 'src/theme.css'), 'utf8')
// kit art as CSS variables
const vars = Object.entries(assets).map(([k, v]) => '  --art-' + k + ': url("' + v + '");').join('\n')
css = css.replace(':root[data-shell=portal][data-hermes-theme="' + cfg.id + '"] {', m => m + '\n' + vars)
for (const [k, v] of Object.entries(cfg.extraArt || {})) {
  const file = path.resolve(here, v)
  const uri = 'data:image/png;base64,' + fs.readFileSync(file).toString('base64')
  css = css.replace(':root[data-shell=portal][data-hermes-theme="' + cfg.id + '"] {', m => m + '\n  --art-' + k + ': url("' + uri + '");')
}
css = css.replaceAll('FONT_FSEX', font(fontPath))

let src = fs.readFileSync(path.join(here, 'src/plugin.js'), 'utf8')
const runtime = fs.readFileSync(path.join(shared, 'runtime.js'), 'utf8').replace(/^export function/m, 'function')
src = src.replace(/^import \{ createShell \} from .*$/m, () => runtime)
src = '/* ' + cfg.label + ' — standalone Hermes Desktop theme plugin. Built by build.mjs from src/. */\n' + src.replace("'/*theme*/'", () => JSON.stringify(css))
fs.mkdirSync(path.join(here, 'desktop'), { recursive: true })
fs.writeFileSync(path.join(here, 'desktop/plugin.js'), src)
console.log('wrote desktop/plugin.js', src.length, 'bytes;', Object.keys(assets).length, 'kit assets')
