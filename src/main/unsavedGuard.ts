import { app, dialog, ipcMain } from 'electron'
import type { BrowserWindow } from 'electron'
import { clearAutosave } from './ipc/sessionHandlers'

// The renderer owns the mix; it tells us whenever "has unsaved work" changes.
let unsaved = false
let sessionPath: string | undefined
// Set once the user has answered, so the close we then trigger isn't asked again.
let approved = false
let asking = false
let quitting = false

export function registerUnsavedGuard(): void {
  ipcMain.on('session:setUnsaved', (_, value: boolean, filePath: string | null) => {
    unsaved = value
    sessionPath = filePath ?? undefined
  })
  app.on('before-quit', () => { quitting = true })
}

/** Ask before this window closes with unsaved work, whether from the close
 *  button or from quitting. */
export function guardWindowClose(win: BrowserWindow): void {
  win.on('close', (event) => {
    if (!unsaved || approved) return
    event.preventDefault() // also cancels a quit in progress; resumed below
    if (asking) return
    confirmUnsaved(win)
      .then((ok) => {
        if (!ok) { quitting = false; return }
        approveClose()
        if (quitting) app.quit()
        else win.close()
      })
      .catch((e) => { quitting = false; console.error('[unsavedGuard]', e) })
  })
  win.on('closed', () => {
    unsaved = false
    approved = false
    quitting = false
  })
}

/** Resolves true when it's fine to close: nothing unsaved, saved, or discarded. */
export async function confirmUnsaved(win: BrowserWindow): Promise<boolean> {
  if (!unsaved) return true
  if (asking) return false
  asking = true
  try {
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['Save', "Don't Save", 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      message: 'Save the changes to your mix?',
      detail: "Your changes will be lost if you don't save them.",
    })
    if (response === 0) return await saveInRenderer(win)
    if (response === 1) {
      await clearAutosave(sessionPath)
      return true
    }
    return false
  } finally {
    asking = false
  }
}

/** Let the next close through. Expires, so an update install that never closes
 *  the window can't leave later work unprotected. */
export function approveClose(): void {
  approved = true
  setTimeout(() => { approved = false }, 10_000)
}

function saveInRenderer(win: BrowserWindow): Promise<boolean> {
  return new Promise((resolve) => {
    const finish = (ok: boolean): void => {
      ipcMain.removeListener('session:saveBeforeCloseResult', onResult)
      if (!win.isDestroyed()) win.webContents.removeListener('render-process-gone', onGone)
      resolve(ok)
    }
    const onResult = (_: unknown, ok: boolean): void => finish(ok === true)
    const onGone = (): void => finish(false)
    ipcMain.on('session:saveBeforeCloseResult', onResult)
    win.webContents.on('render-process-gone', onGone)
    win.webContents.send('session:saveBeforeClose')
  })
}
