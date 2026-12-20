const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  dialog,
  nativeImage,
  Notification,
  session,
  shell,
  clipboard,
  protocol,
  screen,
  net,
} = require("electron")
const { spawn } = require("node:child_process")
const fs = require("node:fs")
const path = require("node:path")
const { Backend } = require("./backend")
const { createAccountService } = require("./account")
const { createExtensionService } = require("./extensions")
const { applySessionSecurity, applyContentsSecurity, isTrusted, openExternal } = require("./security")
const { register: registerProtocols, mimeFor } = require("./protocol")
const menu = require("./menu")
const settings = require("./settings")
const { LEGACY_PROFILE_NAMES, migrateLegacyProfile } = require("./profile")

const DEV = !app.isPackaged || process.argv.includes("--dev")
const SMOKE = process.argv.includes("--smoke")
const WEBUI = process.argv.includes("--webui")
const APP_NAME = "DevEco Code Workbench"
const APP_ID = "io.github.pymmn.DevEcoCodeWorkbench"
const RENDERER_ORIGIN = "oc://renderer"
const EXTENSIONS_ORIGIN = "oc://extensions"
const TRUSTED_ORIGINS = [RENDERER_ORIGIN, EXTENSIONS_ORIGIN]
const MAX_READ = 64 * 1024 * 1024
const STARTED_AT = Date.now()

protocol.registerSchemesAsPrivileged([
  {
    scheme: "oc",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
])

app.setName(APP_NAME)
if (process.platform === "win32") app.setAppUserModelId(APP_ID)

const profileMigration = migrateLegacyProfile({
  legacyDirs: LEGACY_PROFILE_NAMES.map((name) => path.join(app.getPath("appData"), name)),
  targetDir: app.getPath("userData"),
})

const state = {
  backend: null,
  account: null,
  extensions: null,
  windows: new Set(),
  extensionWindow: null,
  tray: null,
  quitting: false,
  restarting: false,
  logs: [],
  pluginEvents: [],
  errors: [],
  pickedFiles: new Set(),
  project: null,
  webui: WEBUI,
  timings: {
    startedAt: new Date(STARTED_AT).toISOString(),
    appReadyMs: null,
    bootVisibleMs: null,
    backendReadyMs: null,
    mainLoadedMs: null,
  },
}

let cachedIcon = null

function iconPath() {
  const candidates = app.isPackaged
    ? [path.join(process.resourcesPath, "icon.png"), path.join(process.resourcesPath, "ui", "icon.png")]
    : [
        path.join(__dirname, "..", "..", "build", "icon.png"),
        path.join(__dirname, "..", "..", "ui", "icon.png"),
      ]
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate
    } catch {
      // Ignore an unreadable icon candidate.
    }
  }
  return null
}

function loadIcon() {
  if (cachedIcon) return cachedIcon
  const file = iconPath()
  cachedIcon = file ? nativeImage.createFromPath(file) : nativeImage.createEmpty()
  return cachedIcon
}

function remember(value) {
  const text = String(value == null ? "" : value)
  if (!text) return
  const stamp = new Date().toISOString()
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue
    state.logs.push(`[${stamp}] ${line}\n`)
  }
  if (state.logs.length > 800) state.logs.splice(0, state.logs.length - 800)
  rememberPluginLog(text)
  if (SMOKE) writeSmokeConsole(text)
}

function rememberPluginLog(text) {
  if (!/failed to (?:load|install) plugin|Failed to (?:load|install) plugin|Plugin .* skipped/i.test(text)) return
  const pathMatch = text.match(/"path"\s*:\s*"([^"]+)"/)
  const specMatch =
    text.match(/Failed to load plugin ([^\s:]+):/i) ||
    text.match(/Failed to install plugin ([^\s:]+):/i) ||
    text.match(/Plugin ([^\s:]+) skipped:/i)
  const spec = String((pathMatch && pathMatch[1]) || (specMatch && specMatch[1]) || "").trim()
  if (!spec) return
  const message = String(text).trim().slice(0, 1200)
  const last = state.pluginEvents[state.pluginEvents.length - 1]
  if (last && last.spec === spec && last.message === message) return
  state.pluginEvents.push({
    at: Date.now(),
    spec,
    stage: /skipped:/i.test(message) ? "compatibility" : /install/i.test(message) ? "install" : "server",
    message,
    directory: "",
  })
  if (state.pluginEvents.length > 200) {
    state.pluginEvents.splice(0, state.pluginEvents.length - 200)
  }
}

function rememberPluginEvent(event) {
  const payload = event && event.payload
  if (!payload || payload.type !== "session.error") return
  const error = payload.properties && payload.properties.error
  const message = String((error && error.message) || (payload.properties && payload.properties.message) || "").trim()
  if (!message || !/(plugin|skill)/i.test(message)) return
  const specMatch =
    message.match(/Failed to load plugin ([^\s:]+):/i) ||
    message.match(/Plugin ([^\s:]+) skipped:/i) ||
    message.match(/Failed to install plugin ([^\s:]+):/i)
  const stageMatch = message.match(/skipped:/i) ? "compatibility" : /install/i.test(message) ? "install" : "load"
  state.pluginEvents.push({
    at: Date.now(),
    spec: specMatch ? specMatch[1] : "",
    stage: stageMatch,
    message,
    directory: String((event && event.directory) || ""),
  })
  if (state.pluginEvents.length > 200) {
    state.pluginEvents.splice(0, state.pluginEvents.length - 200)
  }
}

let smokeConsoleUnavailable = false
let smokeConsoleGuarded = false

