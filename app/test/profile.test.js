const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const test = require("node:test")
const { migrateLegacyProfile } = require("../src/main/profile")

function workspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "deveco-code-workbench-profile-"))
  return { root, legacy: path.join(root, "DevEco Code"), target: path.join(root, "DevEco Code Workbench") }
}

test("migrates only safe legacy profile entries", () => {
  const dirs = workspace()
  fs.mkdirSync(path.join(dirs.legacy, "skill-cache", "demo"), { recursive: true })
  fs.mkdirSync(path.join(dirs.legacy, "Local Storage"), { recursive: true })
  fs.mkdirSync(path.join(dirs.legacy, "Cache"), { recursive: true })
  fs.writeFileSync(path.join(dirs.legacy, "settings.json"), '{"zoom":1.2}', "utf8")
  fs.writeFileSync(path.join(dirs.legacy, "skill-cache", "demo", "SKILL.md"), "# Demo\n", "utf8")
  fs.writeFileSync(path.join(dirs.legacy, "Local Storage", "state.ldb"), "state", "utf8")
  fs.writeFileSync(path.join(dirs.legacy, "Cache", "ignored.bin"), "cache", "utf8")

  const result = migrateLegacyProfile({ legacyDir: dirs.legacy, targetDir: dirs.target })

  assert.equal(result.ok, true)
  assert.deepEqual(result.copied, ["settings.json", "skill-cache", "Local Storage"])
  assert.equal(fs.readFileSync(path.join(dirs.target, "settings.json"), "utf8"), '{"zoom":1.2}')
  assert.equal(fs.readFileSync(path.join(dirs.target, "skill-cache", "demo", "SKILL.md"), "utf8"), "# Demo\n")
  assert.equal(fs.existsSync(path.join(dirs.target, "Cache")), false)
})

test("never overwrites a non-empty target profile", () => {
  const dirs = workspace()
  fs.mkdirSync(dirs.legacy, { recursive: true })
  fs.mkdirSync(dirs.target, { recursive: true })
  fs.writeFileSync(path.join(dirs.legacy, "settings.json"), '{"source":"legacy"}', "utf8")
  fs.writeFileSync(path.join(dirs.target, "settings.json"), '{"source":"current"}', "utf8")

  const result = migrateLegacyProfile({ legacyDir: dirs.legacy, targetDir: dirs.target })

  assert.equal(result.ok, false)
  assert.equal(result.reason, "target-not-empty")
  assert.equal(fs.readFileSync(path.join(dirs.target, "settings.json"), "utf8"), '{"source":"current"}')
})

test("reports a missing legacy profile without creating a target", () => {
  const dirs = workspace()

  const result = migrateLegacyProfile({ legacyDir: dirs.legacy, targetDir: dirs.target })

  assert.equal(result.ok, false)
  assert.equal(result.reason, "legacy-missing")
  assert.equal(fs.existsSync(dirs.target), false)
})

test("merges multiple legacy profiles without overwriting the newest data", () => {
  const dirs = workspace()
  const interim = path.join(dirs.root, "Tessera Workbench")
  fs.mkdirSync(interim, { recursive: true })
  fs.mkdirSync(path.join(dirs.legacy, "skill-cache", "demo"), { recursive: true })
  fs.writeFileSync(path.join(interim, "settings.json"), '{"source":"interim"}', "utf8")
  fs.writeFileSync(path.join(dirs.legacy, "settings.json"), '{"source":"legacy"}', "utf8")
  fs.writeFileSync(path.join(dirs.legacy, "skill-cache", "demo", "SKILL.md"), "# Demo\n", "utf8")

  const result = migrateLegacyProfile({
    legacyDirs: [interim, dirs.legacy],
    targetDir: dirs.target,
  })

  assert.equal(result.ok, true)
  assert.deepEqual(result.copied, ["settings.json", "skill-cache"])
  assert.equal(fs.readFileSync(path.join(dirs.target, "settings.json"), "utf8"), '{"source":"interim"}')
  assert.equal(fs.readFileSync(path.join(dirs.target, "skill-cache", "demo", "SKILL.md"), "utf8"), "# Demo\n")
})
