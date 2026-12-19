const fs = require("node:fs")
const path = require("node:path")
const { parse, printParseErrorCode } = require("jsonc-parser")

const MAX_ITEMS = 500
const KINDS = new Set(["mcp", "skill", "plugin"])
const TRUST_LEVELS = new Set(["curated", "community", "local"])
const NPM_SPEC = /^(@[A-Za-z0-9._-]+\/)?[A-Za-z0-9._-]+(?:@[^\s]+)?$/
const SAFE_NAME = /^[A-Za-z0-9._-]{1,80}$/
const COMMIT = /^[a-f0-9]{40}$/i
const SHA256 = /^[a-f0-9]{64}$/i
const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function text(value, maxLength) {
  const result = value === undefined || value === null ? "" : String(value).trim()
  return result.slice(0, maxLength)
}

function stringList(value, maxItems, maxLength) {
  if (!Array.isArray(value)) return []
  return value
    .slice(0, maxItems)
    .map((item) => text(item, maxLength))
    .filter(Boolean)
}

function isHttpUrl(value) {
  if (!value) return false
  try {
    const parsed = new URL(value)
    return parsed.protocol === "https:" || parsed.protocol === "http:"
  } catch {
    return false
  }
}

function within(target, root) {
  const relative = path.relative(root, target)
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))
}

function readJsonc(file) {
  const raw = fs.readFileSync(file, "utf8")
  const errors = []
  const value = parse(raw, errors, { allowTrailingComma: true, disallowComments: false })
  if (errors.length > 0) {
    const first = errors[0]
    throw new Error(`注册表格式错误：${file}（第 ${first.offset} 字符，${printParseErrorCode(first.error)}）`)
  }
  return value
}

function defaultCatalogPath() {
  const packaged = process.resourcesPath
    ? path.join(process.resourcesPath, "extensions", "registry", "catalog.json")
    : ""
  if (packaged && fs.existsSync(packaged)) return packaged
  return path.join(__dirname, "..", "..", "extensions", "registry", "catalog.json")
}

function normalizeSource(raw, warnings, id) {
  if (typeof raw === "string") {
    const url = text(raw, 2000)
    if (url && !isHttpUrl(url)) warnings.push(`条目 ${id} 的来源链接不是 HTTP(S)，已忽略。`)
    return { type: "link", url: isHttpUrl(url) ? url : "", ref: "", commit: "", sha256: "" }
  }
  if (!isPlainObject(raw)) return { type: "unknown", url: "", ref: "", commit: "", sha256: "" }
  const url = text(raw.url, 2000)
  if (url && !isHttpUrl(url)) warnings.push(`条目 ${id} 的来源链接不是 HTTP(S)，已忽略。`)
  const commit = text(raw.commit, 80).toLowerCase()
  if (commit && !COMMIT.test(commit)) warnings.push(`条目 ${id} 的来源 commit 不是 40 位十六进制，已忽略。`)
  const sha256 = text(raw.sha256, 80).toLowerCase()
  if (sha256 && !SHA256.test(sha256)) warnings.push(`条目 ${id} 的来源 sha256 格式无效，已忽略。`)
  return {
    type: ["npm", "local", "link", "git"].includes(raw.type) ? raw.type : "unknown",
    url: isHttpUrl(url) ? url : "",
    ref: text(raw.ref, 300),
    commit: COMMIT.test(commit) ? commit : "",
    sha256: SHA256.test(sha256) ? sha256 : "",
  }
}

function normalizeTrust(raw, providerKind) {
  const value = isPlainObject(raw) ? raw : {}
  const builtin = providerKind === "builtin"
  const level = builtin
    ? (TRUST_LEVELS.has(value.level) ? value.level : "curated")
    : "local"
  const reviewedAt = text(value.reviewedAt, 10)
  return {
    level,
    reviewed: builtin && value.reviewed === true,
    reviewedAt: builtin && /^\d{4}-\d{2}-\d{2}$/.test(reviewedAt) ? reviewedAt : "",
    testedWith: builtin ? text(value.testedWith, 120) : "",
    sourceVerified: builtin && value.sourceVerified === true,
    signature: false,
  }
}

