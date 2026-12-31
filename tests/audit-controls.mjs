#!/usr/bin/env node
// Control audit for the mlRC Hermes theme.
// Fails (exit 1) if any element this theme adds that looks clickable (button, link, input, select,
// menu item, tab, option, focusable element, or pointer cursor) has no handler, or if a configurable
// control has no default action. Also checks that Options > Buttons lists every configurable control.
//
// usage: node tests/audit-controls.mjs [--self-test]
//   --self-test also injects a dead button and confirms the audit reports it.
// Needs HERMES_TEST_HOME pointing at a throwaway Hermes home; installs this build there for testing.
import { chromium, link, testHome } from './helper.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const THEME_ID = 'shell-mirc'
const QUERY = 'mlRC'
const FOLDER = 'mirc'
const HOME = testHome()
const here = path.dirname(fileURLToPath(import.meta.url))
const selfTest = process.argv.includes('--self-test')

export function auditControls() {
  const ownedRoots = [...document.querySelectorAll('.rt-chrome, .rt-dialog, .rt-menu-pop, [class*="rt-switch"], .rt-nicklist')]
  const seen = new Set()
  const all = []
  const walk = (root) => {
    for (const el of [root, ...root.querySelectorAll('*')]) {
      if (!seen.has(el)) { seen.add(el); all.push(el) }
      if (el.shadowRoot) walk(el.shadowRoot)
    }
  }
  for (const r of ownedRoots) walk(r)
  const bad = []
  const rows = []
  let checked = 0
  for (const el of all) {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' && !el.closest('dialog')) { /* hidden menus still count */ }
    const tag = el.tagName
    const role = el.getAttribute('role') || ''
    const looks = ['BUTTON', 'SELECT', 'A', 'SUMMARY'].includes(tag) || (tag === 'INPUT' && !['hidden'].includes(el.type)) ||
      ['button', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'link', 'tab', 'option'].includes(role) ||
      (el.hasAttribute('tabindex') && el.tabIndex >= 0) || (cs.cursor === 'pointer' && cs.pointerEvents !== 'none')
    if (!looks) continue
    // parts inside a handled control (icons, labels) belong to that control
    const owner = el.parentElement && el.parentElement.closest('[data-rt-handler], [data-rt-control]')
    if (owner && !el.hasAttribute('data-rt-control') && !['BUTTON', 'SELECT', 'INPUT', 'A'].includes(tag)) continue
    if (el.closest('[data-rt-audit-ignore]')) continue
    checked++
    const handler = el.getAttribute('data-rt-handler') || ''
    const control = el.getAttribute('data-rt-control') || ''
    const def = el.getAttribute('data-rt-default') || ''
    const label = (el.getAttribute('data-rt-label') || el.getAttribute('title') || el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)
    const cls = typeof el.className === 'string' ? el.className : ''
    const where = el.closest('.rt-dialog') ? 'options dialog' : (cls.split(/\s+/).find(c => /^(mc|lw|kz|rt)-/.test(c)) || 'chrome')
    rows.push({ tag: tag.toLowerCase(), cls, label, where, handler, control, def })
    if (!handler) bad.push(tag.toLowerCase() + '.' + cls + ' "' + label + '" has no handler')
    else if (handler === 'action' && (!control || !def)) bad.push(tag.toLowerCase() + '.' + cls + ' "' + label + '" is configurable but has no id or default action')
  }
  return { checked, bad, rows, configurable: document.querySelectorAll('[data-rt-control]').length }
}


const plugin = path.join(here, '..', 'desktop', 'plugin.js')
if (fs.existsSync(plugin)) {
  fs.mkdirSync(path.join(HOME, 'desktop-plugins', FOLDER + '-shell'), { recursive: true })
  fs.copyFileSync(plugin, path.join(HOME, 'desktop-plugins', FOLDER + '-shell', 'plugin.js'))
}

