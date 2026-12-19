const { spawn } = require("node:child_process")
const fs = require("node:fs")
const crypto = require("node:crypto")
const os = require("node:os")
const path = require("node:path")
const yaml = require("js-yaml")
const { applyEdits, modify, parse, printParseErrorCode } = require("jsonc-parser")
const { createRegistryService } = require("./registry")

const MAX_LOG = 200_000
const MAX_SKILL_MANIFEST_BYTES = 1024 * 1024
const MAX_SKILL_FILE_BYTES = 20 * 1024 * 1024
const MAX_SKILL_TOTAL_BYTES = 100 * 1024 * 1024
const MAX_SKILL_FILES = 2000
const MAX_REMOTE_TREE_BYTES = 8 * 1024 * 1024
const GLOBAL_FILES = ["deveco.jsonc", "deveco.json", "config.json"]
const PROJECT_FILES = ["deveco.jsonc", "deveco.json"]
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g
const SCRIPT_EXTENSIONS = new Set([".js", ".mjs", ".cjs", ".ts", ".tsx", ".py", ".sh", ".ps1", ".bat", ".cmd", ".rb", ".pl"])
const FORBIDDEN_DIRS = new Set([".git", "node_modules"])
const COMMIT_RE = /^[a-f0-9]{40}$/i
const SHA256_RE = /^[a-f0-9]{64}$/i
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

function globalConfigDir() {
  if (process.env.DEVECO_CONFIG_DIR) return path.resolve(process.env.DEVECO_CONFIG_DIR)
  return path.join(os.homedir(), ".config", "deveco")
}

function projectConfigDir(project) {
  return project ? path.join(project, ".deveco") : null
}

function existingConfigFile(directory, names) {
  for (const name of names) {
    const file = path.join(directory, name)
    if (fs.existsSync(file)) return file
  }
  return null
}

function configFileFor(scope, project) {
  if (scope === "global") {
    const directory = globalConfigDir()
    return existingConfigFile(directory, GLOBAL_FILES) || path.join(directory, "deveco.json")
  }
  if (!project) throw new Error("项目级扩展需要先选择项目目录。")
  const directory = projectConfigDir(project)
  return existingConfigFile(directory, PROJECT_FILES) || path.join(directory, "deveco.json")
}

function ensureConfigFile(scope, project) {
  const file = configFileFor(scope, project)
  if (fs.existsSync(file)) return file
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `${JSON.stringify({ $schema: "https://opencode.ai/config.json" }, null, 2)}\n`, "utf8")
  return file
}

function parseJsonc(text, file) {
  const errors = []
  const value = parse(text, errors, { allowTrailingComma: true, disallowComments: false })
  if (errors.length > 0) {
    const first = errors[0]
    throw new Error(`配置文件格式错误：${file}（第 ${first.offset} 字符，${printParseErrorCode(first.error)}）`)
  }
  return value
}

function readConfig(file) {
  if (!fs.existsSync(file)) return { file, text: "", value: {} }
  const text = fs.readFileSync(file, "utf8")
  const value = parseJsonc(text, file) || {}
  return { file, text, value }
}

function atomicWrite(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  if (fs.existsSync(file)) {
    try {
      fs.copyFileSync(file, `${file}.bak`)
    } catch {
      // A missing backup must not prevent the explicit user action.
    }
  }
  const temp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(temp, text, "utf8")
  fs.renameSync(temp, file)
}

function pluginSpec(entry) {
  if (typeof entry === "string") return entry
  if (Array.isArray(entry) && typeof entry[0] === "string") return entry[0]
  return ""
}

function configFilesForScope(scope, project) {
  if (scope === "global") {
    const directory = globalConfigDir()
    return GLOBAL_FILES.map((name) => path.join(directory, name)).filter((file) => fs.existsSync(file))
  }
  if (!project) return []
  const directory = projectConfigDir(project)
  return PROJECT_FILES.map((name) => path.join(directory, name)).filter((file) => fs.existsSync(file))
}

function listPlugins(project) {
  const entries = []
  for (const scope of ["global", "project"]) {
    if (scope === "project" && !project) continue
    for (const file of configFilesForScope(scope, project)) {
      const config = readConfig(file)
      const list = Array.isArray(config.value.plugin) ? config.value.plugin : []
      for (const entry of list) {
        const spec = pluginSpec(entry)
        if (!spec) continue
        entries.push({
          spec,
          options: Array.isArray(entry) ? entry[1] || {} : null,
          scope,
          file,
        })
      }
    }
  }
  return entries
}

