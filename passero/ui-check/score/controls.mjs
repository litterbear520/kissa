// Check 3: controls that do nothing. Judges the raw click observations from the audit driver.
import { table } from './table.mjs'
import { DEAD_CONTROLS_MAX, STATE_DEPENDENT } from './thresholds.mjs'

/**
 * FEATURE-MAP.md, "还没接上的": controls it says have no action. The check must find each one and call it dead;
 * if it does not, the check is wrong. `optional`: the map names it but the screen may hold no control for it.
 */
const FEATURE_MAP_DEAD = [
  { label: '设置·通知开关', screen: '14-settings-notifications', role: 'switch' },
  {
    label: '设置·整理记忆开关',
    screen: '14-settings-memory-router',
    role: 'switch',
    name: /^整理记忆$/
  },
  { label: '设置·整理记忆的撤销', screen: '14-settings-memory-router', name: /^撤销$/ },
  {
    label: '设置·从 Worker 补记忆',
    screen: '14-settings-memory-project',
    name: /^从所有 Worker 补记忆$/
  },
  { label: '设置·用量', screen: '14-settings-usage', hint: /data-hp=set-main/, optional: true },
  { label: '右侧栏·自动化开关', screen: null, role: 'switch', hint: /data-hp=auto/ },
  { label: '右侧栏·聊天搜索', screen: '02-router-chats', name: /^搜索聊天和 Worker$/ },
  { label: '右侧栏·转发', screen: '24-project-rsb-conn', name: /^从 Router 转一类消息$/ },
  { label: '右侧栏·连接', screen: '03-router-conn', name: /^连接$/ },
  {
    label: '右侧栏·从 Router 转过来开关',
    screen: '24-project-rsb-conn',
    role: 'switch',
    hint: /data-hp=sw/
  }
]

/** Channels any click sends whatever it hits (focus bookkeeping, terminal flow control, telemetry): never an action. */
export const IGNORED_IPC = [
  'ipc:pty:ackData',
  'ipc:ui:setTerminalInputFocused',
  'ipc:ui:setShortcutRecorderFocused',
  'ipc:crashReports:recordBreadcrumb',
  'ipc:runtime:unsubscribe'
]

/** Nodes added to or removed from <head> (style and script tags) are not UI. */
const IN_HEAD = /(^| < )head( |$)/

const union = (lists) => new Set(lists.flat())

/** The effects that count: a) DOM nodes added or removed outside the control (minus spots that change while idle),
 * c) an IPC channel not seen while idle, d) an overlay, URL or native effect. Store changes (b) are reported but do
 * not count alone: a store change with none of a), c), d) shows only on the control itself. */
/** What two uses of one control both showed (the driver uses a control twice when its evidence was weak). */
export function both(a, b) {
  if (!b) {
    return a
  }
  const kept = (x) => (x[0] !== x[1] ? x : null)
  return {
    domAt: Object.fromEntries(
      Object.keys(a.domAt)
        .filter((k) => k in b.domAt)
        .map((k) => [k, 1])
    ),
    keys: a.keys.filter((k) => b.keys.includes(k)),
    main: a.main.filter((m) => b.main.includes(m)),
    overlays: kept(a.overlays) && kept(b.overlays) ? a.overlays : [a.overlays[0], a.overlays[0]],
    url: kept(a.url) && kept(b.url) ? a.url : [a.url[0], a.url[0]]
  }
}

export function judge(seen, noisy) {
  const dom = Object.keys(seen.domAt).filter((at) => !noisy.dom.has(at) && !IN_HEAD.test(at))
  const keys = seen.keys.filter((k) => !noisy.keys.has(k))
  const ipc = seen.main.filter((m) => m.startsWith('ipc:') && !noisy.ipc.has(m))
  const native = seen.main.filter((m) => m.startsWith('native:'))
  const overlay = seen.overlays[0] !== seen.overlays[1]
  const url = seen.url[0] !== seen.url[1]
  const fired = [
    dom.length && 'a:dom',
    ipc.length && 'c:ipc',
    (overlay || url || native.length) && 'd:overlay/url/native'
  ].filter(Boolean)
  return { action: fired.length > 0, fired, dom, keys, ipc, native }
}

