const fs = require("node:fs")
const path = require("node:path")

const LEGACY_PROFILE_NAME = "DevEco Code"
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

function migrateLegacyProfile({ legacyDir, targetDir, entries = SAFE_PROFILE_ENTRIES }) {
  const result = {
    ok: false,
    reason: "",
    source: legacyDir,
    target: targetDir,
    copied: [],
    skipped: [],
    errors: [],
  }
  if (!legacyDir || !targetDir) {
    result.reason = "missing-path"
    return result
  }

  const source = path.resolve(legacyDir)
  const target = path.resolve(targetDir)
  if (source === target) {
    result.reason = "same-path"
    return result
  }
  if (!isDirectory(source)) {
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

  for (const entry of entries) {
    const from = path.join(source, entry)
    const to = path.join(target, entry)
    if (!fs.existsSync(from)) {
      result.skipped.push(entry)
      continue
    }
    try {
      copyEntry(from, to)
      result.copied.push(entry)
    } catch (error) {
      result.errors.push(`${entry}: ${String((error && error.message) || error)}`)
    }
  }

  result.ok = result.errors.length === 0
  return result
}

module.exports = { LEGACY_PROFILE_NAME, SAFE_PROFILE_ENTRIES, migrateLegacyProfile }