const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
let failures = 0
const say = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }
try {
  await page.goto(link())
  await page.waitForTimeout(8000)
  const u = new URL(page.url()); u.searchParams.set('shell', 'redesign')
  await page.goto(u.href); await page.waitForTimeout(7000)
  if ((await page.evaluate(() => document.documentElement.dataset.hermesTheme)) !== THEME_ID) {
    await page.keyboard.press('Control+k'); await page.waitForTimeout(1000)
    await page.keyboard.type(QUERY); await page.waitForTimeout(1300)
    await page.keyboard.press('Enter'); await page.waitForTimeout(3000)
    await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  }
  const theme = await page.evaluate(() => document.documentElement.dataset.hermesTheme)
  say(theme === THEME_ID, 'theme ' + THEME_ID + ' is active (got ' + theme + ')')

  const merged = new Map()
  const collect = async (state) => {
    const a = await page.evaluate(auditControls)
    for (const r of a.rows) merged.set(r.cls + '|' + r.label + '|' + r.control, r)
    say(a.bad.length === 0 && a.checked > 0, state + ': ' + a.checked + ' clickable elements checked, ' + a.bad.length + ' dead' + (a.bad.length ? '\n    ' + a.bad.join('\n    ') : ''))
    return a
  }
  const landing = await collect('main window')

  // open every menu so menu items are in the DOM and visible
  const menus = await page.evaluate(() => [...document.querySelectorAll('.rt-chrome [aria-haspopup=menu], .rt-chrome .rt-menu > button')].length)
  for (let i = 0; i < menus; i++) {
    await page.evaluate((i) => { const m = [...document.querySelectorAll('.rt-chrome [aria-haspopup=menu], .rt-chrome .rt-menu > button')][i]; m && m.click() }, i)
    await page.waitForTimeout(300)
    await collect('menu ' + (i + 1))
    await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  }

  // options dialog, every page
  await page.evaluate(() => {
    const wb = document.querySelector('.kz-wallbtn')
    if (wb) { wb.click(); return }
    const item = [...document.querySelectorAll('.rt-menu-pop button')].find(b => /Options|Preferences/.test(b.textContent))
    if (item) { item.closest('.rt-menu')?.querySelector('button')?.click(); item.click() }
  })
  await page.waitForTimeout(700)
  const open = await page.evaluate(() => !!document.querySelector('.rt-options')?.open)
  say(open, 'options dialog opens')
  for (const p of ['display', 'wallpaper', 'sounds', 'decor', 'buttons']) {
    await page.evaluate((p) => document.querySelector('.rt-onav-item[data-page=' + p + ']')?.click(), p)
    await page.waitForTimeout(250)
    await collect('options > ' + p)
  }
  const mapRows = await page.evaluate(() => document.querySelectorAll('.rt-btable select').length)
  const configurable = await page.evaluate(() => document.querySelectorAll('[data-rt-control]').length)
  say(mapRows > 0 && mapRows === configurable, 'configure buttons lists every configurable control (' + mapRows + ' rows, ' + configurable + ' controls)')

  if (selfTest) {
    await page.evaluate(() => { const b = document.createElement('button'); b.className = 'rt-dead-test'; b.textContent = 'Dead'; document.querySelector('.rt-chrome').appendChild(b) })
    const a = await page.evaluate(auditControls)
    say(a.bad.some(b => /rt-dead-test/.test(b)), 'self-test: an injected dead button is reported')
    await page.evaluate(() => document.querySelector('.rt-dead-test')?.remove())
  }

  console.log('\nControls found (' + merged.size + '):')
  for (const r of merged.values()) console.log('  ' + [r.label || '(icon)', r.where, r.control ? 'configurable, default ' + r.def : r.handler].join(' | '))
} catch (e) {
  say(false, 'audit crashed: ' + String(e).slice(0, 300))
} finally {
  await browser.close()
}
console.log(failures ? '\n' + failures + ' audit check(s) failed' : '\naudit passed: no dead controls')
process.exit(failures ? 1 : 0)
