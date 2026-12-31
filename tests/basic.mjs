// Offline checks: manifest, bundle syntax, imports, links and a reproducible build.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = p => fs.readFileSync(path.join(root, p))
const manifest = {}
for (const line of read('plugin.yaml').toString().split(/\r?\n/)) {
  if (!line.trim() || line.trim().startsWith('#')) continue
  const m = line.match(/^([a-z_]+):\s*(.*)$/)
  assert(m, 'Unexpected manifest line: ' + line)
  assert(!(m[1] in manifest), 'Duplicate manifest key: ' + m[1])
  manifest[m[1]] = m[2].startsWith('"') ? JSON.parse(m[2]) : m[2]
}
assert.match(manifest.name, /^[a-z0-9_-]{1,64}$/)
for (const k of ['version', 'description', 'author']) assert(manifest[k], 'Missing ' + k)
assert.equal(manifest.kind, 'standalone')
assert.equal(manifest.requires_hermes, '>=1.1.2')
console.log('PASS manifest')

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-theme-test-'))
try {
  for (const p of ['build.mjs', 'src', 'theme.json'])
    if (fs.existsSync(path.join(root, p))) fs.cpSync(path.join(root, p), path.join(tmp, p), { recursive: true })
  execFileSync(process.execPath, [path.join(tmp, 'build.mjs')], { cwd: tmp, stdio: 'pipe' })
  const built = read('desktop/plugin.js')
  assert(built.equals(fs.readFileSync(path.join(tmp, 'desktop/plugin.js'))), 'desktop/plugin.js is out of date; run node build.mjs')
  console.log('PASS committed bundle matches a fresh build')
  const module = path.join(tmp, 'check.mjs')
  fs.writeFileSync(module, built)
  execFileSync(process.execPath, ['--check', module], { stdio: 'pipe' })
  console.log('PASS bundle syntax')
  const imports = [...built.toString().matchAll(/^import\s.*?from\s*['"]([^'"]+)['"]/gm)].map(m => m[1])
  assert(imports.length > 0 && imports.every(i => ['@hermes/plugin-sdk', 'react', 'react/jsx-runtime'].includes(i)), imports.join(', '))
  assert(built.toString().includes('THEMES_AREA'))
  console.log('PASS desktop SDK imports')
  const readme = read('README.md').toString()
  const refs = [...readme.matchAll(/(?:src|href)="([^"]+)"|\]\(([^)\s]+)\)/g)].map(m => m[1] || m[2])
  for (const ref of refs) {
    if (/^(?:[a-z]+:|#)/i.test(ref)) continue
    assert(fs.existsSync(path.join(root, decodeURIComponent(ref.split('#')[0]))), 'Broken README link: ' + ref)
  }
  console.log('PASS README links')
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