function suggestedName(value, fallback) {
  const candidate = text(value, 80)
  if (SAFE_NAME.test(candidate) && candidate.toLowerCase() !== "ide") return candidate
  const derived = String(fallback || "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
  return SAFE_NAME.test(derived) && derived.toLowerCase() !== "ide" ? derived : "service"
}

function normalizeMcpConfig(raw) {
  if (!isPlainObject(raw)) return null
  const type = raw.type === "remote" ? "remote" : "local"
  const timeout = Number.isInteger(raw.timeout) && raw.timeout > 0 && raw.timeout <= 300_000
    ? raw.timeout
    : 15_000
  const enabled = raw.enabled !== false
  if (type === "remote") {
    const url = text(raw.url, 2000)
    if (!isHttpUrl(url)) return null
    return { type, url, enabled, timeout }
  }
  const command = Array.isArray(raw.command)
    ? raw.command.map((item) => text(item, 500)).filter(Boolean)
    : []
  if (command.length === 0 || command.length > 40) return null
  return { type, command, enabled, timeout }
}

function normalizeInstall(kind, raw, registryDir, warnings, id) {
  if (raw === undefined || raw === null) return null
  if (!isPlainObject(raw) || raw.kind !== kind) {
    warnings.push(`条目 ${id} 缺少匹配 ${kind} 的安装配方，仅展示元数据。`)
    return null
  }
  const scope = raw.scope === "project" ? "project" : "global"
  if (kind === "mcp") {
    const config = normalizeMcpConfig(raw.config)
    if (!config) {
      warnings.push(`条目 ${id} 的 MCP 安装配置无效，仅展示元数据。`)
      return null
    }
    return {
      kind,
      name: suggestedName(raw.name, id),
      scope,
      config,
    }
  }
  if (kind === "plugin") {
    const spec = text(raw.spec, 220)
    if (!NPM_SPEC.test(spec)) {
      warnings.push(`条目 ${id} 的 npm 包名无效，仅展示元数据。`)
      return null
    }
    return { kind, spec, scope }
  }
  if (kind === "skill") {
    if (isPlainObject(raw.remote)) {
      const repo = text(raw.remote.repo, 160)
      const ref = text(raw.remote.ref, 80).toLowerCase()
      const remotePath = text(raw.remote.path, 500)
        .replace(/\\/g, "/")
        .replace(/^\/+|\/+$/g, "")
      const sha256 = text(raw.remote.sha256, 80).toLowerCase()
      if (!REPO.test(repo)) {
        warnings.push(`条目 ${id} 的 GitHub 仓库格式无效，仅展示元数据。`)
        return null
      }
      if (!COMMIT.test(ref)) {
        warnings.push(`条目 ${id} 的远程 Skill 必须锁定 40 位 commit，仅展示元数据。`)
        return null
      }
      if (
        !remotePath ||
        remotePath.split("/").some((segment) => !segment || segment === "." || segment === "..")
      ) {
        warnings.push(`条目 ${id} 的远程 Skill 路径无效，仅展示元数据。`)
        return null
      }
      if (!SHA256.test(sha256)) {
        warnings.push(`条目 ${id} 的远程 Skill 缺少有效的 sha256，仅展示元数据。`)
        return null
      }
      return {
        kind,
        mode: "github",
        name: suggestedName(raw.name, id),
        scope,
        repo,
        ref,
        path: remotePath,
        sha256,
      }
    }
    const relative = text(raw.path, 500)
    if (!relative || path.isAbsolute(relative)) {
      warnings.push(`条目 ${id} 的 Skill 路径必须是注册表目录内的相对路径。`)
      return null
    }
    const source = path.resolve(registryDir, relative)
    if (!within(source, registryDir)) {
      warnings.push(`条目 ${id} 的 Skill 路径越出了注册表目录，已忽略。`)
      return null
    }
    const sha256 = text(raw.sha256, 80).toLowerCase()
    if (sha256 && !SHA256.test(sha256)) {
      warnings.push(`条目 ${id} 的 Skill sha256 格式无效，已忽略该校验值。`)
    }
    return {
      kind,
      mode: "local",
      name: suggestedName(raw.name, id),
      scope,
      source,
      sha256: SHA256.test(sha256) ? sha256 : "",
    }
  }
  return null
}

function normalizeItem(raw, provider, registryDir, warnings, seen) {
  if (!isPlainObject(raw)) {
    warnings.push(`注册表 ${provider.name} 中存在非对象条目，已忽略。`)
    return null
  }
  const id = text(raw.id, 80)
  if (!/^[a-z0-9][a-z0-9._-]{1,79}$/.test(id)) {
    warnings.push(`注册表 ${provider.name} 中存在无效 id，已忽略。`)
    return null
  }
  if (seen.has(id)) {
    warnings.push(`注册表 ${provider.name} 中的条目 ${id} 与已有条目重复，已忽略。`)
    return null
  }
  const kind = text(raw.kind, 20)
  if (!KINDS.has(kind)) {
    warnings.push(`条目 ${id} 的类型无效，已忽略。`)
    return null
  }
  const name = text(raw.name, 120)
  const publisher = text(raw.publisher, 120)
  if (!name || !publisher) {
    warnings.push(`条目 ${id} 缺少名称或发布者，已忽略。`)
    return null
  }

  let install = normalizeInstall(kind, raw.install, registryDir, warnings, id)
  const source = normalizeSource(raw.source, warnings, id)
  const trust = normalizeTrust(raw.trust, provider.kind)
  if (
    install &&
    install.kind === "skill" &&
    install.mode === "github" &&
    (source.commit !== install.ref || source.sha256 !== install.sha256)
  ) {
    warnings.push(`条目 ${id} 的锁定来源与 Skill 安装配方不一致，已移除安装配方。`)
    install = null
  }
  if (provider.kind === "builtin" && source.commit && source.sha256) {
    trust.sourceVerified = true
  }
  const item = {
    id,
    kind,
    name,
    publisher,
    summary: text(raw.summary, 240),
    description: text(raw.description, 4000),
    version: text(raw.version, 80) || "未标注",
    license: text(raw.license, 120) || "未标注",
    source,
    tags: stringList(raw.tags, 12, 32),
    permissions: stringList(raw.permissions, 20, 120),
    requires: stringList(raw.requires, 20, 120),
    risk: text(raw.risk, 1200),
    trust,
    provider: {
      id: provider.id,
      name: provider.name,
      kind: provider.kind,
      file: provider.file,
    },
    install,
  }
  seen.add(id)
  return item
}

function publicItem(item) {
  const { install, ...rest } = item
  return {
    ...rest,
    installable: Boolean(install),
    installKind: install ? install.kind : null,
    installMode: install ? install.mode || install.kind : null,
    installScope: install ? install.scope : null,
    installPinned: Boolean(install && (install.ref || install.sha256)),
  }
}

function providerFiles(project, globalConfigDir) {
  const optional = []
  if (globalConfigDir) {
    for (const name of ["registry.jsonc", "registry.json"]) {
      optional.push(path.join(globalConfigDir, name))
    }
  }
  if (project) {
    for (const name of ["registry.jsonc", "registry.json"]) {
      optional.push(path.join(project, ".deveco", name))
    }
  }
  const required = []
  const extra = text(process.env.DEVECO_REGISTRY_FILES, 8000)
  if (extra) {
    for (const part of extra.split(path.delimiter)) {
      const file = text(part, 1000)
      if (file) required.push(path.resolve(file))
    }
  }
  return { optional: [...new Set(optional.map((file) => path.resolve(file)))], required: [...new Set(required)] }
}

function providerFileList(spec) {
  const files = []
  for (const value of [spec.file, ...(Array.isArray(spec.files) ? spec.files : [])]) {
    const file = path.resolve(String(value || ""))
    if (!files.includes(file)) files.push(file)
  }
  return files
}

function loadProvider(spec, items, warnings, seen) {
  const fileList = providerFileList(spec)
  const loadedFiles = []
  let count = 0
  let name = spec.name
  let firstError = ""

  for (const file of fileList) {
    let data
    try {
      data = readJsonc(file)
    } catch (error) {
      const message = String((error && error.message) || error)
      warnings.push(`${spec.name} 读取失败：${message}`)
      if (!firstError) firstError = message
      loadedFiles.push({ file, ok: false, count: 0, error: message })
      continue
    }
    if (!isPlainObject(data)) {
      const message = "注册表根节点必须是对象。"
      warnings.push(`${spec.name} 读取失败：${message}`)
      if (!firstError) firstError = message
      loadedFiles.push({ file, ok: false, count: 0, error: message })
      continue
    }
    if (data.schemaVersion !== undefined && ![1, 2].includes(data.schemaVersion)) {
      warnings.push(`${spec.name} 的 schemaVersion 不是 1 或 2，仍按兼容模式读取。`)
    }
    if (name === spec.name) name = text(data.name, 120) || spec.name
    const rawItems = [
      ...(Array.isArray(data.items) ? data.items : []),
      ...(Array.isArray(data.skills) ? data.skills : []),
    ].slice(0, MAX_ITEMS)
    const registryDir = path.dirname(file)
    let fileCount = 0
    for (const raw of rawItems) {
      const item = normalizeItem(raw, { ...spec, file }, registryDir, warnings, seen)
      if (!item) continue
      items.push(item)
      fileCount++
    }
    count += fileCount
    loadedFiles.push({ file, ok: true, count: fileCount, error: "" })
  }

  const ok = loadedFiles.some((entry) => entry.ok)
  return {
    id: spec.id,
    name,
    kind: spec.kind,
    file: fileList[0] || spec.file,
    files: loadedFiles,
    count,
    ok,
    error: ok ? "" : firstError,
  }
}

function collect(options) {
  const items = []
  const providers = []
  const warnings = []
  const seen = new Set()
  const builtin = path.resolve(options.builtinCatalogPath || defaultCatalogPath())
  const skillsCatalog = path.join(path.dirname(builtin), "skills.json")
  const builtinExists = fs.existsSync(builtin)
  if (builtinExists) {
    const files = fs.existsSync(skillsCatalog) ? [skillsCatalog] : []
    providers.push(
      loadProvider(
        { id: "builtin", name: "DevEco 精选目录", kind: "builtin", file: builtin, files },
        items,
        warnings,
        seen,
      ),
    )
  } else {
    warnings.push(`内置精选目录不存在：${builtin}`)
  }

  const files = providerFiles(options.project, options.globalConfigDir)
  for (const file of files.optional) {
    if (!fs.existsSync(file)) continue
    providers.push(
      loadProvider(
        {
          id: `local:${path.basename(path.dirname(file))}:${path.basename(file)}`,
          name: path.basename(file),
          kind: "local",
          file,
        },
        items,
        warnings,
        seen,
      ),
    )
  }
  for (const file of files.required) {
    if (!fs.existsSync(file)) {
      warnings.push(`DEVECO_REGISTRY_FILES 指定的注册表不存在：${file}`)
      continue
    }
    providers.push(
      loadProvider(
        {
          id: `local:${path.basename(path.dirname(file))}:${path.basename(file)}`,
          name: path.basename(file),
          kind: "local",
          file,
        },
        items,
        warnings,
        seen,
      ),
    )
  }

  return {
    items,
    providers,
    warnings,
    loadedAt: new Date().toISOString(),
  }
}

function previewInstall(item, inspectSkill) {
  if (!item.install) {
    return {
      item: publicItem(item),
      install: {
        kind: "manual",
        reason: "该条目没有可用的安装配方，请打开来源后手动安装。",
      },
    }
  }
  if (item.install.kind === "mcp") {
    const config = item.install.config
    return {
      item: publicItem(item),
      install: {
        kind: "mcp",
        name: item.install.name,
        scope: item.install.scope,
        config,
        commandText: config.type === "remote" ? config.url : config.command.join(" "),
      },
    }
  }
  if (item.install.kind === "plugin") {
    return {
      item: publicItem(item),
      install: {
        kind: "plugin",
        spec: item.install.spec,
        scope: item.install.scope,
        commandText: `deveco plugin ${item.install.spec}${item.install.scope === "global" ? " --global" : ""}`,
      },
    }
  }
  if (item.install.kind === "skill") {
    if (item.install.mode === "github") {
      return {
        item: publicItem(item),
        install: {
          kind: "skill",
          mode: "github",
          name: item.install.name,
          scope: item.install.scope,
          repo: item.install.repo,
          ref: item.install.ref,
          path: item.install.path,
          sha256: item.install.sha256,
          commandText: `github:${item.install.repo}@${item.install.ref.slice(0, 12)}/${item.install.path}`,
        },
      }
    }
    try {
      const inspected = inspectSkill(item.install.source)
      return {
        item: publicItem(item),
        install: {
          kind: "skill",
          mode: "local",
          name: item.install.name,
          scope: item.install.scope,
          source: item.install.source,
          sha256: item.install.sha256,
          inspected,
        },
      }
    } catch (error) {
      return {
        item: publicItem(item),
        install: {
          kind: "manual",
          reason: `本地 Skill 不可用：${String((error && error.message) || error)}`,
          source: item.install.source,
        },
      }
    }
  }
  return {
    item: publicItem(item),
    install: { kind: "manual", reason: "未知安装类型，请打开来源后手动安装。" },
  }
}

function createRegistryService(options = {}) {
  const getProject = typeof options.getProject === "function" ? options.getProject : () => null
  const getGlobalConfigDir = typeof options.getGlobalConfigDir === "function" ? options.getGlobalConfigDir : () => ""
  const inspectSkill = typeof options.inspectSkill === "function" ? options.inspectSkill : () => {
    throw new Error("Skill 检查器不可用。")
  }
  let cache = null

  function refresh() {
    let project = null
    try {
      project = getProject()
    } catch {
      project = null
    }
    cache = collect({
      project,
      globalConfigDir: getGlobalConfigDir(),
      builtinCatalogPath: options.builtinCatalogPath,
    })
    return cache
  }

  function served() {
    const data = cache || refresh()
    return {
      schemaVersion: 2,
      loadedAt: data.loadedAt,
      providers: data.providers,
      warnings: data.warnings,
      items: data.items.map(publicItem),
    }
  }

  return {
    list: () => served(),
    preview: (id) => {
      const data = cache || refresh()
      const item = data.items.find((entry) => entry.id === String(id || ""))
      if (!item) throw new Error("目录条目不存在或注册表已更新，请重新读取目录。")
      return previewInstall(item, inspectSkill)
    },
    reload: () => {
      cache = null
      return served()
    },
    status: () => {
      const data = cache || refresh()
      return {
        providers: data.providers,
        warnings: data.warnings,
        count: data.items.length,
        loadedAt: data.loadedAt,
      }
    },
  }
}

module.exports = {
  createRegistryService,
  normalizeMcpConfig,
  defaultCatalogPath,
}