function removePlugin(scope, project, spec) {
  const files = configFilesForScope(scope, project)
  if (files.length === 0) return { removed: 0 }
  let removed = 0
  for (const file of files) {
    const config = readConfig(file)
    const list = Array.isArray(config.value.plugin) ? config.value.plugin : []
    const next = list.filter((entry) => pluginSpec(entry) !== spec)
    if (next.length === list.length) continue
    const edits = modify(config.text || "{}\n", ["plugin"], next, {
      formattingOptions: { insertSpaces: true, tabSize: 2, eol: "\n" },
    })
    atomicWrite(file, applyEdits(config.text || "{}\n", edits))
    removed += list.length - next.length
  }
  return { removed }
}

function stripAnsi(value) {
  return String(value || "").replace(ANSI, "")
}

function runCli(exe, args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(exe, args, {
      cwd: options.cwd || os.homedir(),
      env: { ...process.env, DEVECO_SERVER_PASSWORD: "", DEVECO_SERVER_USERNAME: "" },
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    })
    let output = ""
    let settled = false
    const append = (chunk) => {
      if (output.length >= MAX_LOG) return
      output += stripAnsi(chunk.toString("utf8"))
    }
    child.stdout.on("data", append)
    child.stderr.on("data", append)
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      if (process.platform === "win32" && child.pid) {
        const killer = spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
          windowsHide: true,
          stdio: "ignore",
        })
        killer.on("exit", () => resolve({ ok: false, code: -1, output: `${output}\n命令执行超时。` }))
      } else {
        child.kill("SIGKILL")
        resolve({ ok: false, code: -1, output: `${output}\n命令执行超时。` })
      }
    }, options.timeout || 300_000)
    child.on("error", (error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ ok: false, code: -1, output: `${output}\n${error.message}` })
    })
    child.on("exit", (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ ok: code === 0, code, output: output.trim() })
    })
  })
}

function parseFrontmatter(text) {
  const normalized = String(text || "").replace(/^\uFEFF/, "")
  const match = normalized.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
  if (!match) return {}
  let data
  try {
    data = yaml.load(match[1], { schema: yaml.DEFAULT_SCHEMA })
  } catch (error) {
    throw new Error(`SKILL.md frontmatter 不是有效 YAML：${String((error && error.message) || error)}`)
  }
  if (!isPlainObject(data)) throw new Error("SKILL.md frontmatter 必须是 YAML 对象。")
  return data
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function validateSkillName(name) {
  if (!name) throw new Error("SKILL.md 缺少 name。")
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(name) || name === "." || name === "..") {
    throw new Error("Skill 名称只能包含字母、数字、点、下划线和短横线，且长度不超过 80。")
  }
  return name
}

function scanSkillTree(root) {
  const stats = {
    files: 0,
    dirs: 0,
    totalBytes: 0,
    maxFileBytes: 0,
    scripts: 0,
    symlinks: 0,
    forbidden: [],
    tooLarge: [],
  }
  const stack = [{ directory: root, relative: "" }]
  while (stack.length > 0) {
    const current = stack.pop()
    let entries
    try {
      entries = fs.readdirSync(current.directory, { withFileTypes: true })
    } catch (error) {
      throw new Error(`无法读取 Skill 目录 ${current.directory}：${String((error && error.message) || error)}`)
    }
    for (const entry of entries) {
      const absolute = path.join(current.directory, entry.name)
      const relative = current.relative ? `${current.relative}/${entry.name}` : entry.name
      const stat = fs.lstatSync(absolute)
      if (stat.isSymbolicLink()) {
        stats.symlinks++
        continue
      }
      if (stat.isDirectory()) {
        if (FORBIDDEN_DIRS.has(entry.name)) {
          stats.forbidden.push(relative)
          continue
        }
        stats.dirs++
        stack.push({ directory: absolute, relative })
        continue
      }
      if (!stat.isFile()) continue
      stats.files++
      stats.totalBytes += stat.size
      stats.maxFileBytes = Math.max(stats.maxFileBytes, stat.size)
      if (stat.size > MAX_SKILL_FILE_BYTES) stats.tooLarge.push(relative)
      if (SCRIPT_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) stats.scripts++
    }
  }
  return stats
}