function writeSmokeConsole(text) {
  if (smokeConsoleUnavailable) return
  const stderr = process.stderr
  if (!stderr || stderr.destroyed || !stderr.writable) {
    smokeConsoleUnavailable = true
    return
  }
  if (!smokeConsoleGuarded) {
    smokeConsoleGuarded = true
    stderr.on("error", (error) => {
      if (error && error.code === "EPIPE") smokeConsoleUnavailable = true
    })
  }
  try {
    stderr.write(text)
  } catch {
    smokeConsoleUnavailable = true
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function argValue(name) {
  const index = process.argv.indexOf(name)
  if (index < 0) return null
  const value = process.argv[index + 1]
  return value && !value.startsWith("--") ? value : null
}

function reportPath() {
  const value = argValue("--report")
  return value ? path.resolve(value) : null
}

function writeReport(data) {
  const file = reportPath()
  if (!file) return null
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8")
  return file
}

async function stopForExit(code) {
  try {
    if (state.backend) await state.backend.stop()
  } catch (error) {
    remember(`[shutdown] ${String((error && error.message) || error)}\n`)
  } finally {
    state.backend = null
    app.exit(code)
  }
}

function encodeDirectory(directory) {
  return Buffer.from(directory, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")
}

function decodeDirectory(value) {
  try {
    const normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/")
    return Buffer.from(normalized, "base64").toString("utf8")
  } catch {
    return null
  }
}

function directoryExists(directory) {
  try {
    return Boolean(directory) && fs.statSync(directory).isDirectory()
  } catch {
    return false
  }
}

function projectForUrl(value) {
  try {
    const url = new URL(value)
    if (`${url.protocol}//${url.host}` !== RENDERER_ORIGIN) return null
    const segment = url.pathname.split("/").filter(Boolean)[0]
    if (!segment) return null
    const directory = decodeDirectory(segment)
    return directory && path.isAbsolute(directory) ? directory : null
  } catch {
    return null
  }
}

function initialUrl() {
  const directory = state.project && directoryExists(state.project) ? state.project : null
  return directory ? `${RENDERER_ORIGIN}/${encodeDirectory(directory)}/session` : `${RENDERER_ORIGIN}/`
}

function initializeState() {
  const saved = settings.read()
  if (saved.lastDirectory && directoryExists(saved.lastDirectory)) state.project = saved.lastDirectory
}

function themeColor(mode) {
  return mode === "light" ? "#F7F5F0" : "#0E1116"
}

function themeSymbol(mode) {
  return mode === "light" ? "#1B1F24" : "#E8EDF5"
}

function baseWindowOptions() {
  const saved = settings.read()
  const options = {
    backgroundColor: themeColor(saved.themeMode),
    icon: loadIcon(),
    show: false,
    minWidth: 880,
    minHeight: 620,
    webPreferences: {
      preload: path.join(__dirname, "..", "preload", "index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      sandbox: true,
      webviewTag: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
      devTools: DEV,
      backgroundThrottling: false,
    },
  }
  if (process.platform === "win32") {
    options.titleBarStyle = "hidden"
    options.titleBarOverlay = {
      color: themeColor(saved.themeMode),
      symbolColor: themeSymbol(saved.themeMode),
      height: 40,
    }
  } else if (process.platform === "darwin") {
    options.titleBarStyle = "hiddenInset"
  }
  return options
}

function visibleBounds(savedBounds) {
  const width = Math.max(880, Number(savedBounds && savedBounds.width) || 1280)
  const height = Math.max(620, Number(savedBounds && savedBounds.height) || 820)
  if (!savedBounds || !Number.isFinite(savedBounds.x) || !Number.isFinite(savedBounds.y)) {
    return { width, height }
  }
  const bounds = { x: savedBounds.x, y: savedBounds.y, width, height }
  const visible = screen.getAllDisplays().some((display) => {
    const area = display.workArea
    return (
      bounds.x < area.x + area.width &&
      bounds.x + bounds.width > area.x &&
      bounds.y < area.y + area.height &&
      bounds.y + bounds.height > area.y
    )
  })
  return visible ? bounds : { width, height }
}

function isKnownSender(event) {
  const rawUrl = (event.senderFrame && event.senderFrame.url) || (event.sender && event.sender.getURL())
  if (!isTrusted(rawUrl, TRUSTED_ORIGINS)) return false
  if (state.extensionWindow && !state.extensionWindow.isDestroyed() && state.extensionWindow.webContents === event.sender) {
    return true
  }
  for (const win of state.windows) {
    if (!win.isDestroyed() && win.webContents === event.sender) return true
  }
  return false
}

function assertSender(event) {
  if (!isKnownSender(event)) throw new Error("拒绝来自未授权页面的请求。")
}

function focusedMainWindow() {
  const focused = BrowserWindow.getFocusedWindow()
  if (focused && state.windows.has(focused) && !focused.isDestroyed()) return focused
  for (const win of state.windows) if (!win.isDestroyed()) return win
  return null
}

function anyMainWindow() {
  for (const win of state.windows) if (!win.isDestroyed()) return win
  return null
}

function focusMainWindow() {
  const win = anyMainWindow()
  if (!win) return null
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  return win
}

function sendZoom(win) {
  if (!win || win.isDestroyed()) return
  const factor = win.webContents.getZoomFactor()
  win.webContents.send("event:zoom-changed", factor)
}

function setZoom(win, factor, persist) {
  if (!win || win.isDestroyed()) return
  const next = Math.min(3, Math.max(0.25, Number(factor) || 1))
  win.webContents.setZoomFactor(next)
  sendZoom(win)
  if (persist !== false) settings.write({ zoom: next })
}

function updateProjectFromWindow(win) {
  if (!win || win.isDestroyed()) return
  const directory = projectForUrl(win.webContents.getURL())
  if (!directory || !directoryExists(directory)) return
  if (state.project !== directory) {
    state.project = directory
    settings.write({ lastDirectory: directory })
  }
}

function attachCommonWindowBehavior(win, kind) {
  applyContentsSecurity(win.webContents, { origins: TRUSTED_ORIGINS })

  win.webContents.on("did-navigate", () => updateProjectFromWindow(win))
  win.webContents.on("did-navigate-in-page", () => updateProjectFromWindow(win))

  win.webContents.on("before-input-event", (event, input) => {
    const primary = process.platform === "darwin" ? input.meta : input.control
    if (input.type !== "keyDown" || !primary || !input.shift || input.alt) return
    if (String(input.key || "").toLowerCase() !== "e") return
    event.preventDefault()
    if (kind === "extensions") {
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
      return
    }
    openExtensionsWindow()
  })

  win.webContents.on("did-finish-load", () => {
    updateProjectFromWindow(win)
    sendZoom(win)
    if (
      kind === "main" &&
      !String(win.webContents.getURL()).startsWith("data:") &&
      state.timings.mainLoadedMs === null
    ) {
      state.timings.mainLoadedMs = Date.now() - STARTED_AT
      remember(`[startup] main UI loaded in ${state.timings.mainLoadedMs}ms\n`)
    }
  })

  win.webContents.on("did-fail-load", (_event, code, description, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return
    remember(`[did-fail-load] ${code} ${description} ${url}\n`)
    if (SMOKE) return
    dialog.showErrorBox(
      "页面加载失败",
      `${description} (${code})\n${url}\n\n请从“文件”菜单重新加载，或重启本地服务。`,
    )
  })

  win.webContents.on("render-process-gone", (_event, details) => {
    remember(`[render-process-gone] ${win.webContents.id} ${JSON.stringify(details)}\n`)
  })

  win.webContents.on("zoom-changed", (event, direction) => {
    if (!settings.read().pinchZoom) return
    if (event && typeof event.preventDefault === "function") event.preventDefault()
    const current = win.webContents.getZoomFactor()
    setZoom(win, current + (direction === "in" ? 0.1 : -0.1))
  })

  if (DEV || SMOKE) {
    win.webContents.on("console-message", (event, level, message) => {
      const payload =
        event && typeof event === "object" && "message" in event
          ? { level: event.level, message: event.message }
          : { level, message }
      remember(`[renderer:${payload.level}] ${payload.message}\n`)
    })
  }

  win.once("ready-to-show", () => {
    if (win.__devecoBoot) {
      state.timings.bootVisibleMs = Date.now() - STARTED_AT
      remember(`[startup] boot window visible in ${state.timings.bootVisibleMs}ms\n`)
    }
    const saved = settings.read()
    try {
      win.webContents.setZoomFactor(Math.min(3, Math.max(0.25, Number(saved.zoom) || 1)))
    } catch {
      // Zoom restoration is best effort.
    }
    if (kind === "main" && saved.maximized) win.maximize()
    win.show()
    sendZoom(win)
  })

  win.on("close", () => {
    try {
      const normal = win.getNormalBounds()
      if (kind === "main") {
        settings.write({
          window: { width: normal.width, height: normal.height, x: normal.x, y: normal.y },
          maximized: win.isMaximized(),
          zoom: win.webContents.getZoomFactor(),
        })
      } else {
        settings.write({
          extensionsWindow: { width: normal.width, height: normal.height, x: normal.x, y: normal.y },
        })
      }
    } catch {
      // Persisting window state must not block shutdown.
    }
  })
}

function createMainWindow(target, options = {}) {
  const saved = settings.read()
  const bounds = visibleBounds(saved.window)
  const win = new BrowserWindow({
    ...baseWindowOptions(),
    ...bounds,
    title: "DevEco Code Workbench",
  })
  attachCommonWindowBehavior(win, "main")
  state.windows.add(win)
  win.on("closed", () => state.windows.delete(win))
  win.loadURL(target || initialUrl()).catch((error) => remember(`[load] ${error.message}\n`))
  if (options.show === false) win.hide()
  return win
}

function openExtensionsWindow() {
  if (state.extensionWindow && !state.extensionWindow.isDestroyed()) {
    if (state.extensionWindow.isMinimized()) state.extensionWindow.restore()
    state.extensionWindow.show()
    state.extensionWindow.focus()
    return state.extensionWindow
  }
  const saved = settings.read()
  const bounds = visibleBounds({
    ...(saved.extensionsWindow || {}),
    width: Math.max(1120, Number(saved.extensionsWindow && saved.extensionsWindow.width) || 1120),
    height: Math.max(780, Number(saved.extensionsWindow && saved.extensionsWindow.height) || 780),
  })
  const win = new BrowserWindow({
    ...baseWindowOptions(),
    ...bounds,
    title: "扩展中心 · DevEco Code Workbench",
    minWidth: 980,
    minHeight: 660,
  })
  attachCommonWindowBehavior(win, "extensions")
  state.extensionWindow = win
  win.on("closed", () => {
    if (state.extensionWindow === win) state.extensionWindow = null
  })
  win.loadURL(`${EXTENSIONS_ORIGIN}/index.html`).catch((error) => remember(`[extensions] ${error.message}\n`))
  return win
}

function bootDocumentUrl() {
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
  html,body{margin:0;height:100%;background:#0e1116;color:#e8edf5;font-family:'Segoe UI','Microsoft YaHei',system-ui,sans-serif;user-select:none}
  .wrap{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px}
  .mark{width:44px;height:44px;border-radius:12px;background:linear-gradient(145deg,#b5a9ff,#6e5ae6);box-shadow:0 12px 34px rgba(110,90,230,.28),inset 0 0 0 1px rgba(255,255,255,.16)}
  .title{font-size:20px;font-weight:600;letter-spacing:.4px}
  .sub{font-size:12px;color:#98a3b8}
  .bar{width:190px;height:3px;border-radius:2px;background:#242c3a;overflow:hidden}
  .bar i{display:block;width:40%;height:100%;background:#8b7cf6;border-radius:2px;animation:slide 1.1s ease-in-out infinite}
  @keyframes slide{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}
  </style></head><body><div class="wrap" role="status" aria-live="polite"><div class="mark"></div><div class="title">DevEco Code Workbench</div>
  <div class="sub">正在启动本地运行时，通常需要几秒…</div><div class="bar"><i></i></div></div></body></html>`
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
}

function createBootWindow() {
  const win = createMainWindow(bootDocumentUrl())
  win.__devecoBoot = true
  return win
}

async function pickSkillDirectory() {
  const win = BrowserWindow.getFocusedWindow()
  const options = {
    title: "选择 Skill 目录（需包含 SKILL.md）",
    properties: ["openDirectory"],
  }
  const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
  return result.canceled ? null : result.filePaths[0] || null
}

async function startBackend() {
  state.pluginEvents.length = 0
  const backend = new Backend({
    debug: DEV || SMOKE,
    onLog: remember,
    onEvent: rememberPluginEvent,
  })
  let url
  try {
    url = await backend.start()
  } catch (error) {
    await backend.stop().catch(() => {})
    throw error
  }
  state.backend = backend
  state.timings.backendReadyMs = Date.now() - STARTED_AT
  remember(`[startup] backend ready in ${state.timings.backendReadyMs}ms\n`)
  try {
  const ses = session.defaultSession
  applySessionSecurity(ses, {
    serverUrl: url,
    authorization: backend.authorization,
    origins: TRUSTED_ORIGINS,
  })
  ses.setSpellCheckerEnabled(false)
  state.account = createAccountService({
    backend: {
      get url() {
        return state.backend ? state.backend.url : null
      },
      headers: () => (state.backend ? state.backend.headers() : {}),
    },
    fetchImpl: (input, init) => fetch(input, init),
    log: remember,
    onChanged: (status) => {
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed()) win.webContents.send("event:account-changed", status || {})
      }
    },
  })
  state.extensions = createExtensionService({
    backend: {
      get url() {
        return state.backend ? state.backend.url : null
      },
      headers: () => (state.backend ? state.backend.headers() : {}),
    },
    exe: backend.exe,
    appVersion: app.getVersion(),
    getProject: () => state.project,
    pickSkillDirectory,
    fetchImpl: (input, init) => net.fetch(input, init),
    skillCacheDir: path.join(app.getPath("userData"), "skill-cache"),
    getPluginEvents: () => state.pluginEvents.slice(),
    clearPluginEvents: () => {
      state.pluginEvents.length = 0
    },
  })
  remember(`[backend] ${url}\n`)
  return url
  } catch (error) {
    state.account = null
    state.extensions = null
    if (state.backend === backend) state.backend = null
    await backend.stop().catch(() => {})
    throw error
  }
}

async function restartBackend(options = {}) {
  if (state.restarting) throw new Error("服务正在重启，请稍候。")
  if (options.confirm) {
    const win = focusedMainWindow() || state.extensionWindow
    const result = win
      ? await dialog.showMessageBox(win, {
          type: "question",
          buttons: ["重启", "取消"],
          defaultId: 0,
          cancelId: 1,
          title: "重启本地服务",
          message: "重启 DevEco 本地服务？",
          detail: "当前会话会短暂断开，桌面窗口随后自动重新加载。",
        })
      : await dialog.showMessageBox({
          type: "question",
          buttons: ["重启", "取消"],
          defaultId: 0,
          cancelId: 1,
          title: "重启本地服务",
          message: "重启 DevEco 本地服务？",
        })
    if (result.response !== 0) return false
  }

  state.restarting = true
  try {
    if (state.backend) await state.backend.stop()
    state.backend = null
    await startBackend()
    for (const win of state.windows) {
      if (!win.isDestroyed()) win.webContents.reload()
    }
    if (state.extensionWindow && !state.extensionWindow.isDestroyed()) {
      state.extensionWindow.webContents.reload()
    }
    remember("[backend] restarted\n")
    return true
  } catch (error) {
    const message = String((error && error.message) || error)
    remember(`[backend] restart failed: ${message}\n`)
    if (!SMOKE) dialog.showErrorBox("重启失败", message)
    throw error
  } finally {
    state.restarting = false
  }
}

function openProject() {
  const win = focusedMainWindow() || anyMainWindow() || state.extensionWindow
  const options = {
    title: "打开项目目录",
    properties: ["openDirectory", "createDirectory"],
  }
  const task = win && !win.isDestroyed() ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options)
  return task
    .then((result) => {
      if (result.canceled || !result.filePaths[0]) return
      const directory = result.filePaths[0]
      if (!directoryExists(directory)) return
      state.project = directory
      settings.write({ lastDirectory: directory })
      const target = `${RENDERER_ORIGIN}/${encodeDirectory(directory)}/session`
      const main = anyMainWindow()
      if (main) main.loadURL(target).catch((error) => remember(`[open-project] ${error.message}\n`))
      else createMainWindow(target)
    })
    .catch((error) => remember(`[open-project] ${error.message}\n`))
}

function showAbout() {
  const win = focusedMainWindow() || state.extensionWindow
  const detail = [
    "DevEco Code Workbench",
    "独立开源工作台 · 非官方项目",
    "与华为及 DevEco Code 上游维护者无隶属关系。",
    "",
    `桌面外壳：${app.getVersion()}`,
    `Electron：${process.versions.electron}`,
    `Chromium：${process.versions.chrome}`,
    `Node：${process.versions.node}`,
    `平台：${process.platform} ${process.arch}`,
    `运行时：${state.backend ? state.backend.exe : "未启动"}`,
    `服务地址：${state.backend ? state.backend.url : "未启动"}`,
  ].join("\n")
  const options = {
    type: "info",
    title: "关于 DevEco Code Workbench",
    message: "DevEco Code Workbench",
    detail,
    buttons: ["确定"],
  }
  if (win) dialog.showMessageBox(win, options)
  else dialog.showMessageBox(options)
}

function exportDebugLogs() {
  const directory = path.join(app.getPath("userData"), "logs")
  fs.mkdirSync(directory, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, "-")
  const file = path.join(directory, `deveco-code-workbench-${stamp}.log`)
  const header = [
    "DevEco Code Workbench diagnostic log",
    `time=${new Date().toISOString()}`,
    `app=${app.getVersion()}`,
    `electron=${process.versions.electron}`,
    `chromium=${process.versions.chrome}`,
    `node=${process.versions.node}`,
    `platform=${process.platform} ${process.arch}`,
    `packaged=${app.isPackaged}`,
    `webui=${WEBUI}`,
    `project=${state.project || ""}`,
    `backend=${state.backend ? state.backend.url : ""}`,
    `exe=${state.backend ? state.backend.exe : ""}`,
    "",
    "=== Renderer errors ===",
    ...state.errors,
    "",
    "=== Logs ===",
  ].join("\n")
  fs.writeFileSync(file, `${header}\n${state.logs.join("")}`, "utf8")
  return file
}

async function showNotification(payload) {
  if (!Notification.isSupported()) return
  const title = payload.title || "DevEco Code Workbench"
  const body = payload.description || ""
  const href = payload.href || ""
  const notification = new Notification({
    title,
    body,
    icon: iconPath() || undefined,
  })
  notification.on("click", () => {
    if (WEBUI && !anyMainWindow()) {
      if (state.backend) void shell.openExternal(`${state.backend.url}${href || "/"}`)
      return
    }
    const win = focusMainWindow() || createMainWindow(initialUrl())
    if (href && win && !win.isDestroyed()) win.webContents.send("event:notification-click", href)
  })
  notification.show()
}

async function checkAppExists(name) {
  if (!/^[A-Za-z0-9._+ -]{1,80}$/.test(name)) return false
  const command = process.platform === "win32" ? "where.exe" : "which"
  return new Promise((resolve) => {
    const child = spawn(command, [name], { windowsHide: true, stdio: "ignore" })
    const timer = setTimeout(() => {
      try {
        child.kill()
      } catch {
        // Ignore a process that already exited.
      }
      resolve(false)
    }, 5000)
    child.on("error", () => {
      clearTimeout(timer)
      resolve(false)
    })
    child.on("exit", (code) => {
      clearTimeout(timer)
      resolve(code === 0)
    })
  })
}

async function relaunchApp() {
  try {
    app.relaunch()
  } catch (error) {
    remember(`[relaunch] ${String((error && error.message) || error)}\n`)
  }
  await stopForExit(0)
}

function runMenuAction(action, win) {
  const target = win && !win.isDestroyed() ? win : focusedMainWindow() || state.extensionWindow
  switch (action) {
    case "app.checkForUpdates":
      {
        const options = {
        type: "info",
        title: "检查更新",
        message: "当前为本地封装版本",
        detail: `DevEco Code Workbench ${app.getVersion()}\n上游运行时 ${state.backend ? state.backend.exe : "未启动"}\n\n本版本不内置自动更新，请通过项目仓库获取新版本。`,
        }
        if (target) dialog.showMessageBox(target, options)
        else dialog.showMessageBox(options)
      }
      return
    case "app.relaunch":
      void relaunchApp()
      return
    case "edit.undo":
      if (target) target.webContents.undo()
      return
    case "edit.redo":
      if (target) target.webContents.redo()
      return
    case "edit.cut":
      if (target) target.webContents.cut()
      return
    case "edit.copy":
      if (target) target.webContents.copy()
      return
    case "edit.paste":
      if (target) target.webContents.paste()
      return
    case "edit.delete":
      if (target) target.webContents.delete()
      return
    case "edit.selectAll":
      if (target) target.webContents.selectAll()
      return
    case "view.reload":
      if (target) target.webContents.reload()
      return
    case "view.toggleDevTools":
      if (target && DEV) target.webContents.toggleDevTools()
      return
    case "view.resetZoom":
      if (target) setZoom(target, 1)
      return
    case "view.zoomIn":
      if (target) setZoom(target, target.webContents.getZoomFactor() + 0.1)
      return
    case "view.zoomOut":
      if (target) setZoom(target, target.webContents.getZoomFactor() - 0.1)
      return
    case "view.toggleFullscreen":
      if (target) target.setFullScreen(!target.isFullScreen())
      return
    case "window.new": {
      const current = focusedMainWindow()
      const url = current && !current.isDestroyed() ? current.webContents.getURL() : initialUrl()
      createMainWindow(url && url.startsWith(RENDERER_ORIGIN) ? url : initialUrl())
      return
    }
    case "window.close":
      if (target) target.close()
      return
    case "window.minimize":
      if (target) target.minimize()
      return
    case "window.toggleMaximize":
      if (target) {
        if (target.isMaximized()) target.unmaximize()
        else target.maximize()
      }
      return
    default:
      remember(`[menu] unknown action ${action}\n`)
  }
}

function installMenu() {
  menu.build({
    dev: DEV,
    actions: {
      newWindow: () => runMenuAction("window.new"),
      openProject,
      openExtensions: () => openExtensionsWindow(),
      reload: () => runMenuAction("view.reload"),
      restartBackend: () => restartBackend({ confirm: true }).catch(() => {}),
      relaunch: () => runMenuAction("app.relaunch"),
      resetZoom: () => runMenuAction("view.resetZoom"),
      zoomIn: () => runMenuAction("view.zoomIn"),
      zoomOut: () => runMenuAction("view.zoomOut"),
      toggleFullscreen: () => runMenuAction("view.toggleFullscreen"),
      toggleDevTools: () => runMenuAction("view.toggleDevTools"),
      minimize: () => runMenuAction("window.minimize"),
      toggleMaximize: () => runMenuAction("window.toggleMaximize"),
      closeWindow: () => runMenuAction("window.close"),
      checkForUpdates: () => runMenuAction("app.checkForUpdates"),
      exportLogs: async () => {
        const file = exportDebugLogs()
        shell.showItemInFolder(file)
      },
      showDataFolder: () => void shell.openPath(app.getPath("userData")),
      openDocs: () => void shell.openExternal("https://gitcode.com/openharmony-sig/deveco-code"),
      reportIssue: () => void shell.openExternal("https://gitcode.com/openharmony-sig/deveco-code/issues"),
      about: showAbout,
      quit: () => app.quit(),
    },
  })
}

function buildTray() {
  const icon = loadIcon()
  if (icon.isEmpty()) return
  const items = WEBUI
    ? [
        { label: "在浏览器中打开 WebUI", click: () => state.backend && void shell.openExternal(state.backend.url) },
        {
          label: "复制 WebUI 地址",
          click: () => state.backend && clipboard.writeText(state.backend.url),
        },
        { label: "打开扩展中心", click: () => openExtensionsWindow() },
        { type: "separator" },
        { label: "重启本地服务", click: () => restartBackend({ confirm: true }).catch(() => {}) },
        { type: "separator" },
        { label: "退出", click: () => app.quit() },
      ]
    : [
        { label: "打开 DevEco Code Workbench", click: () => focusMainWindow() || createMainWindow(initialUrl()) },
        { label: "扩展中心", click: () => openExtensionsWindow() },
        { label: "打开项目…", click: openProject },
        { type: "separator" },
        { label: "重启本地服务", click: () => restartBackend({ confirm: true }).catch(() => {}) },
        {
          label: "导出诊断日志",
          click: () => {
            const file = exportDebugLogs()
            shell.showItemInFolder(file)
          },
        },
        { type: "separator" },
        { label: "退出", click: () => app.quit() },
      ]
  state.tray = new Tray(icon.resize({ width: 16, height: 16 }))
  state.tray.setToolTip(WEBUI ? "DevEco Code Workbench · WebUI" : "DevEco Code Workbench")
  state.tray.setContextMenu(Menu.buildFromTemplate(items))
  state.tray.on("click", () => {
    if (WEBUI) {
      if (state.backend) void shell.openExternal(state.backend.url)
      return
    }
    focusMainWindow() || createMainWindow(initialUrl())
  })
}

function waitForLoad(win, timeoutMs = 15000) {
  return new Promise((resolve) => {
    if (!win || win.isDestroyed()) return resolve()
    if (!win.webContents.isLoadingMainFrame()) return resolve()
    let finished = false
    const done = () => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(done, timeoutMs)
    win.webContents.once("did-finish-load", done)
    win.webContents.once("did-fail-load", done)
    win.once("closed", done)
  })
}

async function waitForExtensionsReady(win, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const status = await win.webContents.executeJavaScript("window.__devecoExtensionsStatus || null")
      if (status && status.ready === true) return status
    } catch {
      // The page may still be loading.
    }
    await delay(250)
  }
  try {
    return await win.webContents.executeJavaScript("window.__devecoExtensionsStatus || null")
  } catch {
    return null
  }
}

async function waitForDesktopShortcuts(win, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs
  let status = null
  while (Date.now() < deadline) {
    try {
      status = await win.webContents.executeJavaScript(`(() => ({
        extensions: Boolean(document.getElementById("deveco-extensions-shortcut")),
        account: Boolean(document.getElementById("deveco-account-shortcut"))
      }))()`)
      if (status && status.extensions && status.account) return status
    } catch {
      // The titlebar may still be rendering.
    }
    await delay(100)
  }
  return status
}

async function runInteractionProbe(win) {
  return win.webContents.executeJavaScript(`(async () => {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    const waitFor = async (read, timeout = 60000, interval = 100) => {
      const deadline = Date.now() + timeout
      while (Date.now() < deadline) {
        const value = read()
        if (value) return value
        await sleep(interval)
      }
      return null
    }
    const text = (node) => String((node && (node.innerText || node.textContent)) || "").trim()
    const byLabel = (labels, root = document) =>
      Array.from(root.querySelectorAll("[aria-label]")).find((node) =>
        labels.includes(node.getAttribute("aria-label") || ""),
      ) || null
    const itemCount = () => document.querySelectorAll('[data-slot="list-item"][data-key]').length
    const draftId = () => {
      try {
        return new URL(location.href).searchParams.get("draftId") || ""
      } catch {
        return ""
      }
    }
    const modelLabels = ["选择模型", "Select model"]
    const manageLabels = ["管理模型", "Manage models"]
    const newSessionLabels = ["新建会话", "New session"]
    const model = await waitFor(() => {
      const button = document.querySelector('button[data-action="prompt-model"]')
      if (!button || button.disabled) return null
      const label = text(button)
      return label && !modelLabels.some((item) => label.includes(item)) ? button : null
    })
    if (!model) {
      return { ok: false, stage: "model-ready", modelReadyMs: Math.round(performance.now()) }
    }

    const modelReadyMs = Math.round(performance.now())
    const modelLabel = text(model)
    model.click()
    const search = await waitFor(
      () => document.querySelector('input[placeholder="搜索模型"], input[placeholder="Search models"]'),
      10000,
    )
    if (!search) {
      return { ok: false, stage: "model-open", modelReadyMs, modelLabel }
    }

    const connectedCount = (await waitFor(() => {
      const count = itemCount()
      return count > 0 ? count : null
    }, 10000)) || 0
    const allModels = await waitFor(() => document.querySelector('[data-action="prompt-model-all"]'), 10000)
    if (allModels) allModels.click()
    const allCount = (await waitFor(() => {
      const count = itemCount()
      return count > connectedCount ? count : null
    }, 10000)) || 0
    search.value = "claude"
    search.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "claude" }))
    const searchCount = await waitFor(() => {
      const count = itemCount()
      return count > 0 ? count : null
    }, 10000)

    const manage = await waitFor(() => byLabel(manageLabels), 10000)
    if (!manage) {
      return { ok: false, stage: "manage-trigger", modelReadyMs, modelLabel, connectedCount, allCount, searchCount }
    }
    manage.click()
    const manageDialog = await waitFor(() => {
      const dialog = document.querySelector('[role="dialog"]')
      if (!dialog) return null
      return manageLabels.some((label) => text(dialog).includes(label)) ? dialog : null
    }, 10000)
    const manageSwitches = manageDialog
      ? manageDialog.querySelectorAll('input[role="switch"], [data-slot="switch-input"]').length
      : 0
    const manageText = manageDialog ? text(manageDialog).slice(0, 240) : ""

    if (manageDialog) {
      const overlay = document.querySelector('[data-component="dialog-overlay"]')
      if (overlay) overlay.click()
      await sleep(500)
    }

    const newSession = await waitFor(() => byLabel(newSessionLabels), 10000)
    if (!newSession) {
      return {
        ok: false,
        stage: "new-session-trigger",
        modelReadyMs,
        modelLabel,
        connectedCount,
        allCount,
        searchCount,
        manageSwitches,
      }
    }

    const before = draftId()
    newSession.click()
    const first = await waitFor(() => {
      const value = draftId()
      return value && value !== before ? value : null
    }, 10000)
    await sleep(250)
    const firstUrl = location.href
    const nextNewSession = byLabel(newSessionLabels) || newSession
    nextNewSession.click()
    const second = await waitFor(() => {
      const value = draftId()
      return value && value !== first ? value : null
    }, 10000)
    await sleep(250)
    const secondUrl = location.href

    return {
      ok: Boolean(
        modelReadyMs &&
        connectedCount > 0 &&
        allCount > connectedCount &&
        searchCount > 0 &&
        manageSwitches > 0 &&
        first &&
        second &&
        first !== second &&
        firstUrl !== secondUrl
      ),
      stage: "complete",
      modelReadyMs,
      modelLabel,
      connectedCount,
      allCount,
      searchCount,
      manageSwitches,
      manageText,
      before,
      first,
      second,
      firstUrl,
      secondUrl,
    }
  })()`)
}

async function runSmoke() {
  const directory = argValue("--dir")
  const output = path.resolve(argValue("--out") || path.join(process.cwd(), "smoke.png"))
  const extensionOutput = path.resolve(
    argValue("--ext-out") || path.join(process.cwd(), "smoke-extensions.png"),
  )
  const target = directory
    ? `${RENDERER_ORIGIN}/${encodeDirectory(path.resolve(directory))}/session`
    : initialUrl()
  const win = createMainWindow(target)
  await waitForLoad(win)
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    try {
      const children = await win.webContents.executeJavaScript(
        'document.getElementById("root")?.childElementCount ?? -1',
      )
      if (children > 0) break
    } catch {
      // The page may still be loading.
    }
    await delay(250)
  }
  await waitForDesktopShortcuts(win)
  let interaction = null
  if (process.argv.includes("--interaction")) {
    try {
      interaction = await runInteractionProbe(win)
    } catch (error) {
      interaction = {
        ok: false,
        error: String((error && error.message) || error),
      }
    }
    await delay(500)
  } else {
    await delay(2500)
  }

  let report
  try {
    report = await win.webContents.executeJavaScript(`(() => {
      const root = document.getElementById("root")
      const shortcut = document.getElementById("deveco-extensions-shortcut")
      const shortcutRect = shortcut ? shortcut.getBoundingClientRect() : null
      const account = document.getElementById("deveco-account-shortcut")
      const accountRect = account ? account.getBoundingClientRect() : null
      const styles = getComputedStyle(document.documentElement)
      return {
        title: document.title,
        url: location.href,
        rootChildren: root ? root.childElementCount : -1,
        bodyText: (document.body && document.body.innerText || "").slice(0, 1600),
        bridge: typeof window.deveco,
        api: typeof window.api,
        size: { width: innerWidth, height: innerHeight },
        theme: {
          id: localStorage.getItem("opencode-theme-id"),
          scheme: localStorage.getItem("opencode-color-scheme"),
          cacheVersion: localStorage.getItem("deveco-theme-cache-version"),
          brand: styles.getPropertyValue("--surface-brand-base").trim(),
          background: styles.getPropertyValue("--background-base").trim(),
          cachedDark: String(localStorage.getItem("opencode-theme-css-dark") || "").slice(0, 96),
        },
        extensionsShortcut: {
          mounted: Boolean(shortcut),
          text: shortcut ? String(shortcut.innerText || "").trim() : "",
          title: shortcut ? String(shortcut.getAttribute("title") || "") : "",
          visible: Boolean(
            shortcut &&
            shortcutRect &&
            shortcutRect.width > 0 &&
            shortcutRect.height > 0 &&
            getComputedStyle(shortcut).visibility !== "hidden"
          ),
          rect: shortcutRect
            ? {
                x: Math.round(shortcutRect.x),
                y: Math.round(shortcutRect.y),
                width: Math.round(shortcutRect.width),
                height: Math.round(shortcutRect.height),
              }
            : null
        },
        accountShortcut: {
          mounted: Boolean(account),
          text: account ? String(account.innerText || "").trim() : "",
          title: account ? String(account.getAttribute("title") || "") : "",
          visible: Boolean(
            account &&
            accountRect &&
            accountRect.width > 0 &&
            accountRect.height > 0 &&
            getComputedStyle(account).visibility !== "hidden"
          ),
          rect: accountRect
            ? {
                x: Math.round(accountRect.x),
                y: Math.round(accountRect.y),
                width: Math.round(accountRect.width),
                height: Math.round(accountRect.height),
              }
            : null
        },
        desktopStatus: window.__devecoDesktopStatus || null,
        requestCache: window.__devecoRequestCache || null
      }
    })()`)
  } catch (error) {
    report = { error: String((error && error.message) || error) }
  }
  if (report && !report.error) {
    try {
      report.accountInteraction = await win.webContents.executeJavaScript(`(async () => {
        const button = document.getElementById("deveco-account-shortcut")
        if (!(button instanceof HTMLButtonElement)) {
          return { ok: false, error: "账号入口不存在。" }
        }
        if (button.disabled) {
          return { ok: false, error: "账号入口处于禁用状态。" }
        }
        button.click()
        await new Promise((resolve) => setTimeout(resolve, 120))
        const dialog = document.getElementById("deveco-account-dialog")
        const primary = document.getElementById("deveco-account-primary")
        const stateText = document.getElementById("deveco-account-state-text")
        const result = {
          ok: Boolean(
            dialog &&
            dialog.open &&
            primary instanceof HTMLButtonElement &&
            stateText
          ),
          open: Boolean(dialog && dialog.open),
          primaryText: primary ? String(primary.textContent || "").trim() : "",
          stateText: stateText ? String(stateText.textContent || "").trim() : "",
          closed: false
        }
        const dismiss = document.getElementById("deveco-account-dismiss")
        if (dismiss instanceof HTMLButtonElement) dismiss.click()
        await new Promise((resolve) => setTimeout(resolve, 120))
        result.closed = !(dialog && dialog.open)
        result.ok = result.ok && result.closed
        return result
      })()`)
    } catch (error) {
      report.accountInteraction = {
        ok: false,
        error: String((error && error.message) || error),
      }
    }
  }
  if (interaction) report.interaction = interaction
  fs.mkdirSync(path.dirname(output), { recursive: true })
  fs.writeFileSync(output, (await win.webContents.capturePage()).toPNG())

  let extensionsReport = null
  let extensionsStatus = null
  if (process.argv.includes("--extensions")) {
    let extensions = state.extensionWindow
    if (!extensions || extensions.isDestroyed()) {
      let shortcut = null
      const shortcutDeadline = Date.now() + 10_000
      while (Date.now() < shortcutDeadline) {
        shortcut = await win.webContents.executeJavaScript(`(() => {
          const button = document.getElementById("deveco-extensions-shortcut")
          return button ? { mounted: true, disabled: Boolean(button.disabled) } : { mounted: false }
        })()`)
        if (shortcut.mounted) break
        await delay(100)
      }
      if (!shortcut?.mounted) {
        throw new Error("扩展中心入口在 10 秒内未挂载。")
      }
      if (shortcut.disabled) {
        throw new Error("扩展中心入口处于禁用状态，无法触发窗口。")
      }
      await win.webContents.executeJavaScript(
        `document.getElementById("deveco-extensions-shortcut").click()`,
      )
      const extensionDeadline = Date.now() + 10_000
      while (Date.now() < extensionDeadline) {
        if (state.extensionWindow && !state.extensionWindow.isDestroyed()) {
          extensions = state.extensionWindow
          break
        }
        await delay(100)
      }
    }
    if (!extensions || extensions.isDestroyed()) {
      throw new Error("点击扩展中心入口后未创建扩展窗口。")
    }
    await waitForLoad(extensions)
    extensionsStatus = await waitForExtensionsReady(extensions)
    await delay(500)
    try {
      extensionsReport = await extensions.webContents.executeJavaScript(`(() => {
        const app = document.getElementById("app")
        const firstTab = document.querySelector(".tab[role='tab']")
        const activeTab = document.querySelector(".tab[role='tab'].is-active")
        const activePanel = document.querySelector(".panel.is-active")
        return {
          title: document.title,
          url: location.href,
          rootChildren: app ? app.childElementCount : -1,
          bodyText: (document.body && document.body.innerText || "").slice(0, 1000),
          status: window.__devecoExtensionsStatus || null,
          firstTab: firstTab ? firstTab.dataset.tab : null,
          firstTabLabel: firstTab
            ? String(firstTab.querySelector(".tab-name")?.textContent || "").trim()
            : "",
          activeTab: activeTab ? activeTab.dataset.tab : null,
          activePanel: activePanel ? activePanel.id : null,
          pageTitle: String(document.getElementById("pageTitle")?.textContent || "").trim()
        }
      })()`)
    } catch (error) {
      extensionsReport = { error: String((error && error.message) || error) }
    }
    fs.mkdirSync(path.dirname(extensionOutput), { recursive: true })
    fs.writeFileSync(extensionOutput, (await extensions.webContents.capturePage()).toPNG())

    if (process.argv.includes("--visual-matrix")) {
      const visualDirectory = path.dirname(extensionOutput)
      const capture = async (name) => {
        await delay(250)
        const file = path.join(visualDirectory, `smoke-extensions-${name}.png`)
        fs.writeFileSync(file, (await extensions.webContents.capturePage()).toPNG())
        return file
      }
      const select = async (tab, density) => {
        await extensions.webContents.executeJavaScript(`(() => {
          setTab(${JSON.stringify(tab)}, { skipLoad: true })
          applyDensity(${JSON.stringify(density)}, { persist: false })
        })()`)
      }
      const layout = async () => {
        return extensions.webContents.executeJavaScript(`(() => ({
          width: innerWidth,
          height: innerHeight,
          overflow: document.documentElement.scrollWidth > innerWidth,
          visibleActions: [...document.querySelectorAll(".card-actions .button")].filter((button) => {
            const style = getComputedStyle(button)
            return style.display !== "none" && style.visibility !== "hidden" && button.getBoundingClientRect().width > 0
          }).length
        }))()`)
      }

      state.visualScreenshots = [extensionOutput]
      const fixture = await extensions.webContents.executeJavaScript(`(() => {
        if (typeof state !== "object") return { ok: false }
        state.mcpServers = [
          {
            name: "playwright",
            scope: "global",
            config: {
              type: "local",
              command: ["npx", "@playwright/mcp@latest"],
              enabled: true,
              timeout: 10000,
              environment: {}
            },
            status: { status: "connected" }
          },
          {
            name: "design-context",
            scope: "global",
            config: {
              type: "remote",
              url: "https://mcp.example.com/design",
              enabled: true,
              timeout: 15000,
              headers: { Authorization: "Bearer demo" },
              oauth: { clientId: "deveco-code" }
            },
            status: { status: "needs_auth", error: "OAuth session expired. Sign in again to discover tools." }
          },
          {
            name: "workspace-files",
            scope: "global",
            config: {
              type: "local",
              command: ["npx", "-y", "@modelcontextprotocol/server-filesystem", "C:\\\\workspace"],
              cwd: "C:\\\\workspace",
              enabled: false,
              timeout: 8000,
              environment: { LOG_LEVEL: "info" }
            },
            status: { status: "disabled" }
          }
        ]
        state.plugins = [
          { spec: "oh-my-deveco", scope: "global", file: "C:\\\\Users\\\\demo\\\\.config\\\\deveco\\\\deveco.jsonc", options: {} },
          { spec: "@acme/review-kit@1.4.2", scope: "global", file: "C:\\\\Users\\\\demo\\\\.config\\\\deveco\\\\deveco.jsonc", options: { strict: true } }
        ]
        updateCounts()
        renderMcp()
        renderPlugins()
        return { ok: true, mcp: state.mcpServers.length, plugins: state.plugins.length }
      })()`)
      extensionsReport.fixture = fixture

      await select("skills", "simple")
      state.visualScreenshots.push(await capture("skills-simple"))
      await select("plugins", "simple")
      state.visualScreenshots.push(await capture("plugins-simple"))
      await select("mcp", "simple")
      extensionsReport.simpleLayout = await layout()
      state.visualScreenshots.push(await capture("mcp-simple"))
      await select("mcp", "standard")
      extensionsReport.standardLayout = await layout()
      state.visualScreenshots.push(await capture("mcp-standard"))
      await select("mcp", "developer")
      extensionsReport.developerLayout = await layout()
      state.visualScreenshots.push(await capture("mcp-developer"))
      await select("skills", "developer")
      state.visualScreenshots.push(await capture("skills-developer"))
      await select("discover", "simple")
      extensionsReport.discoverSimpleLayout = await layout()
      state.visualScreenshots.push(await capture("discover-simple"))
      await select("discover", "standard")
      state.visualScreenshots.push(await capture("discover-standard"))
      await select("discover", "developer")
      extensionsReport.discoverDeveloperLayout = await layout()
      state.visualScreenshots.push(await capture("discover-developer"))

      extensionsReport.discoverPreview = await extensions.webContents.executeJavaScript(`(async () => {
        const item =
          state.registry.items.find((entry) => entry.id === "mcp-playwright") ||
          state.registry.items.find((entry) => entry.installable)
        if (!item) return { ok: false, reason: "no installable registry item" }
        await openRegistryDialog(item)
        return {
          ok: true,
          id: item.id,
          open: document.getElementById("registryDialog").open,
          kind: state.registry.preview && state.registry.preview.install
            ? state.registry.preview.install.kind
            : null,
          title: document.getElementById("registryDialogTitle").textContent
        }
      })()`)
      state.visualScreenshots.push(await capture("discover-preview"))
      extensionsReport.discoverInstallFill = await extensions.webContents.executeJavaScript(`(() => {
        applyRegistryInstall()
        const result = {
          registryClosed: !document.getElementById("registryDialog").open,
          mcpOpen: document.getElementById("mcpDialog").open,
          name: document.getElementById("mcpName").value,
          type: document.getElementById("mcpType").value,
          command: document.getElementById("mcpCommand").value
        }
        document.getElementById("mcpDialog").close()
        return result
      })()`)

      extensions.setContentSize(980, 740)
      await select("discover", "simple")
      extensionsReport.discoverNarrowLayout = await layout()
      state.visualScreenshots.push(await capture("discover-simple-980"))
      await select("skills", "simple")
      extensionsReport.narrowLayout = await layout()
      state.visualScreenshots.push(await capture("skills-simple-980"))
      extensions.setContentSize(1440, 900)
      await select("discover", "developer")
      extensionsReport.discoverWideLayout = await layout()
      state.visualScreenshots.push(await capture("discover-developer-1440"))
      await select("mcp", "developer")
      extensionsReport.wideLayout = await layout()
      state.visualScreenshots.push(await capture("mcp-developer-1440"))

      await extensions.webContents.executeJavaScript(`applyDensity("developer")`)
      extensions.webContents.reload()
      await waitForLoad(extensions)
      const reloadedStatus = await waitForExtensionsReady(extensions)
      extensionsReport.persistence = {
        expected: "developer",
        actual: reloadedStatus && reloadedStatus.density,
        expectedTab: "discover",
        actualTab: reloadedStatus && reloadedStatus.tab,
      }
      await extensions.webContents.executeJavaScript(
        `localStorage.removeItem("deveco.extensions.density")`,
      )
    }
  }

  const shortcut = report && report.extensionsShortcut
  const account = report && report.accountShortcut
  const desktopStatus = report && report.desktopStatus
  const desktopOk = Boolean(
    report &&
    !report.error &&
    report.rootChildren > 0 &&
    shortcut &&
    shortcut.mounted === true &&
    shortcut.visible === true &&
    shortcut.text.includes("扩展中心") &&
    account &&
    account.mounted === true &&
    account.visible === true &&
    account.text.length > 0 &&
    report.accountInteraction?.ok === true &&
    (!process.argv.includes("--interaction") || report.interaction?.ok === true) &&
    desktopStatus &&
    desktopStatus.extensionsShortcut === "mounted" &&
    desktopStatus.accountShortcut === "mounted",
  )
  const reasoningOk = Boolean(desktopStatus && desktopStatus.reasoningSummaries === true)
  const extensionsOk =
    !process.argv.includes("--extensions") ||
    Boolean(
      extensionsStatus &&
      extensionsStatus.ready === true &&
      extensionsStatus.tab === "discover" &&
      extensionsReport &&
      !extensionsReport.error &&
      extensionsReport.firstTab === "discover" &&
      extensionsReport.activeTab === "discover" &&
      extensionsReport.activePanel === "panel-discover" &&
      extensionsReport.pageTitle === "发现扩展",
    )
  const ok = desktopOk && reasoningOk && extensionsOk
  const result = {
    ok,
    generatedAt: new Date().toISOString(),
    startup: state.timings,
    report,
    extensions: extensionsReport,
    screenshots: {
      main: output,
      extensions: extensionsReport ? extensionOutput : null,
      visual: state.visualScreenshots || [],
    },
    backend: state.backend ? state.backend.url : null,
    rendererErrors: state.errors,
    logs: state.logs.slice(-80),
  }
  writeReport(result)
  console.log(JSON.stringify(result, null, 2))
  await stopForExit(ok ? 0 : 1)
}

async function startDesktop() {
  installMenu()
  buildTray()

  const boot = SMOKE ? null : createBootWindow()

  try {
    await startBackend()
    if (SMOKE) return runSmoke()
    const target = initialUrl()
    if (boot && !boot.isDestroyed()) {
      boot.__devecoBoot = false
      boot.loadURL(target).catch((error) => remember(`[load] ${error.message}\n`))
    } else {
      createMainWindow(target)
    }
  } catch (error) {
    const message = String((error && error.message) || error)
    remember(`[startup] ${message}\n`)
    if (!SMOKE) dialog.showErrorBox("无法启动 DevEco Code Workbench", message)
    await stopForExit(1)
  }
}

async function runWebUISmoke(url) {
  let health = null
  let page = null
  let failure = null
  try {
    const healthResponse = await fetch(`${url}/global/health`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    })
    const healthText = await healthResponse.text()
    health = {
      ok: healthResponse.ok,
      status: healthResponse.status,
      body: healthText.slice(0, 1000),
    }

    const pageResponse = await fetch(`${url}/`, {
      headers: { Accept: "text/html" },
      signal: AbortSignal.timeout(10_000),
    })
    const html = await pageResponse.text()
    page = {
      ok: pageResponse.ok,
      status: pageResponse.status,
      hasHtml: /<html[\s>]/i.test(html),
      hasRoot: /id=["']root["']/i.test(html),
      bytes: Buffer.byteLength(html),
    }
  } catch (error) {
    failure = String((error && error.message) || error)
  }

  const ok = Boolean(health && health.ok && page && page.ok && page.hasHtml && page.hasRoot && !failure)
  const result = {
    ok,
    generatedAt: new Date().toISOString(),
    mode: "webui",
    url,
    health,
    page,
    error: failure,
    rendererErrors: state.errors,
    logs: state.logs.slice(-80),
  }
  writeReport(result)
  console.log(JSON.stringify(result, null, 2))
  await stopForExit(ok ? 0 : 1)
}

async function startWebUI() {
  const port = Number(argValue("--port")) || 0
  state.pluginEvents.length = 0
  const backend = new Backend({
    debug: DEV || SMOKE,
    noAuth: true,
    port,
    onLog: remember,
    onEvent: rememberPluginEvent,
  })
  const url = await backend.start()
  state.backend = backend
  applySessionSecurity(session.defaultSession, {
    serverUrl: url,
    authorization: null,
    origins: TRUSTED_ORIGINS,
  })
  session.defaultSession.setSpellCheckerEnabled(false)
  state.extensions = createExtensionService({
    backend: {
      get url() {
        return state.backend ? state.backend.url : null
      },
      headers: () => (state.backend ? state.backend.headers() : {}),
    },
    exe: backend.exe,
    appVersion: app.getVersion(),
    getProject: () => state.project,
    pickSkillDirectory,
    fetchImpl: (input, init) => net.fetch(input, init),
    skillCacheDir: path.join(app.getPath("userData"), "skill-cache"),
    getPluginEvents: () => state.pluginEvents.slice(),
    clearPluginEvents: () => {
      state.pluginEvents.length = 0
    },
  })
  remember(`[webui] ${url}\n`)
  console.log(`[webui] DevEco Code Workbench WebUI: ${url}`)
  if (SMOKE) {
    await runWebUISmoke(url)
    return
  }
  await shell.openExternal(url)
  installMenu()
  buildTray()
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on("second-instance", () => {
    if (WEBUI) {
      if (state.extensionWindow && !state.extensionWindow.isDestroyed()) {
        state.extensionWindow.show()
        state.extensionWindow.focus()
      } else if (state.backend) {
        void shell.openExternal(state.backend.url)
      }
      return
    }
    if (focusMainWindow()) return
    if (state.backend) createMainWindow(initialUrl())
  })

  app.on("window-all-closed", () => {
    if (WEBUI || process.platform === "darwin") return
    app.quit()
  })

  app.on("activate", () => {
    if (WEBUI || anyMainWindow() || !state.backend) return
    createMainWindow(initialUrl())
  })

  app.on("before-quit", () => {
    state.quitting = true
  })

  app.on("will-quit", (event) => {
    if (!state.backend || !state.backend.child) return
    event.preventDefault()
    const backend = state.backend
    state.backend = null
    Promise.resolve(backend.stop()).finally(() => app.exit(0))
  })

  app
    .whenReady()
    .then(async () => {
      state.timings.appReadyMs = Date.now() - STARTED_AT
      remember(`[startup] electron ready in ${state.timings.appReadyMs}ms\n`)
      initializeState()
      if (profileMigration.ok && profileMigration.copied.length > 0) {
        remember(`[profile] migrated ${profileMigration.copied.length} legacy entries\n`)
      } else if (profileMigration.errors.length > 0) {
        remember(`[profile] migration incomplete: ${profileMigration.errors.join("; ")}\n`)
      }
      registerProtocols()
      if (WEBUI) {
        try {
          await startWebUI()
        } catch (error) {
          const message = String((error && error.message) || error)
          remember(`[webui] ${message}\n`)
          if (!SMOKE) dialog.showErrorBox("无法启动 DevEco Code Workbench WebUI", message)
          await stopForExit(1)
        }
        return
      }
      await startDesktop()
    })
    .catch(async (error) => {
      remember(`[startup] ${String((error && error.stack) || error)}\n`)
      if (!SMOKE) dialog.showErrorBox("DevEco Code Workbench 启动失败", String((error && error.message) || error))
      await stopForExit(1)
    })
}

function registerIpc() {
  const { ipcMain } = require("electron")

  ipcMain.handle("app:info", (event) => {
    assertSender(event)
    if (!state.backend || !state.backend.url) throw new Error("本地服务尚未就绪。")
    const win = BrowserWindow.fromWebContents(event.sender)
    const os = process.platform === "win32" ? "windows" : process.platform === "darwin" ? "macos" : "linux"
    return {
      url: state.backend.url,
      appVersion: app.getVersion(),
      os,
      zoom: win && !win.isDestroyed() ? win.webContents.getZoomFactor() : 1,
      pinchZoom: Boolean(settings.read().pinchZoom),
    }
  })

  ipcMain.handle("app:open-extensions", (event) => {
    assertSender(event)
    openExtensionsWindow()
  })

  ipcMain.handle("app:account-status", (event) => {
    assertSender(event)
    if (!state.account) {
      return { ok: false, loggedIn: false, error: "本地服务尚未就绪。" }
    }
    return state.account.status()
  })

  ipcMain.handle("app:account-login", (event) => {
    assertSender(event)
    if (!state.account) {
      return { ok: false, error: "本地服务尚未就绪。" }
    }
    return state.account.login()
  })

  ipcMain.handle("app:account-cancel", (event) => {
    assertSender(event)
    if (!state.account) {
      return { ok: false, error: "本地服务尚未就绪。" }
    }
    return state.account.cancel()
  })

  ipcMain.handle("app:open-link", (event, url) => {
    assertSender(event)
    if (!openExternal(String(url || ""))) throw new Error("不支持的链接协议。")
  })

  ipcMain.handle("app:restart", async (event) => {
    assertSender(event)
    await relaunchApp()
  })

  ipcMain.handle("app:notify", (event, payload) => {
    assertSender(event)
    return showNotification(payload || {})
  })

  ipcMain.handle("app:open-path", async (event, filePath, appName) => {
    assertSender(event)
    const resolved = path.resolve(String(filePath || ""))
    if (!fs.existsSync(resolved)) throw new Error("路径不存在。")
    if (appName && DEV) remember(`[open-path] app=${appName}\n`)
    const error = await shell.openPath(resolved)
    if (error) throw new Error(error)
  })

  ipcMain.handle("app:check-app", (event, name) => {
    assertSender(event)
    return checkAppExists(String(name || ""))
  })

  ipcMain.handle("app:export-logs", (event) => {
    assertSender(event)
    return exportDebugLogs()
  })

  ipcMain.handle("app:record-error", (event, payload) => {
    assertSender(event)
    const entry = `[${new Date().toISOString()}] ${JSON.stringify(payload)}\n`
    state.errors.push(entry)
    if (state.errors.length > 100) state.errors.shift()
    remember(`[fatal-renderer] ${entry}`)
  })

  ipcMain.handle("app:get-pinch-zoom", (event) => {
    assertSender(event)
    return Boolean(settings.read().pinchZoom)
  })

  ipcMain.handle("app:set-pinch-zoom", (event, enabled) => {
    assertSender(event)
    settings.write({ pinchZoom: Boolean(enabled) })
  })

  ipcMain.handle("app:menu-action", (event, action) => {
    assertSender(event)
    const win = BrowserWindow.fromWebContents(event.sender)
    runMenuAction(String(action || ""), win)
  })

  ipcMain.handle("window:set-titlebar", (event, theme) => {
    assertSender(event)
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed()) return
    const mode = theme && theme.mode === "light" ? "light" : "dark"
    settings.write({ themeMode: mode })
    win.setBackgroundColor(themeColor(mode))
    if (process.platform === "win32" && typeof win.setTitleBarOverlay === "function") {
      win.setTitleBarOverlay({ color: themeColor(mode), symbolColor: themeSymbol(mode), height: 40 })
    }
  })

  ipcMain.handle("dialog:directory", async (event, opts) => {
    assertSender(event)
    const win = BrowserWindow.fromWebContents(event.sender)
    const options = {
      title: opts && opts.title ? String(opts.title) : "选择目录",
      properties: ["openDirectory", "createDirectory"],
    }
    if (opts && opts.multiple) options.properties.push("multiSelections")
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return null
    return opts && opts.multiple ? result.filePaths : result.filePaths[0]
  })

  ipcMain.handle("dialog:attachments", async (event, opts) => {
    assertSender(event)
    const win = BrowserWindow.fromWebContents(event.sender)
    const extensions = Array.isArray(opts && opts.extensions)
      ? opts.extensions.map((item) => String(item).replace(/^\./, "")).filter(Boolean)
      : []
    const filters = []
    if (extensions.length > 0) filters.push({ name: "支持的文件", extensions })
    else if (String((opts && opts.accept) || "").includes("image/")) {
      filters.push({ name: "图片", extensions: ["png", "jpg", "jpeg", "gif", "webp", "bmp"] })
    }
    const options = {
      title: opts && opts.title ? String(opts.title) : "选择附件",
      properties: opts && opts.multiple ? ["openFile", "multiSelections"] : ["openFile"],
      filters,
    }
    if (opts && opts.defaultPath && fs.existsSync(String(opts.defaultPath))) options.defaultPath = String(opts.defaultPath)
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (result.canceled) return []
    return result.filePaths.map((filePath) => {
      const resolved = path.resolve(filePath)
      state.pickedFiles.add(process.platform === "win32" ? resolved.toLowerCase() : resolved)
      return { path: resolved, name: path.basename(resolved), mime: mimeFor(resolved) }
    })
  })

  ipcMain.handle("dialog:save", async (event, opts) => {
    assertSender(event)
    const win = BrowserWindow.fromWebContents(event.sender)
    const options = {
      title: opts && opts.title ? String(opts.title) : "保存文件",
      defaultPath: opts && opts.defaultPath ? String(opts.defaultPath) : undefined,
    }
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    return result.canceled ? null : result.filePath || null
  })

  ipcMain.handle("file:read-picked", (event, filePath) => {
    assertSender(event)
    const resolved = path.resolve(String(filePath || ""))
    const key = process.platform === "win32" ? resolved.toLowerCase() : resolved
    if (!state.pickedFiles.has(key)) throw new Error("只能读取通过文件选择器选中的附件。")
    const stat = fs.statSync(resolved)
    if (!stat.isFile()) throw new Error("所选路径不是文件。")
    if (stat.size > MAX_READ) throw new Error("文件超过 64 MiB，无法作为附件读取。")
    return {
      name: path.basename(resolved),
      mime: mimeFor(resolved),
      data: new Uint8Array(fs.readFileSync(resolved)),
    }
  })

  ipcMain.handle("clipboard:read-image", (event) => {
    assertSender(event)
    const image = clipboard.readImage()
    if (image.isEmpty()) return null
    return { name: "clipboard.png", mime: "image/png", data: new Uint8Array(image.toPNG()) }
  })

  ipcMain.handle("ext:context", (event) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    return state.extensions.context()
  })

  ipcMain.handle("ext:registry-list", (event) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    return state.extensions.registryList()
  })

  ipcMain.handle("ext:registry-preview", (event, id) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    return state.extensions.registryPreview(String(id || ""))
  })

  ipcMain.handle("ext:registry-reload", (event) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    return state.extensions.registryReload()
  })

  ipcMain.handle("ext:pick-project", async (event) => {
    assertSender(event)
    const win = BrowserWindow.fromWebContents(event.sender)
    const options = { title: "选择项目目录", properties: ["openDirectory", "createDirectory"] }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (result.canceled || !result.filePaths[0]) return null
    const directory = result.filePaths[0]
    state.project = directory
    settings.write({ lastDirectory: directory })
    return directory
  })

  ipcMain.handle("ext:request", async (event, input) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    return state.extensions.request(input || {})
  })

  ipcMain.handle("ext:list-plugins", (event) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    return state.extensions.listPlugins()
  })

  ipcMain.handle("ext:install-plugin", async (event, input) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    const result = await state.extensions.installPlugin(input || {})
    return { ...result, output: String(result.output || "") }
  })

  ipcMain.handle("ext:delete-plugin", async (event, input) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    const result = await state.extensions.deletePlugin(input || {})
    return { ok: true, removed: result.removed, output: `已移除 ${result.removed} 项插件配置。` }
  })

  ipcMain.handle("ext:refresh-service", async (event) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    return state.extensions.refreshService()
  })

  ipcMain.handle("ext:restart-service", async (event) => {
    assertSender(event)
    return restartBackend({ confirm: false })
  })

  ipcMain.handle("ext:pick-skill-directory", async (event) => {
    assertSender(event)
    return pickSkillDirectory()
  })

  ipcMain.handle("ext:inspect-skill", (event, source) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    return state.extensions.inspectSkill(source)
  })

  ipcMain.handle("ext:prepare-skill", async (event, input) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    return state.extensions.prepareSkill(input || {})
  })

  ipcMain.handle("ext:install-skill", async (event, input) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    return state.extensions.installSkill(input || {})
  })

  ipcMain.handle("ext:delete-skill", async (event, input) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    return state.extensions.deleteSkill(input || {})
  })

  ipcMain.handle("ext:plugin-health", (event) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    return state.extensions.pluginHealth()
  })

  ipcMain.handle("ext:open-path", async (event, filePath) => {
    assertSender(event)
    const resolved = path.resolve(String(filePath || ""))
    if (!fs.existsSync(resolved)) throw new Error("路径不存在。")
    const error = await shell.openPath(resolved)
    if (error) throw new Error(error)
  })

  ipcMain.handle("ext:open-config", async (event, scope) => {
    assertSender(event)
    if (!state.extensions) throw new Error("扩展服务尚未就绪。")
    const file = state.extensions.configFile(scope === "project" ? "project" : "global", state.project)
    const error = await shell.openPath(file)
    if (error) throw new Error(error)
  })
}

registerIpc()
