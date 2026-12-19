const fs = require("node:fs")
const path = require("node:path")
const { app, protocol } = require("electron")
const { EXTENSION_CSP, RENDERER_CSP } = require("./security")

const MIME = new Map([
  [".html", "text/html; charset=utf-8"],
  [".htm", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".cjs", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".map", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".gif", "image/gif"],
  [".webp", "image/webp"],
  [".ico", "image/x-icon"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"],
  [".ttf", "font/ttf"],
  [".otf", "font/otf"],
  [".wasm", "application/wasm"],
  [".aac", "audio/aac"],
  [".mp3", "audio/mpeg"],
  [".mp4", "video/mp4"],
  [".webm", "video/webm"],
  [".txt", "text/plain; charset=utf-8"],
  [".md", "text/markdown; charset=utf-8"],
  [".xml", "application/xml; charset=utf-8"],
  [".yaml", "text/yaml; charset=utf-8"],
  [".yml", "text/yaml; charset=utf-8"],
  [".pdf", "application/pdf"],
  [".zip", "application/zip"],
])

function resourcesRoot(kind) {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, kind === "renderer" ? "ui" : "extensions")
  }
  return path.join(__dirname, "..", "..", kind === "renderer" ? "ui" : "extensions")
}

function within(root, target) {
  const relative = path.relative(root, target)
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))
}

function contentType(file) {
  return MIME.get(path.extname(file).toLowerCase()) || "application/octet-stream"
}

function errorResponse(status, message) {
  return new Response(message, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  })
}

async function fileInfo(file) {
  try {
    const stat = await fs.promises.stat(file)
    return stat.isFile() ? stat : null
  } catch {
    return null
  }
}

function register() {
  protocol.handle("oc", async (request) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return errorResponse(405, "Method Not Allowed")
    }

    let url
    try {
      url = new URL(request.url)
    } catch {
      return errorResponse(400, "Bad Request")
    }

    const kind = url.host
    if (kind !== "renderer" && kind !== "extensions") return errorResponse(404, "Not Found")

    let pathname
    try {
      pathname = decodeURIComponent(url.pathname)
    } catch {
      return errorResponse(400, "Bad Request")
    }
    if (pathname.includes("\0")) return errorResponse(400, "Bad Request")

    const root = resourcesRoot(kind)
    const relative = pathname.replace(/^\/+/, "").replace(/\\/g, "/")
    let target = path.resolve(root, relative)
    if (!within(root, target)) return errorResponse(403, "Forbidden")
    if (pathname.endsWith("/")) target = path.join(target, "index.html")

    let stat = await fileInfo(target)
    if (!stat) {
      const acceptsHtml = String(request.headers.get("accept") || "").includes("text/html")
      if (kind === "renderer" && (path.extname(relative) === "" || acceptsHtml)) {
        target = path.join(root, "index.html")
        if (!within(root, target)) return errorResponse(403, "Forbidden")
        stat = await fileInfo(target)
      }
    }
    if (!stat) return errorResponse(404, "Not Found")

    let data
    try {
      data = await fs.promises.readFile(target)
    } catch {
      return errorResponse(500, "Unable to read resource")
    }

    const type = contentType(target)
    const immutableAsset =
      kind === "renderer" &&
      /^assets\/[^/]+-[A-Za-z0-9_-]{8,}\.(?:css|js|mjs|wasm|woff2?|ttf|otf|svg|png|jpe?g|webp)$/.test(
        relative,
      )
    const headers = {
      "content-type": type,
      "content-length": String(data.length),
      "cache-control": immutableAsset ? "public, max-age=31536000, immutable" : "no-cache",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "content-security-policy": kind === "renderer" ? RENDERER_CSP : EXTENSION_CSP,
    }
    if (request.method === "HEAD") return new Response(null, { status: 200, headers })
    return new Response(data, { status: 200, headers })
  })
}

module.exports = { register, resourcesRoot, mimeFor: contentType }
