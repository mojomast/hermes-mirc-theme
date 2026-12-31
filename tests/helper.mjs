// Browser test helper. Use only a throwaway Hermes home.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { chromium as pw } from 'playwright-core'

export const TEST_HOME = process.env.HERMES_TEST_HOME || process.env.MI_HOME || process.env.HERMES_HOME_TEST

export function testHome() {
  if (!TEST_HOME) throw new Error('Set HERMES_TEST_HOME to a throwaway Hermes home before running browser tests.')
  const home = path.resolve(TEST_HOME)
  const defaults = [path.join(os.homedir(), '.hermes')]
  if (defaults.some(p => p === home || (fs.existsSync(p) && fs.existsSync(home) && fs.realpathSync(p) === fs.realpathSync(home))))
    throw new Error('Refusing to run browser tests against the default Hermes home.')
  if (!fs.existsSync(home)) throw new Error('The test Hermes home does not exist: ' + home)
  return home
}

export function link() {
  const home = testHome()
  const args = ['webapp', '--no-open', '--skip-build']
  if (process.env.HERMES_TEST_PORT) args.push('--port', process.env.HERMES_TEST_PORT)
  const env = { HERMES_HOME: home }
  for (const k of ['PATH', 'HOME', 'USERPROFILE', 'TMPDIR', 'TEMP', 'TMP', 'SystemRoot', 'LANG', 'LC_ALL', 'XDG_RUNTIME_DIR'])
    if (process.env[k] !== undefined) env[k] = process.env[k]
  const out = execFileSync(process.env.HERMES_BIN || 'hermes', args, {
    cwd: process.env.HERMES_AGENT_DIR || home, env, encoding: 'utf8'
  })
  const m = out.match(/http:\/\/127\.0\.0\.1:\d+\/webapp\/launch#\S+/)
  if (!m) throw new Error('Hermes did not print a webapp launch link.')
  return m[0]
}

export const chromium = {
  launch: () => pw.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
  })
}

export async function open({ shell = 'redesign', width = 1440, height = 900, reducedMotion } = {}) {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: 'dark', reducedMotion })
  const page = await ctx.newPage()
  const logs = []
  page.on('console', m => { if (m.type() === 'error' || /plugin/i.test(m.text())) logs.push(m.text().slice(0, 240)) })
  page.on('pageerror', e => logs.push('pageerror: ' + String(e).slice(0, 240)))
  await page.goto(link())
  await page.waitForTimeout(8000)
  const u = new URL(page.url())
  if (shell !== 'classic' && u.searchParams.get('shell') !== 'redesign') {
    u.searchParams.set('shell', 'redesign')
    await page.goto(u.href)
    await page.waitForTimeout(4000)
  }
  return { browser, page, logs }
}
