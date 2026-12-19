const fs = require("node:fs")
const path = require("node:path")
const { app } = require("electron")

const DEFAULTS = {
  window: { width: 1280, height: 820 },
  extensionsWindow: { width: 1120, height: 780 },
  maximized: false,
  lastDirectory: null,
  zoom: 1,
  pinchZoom: true,
  themeMode: "dark",
}

function file() {
  return path.join(app.getPath("userData"), "settings.json")
}

let cache = null

function read() {
  if (cache) return cache
  try {
    const raw = fs.readFileSync(file(), "utf8")
    const parsed = JSON.parse(raw)
    cache = {
      ...DEFAULTS,
      ...parsed,
      window: { ...DEFAULTS.window, ...(parsed.window || {}) },
      extensionsWindow: { ...DEFAULTS.extensionsWindow, ...(parsed.extensionsWindow || {}) },
    }
  } catch {
    cache = {
      ...DEFAULTS,
      window: { ...DEFAULTS.window },
      extensionsWindow: { ...DEFAULTS.extensionsWindow },
    }
  }
  return cache
}

function write(patch) {
  const next = { ...read(), ...patch }
  cache = next
  try {
    fs.mkdirSync(path.dirname(file()), { recursive: true })
    const tmp = `${file()}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2), "utf8")
    fs.renameSync(tmp, file())
  } catch {
    return next
  }
  return next
}

module.exports = { read, write, file }