function hashDirectory(root) {
  const files = []
  const stack = [{ directory: root, relative: "" }]
  while (stack.length > 0) {
    const current = stack.pop()
    for (const entry of fs.readdirSync(current.directory, { withFileTypes: true })) {
      const absolute = path.join(current.directory, entry.name)
      const relative = current.relative ? `${current.relative}/${entry.name}` : entry.name
      const stat = fs.lstatSync(absolute)
      if (stat.isSymbolicLink()) throw new Error(`Skill 目录包含符号链接：${relative}`)
      if (stat.isDirectory()) {
        stack.push({ directory: absolute, relative })
        continue
      }
      if (stat.isFile()) files.push(relative)
    }
  }
  files.sort()
  const hash = crypto.createHash("sha256")
  for (const file of files) {
    const data = fs.readFileSync(path.join(root, file))
    hash.update(file)
    hash.update("\0")
    hash.update(String(data.length))
    hash.update("\0")
    hash.update(data)
    hash.update("\0")
  }
  return hash.digest("hex")
}

function inspectSkill(source) {
  const resolved = path.resolve(String(source || ""))
  if (!fs.existsSync(resolved)) throw new Error("目录不存在。")
  const resolvedStat = fs.lstatSync(resolved)
  if (resolvedStat.isSymbolicLink()) throw new Error("拒绝安装符号链接形式的 Skill。")
  const directory = resolvedStat.isDirectory() ? resolved : path.dirname(resolved)
  const manifest = resolvedStat.isDirectory() ? path.join(directory, "SKILL.md") : resolved
  if (path.basename(manifest) !== "SKILL.md" || !fs.existsSync(manifest)) {
    throw new Error("所选目录不是有效 Skill：缺少 SKILL.md。")
  }
  const manifestStat = fs.lstatSync(manifest)
  if (manifestStat.isSymbolicLink() || !manifestStat.isFile()) {
    throw new Error("SKILL.md 必须是普通文件，不能是符号链接。")
  }
  if (manifestStat.size > MAX_SKILL_MANIFEST_BYTES) {
    throw new Error("SKILL.md 超过 1 MB，拒绝安装。")
  }
  const realDirectory = fs.realpathSync(directory)
  const data = parseFrontmatter(fs.readFileSync(manifest, "utf8"))
  const name = validateSkillName(String(data.name || "").trim())
  if (typeof data.description !== "string" || !data.description.trim()) {
    throw new Error("SKILL.md 必须提供非空 description，否则运行时不会向模型提供该 Skill。")
  }
  const stats = scanSkillTree(realDirectory)
  if (stats.symlinks > 0) throw new Error(`Skill 目录包含 ${stats.symlinks} 个符号链接，拒绝安装。`)
  if (stats.forbidden.length > 0) {
    throw new Error(`Skill 目录包含不应打包的目录：${stats.forbidden.slice(0, 5).join("、")}`)
  }
  if (stats.tooLarge.length > 0) {
    throw new Error(`Skill 中存在超过 20 MB 的文件：${stats.tooLarge.slice(0, 5).join("、")}`)
  }
  if (stats.files > MAX_SKILL_FILES) throw new Error(`Skill 文件数超过 ${MAX_SKILL_FILES}，拒绝安装。`)
  if (stats.totalBytes > MAX_SKILL_TOTAL_BYTES) throw new Error("Skill 总大小超过 100 MB，拒绝安装。")
  return {
    name,
    description: data.description.trim().slice(0, 4000),
    path: realDirectory,
    manifest: path.join(realDirectory, "SKILL.md"),
    directoryName: path.basename(realDirectory),
    nameMatchesDirectory: path.basename(realDirectory) === name,
    license: typeof data.license === "string" ? data.license.slice(0, 120) : "",
    stats,
    sha256: hashDirectory(realDirectory),
  }
}

function within(target, root) {
  const relative = path.relative(root, target)
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))
}

