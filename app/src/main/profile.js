const fs = require("node:fs")
const path = require("node:path")

const LEGACY_PROFILE_NAMES = ["Tessera Workbench", "DevEco Code"]
const SAFE_PROFILE_ENTRIES = ["settings.json", "skill-cache", "Local Storage", "IndexedDB"]

function isDirectory(directory) {
  try {
    return fs.statSync(directory).isDirectory()
  } catch {
    return false
  }
}

function isEmptyDirectory(directory) {
  try {
    return fs.readdirSync(directory).length === 0
  } catch (error) {
    return error && error.code === "ENOENT"
  }
}

function copyEntry(source, target) {
  fs.cpSync(source, target, {
    recursive: true,
    force: false,
    errorOnExist: false,
    dereference: false,
    filter: (entry) => {
      try {
        return !fs.lstatSync(entry).isSymbolicLink()
      } catch {
        return false
      }
    },
  })
}

function migrateLegacyProfile({ legacyDir, legacyDirs, targetDir, entries = SAFE_PROFILE_ENTRIES }) {
  const requested = Array.isArray(legacyDirs) ? legacyDirs.filter(Boolean) : [legacyDir].filter(Boolean)
  const result = {
    ok: false,
    reason: "",
    source: requested[0] || "",
    sources: [],
    target: targetDir,
    copied: [],
    skipped: [],
    errors: [],
  }
  if (requested.length === 0 || !targetDir) {
    result.reason = "missing-path"
    return result
  }

  const sources = [...new Set(requested.map((directory) => path.resolve(directory)))]
  result.sources = sources
  const target = path.resolve(targetDir)
  if (sources.includes(target)) {
    result.reason = "same-path"
    return result
  }
  const available = sources.filter(isDirectory)
  if (available.length === 0) {
    result.reason = "legacy-missing"
    return result
  }
  if (fs.existsSync(target) && (!isDirectory(target) || !isEmptyDirectory(target))) {
    result.reason = "target-not-empty"
    return result
  }

  try {
    fs.mkdirSync(target, { recursive: true })
  } catch (error) {
    result.reason = "target-create-failed"
    result.errors.push(String((error && error.message) || error))
    return result
  }

  for (const source of available) {
    for (const entry of entries) {
      const from = path.join(source, entry)
      const to = path.join(target, entry)
      if (!fs.existsSync(from)) continue
      try {
        copyEntry(from, to)
        if (!result.copied.includes(entry)) result.copied.push(entry)
      } catch (error) {
        result.errors.push(`${entry}: ${String((error && error.message) || error)}`)
      }
    }
  }

  result.skipped = entries.filter((entry) => !result.copied.includes(entry))
  result.ok = result.errors.length === 0
  return result
}

module.exports = { LEGACY_PROFILE_NAMES, SAFE_PROFILE_ENTRIES, migrateLegacyProfile }