const templateRe = (t) =>
  new RegExp(
    `^${t
      .split(/\{\{[^}]*\}\}/)
      .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('.+')}$`
  )

/** The evidence line for a no-action control listed in STATE_DEPENDENT whose same-run gesture did act, else null. */
function stateEvidence(c) {
  const rule = STATE_DEPENDENT.find((r) =>
    r.name ? r.name === c.name : templateRe(r.template).test(c.name)
  )
  const e = c.evidence
  if (!rule || !e || e.gesture !== rule.gesture) {
    return null
  }
  if (e.gesture === 'reveal') {
    const moved = e.after.filter((a, i) => e.before[i] && a.top !== e.before[i].top)
    return moved.length
      ? `sidebar scrolled to its end, then the click moved it: ${moved.map((a, i) => `${e.before[i].top}→${a.top}`).join(', ')}`
      : null
  }
  // The rename gesture's own result: a text field appears.
  const field = e.seen.dom.find((d) => d.op === '+' && /^(input|textarea)\b/.test(d.node))
  return field ? `double-click added ${field.node}` : null
}

export function scoreControls(audit) {
  const out = []
  const live = audit.screens.filter((s) => !s.missing && !s.crashed)
  const noisy = {
    dom: union(live.map((s) => Object.keys(s.idle.domAt))),
    keys: union(live.map((s) => s.idle.keys)),
    ipc: union([...live.map((s) => s.idle.main.filter((m) => m.startsWith('ipc:'))), IGNORED_IPC])
  }
  const hooked = live.every((s) => s.invokeHooked)
  out.push(
    `Main-process invoke handlers hooked: ${hooked ? 'yes' : 'NO on some screen (invoke calls not seen)'}`
  )
  out.push(
    `Ignored IPC channels, fixed: ${IGNORED_IPC.join(', ')}; DOM changes inside <head> are ignored too`
  )
  out.push(
    `Idle baseline (union of every screen's 1.5 s idle watch, plus the fixed list), ignored below:`
  )
  out.push(`  IPC channels (${noisy.ipc.size}): ${[...noisy.ipc].sort().join(', ') || '-'}`)
  out.push(`  store keys (${noisy.keys.size}): ${[...noisy.keys].sort().join(', ') || '-'}`)
  out.push(`  DOM spots (${noisy.dom.size}): ${[...noisy.dom].sort().join(' | ') || '-'}`)

  const dead = [['screen', 'control', 'role', 'kind', 'store-only keys', 'where']]
  const lostRows = [['screen', 'control', 'role']]
  const perScreen = [
    [
      'screen',
      'controls',
      'with action',
      'no action',
      'lost',
      'hidden',
      'disabled',
      'occluded',
      'current'
    ]
  ]
  const excluded = new Map()
  const forms = [['screen', 'text field', 'commit button in its dialog or dock']]
  const states = [['screen', 'control', 'evidence that it acts in another state']]
  const results = []
  let deadCount = 0
  let lostCount = 0
  for (const s of audit.screens) {
    if (s.missing || s.crashed) {
      perScreen.push([
        s.name,
        s.crashed ? 'audit run crashed' : 'missing in app',
        '-',
        '-',
        '-',
        '-',
        '-',
        '-',
        '-'
      ])
      continue
    }
    let acted = 0
    let none = 0
    let lost = 0
    for (const e of s.excluded) {
      excluded.set(`${e.role}|${e.name}`, e)
    }
    for (const c of s.controls) {
      if (c.lost) {
        lost++
        lostRows.push([s.name, c.name, c.role])
        results.push({ screen: s.name, ...c, verdict: 'lost' })
        continue
      }
      if (c.kind === 'type' && c.seen.form) {
        forms.push([s.name, c.name, c.seen.form])
        results.push({ screen: s.name, ...c, verdict: 'form' })
        continue
      }
      const j = judge(both(c.seen, c.again), noisy)
      const shown = !j.action && stateEvidence(c)
      if (shown) {
        states.push([s.name, c.name, shown])
        results.push({ screen: s.name, ...c, verdict: 'state' })
        continue
      }
      results.push({ screen: s.name, ...c, verdict: j.action ? 'action' : 'dead' })
      if (j.action) {
        acted++
      } else {
        none++
        dead.push([s.name, c.name, c.role, c.kind, j.keys.join(' ') || '-', c.hint])
      }
    }
    deadCount += none
    lostCount += lost
    const k = s.skipped
    perScreen.push([
      s.name +
        (s.audit ? ' (audit-only)' : '') +
        (s.resumes?.length ? ` (resumed at ${s.resumes.join(', ')})` : ''),
      s.controls.length,
      acted,
      none,
      lost,
      k.hidden,
      k.disabled,
      k.occluded,
      k.current
    ])
  }
  out.push('')
  out.push('Controls with no action')
  out.push(dead.length > 1 ? table(dead) : '(none)')
  if (lostRows.length > 1) {
    out.push('')
    out.push(
      'Unchecked: not found again after restoring the screen, even in a fresh app (reported, not counted)'
    )
    out.push(table(lostRows))
  }
  out.push('')
  out.push(
    'Form fields: text fields with an enabled commit button in their dialog or dock (listed, not counted)'
  )
  out.push(forms.length > 1 ? table(forms) : '(none)')
  out.push('')
  out.push(
    'State-dependent upstream controls, excluded because this run showed them acting in another state'
  )
  out.push(states.length > 1 ? table(states) : '(none)')
  out.push('')
  out.push('Per screen (hidden, disabled, occluded and current-item controls are not clicked)')
  out.push(table(perScreen))
  out.push('')
  out.push(
    `Excluded, never clicked (close the window or quit): ${[...excluded.values()].map((e) => `${e.role} "${e.name}"`).join(', ') || 'none on these screens'}`
  )

  const sanity = [
    ['feature map (还没接上的)', 'screen', 'checked', 'unchecked', 'caught as no action']
  ]
  let sane = true
  for (const f of FEATURE_MAP_DEAD) {
    const mine = results.filter(
      (r) =>
        (f.screen == null || r.screen === f.screen) &&
        (!f.role || r.role === f.role) &&
        (!f.name || f.name.test(r.name)) &&
        (!f.hint || f.hint.test(r.hint))
    )
    const checked = mine.filter((r) => r.verdict !== 'lost')
    const caught = checked.filter((r) => r.verdict === 'dead').length
    const ok = checked.length ? caught === checked.length : !!f.optional
    sane &&= ok
    sanity.push([
      f.label,
      f.screen ?? 'any screen',
      checked.length || (f.optional ? '0 (no control)' : '0 NOT FOUND'),
      mine.length - checked.length,
      `${caught}${ok ? '' : '  WRONG'}`
    ])
  }
  out.push('')
  out.push('Sanity: the feature map says these do nothing; the check must catch every one')
  out.push(table(sanity))
  const missing = audit.screens.filter((s) => s.missing || s.crashed).length
  const pass = deadCount <= DEAD_CONTROLS_MAX && missing === 0 && sane
  out.push(
    `CHECK 3 controls-without-action: ${pass ? 'PASS' : 'FAIL'} (${deadCount} no action, target ${DEAD_CONTROLS_MAX}; ${lostCount} unchecked; ` +
      `${missing} screens missing in app or crashed; sanity ${sane ? 'ok' : 'FAILED: the check is wrong'})`
  )
  return { text: out.join('\n'), pass }
}
