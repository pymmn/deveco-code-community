const { shell } = require("electron")

const RENDERER_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' http://127.0.0.1:* ws://127.0.0.1:* http://localhost:* ws://localhost:*",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ")

const EXTENSION_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ")

const OPEN_EXTERNAL = new Set(["http:", "https:", "mailto:"])

function schemeOrigin(url) {
  try {
    const parsed = new URL(url)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.origin
      : `${parsed.protocol}//${parsed.host}`
  } catch {
    return ""
  }
}

function isInternal(url, origin) {
  return Boolean(url) && schemeOrigin(url) === origin
}

function isTrusted(url, origins) {
  return origins.some((origin) => isInternal(url, origin))
}

function openExternal(url) {
  try {
    const parsed = new URL(url)
    if (!OPEN_EXTERNAL.has(parsed.protocol)) return false
    void shell.openExternal(parsed.href)
    return true
  } catch {
    return false
  }
}

function applySessionSecurity(ses, options) {
  if (typeof ses.__devecoSecurityCleanup === "function") {
    ses.__devecoSecurityCleanup()
    ses.__devecoSecurityCleanup = null
  }
  const { serverUrl, authorization, origins } = options
  const trusted = origins.slice()
  if (authorization && serverUrl) {
    const wsUrl = serverUrl.replace(/^http/, "ws")
    const patterns = [`${serverUrl}/*`, `${wsUrl}/*`]
    ses.webRequest.onBeforeSendHeaders({ urls: patterns }, (details, callback) => {
      callback({
        requestHeaders: {
          ...details.requestHeaders,
          Authorization: authorization,
        },
      })
    })
  }

  ses.setPermissionRequestHandler((webContents, permission, callback) => {
    const allowed = new Set(["notifications", "clipboard-sanitized-write", "clipboard-read"])
    callback(Boolean(webContents) && allowed.has(permission) && isTrusted(webContents.getURL(), trusted))
  })

  ses.setPermissionCheckHandler((webContents, permission) => {
    const allowed = new Set(["notifications", "clipboard-sanitized-write", "clipboard-read"])
    return Boolean(webContents) && allowed.has(permission) && isTrusted(webContents.getURL(), trusted)
  })

  ses.webRequest.onBeforeRequest({ urls: ["<all_urls>"] }, (details, callback) => {
    if (details.resourceType === "mainFrame" && !isTrusted(details.url, trusted)) {
      if (openExternal(details.url)) return callback({ cancel: true })
    }
    callback({})
  })

  ses.__devecoSecurityCleanup = () => {
    ses.webRequest.onBeforeSendHeaders(null)
    ses.webRequest.onBeforeRequest(null)
  }
}

function applyContentsSecurity(contents, options) {
  const origins = options.origins || []

  contents.setWindowOpenHandler(({ url }) => {
    openExternal(url)
    return { action: "deny" }
  })

  contents.on("will-navigate", (event, url) => {
    if (isTrusted(url, origins)) return
    event.preventDefault()
    openExternal(url)
  })

  contents.on("will-attach-webview", (event) => {
    event.preventDefault()
  })

  contents.on("will-redirect", (event, url) => {
    if (isTrusted(url, origins)) return
    event.preventDefault()
  })
}

module.exports = {
  applySessionSecurity,
  applyContentsSecurity,
  openExternal,
  isInternal,
  isTrusted,
  schemeOrigin,
  RENDERER_CSP,
  EXTENSION_CSP,
}
