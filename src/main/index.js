import { app, BrowserWindow, shell, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import appIcon from '../../resources/favicon/icon-512.png?asset'

// Use the Chromium bundled inside the installer (resources/pw-browsers) so end users
// never have to run `playwright install`. Set before any playwright launch; it also
// propagates to the spawned run process via inherited env. Dev keeps the normal cache.
if (app.isPackaged) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = join(process.resourcesPath, 'pw-browsers')
}
import { initDb, flushDb } from './core/db'
import { stopAllRuns } from './core/webRunner'
import { closeAllSessions } from './core/browserSession'
import { nudgeWindowFocus, setMainWindow, getMainWindow } from './core/windowFocus'
import { registerRunnerHandlers } from './ipc/runner'
import { registerApiRunnerHandlers } from './ipc/apiRunner'
import { registerStorageHandlers } from './ipc/storage'
import { registerReporterHandlers } from './ipc/reporter'
import { registerHealthHandlers } from './ipc/health'
import { registerSelectorTesterHandlers } from './ipc/selectorTester'
import { registerElementPickerHandlers } from './ipc/elementPicker'
import { registerNativePickerHandlers } from './ipc/nativePicker'
import { registerRecorderHandlers } from './ipc/recorder'
import { registerDataLibraryHandlers } from './ipc/dataLibrary'
import { registerTransferHandlers } from './ipc/transfer'
import { registerBaselineHandlers } from './ipc/baselines'

function createWindow({ query, ...size } = {}) {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    ...size,
    show: false,
    autoHideMenuBar: true,
    icon: appIcon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  win.on('ready-to-show', () => win.show())

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'] + (query ? `?${new URLSearchParams(query)}` : ''))
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'), { query })
  }
  return win
}

function createMainWindow() {
  const win = createWindow()
  setMainWindow(win)
  // Popped-out Help windows have no use without the app, and would otherwise keep it running.
  win.on('closed', () => BrowserWindow.getAllWindows().forEach(w => w.close()))
}

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.pdr.pdr-automation')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  await initDb()
  registerRunnerHandlers()
  registerApiRunnerHandlers()
  registerStorageHandlers()
  registerReporterHandlers()
  registerHealthHandlers()
  registerSelectorTesterHandlers()
  registerElementPickerHandlers()
  registerNativePickerHandlers()
  registerRecorderHandlers()
  registerDataLibraryHandlers()
  registerBaselineHandlers()
  registerTransferHandlers()

  // Renderer asks for this after a native confirm/alert dismisses — Chromium leaves the
  // webContents without keyboard focus otherwise, killing all inputs until re-activation.
  ipcMain.on('window:refocus', () => nudgeWindowFocus())

  ipcMain.on('window:popOutHelp', (_, topic) => {
    createWindow({ width: 980, height: 760, minWidth: 720, minHeight: 480, query: { popout: 'help', topic: String(topic || 'home') } })
  })
  // A "go there" button in a popped-out Help page drives the app window.
  ipcMain.on('window:openInMain', (_, to, ctx) => {
    const win = getMainWindow()
    if (!win) return
    win.webContents.send('window:openPage', { to, ctx })
    if (win.isMinimized()) win.restore()
    win.focus()
  })

  createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
  })
})

// Flush any debounced DB write before the process exits so no save is lost, and stop any
// in-flight runs so closing the app doesn't leave orphaned node/browser processes behind.
app.on('before-quit', () => { stopAllRuns(); closeAllSessions(); flushDb() })

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
