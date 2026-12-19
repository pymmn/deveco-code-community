const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const test = require("node:test")
const {
  inspectSkill,
  hashDirectory,
  installSkill,
  pluginHealthFor,
  prepareRemoteSkill,
} = require("../src/main/extensions")

function temporary(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function writeSkill(root, name, description, extra = "") {
  fs.mkdirSync(root, { recursive: true })
  fs.writeFileSync(
    path.join(root, "SKILL.md"),
    `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n`,
    "utf8",
  )
  if (extra) fs.writeFileSync(path.join(root, "notes.md"), extra, "utf8")
  return root
}

test("inspectSkill validates a complete skill and hashes the directory", () => {
  const root = temporary("deveco-skill-inspect-")
  const skill = writeSkill(path.join(root, "demo-skill"), "demo-skill", "A demo skill", "notes\n")
  const inspected = inspectSkill(skill)
  assert.equal(inspected.name, "demo-skill")
  assert.equal(inspected.description, "A demo skill")
  assert.equal(inspected.stats.files, 2)
  assert.match(inspected.sha256, /^[a-f0-9]{64}$/)
  assert.equal(hashDirectory(skill), inspected.sha256)
})

test("inspectSkill rejects missing descriptions and invalid frontmatter", () => {
  const missing = temporary("deveco-skill-missing-")
  fs.writeFileSync(path.join(missing, "SKILL.md"), "---\nname: missing\n---\n", "utf8")
  assert.throws(() => inspectSkill(missing), /description/)

  const invalid = temporary("deveco-skill-invalid-")
  fs.writeFileSync(path.join(invalid, "SKILL.md"), "---\nname: [unclosed\n---\n", "utf8")
  assert.throws(() => inspectSkill(invalid), /YAML/)
})

test("installSkill copies a verified skill and rejects hash mismatches", () => {
  const previous = process.env.DEVECO_CONFIG_DIR
  const config = temporary("deveco-skill-config-")
  process.env.DEVECO_CONFIG_DIR = config
  try {
    const root = temporary("deveco-skill-source-")
    const skill = writeSkill(path.join(root, "installed-skill"), "installed-skill", "Install me")
    const inspected = inspectSkill(skill)
    const result = installSkill(skill, "global", null, false, inspected.sha256)
    assert.equal(result.name, "installed-skill")
    assert.equal(result.sha256, inspected.sha256)
    assert.ok(fs.existsSync(path.join(config, "skills", "installed-skill", "SKILL.md")))

    assert.throws(() => installSkill(skill, "global", null, false, inspected.sha256), /已存在/)
    assert.throws(() => installSkill(skill, "global", null, false, "0".repeat(64)), /哈希/)
  } finally {
    if (previous === undefined) delete process.env.DEVECO_CONFIG_DIR
    else process.env.DEVECO_CONFIG_DIR = previous
  }
})

test("pluginHealthFor reports failures without claiming unobserved success", () => {
  const plugins = [
    { spec: "@demo/broken", scope: "global", file: "deveco.json" },
    { spec: "@demo/install-failed", scope: "global", file: "deveco.json" },
    { spec: "@demo/unobserved", scope: "global", file: "deveco.json" },
  ]
  const health = pluginHealthFor(plugins, [
    {
      spec: "@demo/broken",
      stage: "compatibility",
      message: "Plugin @demo/broken skipped: incompatible",
      at: 123,
    },
    {
      spec: "@demo/install-failed@1.2.3",
      stage: "install",
      message: "Failed to install plugin @demo/install-failed@1.2.3: npm failed",
      at: 124,
    },
  ])
  assert.equal(health[0].status, "failed")
  assert.equal(health[0].failureStage, "compatibility")
  assert.match(health[0].message, /incompatible/)
  assert.equal(health[1].status, "failed")
  assert.equal(health[1].failureStage, "install")
  assert.equal(health[2].status, "unknown")
})

test("prepareRemoteSkill downloads a pinned snapshot and detects hash drift", async () => {
  const cache = temporary("deveco-skill-cache-")
  const local = writeSkill(path.join(temporary("deveco-skill-reference-"), "demo"), "demo", "Remote demo")
  const expected = hashDirectory(local)
  const content = fs.readFileSync(path.join(local, "SKILL.md"))
  const ref = "a".repeat(40)
  const fetchImpl = async (input) => {
    const url = String(input)
    if (url.includes("api.github.com")) {
      return new Response(
        JSON.stringify({
          tree: [{ path: "skills/demo/SKILL.md", type: "blob", size: content.length }],
        }),
        { status: 200 },
      )
    }
    if (url.includes("raw.githubusercontent.com")) return new Response(content, { status: 200 })
    return new Response("not found", { status: 404 })
  }

  const prepared = await prepareRemoteSkill(
    { repo: "example/skills", ref, path: "skills/demo", sha256: expected },
    { cacheDir: cache, fetchImpl },
  )
  assert.equal(prepared.name, "demo")
  assert.equal(prepared.sha256, expected)
  assert.equal(prepared.cached, false)

  const cached = await prepareRemoteSkill(
    { repo: "example/skills", ref, path: "skills/demo", sha256: expected },
    { cacheDir: cache, fetchImpl },
  )
  assert.equal(cached.cached, true)

  await assert.rejects(
    prepareRemoteSkill(
      { repo: "example/skills", ref, path: "skills/demo", sha256: "0".repeat(64) },
      { cacheDir: temporary("deveco-skill-cache-mismatch-"), fetchImpl },
    ),
    /哈希/,
  )
})
