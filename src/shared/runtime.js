// Shared shell runtime for the retro desktop theme plugins.
// Everything the plugin adds is removed again when the theme is deselected.
export function createShell(cfg) {
  const root = document.documentElement
  const KEY = cfg.id
  const q = (sel, scope = document) => scope.querySelector(sel)
  const qa = (sel, scope = document) => [...scope.querySelectorAll(sel)]

  // Hermes actions a chrome control can be mapped to.
  const ACTION_CATALOG = [
    ['newChat', 'New chat'],
    ['search', 'Search chats'],
    ['palette', 'Command palette'],
    ['chats', 'Chats (back to chat)'],
    ['prevChat', 'Previous chat'],
    ['nextChat', 'Next chat'],
    ['stop', 'Stop the agent'],
    ['agents', 'Agents'],
    ['connections', 'Connections'],
    ['library', 'Library'],
    ['routines', 'Routines'],
    ['inbox', 'Inbox'],
    ['notifications', 'Notifications'],
    ['market', 'Hermes Market'],
    ['settings', 'Hermes Settings'],
    ['files', 'Files panel'],
    ['browser', 'Browser panel'],
    ['terminal', 'Terminal'],
    ['rightSidebar', 'Toggle right sidebar'],
    ['findInPage', 'Find in page'],
    ['modelPicker', 'Model picker'],
    ['attach', 'Attach a file'],
    ['focusComposer', 'Focus the message box'],
    ['options', 'Theme options'],
    ['wallpaper', 'Wallpaper picker']
  ]

  function mount(ctx) {
    let cleanup
    // Plugin settings: ctx.storage (keys under hermes.plugin.<plugin>.), with localStorage as a fallback.
    const storage = ctx && ctx.storage && typeof ctx.storage.get === 'function' ? ctx.storage : null
    const store = {
      get(k, fallback) {
        if (storage) { try { const v = storage.get(k, undefined); if (v !== undefined && v !== null) return v } catch {} }
        try { const v = localStorage.getItem(KEY + '.' + k); if (v === null) return fallback; try { return JSON.parse(v) } catch { return v } } catch { return fallback }
      },
      set(k, v) {
        if (storage) { try { storage.set(k, v); return } catch {} }
        try { localStorage.setItem(KEY + '.' + k, JSON.stringify(v)) } catch {}
      }
    }
    function runHost(id) {
      try { if (ctx && typeof ctx.runAction === 'function') { const r = ctx.runAction(id); return !r || r.ok !== false } } catch {}
      return false
    }

    function enable() {
      const events = new AbortController()
      const listen = (el, type, fn, capture = false) => el.addEventListener(type, fn, { signal: events.signal, capture })
      const owned = []
      const observers = []
      const timers = []
      function make(parent, tag, cls, text = '') {
        const el = document.createElement(tag)
        if (cls) el.className = cls
        if (text) el.textContent = text
        parent.append(el)
        return el
      }
      function button(parent, cls, text, action, opts = {}) {
        const b = make(parent, 'button', cls, text)
        b.type = 'button'
        if (opts.title) { b.title = opts.title; if (!text) b.setAttribute('aria-label', opts.title) }
        if (opts.icon) b.style.setProperty('--ico', 'var(--art-' + opts.icon + ')')
        if (action) { b.addEventListener('click', action); b.dataset.rtHandler = opts.handler || 'builtin' }
        return b
      }
      function clickReal(sel) {
        const el = typeof sel === 'function' ? sel() : q(sel)
        if (!el) return false
        el.click()
        return true
      }
      const nav = spot => q('.portal-global-nav [data-nav-spot=' + spot + ']') || (spot === 'settings' ? q('[data-slot=global-nav-settings]') : null)
      function stepChat(dir) {
        const rows = sessionRows()
        if (!rows.length) return
        const i = rows.findIndex(r => r.innerText.split('\n')[0].trim() === activeTitle() || r.matches('[aria-current], :has([aria-current])'))
        const n = rows[(Math.max(i, 0) + dir + rows.length) % rows.length]
        n?.querySelector('button')?.click() ?? n?.click()
      }
      const actions = {
        newChat: () => clickReal('.portal-new-session-main') || clickReal('[aria-label="New chat"]') || runHost('session.new'),
        search: () => clickReal('.portal-global-nav .portal-nav-search-btn') || clickReal('[data-slot=global-nav-header] [aria-label="Search"]') || clickReal('[aria-label="Search chats"]') || runHost('session.focusSearch'),
        searchChats: () => clickReal('[aria-label="Search chats"]') || actions.search(),
        palette: () => runHost('nav.commandPalette'),
        nav: spot => clickReal(() => nav(spot)),
        settings: () => clickReal('[data-slot=global-nav-settings]') || runHost('nav.settings'),
        chats: () => clickReal(() => nav('chat')) || clickReal('[data-slot=overlay-back]'),
        back: () => clickReal('[data-slot=overlay-back]') || actions.chats(),
        prevChat: () => stepChat(-1),
        nextChat: () => stepChat(1),
        stop: () => clickReal('button[aria-label="Stop"]'),
        files: () => runHost('view.showFiles'),
        browser: () => runHost('view.showBrowser'),
        terminal: () => runHost('view.showTerminal'),
        rightSidebar: () => clickReal('[data-slot=portal-side-panel-toggle]') || runHost('view.toggleRightSidebar'),
        findInPage: () => runHost('view.findInPage'),
        modelPicker: () => clickReal('[data-slot=composer-surface] [aria-label*="odel"]') || clickReal('[data-slot=composer-surface] button[aria-haspopup]'),
        attach: () => clickReal('[data-slot=composer-surface] [aria-label*="ttach"]') || clickReal('[data-slot=composer-surface] button'),
        focusComposer: () => { const i = q('[data-slot=composer-rich-input]'); if (i) i.focus(); else runHost('composer.focus') },
        options: () => api.openOptions?.('display'),
        wallpaper: () => api.openOptions?.('wallpaper')
      }
      const named = {
        agents: 'profiles', connections: 'capabilities', library: 'artifacts', routines: 'cron', inbox: 'inbox', notifications: 'notifications'
      }
      function marketButton() {
        return qa('.portal-global-nav button').find(b => /market/i.test(b.getAttribute('aria-label') || b.textContent || ''))
      }
      function runNamed(name) {
        if (named[name]) return actions.nav(named[name])
        if (name === 'market') { const b = marketButton(); if (b) { b.click(); return true } return false }
        const fn = actions[name]
        if (fn) { fn(); return true }
        return false
      }
      function activeTitle() {
        const tab = q('[data-slot=pane-tab][data-active=true] [data-slot=pane-tab-label]')
        const t = tab?.textContent?.trim()
        return t || 'Untitled chat'
      }
      function channelName(title = activeTitle()) {
        return '#' + (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled')
      }
      function isRunning() {
        return !!q('button[aria-label="Stop"]') || !!q('[data-streaming=true]')
      }
      let lastConnected = null
      function isConnected() {
        const gw = q('[data-slot=gateway-heading]')
        if (gw && gw.dataset.tone) lastConnected = gw.dataset.tone === 'online'
        else if (gw && gw.getBoundingClientRect().width > 0 && gw.innerText.trim()) lastConnected = /connected/i.test(gw.innerText) && !/not connected|offline|disconnected/i.test(gw.innerText)
        if (lastConnected === null) {
          const chip = q('[data-slot=portal-status-bar]')
          lastConnected = !(chip && /offline|disconnected/i.test(chip.innerText))
        }
        return lastConnected
      }
      function agentNames() {
        const names = qa('[data-slot=agent-group]').map(g => (g.getAttribute('aria-label') || '').split(' · ')[0].trim()).filter(Boolean)
        return [...new Set(names)]
      }
      function sessionRows() {
        const all = qa('.portal-session-row')
        const vis = all.filter(r => r.getBoundingClientRect().width > 0 || r.offsetParent)
        return vis.length ? vis : all
      }

      // ---- sound (synthesized, off until the user turns it on) ----
      let audio
      function tone(freq, dur, type = 'square', gain = 0.04, delay = 0) {
        if (!prefs.sound) return
        try {
          audio ??= new (window.AudioContext || window.webkitAudioContext)()
          const t0 = audio.currentTime + delay
          const o = audio.createOscillator(), g = audio.createGain()
          o.type = type; o.frequency.setValueAtTime(freq, t0)
          g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
          o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + dur + 0.02)
        } catch {}
      }
      const sounds = {
        click: () => tone(880, 0.05, 'square', 0.025),
        join: () => { tone(660, 0.08, 'sine', 0.05); tone(990, 0.1, 'sine', 0.05, 0.09) },
        part: () => { tone(880, 0.08, 'sine', 0.05); tone(550, 0.12, 'sine', 0.05, 0.09) },
        done: () => { tone(784, 0.09, 'triangle', 0.06); tone(1175, 0.16, 'triangle', 0.06, 0.1) },
        open: () => { tone(523, 0.07, 'triangle', 0.05); tone(784, 0.12, 'triangle', 0.05, 0.07) }
      }

      // ---- preferences (saved in the plugin's settings) ----
      const walls = cfg.walls
      const schemes = cfg.schemes || [{ id: 'default', label: 'Default' }]
      const fonts = cfg.fonts || [{ id: 'default', label: 'Default' }]
      const decorOptions = cfg.decorations || []
      const saved = store.get('prefs', null) || {}
      // migrate the earlier per-key localStorage values
      const legacy = k => { try { return localStorage.getItem(KEY + '.' + k) } catch { return null } }
      const prefs = {
        wall: saved.wall ?? legacy('wall') ?? walls[0].id,
        sound: saved.sound ?? (legacy('sound') === 'on'),
        lowDeco: saved.lowDeco ?? (legacy('deco') === 'low'),
        scheme: saved.scheme ?? schemes[0].id,
        font: saved.font ?? fonts[0].id,
        density: saved.density ?? 'normal',
        decor: Object.assign({}, saved.decor || {}),
        buttons: Object.assign({}, saved.buttons || {})
      }
      if (!walls.some(w => w.id === prefs.wall)) prefs.wall = walls[0].id
      if (!schemes.some(s => s.id === prefs.scheme)) prefs.scheme = schemes[0].id
      if (!fonts.some(f => f.id === prefs.font)) prefs.font = fonts[0].id
      const savePrefs = () => store.set('prefs', prefs)
      function applyPrefs() {
        root.dataset.rtWall = prefs.wall
        root.dataset.rtScheme = prefs.scheme
        root.dataset.rtFont = prefs.font
        root.dataset.rtDensity = prefs.density
        root.toggleAttribute('data-rt-lowdeco', !!prefs.lowDeco)
        root.toggleAttribute('data-rt-sound', !!prefs.sound)
        for (const d of decorOptions) root.toggleAttribute('data-rt-hide-' + d.id, prefs.decor[d.id] === false)
        chrome.refresh?.()
      }

      const api = {
        root, store, q, qa, make, button, clickReal, actions, nav, activeTitle, channelName, isRunning,
        agentNames, sessionRows, isConnected, sounds, tone, listen, owned, cfg, prefs, runNamed,
        get soundOn() { return !!prefs.sound },
        setSound(on) { prefs.sound = !!on; savePrefs(); applyPrefs(); if (on) sounds.open() },
        get lowDeco() { return !!prefs.lowDeco },
        setDeco(low) { prefs.lowDeco = !!low; savePrefs(); applyPrefs() },
        get wall() { return prefs.wall },
        setWall(id) { if (walls.some(w => w.id === id)) { prefs.wall = id; savePrefs(); applyPrefs() } },
        openWallpaper: null, openOptions: null,
        // A chrome control with a default Hermes action that the user can remap in Options > Buttons.
        control(el, id, label, def) {
          el.dataset.rtControl = id
          el.dataset.rtHandler = 'action'
          el.dataset.rtDefault = def
          el.dataset.rtLabel = label
          controls.push({ el, id, label, def })
          el.addEventListener('click', ev => {
            const mapped = prefs.buttons[id]
            if (mapped && mapped !== def) { ev.preventDefault(); ev.stopImmediatePropagation(); runNamed(mapped) }
          })
          return el
        }
      }
      const controls = []

      // ---- options dialog (also hosts the wallpaper picker) ----
      const dialog = make(document.body, 'dialog', 'rt-dialog rt-walldlg rt-options')
      owned.push(dialog)
      dialog.setAttribute('aria-label', cfg.optionsTitle || 'Options')
      const dtitle = make(dialog, 'header', 'rt-dtitle')
      const dtitleText = make(dtitle, 'span', 'rt-dtitle-text', cfg.optionsTitle || 'Options')
      button(dtitle, 'rt-dclose', '', () => dialog.close(), { title: 'Close', handler: 'dialog' })
      const dmain = make(dialog, 'div', 'rt-omain')
      const navList = make(dmain, 'div', 'rt-onav')
      navList.setAttribute('role', 'tablist')
      const pages = make(dmain, 'div', 'rt-opages')
      const pageMap = {}
      const navButtons = {}
      const pageDefs = [['display', cfg.displayLabel || 'Display'], ['wallpaper', 'Wallpaper'], ['sounds', 'Sounds'], ['decor', 'Decorations'], ['buttons', 'Buttons']]
      for (const [pid, label] of pageDefs) {
        const nb = button(navList, 'rt-onav-item', label, () => showPage(pid), { handler: 'dialog' })
        nb.dataset.page = pid; nb.setAttribute('role', 'tab')
        navButtons[pid] = nb
        const pg = make(pages, 'section', 'rt-opage rt-opage-' + pid)
        pg.dataset.page = pid
        pageMap[pid] = pg
      }
      function showPage(pid) {
        for (const [k, pg] of Object.entries(pageMap)) pg.hidden = k !== pid
        for (const [k, nb] of Object.entries(navButtons)) nb.setAttribute('aria-selected', String(k === pid))
        dialog.dataset.page = pid
      }
      function field(parent, label, options, get, set) {
        const row = make(parent, 'label', 'rt-ofield')
        make(row, 'span', 'rt-ofield-label', label)
        const sel = make(row, 'select', 'rt-oselect'); sel.dataset.rtHandler = 'dialog'
        for (const o of options) { const op = make(sel, 'option', '', o.label); op.value = o.id }
        sel.value = get()
        sel.addEventListener('change', () => { set(sel.value); savePrefs(); applyPrefs() })
        return sel
      }
      function check(parent, label, get, set) {
        const row = make(parent, 'label', 'rt-check')
        const box = make(row, 'input'); box.type = 'checkbox'; box.dataset.rtHandler = 'dialog'
        make(row, 'span', '', label)
        box.checked = get()
        box.addEventListener('change', () => { set(box.checked); savePrefs(); applyPrefs() })
        return box
      }
      // Display page
      const disp = pageMap.display
      make(disp, 'h3', 'rt-oh', cfg.displayLabel || 'Display')
      const schemeSel = field(disp, 'Color scheme', schemes, () => prefs.scheme, v => { prefs.scheme = v })
      const fontSel = field(disp, 'Font', fonts, () => prefs.font, v => { prefs.font = v })
      const densSel = field(disp, 'Density', [{ id: 'compact', label: 'Compact' }, { id: 'normal', label: 'Normal' }, { id: 'spacious', label: 'Spacious' }], () => prefs.density, v => { prefs.density = v })
      // Wallpaper page
      const wp = pageMap.wallpaper
      const dbody = make(wp, 'div', 'rt-dbody')
      const preview = make(dbody, 'div', 'rt-wallpreview')
      preview.setAttribute('aria-hidden', 'true')
      make(preview, 'div', 'rt-wallpreview-win', cfg.label)
      const list = make(dbody, 'div', 'rt-walllist')
      list.setAttribute('role', 'listbox')
      list.setAttribute('aria-label', 'Background')
      let draftWall = prefs.wall
      function paintWall() {
        dialog.dataset.rtDraft = draftWall
        for (const b of list.children) b.setAttribute('aria-selected', String(b.dataset.value === draftWall))
      }
      for (const w of walls) {
        const b = button(list, 'rt-wallchoice', w.label, () => { draftWall = w.id; paintWall() }, { handler: 'dialog' })
        b.dataset.value = w.id
        b.setAttribute('role', 'option')
        const sw = make(b, 'span', 'rt-wallswatch')
        sw.dataset.value = w.id
      }
      const wfoot = make(wp, 'div', 'rt-wfoot')
      button(wfoot, 'rt-dbtn', 'Apply wallpaper', () => api.setWall(draftWall), { handler: 'dialog' })
      // Sounds page
      const sp = pageMap.sounds
      make(sp, 'h3', 'rt-oh', 'Sounds')
      const soundBox = check(sp, 'Play ' + (cfg.soundLabel || 'sounds'), () => !!prefs.sound, v => { prefs.sound = v; if (v) sounds.open() })
      make(sp, 'p', 'rt-onote', 'Sounds are synthesized in the browser. Nothing is downloaded.')
      // Decorations page
      const dp = pageMap.decor
      make(dp, 'h3', 'rt-oh', 'Decorations')
      const lowBox = check(dp, 'Low decoration ( plainer panels, no animation )'.replace('( ', '(').replace(' )', ')'), () => !!prefs.lowDeco, v => { prefs.lowDeco = v })
      const decoBoxes = decorOptions.map(d => [d, check(dp, 'Show ' + d.label, () => prefs.decor[d.id] !== false, v => { prefs.decor[d.id] = v })])
      // Buttons page
      const bp = pageMap.buttons
      make(bp, 'h3', 'rt-oh', 'Configure buttons')
      make(bp, 'p', 'rt-onote', 'Choose which Hermes action each toolbar icon, tab and caption button runs.')
      const btable = make(bp, 'div', 'rt-btable')
      function paintButtons() {
        btable.replaceChildren()
        for (const c of controls) {
          if (!c.el.isConnected) continue
          const row = make(btable, 'label', 'rt-brow')
          make(row, 'span', 'rt-blabel', c.label)
          const sel = make(row, 'select', 'rt-oselect'); sel.dataset.rtHandler = 'dialog'
          sel.dataset.control = c.id
          for (const [aid, alabel] of ACTION_CATALOG) { const op = make(sel, 'option', '', alabel + (aid === c.def ? ' (default)' : '')); op.value = aid }
          sel.value = prefs.buttons[c.id] || c.def
          sel.addEventListener('change', () => {
            if (sel.value === c.def) delete prefs.buttons[c.id]; else prefs.buttons[c.id] = sel.value
            savePrefs()
          })
        }
      }
      const dfoot = make(dialog, 'footer', 'rt-dfoot')
      button(dfoot, 'rt-dbtn', 'Reset to defaults', () => {
        Object.assign(prefs, { wall: walls[0].id, sound: false, lowDeco: false, scheme: schemes[0].id, font: fonts[0].id, density: 'normal', decor: {}, buttons: {} })
        savePrefs(); applyPrefs(); syncDialog()
      }, { handler: 'dialog' })
      button(dfoot, 'rt-dbtn rt-dbtn-primary', 'OK', () => { api.setWall(draftWall); dialog.close() }, { handler: 'dialog' })
      button(dfoot, 'rt-dbtn', 'Cancel', () => dialog.close(), { handler: 'dialog' })
      button(dfoot, 'rt-dbtn rt-apply', 'Apply', () => api.setWall(draftWall), { handler: 'dialog' })
      function syncDialog() {
        draftWall = prefs.wall
        paintWall()
        schemeSel.value = prefs.scheme; fontSel.value = prefs.font; densSel.value = prefs.density
        soundBox.checked = !!prefs.sound
        lowBox.checked = !!prefs.lowDeco
        for (const [d, box] of decoBoxes) box.checked = prefs.decor[d.id] !== false
        paintButtons()
      }
      api.openOptions = (page = 'display') => { syncDialog(); showPage(page); if (!dialog.open) dialog.showModal() }
      api.openWallpaper = () => api.openOptions('wallpaper')

      // ---- theme chrome ----
      const chrome = cfg.build(api) || {}
      for (const el of chrome.elements || []) owned.push(el)
      applyPrefs()

      // ---- live state sync ----
      let lastTitle = activeTitle()
      let wasRunning = isRunning()
      function refresh() {
        const t = activeTitle()
        if (t !== lastTitle) { lastTitle = t; chrome.onTitle?.(t) }
        const run = isRunning()
        if (run !== wasRunning) { wasRunning = run; if (!run) sounds.done(); chrome.onRunning?.(run) }
        root.toggleAttribute('data-rt-running', run)
        chrome.refresh?.()
      }
      let pending = 0
      const mo = new MutationObserver(changes => {
        if (pending) return
        if (changes.every(c => c.target.closest?.('.rt-chrome, .rt-dialog, [data-slot=composer-rich-input]'))) return
        pending = requestAnimationFrame(() => { pending = 0; refresh() })
      })
      mo.observe(document.body, { childList: true, subtree: true, characterData: true })
      observers.push(mo)
      refresh()

      listen(document, 'click', e => {
        if (prefs.sound && e.target.closest?.('button') && !e.target.closest?.('.rt-dialog')) sounds.click()
      }, true)

      return () => {
        events.abort()
        for (const o of observers) o.disconnect()
        for (const t of timers) clearInterval(t)
        cancelAnimationFrame(pending)
        chrome.destroy?.()
        for (const el of owned) el.remove()
        try { audio?.close() } catch {}
        delete root.dataset.rtWall
        delete root.dataset.rtScheme
        delete root.dataset.rtFont
        delete root.dataset.rtDensity
        root.removeAttribute('data-rt-lowdeco')
        root.removeAttribute('data-rt-running')
        root.removeAttribute('data-rt-sound')
        for (const d of decorOptions) root.removeAttribute('data-rt-hide-' + d.id)
      }
    }
    function sync() {
      if (root.dataset.hermesTheme === cfg.id && root.dataset.shell === 'portal') cleanup ??= enable()
      else { cleanup?.(); cleanup = undefined }
    }
    const observer = new MutationObserver(sync)
    observer.observe(root, { attributes: true, attributeFilter: ['data-shell', 'data-hermes-theme'] })
    sync()
    ctx.onDispose(() => { observer.disconnect(); cleanup?.() })
  }

  return {
    id: cfg.id, name: cfg.label,
    register(ctx) {
      ctx.register({ id: 'theme', area: cfg.THEMES_AREA, data: {
        name: cfg.id, label: cfg.label, description: cfg.description,
        colors: cfg.colors, darkColors: cfg.colors,
        typography: { fontSans: cfg.fontSans, fontMono: cfg.fontMono },
        customCSS: cfg.css
      } })
      mount(ctx)
    }
  }
}