function installSkill(source, scope, project, overwrite, expectedSha256) {
  const inspected = inspectSkill(source)
  if (expectedSha256 && String(expectedSha256).toLowerCase() !== inspected.sha256) {
    throw new Error("Skill 内容哈希与来源锁定值不一致，拒绝安装。")
  }
  if (scope !== "global" && !project) throw new Error("项目级 Skill 需要先选择项目目录。")
  const root =
    scope === "global"
      ? path.join(globalConfigDir(), "skills")
      : path.join(projectConfigDir(project), "skills")
  const target = path.join(root, inspected.name)
  const hadExisting = fs.existsSync(target)
  if (fs.existsSync(target) && !overwrite) {
    throw new Error(`Skill "${inspected.name}" 已存在。勾选覆盖后才能替换。`)
  }
  if (fs.existsSync(target)) {
    const existing = fs.lstatSync(target)
    if (existing.isSymbolicLink() || !existing.isDirectory()) {
      throw new Error("同名 Skill 目标不是普通目录，拒绝覆盖。")
    }
  }
  if (within(inspected.path, target) || within(target, inspected.path)) {
    throw new Error("Skill 来源目录与安装目录重叠，拒绝安装。")
  }
  fs.mkdirSync(root, { recursive: true })
  const temp = fs.mkdtempSync(path.join(root, ".deveco-skill-"))
  let backup = null
  try {
    const stage = path.join(temp, "stage")
    fs.cpSync(inspected.path, stage, {
      recursive: true,
      force: false,
      errorOnExist: true,
      dereference: false,
    })
    const staged = inspectSkill(stage)
    if (staged.name !== inspected.name || staged.sha256 !== inspected.sha256) {
      throw new Error("Skill 复制后的校验结果不一致，已中止安装。")
    }
    if (fs.existsSync(target)) {
      backup = path.join(temp, "backup")
      fs.renameSync(target, backup)
    }
    fs.renameSync(stage, target)
    if (backup) fs.rmSync(backup, { recursive: true, force: true })
    backup = null
    return {
      name: inspected.name,
      target,
      sha256: inspected.sha256,
      fileCount: inspected.stats.files,
      totalBytes: inspected.stats.totalBytes,
      scriptCount: inspected.stats.scripts,
      overwritten: hadExisting,
    }
  } catch (error) {
    if (backup && fs.existsSync(backup) && !fs.existsSync(target)) {
      try {
        fs.renameSync(backup, target)
      } catch {
        // Keep the original error; the backup remains under the temporary directory.
      }
    }
    throw error
  } finally {
    fs.rmSync(temp, { recursive: true, force: true })
  }
}

function validateRemoteSkill(input) {
  const repo = String((input && input.repo) || "").trim()
  const ref = String((input && input.ref) || "").trim().toLowerCase()
  const remotePath = String((input && input.path) || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "")
  const sha256 = String((input && input.sha256) || "").trim().toLowerCase()
  if (!REPO_RE.test(repo)) throw new Error("远程 Skill 的 GitHub 仓库格式无效。")
  if (!COMMIT_RE.test(ref)) throw new Error("远程 Skill 必须锁定 40 位 commit。")
  if (!remotePath || remotePath.split("/").some((segment) => !segment || segment === "." || segment === "..")) {
    throw new Error("远程 Skill 的仓库内路径无效。")
  }
  if (!SHA256_RE.test(sha256)) throw new Error("远程 Skill 缺少有效的 sha256。")
  return { repo, ref, remotePath, sha256 }
}

function encodeRepositoryPath(value) {
  return String(value)
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/")
}

