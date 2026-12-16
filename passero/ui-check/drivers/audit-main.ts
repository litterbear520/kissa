import type { ElectronApplication } from '@stablyai/playwright-test'

type Recorder = { on: boolean; log: string[]; invokeHooked: boolean }

/**
 * Main-process side of the control audit. Records each IPC channel the renderer calls (ipcMain.emit for send, the
 * invoke handler map for invoke) and every native effect a click could have. Native dialogs, menus, shell opens and
 * quits are recorded and NOT performed: on the Mac they would show UI on the user's desktop or end the run.
 */
export async function instrumentMain(app: ElectronApplication): Promise<boolean> {
  return app.evaluate(({ app: electronApp, ipcMain, dialog, shell, Menu, webContents }) => {
    const g = globalThis as unknown as { __auditMain?: Recorder }
    if (g.__auditMain) {
      return g.__auditMain.invokeHooked
    }
    const rec: Recorder = { on: false, log: [], invokeHooked: false }
    g.__auditMain = rec
    const note = (s: string) => {
      if (rec.on) {
        rec.log.push(s)
      }
    }
    const emit = ipcMain.emit.bind(ipcMain)
    ipcMain.emit = ((channel: string, ...args: unknown[]) => {
      note(`ipc:${channel}`)
      return emit(channel, ...args)
    }) as typeof ipcMain.emit
    type Handlers = Map<string, (...a: unknown[]) => unknown>
    const hook = (target: unknown) => {
      const handlers = (target as { _invokeHandlers?: Handlers } | undefined)?._invokeHandlers
      if (!handlers || Reflect.get(handlers, '__audit')) {
        return false
      }
      const get = handlers.get.bind(handlers)
      handlers.get = (channel: string) => {
        const fn = get(channel)
        return (
          fn &&
          ((...a: unknown[]) => {
            note(`ipc:${channel}`)
            return fn(...a)
          })
        )
      }
      Reflect.set(handlers, '__audit', true)
      return true
    }
    rec.invokeHooked = hook(ipcMain)
    for (const wc of webContents.getAllWebContents()) {
      hook(wc.ipc)
    }
    electronApp.on('web-contents-created', (_e, wc) => {
      hook(wc.ipc)
      note('native:web-contents-created')
    })
    electronApp.on('browser-window-created', () => note('native:browser-window-created'))
    const d = dialog as unknown as Record<string, unknown>
    for (const name of Object.keys(d).filter((k) => k.startsWith('show'))) {
      d[name] = (...args: unknown[]) => {
        note(`native:dialog.${name}`)
        const opts = args.find((a) => a && typeof a === 'object' && 'buttons' in a) as
          | { buttons?: string[]; cancelId?: number }
          | undefined
        const cancel = opts?.cancelId ?? Math.max(0, (opts?.buttons?.length ?? 1) - 1)
        if (name.endsWith('Sync')) {
          return name.includes('MessageBox') ? cancel : undefined
        }
        return Promise.resolve(
          name.includes('MessageBox')
            ? { response: cancel, checkboxChecked: false }
            : { canceled: true, filePaths: [], filePath: undefined }
        )
      }
    }
    const sh = shell as unknown as Record<string, unknown>
    for (const name of ['openExternal', 'openPath', 'showItemInFolder', 'trashItem', 'beep']) {
      sh[name] = () => {
        note(`native:shell.${name}`)
        return name === 'openPath' ? Promise.resolve('') : Promise.resolve()
      }
    }
    Menu.prototype.popup = function popup() {
      note('native:menu.popup')
    }
    const ends = { quit: electronApp.quit, exit: electronApp.exit, relaunch: electronApp.relaunch }
    for (const name of ['quit', 'exit', 'relaunch'] as const) {
      electronApp[name] = () => note(`native:app.${name}`)
    }
    Reflect.set(globalThis, '__auditMainEnd', () => Object.assign(electronApp, ends))
    return rec.invokeHooked
  })
}

export async function startMainLog(app: ElectronApplication): Promise<void> {
  await app.evaluate(() => {
    const rec = (globalThis as unknown as { __auditMain: Recorder }).__auditMain
    rec.log = []
    rec.on = true
  })
}

export async function stopMainLog(app: ElectronApplication): Promise<string[]> {
  return app.evaluate(() => {
    const rec = (globalThis as unknown as { __auditMain: Recorder }).__auditMain
    rec.on = false
    return [...new Set(rec.log)]
  })
}

/** Gives quit and exit back so the fixture can close the app. */
export async function releaseMain(app: ElectronApplication): Promise<void> {
  await app.evaluate(() =>
    (Reflect.get(globalThis, '__auditMainEnd') as (() => void) | undefined)?.()
  )
}
