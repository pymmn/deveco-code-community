const { contextBridge, ipcRenderer, webUtils } = require("electron")

function cleanError(error) {
  const message = String((error && error.message) || error || "未知错误")
  return message.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, "")
}

async function invoke(channel, ...args) {
  try {
    return await ipcRenderer.invoke(channel, ...args)
  } catch (error) {
    throw new Error(cleanError(error))
  }
}

function subscribe(channel, callback) {
  if (typeof callback !== "function") return () => {}
  const listener = (_event, payload) => callback(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const deveco = {
  info: () => invoke("app:info"),
  openExtensions: () => invoke("app:open-extensions"),
  accountStatus: () => invoke("app:account-status"),
  accountLogin: () => invoke("app:account-login"),
  accountCancel: () => invoke("app:account-cancel"),
  onAccountChanged: (callback) => subscribe("event:account-changed", callback),
  openLink: (url) => invoke("app:open-link", String(url || "")),
  restart: () => invoke("app:restart"),
  notify: (title, description, href) =>
    invoke("app:notify", {
      title: String(title || ""),
      description: description == null ? "" : String(description),
      href: href == null ? "" : String(href),
    }),
  openDirectoryPickerDialog: (opts) => invoke("dialog:directory", opts || {}),
  pickAttachments: (opts) => invoke("dialog:attachments", opts || {}),
  readPickedFile: (filePath) => invoke("file:read-picked", String(filePath || "")),
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file) || ""
    } catch {
      return ""
    }
  },
  saveFilePickerDialog: (opts) => invoke("dialog:save", opts || {}),
  openPath: (filePath, app) => invoke("app:open-path", String(filePath || ""), app ? String(app) : ""),
  checkAppExists: (name) => invoke("app:check-app", String(name || "")),
  readClipboardImage: () => invoke("clipboard:read-image"),
  exportDebugLogs: () => invoke("app:export-logs"),
  recordFatalRendererError: (payload) => invoke("app:record-error", payload),
  getPinchZoomEnabled: () => invoke("app:get-pinch-zoom"),
  setPinchZoomEnabled: (enabled) => invoke("app:set-pinch-zoom", Boolean(enabled)),
  runDesktopMenuAction: (action) => invoke("app:menu-action", String(action || "")),
  onZoomChanged: (callback) => subscribe("event:zoom-changed", callback),
  onNotificationClick: (callback) => subscribe("event:notification-click", callback),
  extensions: {
    context: () => invoke("ext:context"),
    registryList: () => invoke("ext:registry-list"),
    registryPreview: (id) => invoke("ext:registry-preview", String(id || "")),
    registryReload: () => invoke("ext:registry-reload"),
    pickProject: () => invoke("ext:pick-project"),
    request: (input) => invoke("ext:request", input || {}),
    listPlugins: () => invoke("ext:list-plugins"),
    installPlugin: (input) => invoke("ext:install-plugin", input || {}),
    deletePlugin: (input) => invoke("ext:delete-plugin", input || {}),
    refreshService: () => invoke("ext:refresh-service"),
    restartService: () => invoke("ext:restart-service"),
    pickSkillDirectory: () => invoke("ext:pick-skill-directory"),
    inspectSkill: (source) => invoke("ext:inspect-skill", String(source || "")),
    prepareSkill: (input) => invoke("ext:prepare-skill", input || {}),
    installSkill: (input) => invoke("ext:install-skill", input || {}),
    deleteSkill: (input) => invoke("ext:delete-skill", input || {}),
    pluginHealth: () => invoke("ext:plugin-health"),
    openPath: (filePath) => invoke("ext:open-path", String(filePath || "")),
    openConfig: (scope) => invoke("ext:open-config", String(scope || "global")),
  },
}

contextBridge.exposeInMainWorld("deveco", Object.freeze(deveco))
contextBridge.exposeInMainWorld(
  "api",
  Object.freeze({
    setTitlebar: (theme) => invoke("window:set-titlebar", theme || {}),
    exportDebugLogs: () => invoke("app:export-logs"),
  }),
)