async function prepareRemoteSkill(input, options = {}) {
  const { repo, ref, remotePath, sha256 } = validateRemoteSkill(input)
  const fetchImpl = options.fetchImpl || globalThis.fetch
  const cacheDir = options.cacheDir ? path.resolve(options.cacheDir) : ""
  if (typeof fetchImpl !== "function") throw new Error("当前运行环境不支持网络请求。")
  if (!cacheDir) throw new Error("Skill 缓存目录未配置。")

  fs.mkdirSync(cacheDir, { recursive: true })
  const userAgent = String(options.userAgent || "DevEco-Code-Desktop")
  const cachePath = path.join(cacheDir, sha256)
  if (fs.existsSync(cachePath)) {
    try {
      const cached = inspectSkill(cachePath)
      if (cached.sha256 === sha256) {
        return {
          ...cached,
          source: { repo, ref, path: remotePath, sha256 },
          cached: true,
        }
      }
    } catch {
      try {
        fs.rmSync(cachePath, { recursive: true, force: true })
      } catch {
        // The replacement below will report a write failure if the cache is still locked.
      }
    }
  }

  const temp = fs.mkdtempSync(path.join(cacheDir, ".deveco-skill-download-"))
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": userAgent,
  }
  try {
    const treeUrl = `https://api.github.com/repos/${repo}/git/trees/${ref}?recursive=1`
    const treeResponse = await fetchImpl(treeUrl, {
      headers,
      signal: AbortSignal.timeout(60_000),
    })
    if (!treeResponse.ok) {
      const detail = await treeResponse.text().catch(() => "")
      const suffix = detail ? `：${detail.slice(0, 240)}` : ""
      const hint =
        treeResponse.status === 403 || treeResponse.status === 429
          ? "。GitHub API 可能已限流，请稍后重试；如曾成功下载，可直接使用缓存。"
          : ""
      throw new Error(`读取 GitHub 目录失败（HTTP ${treeResponse.status}）${suffix}${hint}`)
    }
    const treeText = await treeResponse.text()
    if (Buffer.byteLength(treeText, "utf8") > MAX_REMOTE_TREE_BYTES) {
      throw new Error("GitHub 目录索引超过 8 MB，拒绝处理。")
    }
    let tree
    try {
      tree = JSON.parse(treeText)
    } catch {
      throw new Error("GitHub 目录索引不是有效 JSON。")
    }
    if (!tree || !Array.isArray(tree.tree)) throw new Error("GitHub 目录索引格式无效。")
    if (tree.truncated === true) throw new Error("GitHub 目录索引被截断，请换用更小的 Skill 目录。")

    const prefix = `${remotePath}/`
    const files = tree.tree.filter(
      (entry) =>
        entry &&
        entry.type === "blob" &&
        typeof entry.path === "string" &&
        entry.path.startsWith(prefix),
    )
    if (!files.some((entry) => entry.path === `${prefix}SKILL.md`)) {
      throw new Error("来源目录缺少 SKILL.md。")
    }
    if (files.length > MAX_SKILL_FILES) throw new Error(`远程 Skill 文件数超过 ${MAX_SKILL_FILES}。`)

    let totalBytes = 0
    for (const entry of files) {
      const relative = entry.path.slice(prefix.length)
      if (!relative || relative.split("/").some((segment) => !segment || segment === "." || segment === "..")) {
        throw new Error("远程 Skill 包含不安全的文件路径。")
      }
      if (entry.mode === "120000") throw new Error("远程 Skill 包含符号链接，拒绝安装。")
      const size = Number(entry.size)
      if (Number.isFinite(size) && size > MAX_SKILL_FILE_BYTES) {
        throw new Error(`远程 Skill 文件超过 20 MB：${relative}`)
      }
      if (Number.isFinite(size)) totalBytes += size
    }
    if (totalBytes > MAX_SKILL_TOTAL_BYTES) throw new Error("远程 Skill 总大小超过 100 MB。")

    const root = path.join(temp, "skill")
    let cursor = 0
    const worker = async () => {
      while (cursor < files.length) {
        const entry = files[cursor++]
        const relative = entry.path.slice(prefix.length)
        const destination = path.join(root, ...relative.split("/"))
        if (!within(destination, root)) throw new Error("远程 Skill 文件路径越界。")
        const rawUrl = `https://raw.githubusercontent.com/${repo}/${ref}/${encodeRepositoryPath(entry.path)}`
        const response = await fetchImpl(rawUrl, {
          headers: { "User-Agent": userAgent },
          signal: AbortSignal.timeout(60_000),
        })
        if (!response.ok) throw new Error(`下载 ${relative} 失败（HTTP ${response.status}）。`)
        const buffer = Buffer.from(await response.arrayBuffer())
        if (buffer.length > MAX_SKILL_FILE_BYTES) throw new Error(`远程 Skill 文件超过 20 MB：${relative}`)
        fs.mkdirSync(path.dirname(destination), { recursive: true })
        fs.writeFileSync(destination, buffer)
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(6, files.length) }, () => worker()),
    )

    const inspected = inspectSkill(root)
    if (typeof options.onSnapshot === "function") {
      try {
        options.onSnapshot({
          ...inspected,
          source: { repo, ref, path: remotePath, sha256: inspected.sha256 },
          cached: false,
        })
      } catch {
        // Snapshot observers must not change the install result.
      }
    }
    if (inspected.sha256 !== sha256) {
      throw new Error(`远程 Skill 内容哈希与锁定值不一致（实际 ${inspected.sha256}），已中止。`)
    }
    try {
      fs.renameSync(root, cachePath)
    } catch (error) {
      if (!fs.existsSync(cachePath)) {
        throw new Error(`无法写入 Skill 缓存：${String((error && error.message) || error)}`)
      }
      const cached = inspectSkill(cachePath)
      if (cached.sha256 !== sha256) throw new Error("Skill 缓存内容与锁定值不一致。")
    }
    return {
      ...inspectSkill(cachePath),
      source: { repo, ref, path: remotePath, sha256 },
      cached: false,
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true })
  }
}

