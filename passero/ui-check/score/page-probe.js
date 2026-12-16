// Browser side of checks 2 and 3. Evaluated as a script in the app window and in the prototype page; it defines
// globalThis.__audit and records raw observations only. The rules that judge them live in gray.mjs and controls.mjs.
;(() => {
  if (globalThis.__audit) {
    return
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const cx = canvas.getContext('2d', { willReadFrequently: true })
  const rgba = (css) => {
    cx.clearRect(0, 0, 1, 1)
    cx.fillStyle = '#000'
    cx.fillStyle = css
    cx.fillRect(0, 0, 1, 1)
    const d = cx.getImageData(0, 0, 1, 1).data
    return [d[0], d[1], d[2], d[3] / 255]
  }
  const over = (top, under) =>
    [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1)
  const lum = (c) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
  }
  const contrast = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }
  const saturation = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => v / 255)
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    if (max === min) {
      return 0
    }
    const l = (max + min) / 2
    return (max - min) / (l > 0.5 ? 2 - max - min : max + min)
  }
  const hex = (c) =>
    `#${c
      .slice(0, 3)
      .map((v) => Math.round(v).toString(16).padStart(2, '0'))
      .join('')}${c[3] < 0.999 ? `/${c[3].toFixed(2)}` : ''}`

  const TOOLTIP = '[role=tooltip],[data-slot=tooltip-content]'
  const isTooltip = (n) => n.nodeType === 1 && (n.matches(TOOLTIP) || !!n.querySelector(TOOLTIP))
  const OVERLAY =
    '[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[data-radix-popper-content-wrapper]'
  const LAYER = '[role=menu],[role=dialog],[role=alertdialog],[data-radix-popper-content-wrapper]'
  const EMPTY_MARK = '[data-slot=command-empty],[cmdk-empty]'
  const CONTROL =
    'button,[role=button],[role=switch],[role=checkbox],[role=tab],[role=menuitem],[role=menuitemcheckbox],' +
    '[role=option],a[href],input[type=checkbox],[aria-haspopup]'
  const TEXT_INPUT =
    'input:not([type]),input[type=text],input[type=search],textarea,[role=searchbox],[role=textbox],' +
    '[contenteditable=""],[contenteditable=true]'

  const label = (el) =>
    el.tagName.toLowerCase() +
    (['data-hp', 'data-slot', 'role', 'aria-label']
      .map((a) => el.getAttribute(a) && `[${a}=${el.getAttribute(a).slice(0, 24)}]`)
      .find(Boolean) ?? '')
  /** A short path of identifying attributes, no indexes: the same spot gets the same key across renders. */
  const named = (n) =>
    ['data-hp', 'data-slot', 'role', 'aria-label', 'id'].some((a) => n.hasAttribute(a))
  /** Up to 4 ancestors, then the nearest one with an identifying attribute, so plain divs still name their area. */
  const pathKey = (el) => {
    const parts = []
    let n = el
    for (; n && n.nodeType === 1 && parts.length < 4; n = n.parentElement) {
      parts.push(label(n))
    }
    while (n && n.nodeType === 1 && !named(n)) {
      n = n.parentElement
    }
    if (n && n.nodeType === 1) {
      parts.push(`… ${label(n)}`)
    }
    return parts.join(' < ')
  }
  const opacity = (el) => {
    let o = 1
    for (let n = el; n; n = n.parentElement) {
      o *= Number.parseFloat(getComputedStyle(n).opacity)
    }
    return o
  }
  const baseBg = () => {
    const v = getComputedStyle(document.body).getPropertyValue('--background').trim()
    const c = v ? rgba(v) : [255, 255, 255, 1]
    return c[3] > 0.999 ? c : [255, 255, 255, 1]
  }
  /** Translucent backgrounds composited over the first opaque one up the ancestors. */
  const effectiveBg = (el) => {
    const layers = []
    for (let n = el; n; n = n.parentElement) {
      const c = rgba(getComputedStyle(n).backgroundColor)
      if (c[3] > 0) {
        layers.push(c)
        if (c[3] > 0.999) {
          break
        }
      }
    }
    if (!layers.length || layers.at(-1)[3] <= 0.999) {
      layers.push(baseBg())
    }
    return layers.reduceRight((under, top) => over(top, under))
  }
  /** Centre of the part of a box inside the viewport, or null when less than 2x2 px of it is. */
  const centre = (rect) => {
    const x0 = Math.max(rect.left, 0)
    const y0 = Math.max(rect.top, 0)
    const x1 = Math.min(rect.right, innerWidth)
    const y1 = Math.min(rect.bottom, innerHeight)
    return x1 - x0 >= 2 && y1 - y0 >= 2 ? { x: (x0 + x1) / 2, y: (y0 + y1) / 2 } : null
  }
  const squash = (s) => (s ?? '').replace(/\s+/g, ' ').trim()

  function textScan() {
    const body = rgba(getComputedStyle(document.body).color)
    const out = []
    const range = document.createRange()
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = squash(n.nodeValue)
      const el = n.parentElement
      if (!text || !el || el.closest('.xterm, script, style, noscript, template')) {
        continue
      }
      range.selectNodeContents(n)
      const p = [...range.getClientRects()].map(centre).find(Boolean)
      if (!p) {
        continue
      }
      const hit = document.elementFromPoint(p.x, p.y)
      if (!hit || !(hit === el || el.contains(hit) || hit.contains(el))) {
        continue
      }
      const cs = getComputedStyle(el)
      const op = opacity(el)
      if (cs.visibility !== 'visible' || op < 0.05) {
        continue
      }
      const color = rgba(cs.color)
      const bg = effectiveBg(el)
      const shown = over([color[0], color[1], color[2], color[3] * op], bg)
      out.push({
        text,
        full: squash(el.textContent).slice(0, 300),
        color: hex([...color.slice(0, 3), color[3] * op]),
        bg: hex(bg),
        contrast: +contrast(shown, bg).toFixed(2),
        saturation: +saturation(color).toFixed(3),
        primary:
          op > 0.99 && color[3] === body[3] && color.every((v, i) => Math.abs(v - body[i]) <= 1),
        emptyMark: !!el.closest(EMPTY_MARK),
        hint: pathKey(el)
      })
    }
    return out
  }

  const state = { controls: [], target: null, changes: null, pre: null, mo: null, snap: null }
  const accName = (el) => {
    const by = el.getAttribute('aria-labelledby')
    const named =
      el.getAttribute('aria-label') ||
      (by &&
        squash(
          by
            .split(/\s+/)
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' ')
        )) ||
      el.getAttribute('placeholder') ||
      el.getAttribute('title') ||
      squash(el.innerText)
    return named ? squash(named).slice(0, 60) : `(unnamed ${el.tagName.toLowerCase()})`
  }
  /** Controls that would close the window or quit the app; listed, never clicked. */
  const QUITS = /^(退出|Quit)( |$)/
  const CURRENT =
    '[aria-current]:not([aria-current=false]),[role=tab][aria-selected=true],[role=option][aria-selected=true]'
  function controls() {
    const skipped = { terminal: 0, hidden: 0, disabled: 0, occluded: 0, current: 0 }
    const excluded = []
    const seen = new Map()
    const layers = [...document.querySelectorAll(LAYER)].filter(
      (l) => !isTooltip(l) && l.getClientRects().length
    )
    state.controls = []
    for (const el of document.querySelectorAll(`${CONTROL},${TEXT_INPUT}`)) {
      if (el.closest('.xterm')) {
        skipped.terminal++
        continue
      }
      const p = centre(el.getBoundingClientRect())
      if (!p || getComputedStyle(el).visibility !== 'visible' || opacity(el) < 0.05) {
        skipped.hidden++
        continue
      }
      if (el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true') {
        skipped.disabled++
        continue
      }
      // The item already shown (current nav row, selected tab or option): choosing it again is a no-op by design.
      if (el.matches(CURRENT)) {
        skipped.current++
        continue
      }
      const hit = document.elementFromPoint(p.x, p.y)
      // With a menu, dialog or popover open, only its own controls are used: any click elsewhere just closes it.
      if (
        !hit ||
        !(hit === el || el.contains(hit)) ||
        (layers.length && !layers.some((l) => l.contains(el)))
      ) {
        skipped.occluded++
        continue
      }
      const typed = el.matches(TEXT_INPUT)
      const tag = el.tagName.toLowerCase()
      const role =
        el.getAttribute('role') ||
        (typed ? 'textbox' : tag === 'a' ? 'link' : tag === 'input' ? 'checkbox' : 'button')
      const name = accName(el)
      if (el.matches('.window-controls-btn') || QUITS.test(name)) {
        excluded.push({ role, name, hint: pathKey(el) })
        continue
      }
      // Digits are left out of the identity: counts and "3 分钟" ages change while a screen is audited.
      const id = `${role}|${name.replace(/\d+/g, '#')}`
      const k = seen.get(id) ?? 0
      seen.set(id, k + 1)
      state.controls.push({
        sig: `${id}#${k}`,
        role,
        name,
        kind: typed ? 'type' : 'click',
        ...p,
        hint: pathKey(el),
        el
      })
    }
    return { list: state.controls.map(({ el: _el, ...c }) => c), skipped, excluded }
  }

  const ser = (v) => {
    try {
      return JSON.stringify(v, (_k, x) =>
        x instanceof Map ? ['__map', [...x]] : x instanceof Set ? ['__set', [...x]] : x
      )
    } catch {
      return '<unserializable>'
    }
  }
  const stores = () =>
    [
      ['app', globalThis.__store],
      ['home', globalThis.__passeroHome?.store]
    ].filter(([, s]) => s)
  const storeJson = () => {
    const out = {}
    for (const [name, s] of stores()) {
      const st = s.getState()
      for (const k of Object.keys(st)) {
        if (typeof st[k] !== 'function') {
          out[`${name}.${k}`] = ser(st[k])
        }
      }
    }
    return out
  }
  const overlays = () =>
    [...document.querySelectorAll(OVERLAY)]
      .filter((e) => !isTooltip(e) && e.getClientRects().length)
      .map((e) => e.getAttribute('role') ?? 'popper')
      .sort()
      .join(',')

  function note(records) {
    for (const r of records) {
      const t = r.target
      if (t.nodeType !== 1 || t.closest('.xterm') || (state.target && state.target.contains(t))) {
        continue
      }
      for (const [op, list] of [
        ['+', r.addedNodes],
        ['-', r.removedNodes]
      ]) {
        for (const n of list) {
          if (
            n.nodeType !== 1 ||
            n === state.target ||
            isTooltip(n) ||
            n.classList.contains('xterm')
          ) {
            continue
          }
          state.changes.push({ op, node: label(n), at: pathKey(t) })
        }
      }
    }
  }
  /** Starts watching; `sig` names the control about to be used (null: an idle baseline). */
  function arm(sig) {
    state.target = sig == null ? null : (state.controls.find((c) => c.sig === sig)?.el ?? null)
    state.changes = []
    state.pre = { stores: storeJson(), overlays: overlays(), url: location.href }
    state.mo = new MutationObserver(note)
    state.mo.observe(document, { childList: true, subtree: true })
  }
  function disarm() {
    note(state.mo.takeRecords())
    state.mo.disconnect()
    const post = storeJson()
    const keys = Object.keys({ ...state.pre.stores, ...post }).filter(
      (k) => state.pre.stores[k] !== post[k]
    )
    const at = {}
    for (const c of state.changes) {
      at[c.at] = (at[c.at] ?? 0) + 1
    }
    return {
      dom: state.changes.slice(0, 8),
      domCount: state.changes.length,
      domAt: at,
      keys,
      overlays: [state.pre.overlays, overlays()],
      url: [state.pre.url, location.href]
    }
  }
  /** Remembers both stores as they are; restore() puts back every key that changed since. */
  const scrollers = () =>
    [...document.body.querySelectorAll('*')].filter(
      (e) =>
        e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)
    )
  function snapshot() {
    state.snap = stores().map(([name, s]) => [name, s, s.getState()])
    state.scroll = scrollers().map((el) => ({ el, key: pathKey(el), top: el.scrollTop }))
    return Object.values(storeJson()).filter((v) => v === '<unserializable>').length
  }
  function restore() {
    for (const [, s, old] of state.snap) {
      const now = s.getState()
      const patch = {}
      for (const k of Object.keys(old)) {
        if (typeof old[k] !== 'function' && old[k] !== now[k]) {
          patch[k] = old[k]
        }
      }
      if (Object.keys(patch).length) {
        s.setState(patch)
      }
    }
  }
  /** Puts scrolled lists back where the snapshot had them (a store restore does not move them). */
  function restoreScroll() {
    const now = scrollers()
    for (const { el, key, top } of state.scroll) {
      const target = el.isConnected ? el : now.find((e) => pathKey(e) === key)
      if (target) {
        target.scrollTop = top
      }
    }
  }
  /** A text field's commit button: an enabled submit or send button in the same dialog or decision dock. */
  const SUBMIT =
    /^(新建 Project|创建|发送|保存|提交|完成|确定|记住|New Project|Create|Send|Save|Submit|Done|OK|Remember)$/
  function formSubmit(sig) {
    const el = state.controls.find((c) => c.sig === sig)?.el
    const box = el?.closest('[role=dialog],[data-hp=dock]')
    const button = box
      ? [...box.querySelectorAll('button,[role=button]')].find(
          (b) =>
            b !== el &&
            !b.matches(':disabled') &&
            b.getAttribute('aria-disabled') !== 'true' &&
            (b.getAttribute('type') === 'submit' ||
              b.matches('[data-hp=send]') ||
              SUBMIT.test(accName(b)))
        )
      : null
    return button ? accName(button) : null
  }
  /** Scroll positions of the left sidebar's scrolled lists; `away` first scrolls each to its end. */
  function sidebarScroll(away) {
    return scrollers()
      .filter((e) => e.getBoundingClientRect().right <= 320)
      .map((e) => {
        if (away) {
          e.scrollTop = e.scrollHeight
        }
        return { key: pathKey(e), top: Math.round(e.scrollTop) }
      })
  }
  globalThis.__audit = {
    textScan,
    controls,
    arm,
    disarm,
    snapshot,
    restore,
    restoreScroll,
    formSubmit,
    sidebarScroll
  }
})()
