const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const test = require("node:test")
const { createRegistryService } = require("../src/main/registry")

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(value, null, 2), "utf8")
}

function makeWorkspace(catalog, localItems, skills) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "deveco-registry-"))
  const globalDir = path.join(root, "global")
  const catalogPath = path.join(root, "builtin", "catalog.json")
  writeJson(catalogPath, {
    schemaVersion: 2,
    name: "Test Catalog",
    items: catalog,
  })
  if (skills) {
    writeJson(path.join(root, "builtin", "skills.json"), {
      schemaVersion: 2,
      name: "Test Skills",
      skills,
    })
  }
  if (localItems) {
    writeJson(path.join(globalDir, "registry.json"), {
      schemaVersion: 1,
      name: "Test Local Registry",
      items: localItems,
    })
  }
  return { root, globalDir, catalogPath }
}

function serviceFor(workspace) {
  return createRegistryService({
    builtinCatalogPath: workspace.catalogPath,
    getProject: () => null,
    getGlobalConfigDir: () => workspace.globalDir,
    inspectSkill: (source) => ({
      name: "demo",
      description: "demo skill",
      path: source,
    }),
  })
}

const baseItem = {
  kind: "mcp",
  name: "Test MCP",
  publisher: "Test Publisher",
  summary: "test",
  source: { type: "git", url: "https://example.com/test" },
  trust: { level: "curated", reviewed: true },
  install: {
    kind: "mcp",
    name: "test-mcp",
    scope: "global",
    config: { type: "local", command: ["node", "server.js"], enabled: true },
  },
}

test("built-in catalog parses and contains playwright", () => {
  const catalogPath = path.join(__dirname, "..", "extensions", "registry", "catalog.json")
  const skillsPath = path.join(__dirname, "..", "extensions", "registry", "skills.json")
  const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"))
  const skills = JSON.parse(fs.readFileSync(skillsPath, "utf8"))
  assert.equal(catalog.schemaVersion, 2)
  assert.equal(skills.schemaVersion, 2)
  assert.ok(Array.isArray(catalog.items))
  assert.ok(Array.isArray(skills.skills))
  assert.ok(catalog.items.some((item) => item.id === "mcp-playwright"))
  assert.equal(catalog.items.length, 8)
  assert.equal(skills.skills.length, 18)

  const service = createRegistryService({
    builtinCatalogPath: catalogPath,
    getProject: () => null,
    getGlobalConfigDir: () => path.join(os.tmpdir(), "deveco-registry-missing-global"),
    inspectSkill: () => ({ name: "demo", description: "demo", path: "demo" }),
  })
  const result = service.list()
  assert.equal(result.items.length, 26)
  assert.equal(result.providers.length, 1)
  const provider = result.providers.find((entry) => entry.id === "builtin" && entry.ok)
  assert.ok(provider)
  assert.equal(provider.count, 26)
  assert.deepEqual(
    provider.files.map((entry) => path.basename(entry.file)).sort(),
    ["catalog.json", "skills.json"],
  )
  assert.ok(provider.files.every((entry) => entry.ok))
  const remoteSkills = result.items.filter((item) => item.kind === "skill" && item.installMode === "github")
  assert.equal(remoteSkills.length, 18)
  assert.ok(remoteSkills.every((item) => item.installable && item.installPinned))
  assert.ok(remoteSkills.every((item) => item.trust.sourceVerified === true))
  assert.equal(path.basename(remoteSkills[0].provider.file), "skills.json")
  assert.equal(
    path.basename(result.items.find((item) => item.id === "mcp-playwright").provider.file),
    "catalog.json",
  )
  const preview = service.preview("skill-frontend-design")
  assert.equal(preview.install.kind, "skill")
  assert.equal(preview.install.mode, "github")
  assert.equal(preview.install.repo, "anthropics/skills")
})

test("built-in entries win over duplicate local ids", () => {
  const workspace = makeWorkspace(
    [{ ...baseItem, id: "mcp-demo" }],
    [{ ...baseItem, id: "mcp-demo", name: "Shadowed MCP" }],
  )
  const service = serviceFor(workspace)
  const result = service.list()
  assert.equal(result.items.filter((item) => item.id === "mcp-demo").length, 1)
  assert.equal(result.items.find((item) => item.id === "mcp-demo").name, "Test MCP")
  assert.ok(result.warnings.some((warning) => warning.includes("重复")))
})