function skillRoots(scope, project) {
  if (scope === "global") {
    return [path.join(globalConfigDir(), "skills"), path.join(globalConfigDir(), "skill")]
  }
  if (!project) return []
  return [path.join(project, ".deveco", "skills"), path.join(project, ".deveco", "skill")]
}

function deleteSkill(location, scope, project) {
  if (!location || path.basename(location) !== "SKILL.md") {
    throw new Error("只能删除 DevEco 管理的 Skill 目录。")
  }
  const directory = path.dirname(path.resolve(location))
  if (fs.lstatSync(directory).isSymbolicLink()) {
    throw new Error("拒绝删除符号链接形式的 Skill 目录。")
  }
  let real
  try {
    real = fs.realpathSync(directory)
  } catch {
    throw new Error("Skill 目录不存在或已被移动。")
  }
  const roots = skillRoots(scope, project).map((root) => {
    try {
      return fs.realpathSync(root)
    } catch {
      return path.resolve(root)
    }
  })
  if (!roots.some((root) => within(real, root))) {
    throw new Error("该 Skill 不在可管理的目录中（内置或外部 Skill 不会被删除）。")
  }
  fs.rmSync(real, { recursive: true, force: true })
  return { ok: true }
}

function sanitizeProject(project) {
  if (!project) return null
  const resolved = path.resolve(project)
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error("项目目录不存在。")
  }
  return resolved
}

function buildApiUrl(baseUrl, input, project) {
  if (!/^\/(?!\/)/.test(input)) throw new Error("非法 API 路径。")
  const url = new URL(input, baseUrl)
  if (url.origin !== new URL(baseUrl).origin) throw new Error("API 路径必须位于本地服务。")
  if (project) url.searchParams.set("directory", project)
  return url
}

async function apiRequest(backend, input) {
  const method = String(input.method || "GET").toUpperCase()
  if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    throw new Error("不支持的请求方法。")
  }
  const project = sanitizeProject(input.project)
  const url = buildApiUrl(backend.url, String(input.path || ""), project)
  const headers = { ...backend.headers(), Accept: "application/json" }
  let body
  if (input.body !== undefined && method !== "GET") {
    headers["Content-Type"] = "application/json"
    body = JSON.stringify(input.body)
  }
  const response = await fetch(url, {
    method,
    headers,
    body,
    signal: AbortSignal.timeout(input.timeout || 30_000),
  })
  const text = await response.text()
  let data = text
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      // Text responses (for example a diff) are returned as-is.
    }
  } else {
    data = null
  }
  if (!response.ok) {
    const message =
      data && typeof data === "object"
        ? data.message || data.error || JSON.stringify(data)
        : String(data || response.statusText)
    const error = new Error(`请求失败（HTTP ${response.status}）：${String(message).slice(0, 1200)}`)
    error.status = response.status
    error.data = data
    throw error
  }
  return data
}

function pluginHealthFor(plugins, events) {
  const captured = Array.isArray(events) ? events.filter(isPlainObject) : []
  return plugins.map((plugin) => {
    const spec = String(plugin.spec || "")
    const related = captured.filter((event) => {
      if (!spec) return false
      if (event.spec === spec) return true
      return typeof event.message === "string" && event.message.includes(spec)
    })
    const latest = related.length > 0 ? related[related.length - 1] : null
    return {
      spec,
      scope: plugin.scope,
      file: plugin.file,
      status: latest ? "failed" : "unknown",
      failureStage: latest && latest.stage ? String(latest.stage).slice(0, 40) : "",
      message: latest ? String(latest.message || "").slice(0, 1200) : "",
      at: latest && Number.isFinite(latest.at) ? latest.at : 0,
    }
  })
}

