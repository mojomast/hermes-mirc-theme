// mlRC "Channel 6.16" shell: classic IRC client MDI look for Hermes Desktop.
import { THEMES_AREA } from '@hermes/plugin-sdk'
import { createShell } from './shared/runtime.js'

const id = 'shell-mirc'
const colors = {
  background: '#ffffff', foreground: '#101010', card: '#ffffff', cardForeground: '#101010',
  muted: '#d4d0c8', mutedForeground: '#404040', popover: '#ffffff', popoverForeground: '#101010',
  primary: '#000080', primaryForeground: '#ffffff', secondary: '#d4d0c8', secondaryForeground: '#101010',
  accent: '#000080', accentForeground: '#ffffff', midground: '#000080', midgroundForeground: '#ffffff',
  destructive: '#b00000', destructiveForeground: '#ffffff', border: '#808080', input: '#808080',
  ring: '#003db8', composerRing: '#808080', sidebarBackground: '#d4d0c8', sidebarBorder: '#808080',
  userBubble: '#ffffff', userBubbleBorder: '#ffffff'
}

function build(api) {
  const { make, button, actions, sounds } = api
  const elements = []
  const top = make(document.body, 'div', 'rt-chrome rt-top mc-top'); elements.push(top)

  // title bar
  const title = make(top, 'div', 'mc-title')
  make(title, 'span', 'mc-title-icon')
  const titleText = make(title, 'span', 'mc-title-text', '')
  const caps = make(title, 'span', 'mc-caps')
  const capDefault = { min: 'chats', max: 'rightSidebar', close: 'chats' }
  const capAction = { min: () => api.runNamed('chats'), max: () => api.runNamed('rightSidebar'), close: () => api.runNamed('chats') }
  for (const [cls, label] of [['min', 'Minimize'], ['max', 'Maximize'], ['close', 'Close']]) {
    const b = button(caps, 'mc-cap mc-cap-' + cls, '', () => capAction[cls](), { title: label })
    api.control(b, 'caption.' + cls, 'Title bar: ' + label, capDefault[cls])
    b.tabIndex = -1
  }

  // menu bar
  const menubar = make(top, 'div', 'mc-menubar')
  menubar.setAttribute('role', 'menubar')
  const pops = []
  function closeMenus() { for (const p of pops) { p.pop.hidden = true; p.head.setAttribute('aria-expanded', 'false') } }
  function menu(label, items) {
    const wrap = make(menubar, 'div', 'rt-menu mc-menu')
    const head = button(wrap, 'mc-menu-head', label, () => {
      const open = pop.hidden
      closeMenus()
      if (open) { pop.hidden = false; head.setAttribute('aria-expanded', 'true') }
    })
    head.setAttribute('aria-haspopup', 'menu'); head.setAttribute('aria-expanded', 'false'); head.dataset.rtHandler = 'menu'
    const pop = make(wrap, 'div', 'rt-menu-pop mc-menu-pop')
    pop.hidden = true; pop.setAttribute('role', 'menu')
    for (const it of items) {
      if (it === '-') { make(pop, 'hr'); continue }
      const b = button(pop, 'mc-menu-item', it[0], () => { closeMenus(); it[1]() })
      b.setAttribute('role', 'menuitem')
      if (it[2]) make(b, 'span', 'mc-menu-key', it[2])
    }
    pops.push({ pop, head })
    return head
  }
  const toggleNicks = () => api.root.toggleAttribute('data-mc-nonicks')
  menu('File', [['New chat', actions.newChat, 'Alt+N'], ['Search chats', actions.searchChats], '-', ['Wallpaper…', () => api.openWallpaper()], ['Options…', () => api.openOptions('display')], ['Exit to chats', actions.chats]])
  menu('View', [['Chats', actions.chats], ['Library', () => actions.nav('artifacts')], ['Routines', () => actions.nav('cron')], ['Inbox', () => actions.nav('inbox')], '-', ['Show/hide nick list', toggleNicks]])
  menu('Favorites', [['Agents', () => actions.nav('profiles')], ['Connections', () => actions.nav('capabilities')], ['Hermes Market', () => actions.nav('market')]])
  menu('Tools', [['Settings', actions.settings], ['Notifications', () => actions.nav('notifications')], '-', ['Options…', () => api.openOptions('display')], ['Configure buttons…', () => api.openOptions('buttons')], ['Wallpaper…', () => api.openWallpaper()]])
  menu('Commands', [['New chat', actions.newChat], ['Search', actions.search]])
  menu('Window', [['Show/hide nick list', toggleNicks], ['Back to chats', actions.chats]])
  menu('Help', [['Hermes Market', () => actions.nav('market')], ['About wallpaper…', () => api.openWallpaper()]])
  api.listen(document, 'pointerdown', e => { if (!e.target.closest?.('.mc-menu')) closeMenus() }, true)
  api.listen(document, 'keydown', e => { if (e.key === 'Escape') closeMenus() }, true)

  // toolbar
  const toolbar = make(top, 'div', 'mc-toolbar')
  toolbar.setAttribute('role', 'toolbar'); toolbar.setAttribute('aria-label', 'mlRC toolbar')
  const tools = [
    ['bolt', 'New chat', actions.newChat], ['plug', 'Back to chats', actions.chats], '|',
    ['computer', 'Agents', () => actions.nav('profiles')], ['folder', 'Library', () => actions.nav('artifacts')], ['chat', 'Chats', actions.chats], '|',
    ['bubble', 'Inbox', () => actions.nav('inbox')], ['agents', 'Connections', () => actions.nav('capabilities')], '|',
    ['search', 'Search chats', actions.searchChats], ['binoculars', 'Search', actions.search], ['docs', 'Routines', () => actions.nav('cron')], ['pencil', 'New chat', actions.newChat],
    ['smiley', 'Notifications', () => actions.nav('notifications')], ['clock', 'Routines', () => actions.nav('cron')], '|',
    ['network', 'Hermes Market', () => actions.nav('market')], ['folder2', 'Library', () => actions.nav('artifacts')], '|',
    ['nicks', 'Show/hide nick list', toggleNicks], ['settings', 'Wallpaper and sounds…', () => api.openWallpaper()], ['help', 'mlRC Options', () => api.openOptions('display')]
  ]
  const seenTools = {}
  const toolDefaults = { bolt: 'newChat', plug: 'chats', computer: 'agents', folder: 'library', chat: 'chats', bubble: 'inbox', agents: 'connections', search: 'search', binoculars: 'palette', docs: 'routines', pencil: 'newChat', smiley: 'notifications', clock: 'routines', network: 'market', folder2: 'files', settings: 'options', help: 'options' }
  for (const t of tools) {
    if (t === '|') { make(toolbar, 'span', 'mc-toolsep'); continue }
    const b = button(toolbar, 'mc-tool', '', t[2], { title: t[1] })
    b.dataset.icon = t[0]
    if (toolDefaults[t[0]] && t[0] !== 'nicks') api.control(b, 'toolbar.' + t[0] + (seenTools[t[0]] ? '-' + seenTools[t[0]] : ''), 'Toolbar: ' + t[1], toolDefaults[t[0]])
    else b.dataset.rtHandler = 'theme'
    seenTools[t[0]] = (seenTools[t[0]] || 0) + 1
  }

  // nick list (right)
  const right = make(document.body, 'aside', 'rt-chrome rt-right mc-nicks'); elements.push(right)
  right.setAttribute('aria-label', 'Nick list')
  const nickHead = make(right, 'div', 'mc-nicks-head', '')
  const nickList = make(right, 'ul', 'mc-nicks-list')

  // bottom: MDI switchbar + status window
  const bottom = make(document.body, 'div', 'rt-chrome rt-bottom mc-bottom'); elements.push(bottom)
  const sw = make(bottom, 'div', 'mc-switchbar')
  const status = make(bottom, 'div', 'mc-status')
  const stConn = make(status, 'span', 'mc-status-cell mc-status-conn')
  make(stConn, 'span', 'mc-led')
  const stConnText = make(stConn, 'span', '', '')
  const stState = make(status, 'span', 'mc-status-cell mc-status-state', '')
  const stUsers = make(status, 'span', 'mc-status-cell mc-status-users')
  make(stUsers, 'span', 'mc-users-ico')
  const stUsersText = make(stUsers, 'span', '', '')
  const stClock = make(status, 'span', 'mc-status-cell mc-status-clock', '')

  let switchSig = ''
  function refresh() {
    const title = api.activeTitle()
    const chan = api.channelName(title)
    titleText.textContent = 'mlRC - [' + chan + ' on hermes.local]'
    nickHead.textContent = chan
    // switchbar: status + real session rows
    const rows = api.sessionRows()
    const sig = title + '|' + rows.map(r => r.innerText.split('\n')[0] + (r.getAttribute('aria-current') || '') + (r.dataset.active || '')).join('|')
    if (sig !== switchSig) {
      switchSig = sig
      sw.replaceChildren()
      const s0 = button(sw, 'mc-switch', 'Status', actions.chats)
      s0.dataset.rtHandler = 'builtin'
      make(s0, 'span', 'mc-switch-ico mc-switch-status')
      s0.prepend(s0.lastChild)
      for (const r of rows) {
        const label = r.innerText.split('\n')[0].trim()
        if (!label) continue
        const b = button(sw, 'mc-switch', label, () => r.click())
        b.dataset.rtHandler = 'builtin'
        const ico = make(b, 'span', 'mc-switch-ico')
        b.prepend(ico)
        const current = r.matches('[aria-current], [data-active=true], [aria-selected=true]') || r.querySelector('[aria-current]') || label === title
        if (current) b.setAttribute('aria-pressed', 'true')
      }
    }
    // nicks: the user plus the real agents on this device
    const agents = api.agentNames()
    const nickSig = agents.join('|')
    if (nickList.dataset.sig !== nickSig) {
      nickList.dataset.sig = nickSig
      nickList.replaceChildren()
      const me = make(nickList, 'li', 'mc-nick mc-nick-me', 'you')
      for (const a of agents) make(nickList, 'li', 'mc-nick mc-nick-agent', a)
      stUsersText.textContent = 'Users: ' + (agents.length + 1)
    }
    const offer = api.q('.portal-usage-offer')
    if (offer && !offer.querySelector('.mc-notice-title')) api.make(offer, 'span', 'mc-notice-title', 'mlRC Notice')
    const connected = api.isConnected()
    stConnText.textContent = connected ? 'hermes.local' : 'Not connected'
    stConn.classList.toggle('mc-off', !connected)
    stState.textContent = api.isRunning() ? 'Agent working…' : 'Ready'
    const now = new Date()
    stClock.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  const clock = setInterval(refresh, 30000)
  refresh()
  return { elements, refresh, destroy() { clearInterval(clock); document.querySelectorAll('.mc-notice-title').forEach(e => e.remove()) }, onTitle() { sounds.join() } }
}

export default createShell({
  id, THEMES_AREA, label: 'mlRC Channel 6.16',
  description: 'Classic IRC client look: MDI title bar, menus, toolbar, channel tree, nick list, switchbar and status window.',
  colors, fontSans: '"Liberation Sans", Arial, sans-serif', fontMono: '"Fixedsys Excelsior", "Liberation Mono", monospace',
  css: '/*theme*/', build,
  wallpaperTitle: 'mlRC Background', soundLabel: 'join/part sounds',
  walls: [{ id: 'marble', label: 'Marble (kit)' }, { id: 'gray', label: 'Classic gray' }, { id: 'navy', label: 'Navy' }],
  optionsTitle: 'mlRC Options', displayLabel: 'Display',
  schemes: [{ id: 'default', label: 'Classic navy' }, { id: 'teal', label: 'Teal' }, { id: 'burgundy', label: 'Burgundy' }, { id: 'slate', label: 'Slate gray' }],
  fonts: [{ id: 'default', label: 'Fixedsys (channel log)' }, { id: 'sans', label: 'Sans serif' }, { id: 'mono', label: 'Monospace' }],
  decorations: [{ id: 'nicks', label: 'nick list' }, { id: 'toolbar', label: 'toolbar' }, { id: 'switchbar', label: 'switchbar' }]
})