test("local registries cannot claim curated trust", () => {
  const workspace = makeWorkspace(
    [],
    [{ ...baseItem, id: "mcp-local", trust: { level: "curated", reviewed: true } }],
  )
  const service = serviceFor(workspace)
  const item = service.list().items.find((entry) => entry.id === "mcp-local")
  assert.ok(item)
  assert.equal(item.trust.level, "local")
})

test("skill path traversal is rejected and not installable", () => {
  const workspace = makeWorkspace(
    [],
    [
      {
        ...baseItem,
        id: "skill-escape",
        kind: "skill",
        name: "Escape Skill",
        trust: { level: "local" },
        install: { kind: "skill", name: "escape", path: "../outside" },
      },
    ],
  )
  const service = serviceFor(workspace)
  const result = service.list()
  const item = result.items.find((entry) => entry.id === "skill-escape")
  assert.ok(item)
  assert.equal(item.installable, false)
  assert.ok(result.warnings.some((warning) => warning.includes("越出")))
  const preview = service.preview("skill-escape")
  assert.equal(preview.install.kind, "manual")
})

test("invalid npm specs and MCP urls are rejected", () => {
  const workspace = makeWorkspace(
    [],
    [
      {
        ...baseItem,
        id: "plugin-bad",
        kind: "plugin",
        name: "Bad Plugin",
        install: { kind: "plugin", spec: "not a package", scope: "global" },
      },
      {
        ...baseItem,
        id: "mcp-bad-url",
        name: "Bad Remote",
        install: {
          kind: "mcp",
          name: "bad-remote",
          config: { type: "remote", url: "ftp://example.com/mcp" },
        },
      },
    ],
  )
  const service = serviceFor(workspace)
  const result = service.list()
  assert.equal(result.items.find((item) => item.id === "plugin-bad").installable, false)
  assert.equal(result.items.find((item) => item.id === "mcp-bad-url").installable, false)
  assert.equal(result.warnings.filter((warning) => warning.includes("无效")).length >= 2, true)
})

test("list hides install recipes and preview exposes them", () => {
  const workspace = makeWorkspace([{ ...baseItem, id: "mcp-demo" }], null)
  const service = serviceFor(workspace)
  const result = service.list()
  const item = result.items.find((entry) => entry.id === "mcp-demo")
  assert.ok(item)
  assert.equal("install" in item, false)
  assert.equal(item.installable, true)
  assert.equal(item.installKind, "mcp")

  const preview = service.preview("mcp-demo")
  assert.equal(preview.install.kind, "mcp")
  assert.deepEqual(preview.install.config.command, ["node", "server.js"])
  assert.match(preview.install.commandText, /server\.js/)
  assert.equal(preview.item.installable, true)
})

test("remote skill source and install recipe must match", () => {
  const commit = "a".repeat(40)
  const otherCommit = "b".repeat(40)
  const sha256 = "c".repeat(64)
  const workspace = makeWorkspace(
    [
      {
        ...baseItem,
        id: "skill-demo",
        kind: "skill",
        name: "Demo Skill",
        source: {
          type: "git",
          url: "https://github.com/example/skills/tree/a/skills/demo",
          commit,
          sha256,
        },
        trust: { level: "curated", reviewed: true },
        install: {
          kind: "skill",
          name: "demo",
          scope: "global",
          remote: {
            repo: "example/skills",
            ref: otherCommit,
            path: "skills/demo",
            sha256,
          },
        },
      },
    ],
    null,
    [
      {
        ...baseItem,
        id: "skill-valid",
        kind: "skill",
        name: "Valid Skill",
        source: {
          type: "git",
          url: "https://github.com/example/skills/tree/a/skills/valid",
          commit,
          sha256,
        },
        trust: { level: "curated", reviewed: true },
        install: {
          kind: "skill",
          name: "valid",
          scope: "global",
          remote: {
            repo: "example/skills",
            ref: commit,
            path: "skills/valid",
            sha256,
          },
        },
      },
    ],
  )
  const service = serviceFor(workspace)
  const result = service.list()
  assert.equal(result.items.find((item) => item.id === "skill-demo").installable, false)
  assert.ok(result.warnings.some((warning) => warning.includes("不一致")))
  const valid = result.items.find((item) => item.id === "skill-valid")
  assert.equal(valid.installable, true)
  assert.equal(valid.trust.sourceVerified, true)
  const preview = service.preview("skill-valid")
  assert.equal(preview.install.mode, "github")
  assert.equal(preview.install.ref, commit)
  assert.equal(preview.install.sha256, sha256)
})