function createExtensionService(options) {
  const { backend, exe, appVersion, getProject } = options
  const registry = createRegistryService({
    getProject: () => {
      try {
        return sanitizeProject(getProject ? getProject() : null)
      } catch {
        return null
      }
    },
    getGlobalConfigDir: () => globalConfigDir(),
    inspectSkill,
    builtinCatalogPath: options.registryCatalogPath,
  })

  function context(projectInput) {
    const project = sanitizeProject(projectInput || getProject())
    return {
      project,
      globalConfigDir: globalConfigDir(),
      version: appVersion,
    }
  }

  return {
    context,
    request: (input) => apiRequest(backend, { ...input, project: input.project || getProject() }),
    listPlugins: (projectInput) => listPlugins(sanitizeProject(projectInput || getProject())),
    installPlugin: async (input) => {
      const scope = input.scope === "global" ? "global" : "project"
      const project = sanitizeProject(input.project || getProject())
      if (scope === "project" && !project) throw new Error("项目级插件需要先选择项目目录。")
      const module = String(input.module || "").trim()
      if (!/^(@[A-Za-z0-9._-]+\/)?[A-Za-z0-9._-]+(?:@[^\s]+)?$/.test(module)) {
        throw new Error("请输入有效的 npm 包名（可带版本）。")
      }
      const args = ["plugin", module]
      if (scope === "global") args.push("--global")
      if (input.force) args.push("--force")
      const result = await runCli(exe, args, { cwd: project || os.homedir(), timeout: 300_000 })
      return result
    },
    deletePlugin: (input) => {
      const scope = input.scope === "global" ? "global" : "project"
      const project = sanitizeProject(input.project || getProject())
      if (scope === "project" && !project) throw new Error("项目级插件需要先选择项目目录。")
      return removePlugin(scope, project, String(input.spec || ""))
    },
    refreshService: async (input) => {
      if (typeof options.clearPluginEvents === "function") options.clearPluginEvents()
      const project = sanitizeProject((input && input.project) || getProject())
      return apiRequest(backend, {
        method: "POST",
        path: "/instance/refresh-config",
        project,
      })
    },
    pickSkillDirectory: options.pickSkillDirectory,
    inspectSkill: (source) => inspectSkill(source),
    installSkill: (input) =>
      installSkill(
        input.source,
        input.scope === "global" ? "global" : "project",
        sanitizeProject(input.project || getProject()),
        Boolean(input.overwrite),
        input.sha256 ? String(input.sha256) : "",
      ),
    prepareSkill: (input) =>
      prepareRemoteSkill(input || {}, {
        cacheDir: options.skillCacheDir,
        fetchImpl: options.fetchImpl,
        userAgent: `DevEco-Code-Desktop/${appVersion || "dev"}`,
      }),
    skillStatus: (input) =>
      apiRequest(backend, {
        method: "GET",
        path: "/skill/status",
        project: sanitizeProject((input && input.project) || getProject()),
      }),
    pluginHealth: (input) =>
      pluginHealthFor(
        listPlugins(sanitizeProject((input && input.project) || getProject())),
        typeof options.getPluginEvents === "function" ? options.getPluginEvents() : [],
      ),
    deleteSkill: (input) =>
      deleteSkill(
        input.location,
        input.scope === "global" ? "global" : "project",
        sanitizeProject(input.project || getProject()),
      ),
    registryList: () => registry.list(),
    registryPreview: (id) => registry.preview(id),
    registryReload: () => registry.reload(),
    configFile: (scope, projectInput) =>
      ensureConfigFile(scope === "global" ? "global" : "project", sanitizeProject(projectInput || getProject())),
  }
}

module.exports = {
  createExtensionService,
  globalConfigDir,
  projectConfigDir,
  listPlugins,
  inspectSkill,
  hashDirectory,
  installSkill,
  deleteSkill,
  prepareRemoteSkill,
  pluginHealthFor,
  parseFrontmatter,
  parseJsonc,
}
