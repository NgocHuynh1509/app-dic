const { app, ipcMain } = require('electron')
const { autoUpdater } = require('electron-updater')

const CHECK_EVERY_MS = 4 * 60 * 60 * 1000 // 4 giờ

function setupUpdater({ getWindow, isFromMain }) {
  autoUpdater.autoDownload = false // hỏi người dùng rồi mới tải
  autoUpdater.autoInstallOnAppQuit = false // không tự cài khi đang đo dở

  let last = { state: 'idle' }
  const send = (payload) => {
    last = payload
    const w = getWindow()
    if (w && !w.isDestroyed()) w.webContents.send('updater:status', payload)
  }

  autoUpdater.on('checking-for-update', () => send({ state: 'checking' }))
  autoUpdater.on('update-available', (i) => send({ state: 'available', version: i.version }))
  autoUpdater.on('update-not-available', () => send({ state: 'none' }))
  autoUpdater.on('download-progress', (p) =>
    send({ state: 'downloading', percent: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', (i) => send({ state: 'downloaded', version: i.version }))
  autoUpdater.on('error', (e) => send({ state: 'error', message: String(e?.message || e) }))

  const check = async () => {
    if (!app.isPackaged) return // bản dev không cập nhật được
    try { await autoUpdater.checkForUpdates() } catch { /* đã gửi qua sự kiện error */ }
  }

  ipcMain.handle('updater:get', (e) => (isFromMain(e) ? { ...last, current: app.getVersion() } : null))
  ipcMain.handle('updater:check', (e) => { if (isFromMain(e)) check() })
  ipcMain.handle('updater:download', (e) => {
    if (isFromMain(e)) autoUpdater.downloadUpdate().catch(() => {})
  })
  ipcMain.handle('updater:install', (e) => {
    if (isFromMain(e)) autoUpdater.quitAndInstall(true, true) // cài im lặng rồi mở lại app
  })

  setTimeout(check, 8000) // kiểm tra sau khi app khởi động xong
  setInterval(check, CHECK_EVERY_MS)
}

module.exports = { setupUpdater }