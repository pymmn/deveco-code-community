"use strict"

const STATUS_META = Object.freeze({
  idle: { label: "未连接", tone: "idle" },
  connected: { label: "已连接", tone: "connected" },
  disabled: { label: "已停用", tone: "disabled" },
  failed: { label: "连接失败", tone: "failed" },
  needs_auth: { label: "需要授权", tone: "warning" },
  needs_client_registration: { label: "需要客户端注册", tone: "warning" },
  connecting: { label: "连接中", tone: "pending" },
})

const TAB_META = Object.freeze({
  mcp: {
    title: "MCP 服务",
    subtitle: "连接本地进程与远程服务，查看工具发现、授权和连接状态。",
  },
  skills: {
    title: "技能",
    subtitle: "安装并管理可复用的工作方法，写入全局或项目配置。",
  },
  plugins: {
    title: "插件",
    subtitle: "通过上游 CLI 安装 npm 插件，并查看运行时配置。",
  },
  discover: {
    title: "发现扩展",
    subtitle: "浏览社区精选与本地注册表，先核对来源、权限和风险，再决定是否安装。",
  },
})

const DENSITY_META = Object.freeze({
  simple: { label: "简洁", hint: "状态与操作" },
  standard: { label: "标准", hint: "说明与关键信息" },
  developer: { label: "开发者", hint: "路径、命令与配置细节" },
})

const DENSITY_STORAGE_KEY = "deveco.extensions.density"
const BOOT_STARTED_AT = performance.now()
const TAB_FRESH_MS = Object.freeze({
  mcp: 6_000,
  skills: 30_000,
  plugins: 30_000,
  registry: 30_000,
})

function readDensityPreference() {
  try {
    const saved = localStorage.getItem(DENSITY_STORAGE_KEY)
    if (saved && DENSITY_META[saved]) return saved
  } catch {
    // A restricted renderer can still use the in-memory default.
  }
  return "simple"
}

const INITIAL_DENSITY = readDensityPreference()
document.documentElement.dataset.density = INITIAL_DENSITY

const SCOPE_META = Object.freeze({
  global: { label: "全局", tone: "global" },
  project: { label: "项目", tone: "project" },
  builtin: { label: "内置", tone: "builtin" },
})

const REGISTRY_KIND_META = Object.freeze({
  mcp: { label: "MCP", tone: "global" },
  skill: { label: "Skill", tone: "builtin" },
  plugin: { label: "Plugin", tone: "project" },
})

const REGISTRY_TRUST_META = Object.freeze({
  curated: { label: "精选", tone: "connected" },
  community: { label: "社区", tone: "warning" },
  local: { label: "本地", tone: "pending" },
})

const REGISTRY_SOURCE_META = Object.freeze({
  git: "Git",
  npm: "npm",
  link: "链接",
  local: "本地",
  unknown: "未标注",
})

const state = {
  ready: false,
  tab: "discover",
  density: INITIAL_DENSITY,
  project: null,
  globalConfigDir: "",
  version: "",
  contextError: null,
  mcpServers: [],
  skills: [],
  plugins: [],
  skillPreview: null,
  mcpEditing: null,
  auth: null,
  loading: {
    context: false,
    mcp: false,
    skills: false,
    plugins: false,
    registry: false,
    installSkill: false,
    installPlugin: false,
  },
  loaded: {
    mcp: false,
    skills: false,
    plugins: false,
    registry: false,
  },
  loadedAt: {
    mcp: 0,
    skills: 0,
    plugins: 0,
    registry: 0,
  },
  timings: {
    readyMs: null,
    mcpMs: null,
    skillsMs: null,
    pluginsMs: null,
    registryMs: null,
  },
  registry: {
    items: [],
    providers: [],
    warnings: [],
    loadedAt: "",
    error: null,
    filter: "all",
    query: "",
    selected: null,
    preview: null,
  },
  errors: [],
  refreshTimer: null,
}

let toastTimer = null

window.__devecoExtensionsStatus = {
  ready: false,
  readyMs: null,
  tab: "discover",
  density: INITIAL_DENSITY,
  project: null,
  mcpCount: 0,
  skillCount: 0,
  pluginCount: 0,
  registryCount: 0,
  registryInstallable: 0,
  registryProviders: 0,
  timings: {},
  errors: [],
}

function $(id) {
  return document.getElementById(id)
}

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined && text !== null) node.textContent = String(text)
  return node
}

function setText(id, value) {
  const node = $(id)
  if (node) node.textContent = value === undefined || value === null ? "" : String(value)
}

function setInstallStatus(value) {
  const node = $("skillInstallStatus")
  if (!node) return
  const message = value === undefined || value === null ? "" : String(value)
  node.textContent = message
  node.hidden = !message
}

function applyDensity(mode, options = {}) {
  const meta = DENSITY_META[mode]
  if (!meta) return
  state.density = mode
  document.documentElement.dataset.density = mode
  for (const button of document.querySelectorAll("[data-density]")) {
    const active = button.dataset.density === mode
    button.classList.toggle("is-active", active)
    button.setAttribute("aria-pressed", active ? "true" : "false")
  }
  setText("densityHint", meta.hint)
  setText("densitySummary", `当前为${meta.label}模式，显示${meta.hint}。`)
  if (options.persist !== false) {
    try {
      localStorage.setItem(DENSITY_STORAGE_KEY, mode)
    } catch {
      // The selection still applies for this window.
    }
  }
  publishStatus()
}

function messageOf(error) {
  const message = String((error && error.message) || error || "未知错误")
  return message.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, "")
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function baseName(value) {
  const parts = String(value || "").split(/[\\/]+/).filter(Boolean)
  return parts.length > 0 ? parts[parts.length - 1] : String(value || "")
}

function encodeName(value) {
  return encodeURIComponent(String(value || ""))
}

function publishStatus() {
  window.__devecoExtensionsStatus = {
    ready: state.ready,
    readyMs: state.timings.readyMs,
    tab: state.tab,
    density: state.density,
    project: state.project,
    mcpCount: state.mcpServers.length,
    skillCount: state.skills.length,
    pluginCount: state.plugins.length,
    registryCount: state.registry.items.length,
    registryInstallable: state.registry.items.filter((item) => item.installable).length,
    registryProviders: state.registry.providers.length,
    timings: { ...state.timings },
    errors: state.errors.map((entry) => `${entry.scope}: ${entry.message}`),
  }
}

function isFresh(kind, maxAgeMs) {
  const loadedAt = state.loadedAt[kind] || 0
  return Boolean(state.loaded[kind]) && Date.now() - loadedAt < maxAgeMs
}

function markLoaded(kind, startedAt) {
  state.loadedAt[kind] = Date.now()
  state.timings[`${kind}Ms`] = Math.round(performance.now() - startedAt)
}

function recordError(scope, error) {
  const message = messageOf(error)
  const now = Date.now()
  const last = state.errors[state.errors.length - 1]
  if (last && last.scope === scope && last.message === message && now - last.time < 60_000) return
  state.errors.push({ scope, message, time: now })
  if (state.errors.length > 40) state.errors.shift()
  publishStatus()
}

function extensionApi() {
  const api = window.deveco && window.deveco.extensions
  if (!api) throw new Error("桌面扩展桥接不可用，请从 DevEco Code Community 桌面端打开扩展中心。")
  return api
}

async function apiRequest(path, options = {}) {
  const input = {
    path: String(path || ""),
    method: String(options.method || "GET").toUpperCase(),
  }
  if (options.body !== undefined) input.body = options.body
  if (options.timeout !== undefined) input.timeout = options.timeout
  if (options.project !== undefined) input.project = options.project
  return extensionApi().request(input)
}

function toast(message, kind = "info") {
  const node = $("toast")
  if (!node) return
  clearTimeout(toastTimer)
  node.textContent = String(message || "")
  node.className = `toast is-${kind}`
  node.hidden = false
  toastTimer = setTimeout(
    () => {
      node.hidden = true
    },
    kind === "error" ? 6000 : 4200,
  )
}

function setNotice(message, tone = "info") {
  const node = $("notice")
  if (!node) return
  if (!message) {
    node.textContent = ""
    node.hidden = true
    return
  }
  node.className = `notice is-${tone}`
  node.textContent = String(message)
  node.hidden = false
}

function setInlineError(id, message) {
  const node = $(id)
  if (!node) return
  if (!message) {
    node.textContent = ""
    node.hidden = true
    return
  }
  node.textContent = String(message)
  node.hidden = false
}

function beginBusy(button, label) {
  if (!button) return
  button.dataset.idleLabel = button.textContent
  button.dataset.idleDisabled = button.disabled ? "1" : "0"
  button.textContent = label
  button.disabled = true
  button.classList.add("is-busy")
}

function endBusy(button) {
  if (!button) return
  button.textContent = button.dataset.idleLabel || button.textContent
  button.disabled = button.dataset.idleDisabled === "1"
  button.classList.remove("is-busy")
  delete button.dataset.idleLabel
  delete button.dataset.idleDisabled
}

function createBadge(text, className) {
  return el("span", `badge ${className || ""}`.trim(), text)
}

function makeButton(label, className, handler, options = {}) {
  const button = el("button", `button ${className || ""}`.trim(), label)
  button.type = "button"
  button.disabled = Boolean(options.disabled)
  if (options.title) button.title = String(options.title)
  if (handler) {
    button.addEventListener("click", () => {
      Promise.resolve()
        .then(() => handler(button))
        .catch((error) => toast(messageOf(error), "error"))
    })
  }
  return button
}

function renderLoading(container, message) {
  container.replaceChildren()
  const stateNode = el("div", "loading-state")
  stateNode.append(el("span", "spinner"), el("span", "", message || "正在加载…"))
  container.append(stateNode)
}

function renderErrorState(container, message, retry) {
  container.replaceChildren()
  const stateNode = el("div", "error-state")
  stateNode.append(el("span", "error-mark", "!"))
  const copy = el("div", "state-copy")
  copy.append(el("strong", "", "加载失败"), el("p", "", message || "未知错误"))
  stateNode.append(copy)
  if (retry) {
    const button = makeButton("重试", "secondary", retry)
    stateNode.append(button)
  }
  container.append(stateNode)
}

function renderEmptyState(container, options) {
  container.replaceChildren()
  const node = el("div", "empty-state")
  node.append(el("span", "empty-mark", options.mark || "◇"))
  const copy = el("div", "state-copy")
  copy.append(el("strong", "", options.title || "暂无内容"), el("p", "", options.description || ""))
  node.append(copy)
  if (options.actionLabel && options.onAction) {
    node.append(makeButton(options.actionLabel, "primary", options.onAction))
  }
  container.append(node)
}

function confirmAction(title, message, acceptLabel = "确认") {
  const dialog = $("confirmDialog")
  const accept = $("confirmAccept")
  const cancel = $("confirmCancel")
  setText("confirmTitle", title)
  setText("confirmMessage", message)
  accept.textContent = acceptLabel

  return new Promise((resolve) => {
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      accept.onclick = null
      cancel.onclick = null
      dialog.removeEventListener("close", onClose)
      if (dialog.open) dialog.close()
      resolve(value)
    }
    const onClose = () => finish(false)
    accept.onclick = () => finish(true)
    cancel.onclick = () => finish(false)
    dialog.addEventListener("close", onClose)
    if (dialog.open) dialog.close()
    dialog.showModal()
  })
}

function timeLabel() {
  return new Date().toLocaleTimeString("zh-CN", { hour12: false })
}

function jsonText(value, fallback = "—") {
  if (value === undefined || value === null || value === "") return fallback
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function parseStringMap(raw, label) {
  const text = String(raw || "").trim()
  if (!text) return null
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    throw new Error(`${label}不是有效 JSON：${messageOf(error)}`)
  }
  if (!isPlainObject(parsed)) throw new Error(`${label}必须是一个 JSON 对象。`)
  const result = {}
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value !== "string") throw new Error(`${label}中 "${key}" 的值必须是字符串。`)
    result[key] = value
  }
  return result
}

function parseOAuth(raw) {
  const text = String(raw || "").trim()
  if (!text) return undefined
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    throw new Error(`OAuth 配置不是有效 JSON：${messageOf(error)}`)
  }
  if (parsed === false) return false
  if (!isPlainObject(parsed)) throw new Error("OAuth 配置必须是 JSON 对象或 false。")
  return parsed
}

function parseCommandLine(raw) {
  const text = String(raw || "").trim()
  if (!text) throw new Error("启动命令不能为空。")
  if (text.startsWith("[")) {
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch (error) {
      throw new Error(`命令 JSON 解析失败：${messageOf(error)}`)
    }
    if (!Array.isArray(parsed) || parsed.length === 0 || parsed.some((item) => typeof item !== "string")) {
      throw new Error("命令 JSON 必须是非空的字符串数组。")
    }
    return parsed
  }

  const parts = []
  let buffer = ""
  let quote = null
  let hasToken = false
  for (let index = 0; index < text.length; index++) {
    const character = text[index]
    if (quote) {
      if (character === quote) {
        quote = null
        hasToken = true
        continue
      }
      if (character === "\\" && quote === '"' && index + 1 < text.length) {
        const next = text[index + 1]
        if (next === '"' || next === "\\") {
          buffer += next
          index++
          hasToken = true
          continue
        }
      }
      buffer += character
      hasToken = true
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      hasToken = true
      continue
    }
    if (/\s/.test(character)) {
      if (hasToken) {
        parts.push(buffer)
        buffer = ""
        hasToken = false
      }
      continue
    }
    if (character === "\\" && index + 1 < text.length) {
      const next = text[index + 1]
      if (next === '"' || next === "'" || next === "\\" || /\s/.test(next)) {
        buffer += next
        index++
        hasToken = true
        continue
      }
    }
    buffer += character
    hasToken = true
  }
  if (quote) throw new Error("启动命令中的引号未闭合。")
  if (hasToken) parts.push(buffer)
  if (parts.length === 0) throw new Error("启动命令不能为空。")
  return parts
}

function updateCounts() {
  setText("mcpCount", state.mcpServers.length)
  setText("skillCount", state.skills.length)
  setText("pluginCount", state.plugins.length)
  setText("mcpTotalMetric", state.mcpServers.length)
  setText("skillTotalMetric", state.skills.length)
  setText(
    "skillEnabledMetric",
    state.skills.filter((skill) => skill.scope === "builtin" || skill.enabled !== false).length,
  )
  setText("pluginGlobalMetric", state.plugins.filter((plugin) => plugin.scope === "global").length)
  setText("pluginProjectMetric", state.plugins.filter((plugin) => plugin.scope === "project").length)
  setText("registryCount", state.registry.items.length)
  setText("registryTotalMetric", state.registry.items.length)
  setText("registryInstallableMetric", state.registry.items.filter((item) => item.installable).length)
  setText("registryProviderMetric", state.registry.providers.length)
  publishStatus()
}

function syncScopeOptions() {
  const hasProject = Boolean(state.project)
  for (const id of ["skillScope", "pluginScope"]) {
    const select = $(id)
    if (!select) continue
    const option = select.querySelector('option[value="project"]')
    if (option) option.disabled = !hasProject
    if (!hasProject && select.value === "project") select.value = "global"
  }
  const mcpScope = $("mcpScope")
  if (mcpScope) {
    const option = mcpScope.querySelector('option[value="project"]')
    if (option) option.disabled = !hasProject
    if (!hasProject && !mcpScope.disabled && mcpScope.value === "project") mcpScope.value = "global"
  }
}

function updateContextUi() {
  setText("projectLabel", state.project ? baseName(state.project) : "未选择项目")
  const projectButton = $("projectButton")
  if (projectButton) projectButton.title = state.project || "选择项目目录"
  const indicator = document.querySelector(".project-indicator")
  if (indicator) indicator.classList.toggle("is-ready", Boolean(state.project))
  setText("contextProject", state.project || "未选择")
  setText("contextGlobal", state.globalConfigDir || "不可用")
  setText("contextVersion", state.version || "—")
  syncScopeOptions()
  if (state.contextError) {
    setNotice(`无法连接扩展服务：${state.contextError}`, "error")
  } else if (!state.project) {
    setNotice("尚未选择项目。全局扩展仍可使用；项目级 MCP、Skill 与 Plugin 需要先选择项目目录。", "info")
  } else {
    setNotice("")
  }
}

async function loadContext() {
  state.loading.context = true
  try {
    const context = await extensionApi().context()
    state.project = context && context.project ? String(context.project) : null
    state.globalConfigDir = context && context.globalConfigDir ? String(context.globalConfigDir) : ""
    state.version = context && context.version ? String(context.version) : ""
    state.contextError = null
  } catch (error) {
    state.contextError = messageOf(error)
    recordError("context", error)
    throw error
  } finally {
    state.loading.context = false
    updateContextUi()
  }
}

async function chooseProject() {
  const button = $("projectButton")
  if (button) button.disabled = true
  try {
    const selected = await extensionApi().pickProject()
    if (!selected) return
    state.project = String(selected)
    state.mcpServers = []
    state.skills = []
    state.plugins = []
    state.skillPreview = null
    state.loaded.mcp = false
    state.loaded.skills = false
    state.loaded.plugins = false
    state.loaded.registry = false
    state.loadedAt.mcp = 0
    state.loadedAt.skills = 0
    state.loadedAt.plugins = 0
    state.loadedAt.registry = 0
    clearSkillPreview()
    $("pluginOutput").hidden = true
    $("pluginOutput").textContent = ""
    updateContextUi()
    updateCounts()
    await loadContext()
    toast(`已切换项目：${baseName(state.project)}`, "success")
    await Promise.allSettled([
      loadMcp({ quiet: false }),
      loadSkills({ quiet: false }),
      loadPlugins({ quiet: false }),
      loadRegistry({ quiet: false }),
    ])
  } catch (error) {
    toast(messageOf(error), "error")
  } finally {
    if (button) button.disabled = false
  }
}

async function refreshEverything() {
  const button = $("refreshButton")
  beginBusy(button, "刷新中…")
  try {
    await loadContext()
    const results = await Promise.allSettled([
      loadMcp({ quiet: state.loaded.mcp }),
      loadSkills({ quiet: state.loaded.skills }),
      loadPlugins({ quiet: state.loaded.plugins }),
      loadRegistry({ quiet: state.loaded.registry }),
    ])
    const failed = results.filter((result) => result.status === "rejected")
    if (failed.length > 0) {
      toast(`刷新完成，但有 ${failed.length} 个项目读取失败。`, "warning")
    } else {
      toast("扩展状态已刷新。", "success")
    }
  } catch (error) {
    toast(`刷新失败：${messageOf(error)}`, "error")
  } finally {
    endBusy(button)
  }
}

function scopeBadge(scope) {
  const meta = SCOPE_META[scope] || { label: scope || "未知", tone: "global" }
  return createBadge(meta.label, `badge-scope is-${meta.tone}`)
}

function statusBadge(status) {
  const value = status && status.status
  const meta = STATUS_META[value] || STATUS_META.idle
  return createBadge(meta.label, `badge-status is-${meta.tone}`)
}

function appendDetail(parent, label, value) {
  const row = el("div", "detail-row detail-developer")
  row.append(el("span", "detail-label", label), el("span", "detail-value", value))
  parent.append(row)
}

function commandText(config) {
  const command = config && config.command
  if (Array.isArray(command)) return command.join(" ")
  if (typeof command === "string") return command
  return ""
}

function renderMcp() {
  const container = $("mcpList")
  const servers = [...state.mcpServers].sort((left, right) => {
    const scopeRank = { global: 0, project: 1 }
    const leftRank = scopeRank[left.scope] ?? 2
    const rightRank = scopeRank[right.scope] ?? 2
    if (leftRank !== rightRank) return leftRank - rightRank
    return String(left.name || "").localeCompare(String(right.name || ""), "zh-CN")
  })
  state.mcpServers = servers

  let connected = 0
  let attention = 0
  for (const server of servers) {
    if (server.overridden) continue
    const status = server.status && server.status.status
    if (status === "connected") connected++
    if (status === "failed" || status === "needs_auth" || status === "needs_client_registration") attention++
  }
  setText("mcpConnectedMetric", connected)
  setText("mcpAttentionMetric", attention)
  updateCounts()

  container.replaceChildren()
  if (servers.length === 0) {
    renderEmptyState(container, {
      mark: "◇",
      title: "还没有配置 MCP 服务",
      description: "添加本地进程或远程 HTTP 服务，即可把外部工具接入当前工作区。",
      actionLabel: "添加 MCP 服务",
      onAction: () => openMcpDialog(),
    })
    return
  }

  for (const server of servers) {
    const config = isPlainObject(server.config) ? server.config : {}
    const overridden = Boolean(server.overridden)
    const remote = config.type === "remote"
    const statusName = server.status && server.status.status
    const card = el("article", `entity-card mcp-card${overridden ? " is-overridden" : ""}`)
    card.dataset.status = overridden ? "overridden" : statusName || "idle"
    card.dataset.kind = remote ? "remote" : "local"
    const head = el("div", "entity-head")
    const main = el("div", "entity-main")
    const titleRow = el("div", "entity-title-row")
    titleRow.append(el("h2", "entity-name", server.name || "未命名服务"))
    const badges = el("div", "badges")
    badges.append(statusBadge(server.status), scopeBadge(server.scope))
    if (overridden) badges.append(createBadge("被项目覆盖", "badge-overridden"))
    main.append(titleRow, badges)
    main.append(
      el(
        "p",
        "entity-description",
        remote ? "远程 HTTP 服务，由运行时管理连接。" : "本地进程服务，按需启动并维护连接。",
      ),
    )
    head.append(main)
    card.append(head)

    const details = el("div", "entity-details")
    if (remote) {
      appendDetail(details, "地址", config.url || "—")
      appendDetail(details, "请求头", `${Object.keys(isPlainObject(config.headers) ? config.headers : {}).length} 项`)
      appendDetail(
        details,
        "OAuth",
        config.oauth === false ? "已禁用" : isPlainObject(config.oauth) ? "已配置" : "自动检测",
      )
    } else {
      appendDetail(details, "命令", commandText(config) || "—")
      if (config.cwd) appendDetail(details, "工作目录", config.cwd)
      appendDetail(
        details,
        "环境变量",
        `${Object.keys(isPlainObject(config.environment) ? config.environment : {}).length} 项`,
      )
    }
    appendDetail(details, "超时", config.timeout ? `${config.timeout} ms` : "默认")
    card.append(details)

    if (server.status && server.status.error) {
      card.append(el("p", "entity-error", server.status.error))
    } else if (statusName === "needs_auth") {
      card.append(el("p", "entity-error is-warning", "该服务需要完成 OAuth 授权后才能发现工具。"))
    }

    if (overridden) {
      card.append(
        el(
          "p",
          "override-note",
          "此全局配置被同名项目条目覆盖。请编辑或删除下方项目条目；全局条目仍保留在配置中。",
        ),
      )
      container.append(card)
      continue
    }

    const actions = el("div", "card-actions")
    const toolsButton = makeButton("查看工具", "secondary", () => openTools(server), {
      disabled: statusName !== "connected",
      title: statusName === "connected" ? "读取该服务暴露的工具" : "服务连接后可查看工具",
    })
    actions.append(toolsButton)

    const oauthEnabled = remote && config.oauth !== false
    const authNeeded = statusName === "needs_auth" || statusName === "needs_client_registration"
    if (oauthEnabled) {
      actions.append(
        makeButton(authNeeded ? "授权" : "重新授权", authNeeded ? "primary" : "secondary", (button) =>
          startAuth(server, button),
        ),
      )
      if (["connected", "needs_auth", "failed"].includes(statusName)) {
        actions.append(
          makeButton("清除授权", "ghost danger-quiet", () => clearAuth(server)),
        )
      }
    }

    const enabled = config.enabled !== false
    if (enabled) {
      if (statusName === "connected") {
        actions.append(
          makeButton("断开", "secondary", (button) => setMcpRuntimeState(server, "disconnect", button)),
        )
      } else {
        actions.append(
          makeButton("连接", authNeeded ? "secondary" : "primary", (button) =>
            setMcpRuntimeState(server, "connect", button),
          ),
        )
      }
      actions.append(
        makeButton("停用", "ghost", (button) => setMcpEnabled(server, false, button)),
      )
    } else {
      actions.append(
        makeButton("启用", "primary", (button) => setMcpEnabled(server, true, button)),
      )
    }

    actions.append(
      makeButton("编辑", "ghost", () => openMcpDialog(server)),
      makeButton("删除", "ghost danger-quiet", () => deleteMcp(server)),
    )
    card.append(actions)
    container.append(card)
  }
}

async function loadMcp(options = {}) {
  if (state.loading.mcp) return
  const startedAt = performance.now()
  state.loading.mcp = true
  const quiet = Boolean(options.quiet) && state.loaded.mcp && state.mcpServers.length > 0
  if (!quiet) renderLoading($("mcpList"), "正在读取 MCP 配置与运行状态…")
  try {
    const detail = await apiRequest("/mcp/detail?reveal=true", { timeout: 35_000 })
    const source = detail && isPlainObject(detail.servers) ? Object.values(detail.servers) : []
    state.mcpServers = source.filter(isPlainObject).map((server) => ({
      ...server,
      name: String(server.name || ""),
    }))
    state.loaded.mcp = true
    markLoaded("mcp", startedAt)
    renderMcp()
    setText("mcpUpdatedAt", `更新于 ${timeLabel()}`)
  } catch (error) {
    recordError("mcp.load", error)
    setText("mcpUpdatedAt", "刷新失败")
    if (!quiet) {
      renderErrorState($("mcpList"), messageOf(error), () => loadMcp({ quiet: false }))
    }
  } finally {
    state.loading.mcp = false
    publishStatus()
  }
}

function toggleMcpTypeFields() {
  const type = $("mcpType").value
  $("mcpLocalFields").hidden = type !== "local"
  $("mcpRemoteFields").hidden = type !== "remote"
}

function openMcpDialog(server = null) {
  state.mcpEditing = server || null
  const dialog = $("mcpDialog")
  $("mcpForm").reset()
  setInlineError("mcpFormError", "")
  $("mcpScope").disabled = Boolean(server)
  $("mcpScope").title = server ? "编辑已有条目时不能改变作用域；如需迁移请新建后再删除旧条目。" : ""

  if (server) {
    const config = isPlainObject(server.config) ? server.config : {}
    setText("mcpDialogEyebrow", "编辑服务")
    setText("mcpDialogTitle", `编辑 ${server.name}`)
    $("mcpName").value = server.name || ""
    $("mcpScope").value = server.scope === "project" ? "project" : "global"
    $("mcpType").value = config.type === "remote" ? "remote" : "local"
    $("mcpTimeout").value = config.timeout ? String(config.timeout) : "10000"
    $("mcpCommand").value = Array.isArray(config.command)
      ? JSON.stringify(config.command)
      : typeof config.command === "string"
        ? config.command
        : ""
    $("mcpCwd").value = config.cwd || ""
    $("mcpEnvironment").value = isPlainObject(config.environment) && Object.keys(config.environment).length > 0
      ? jsonText(config.environment, "")
      : ""
    $("mcpUrl").value = config.url || ""
    $("mcpHeaders").value = isPlainObject(config.headers) && Object.keys(config.headers).length > 0
      ? jsonText(config.headers, "")
      : ""
    $("mcpOAuth").value = config.oauth === false ? "false" : isPlainObject(config.oauth) ? jsonText(config.oauth, "") : ""
    $("mcpEnabled").checked = config.enabled !== false
    $("mcpSaveButton").textContent = "保存修改"
  } else {
    setText("mcpDialogEyebrow", "新建服务")
    setText("mcpDialogTitle", "添加 MCP 服务")
    $("mcpScope").value = "global"
    $("mcpType").value = "local"
    $("mcpTimeout").value = "10000"
    $("mcpEnabled").checked = true
    $("mcpSaveButton").textContent = "保存服务"
  }
  toggleMcpTypeFields()
  syncScopeOptions()
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur()
  if (!dialog.open) dialog.showModal()
  requestAnimationFrame(() => $("mcpName").focus())
}

function readMcpForm() {
  const name = $("mcpName").value.trim()
  if (!name) throw new Error("名称不能为空。")
  if (name.toLowerCase() === "ide") throw new Error("名称 ide 是保留名称，请使用其他名称。")
  const scope = $("mcpScope").value === "project" ? "project" : "global"
  if (scope === "project" && !state.project) throw new Error("项目级 MCP 需要先选择项目目录。")
  const timeout = Number($("mcpTimeout").value)
  if (!Number.isInteger(timeout) || timeout <= 0) throw new Error("请求超时必须大于 0 毫秒。")
  const enabled = $("mcpEnabled").checked
  const type = $("mcpType").value === "remote" ? "remote" : "local"

  let config
  if (type === "local") {
    config = {
      type: "local",
      command: parseCommandLine($("mcpCommand").value),
      enabled,
      timeout,
    }
    const cwd = $("mcpCwd").value.trim()
    if (cwd) config.cwd = cwd
    const environment = parseStringMap($("mcpEnvironment").value, "环境变量")
    if (environment) config.environment = environment
  } else {
    const url = $("mcpUrl").value.trim()
    if (!url) throw new Error("服务 URL 不能为空。")
    let parsed
    try {
      parsed = new URL(url)
    } catch {
      throw new Error("服务 URL 格式无效。")
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("服务 URL 只支持 http 或 https。")
    }
    config = {
      type: "remote",
      url,
      enabled,
      timeout,
    }
    const headers = parseStringMap($("mcpHeaders").value, "请求头")
    if (headers) config.headers = headers
    const oauth = parseOAuth($("mcpOAuth").value)
    if (oauth !== undefined) config.oauth = oauth
  }

  const editing = state.mcpEditing
  const nameChanged = !editing || String(editing.name).toLowerCase() !== name.toLowerCase()
  if (nameChanged) {
    const existing = state.mcpServers.find((server) => String(server.name).toLowerCase() === name.toLowerCase())
    if (existing) throw new Error(`MCP 名称 "${name}" 已存在于${existing.scope === "project" ? "项目" : "全局"}配置中。`)
  }
  return { name, scope, config, editing }
}

async function saveMcp(event) {
  if (event) event.preventDefault()
  setInlineError("mcpFormError", "")
  const button = $("mcpSaveButton")
  let payload
  try {
    payload = readMcpForm()
  } catch (error) {
    setInlineError("mcpFormError", messageOf(error))
    return
  }

  beginBusy(button, "保存中…")
  try {
    const { name, scope, config, editing } = payload
    await apiRequest(`/mcp/${encodeName(name)}`, {
      method: "PUT",
      body: { config, scope },
      timeout: 65_000,
    })

    let cleanupError = null
    if (editing && (editing.name !== name || editing.scope !== scope)) {
      try {
        await apiRequest(`/mcp/${encodeName(editing.name)}?scope=${encodeURIComponent(editing.scope)}`, {
          method: "DELETE",
          timeout: 30_000,
        })
      } catch (error) {
        cleanupError = error
      }
    }

    $("mcpDialog").close()
    await loadMcp({ quiet: true })
    if (cleanupError) {
      toast(`新配置已保存，但旧条目删除失败：${messageOf(cleanupError)}`, "error")
    } else {
      toast(editing ? "MCP 服务已更新。" : "MCP 服务已添加。", "success")
    }
  } catch (error) {
    setInlineError("mcpFormError", messageOf(error))
  } finally {
    endBusy(button)
  }
}

async function setMcpRuntimeState(server, action, button) {
  const label = action === "connect" ? "连接中…" : "断开中…"
  beginBusy(button, label)
  try {
    await apiRequest(`/mcp/${encodeName(server.name)}/${action}`, {
      method: "POST",
      timeout: 65_000,
    })
    await loadMcp({ quiet: true })
    toast(action === "connect" ? "已请求连接 MCP 服务。" : "MCP 服务已断开。", "success")
  } catch (error) {
    toast(messageOf(error), "error")
  } finally {
    endBusy(button)
  }
}

async function setMcpEnabled(server, enabled, button) {
  beginBusy(button, enabled ? "启用中…" : "停用中…")
  try {
    if (server.scope === "global") {
      await apiRequest(`/mcp/${encodeName(server.name)}/enabled`, {
        method: "PUT",
        body: { enabled: Boolean(enabled) },
        timeout: 65_000,
      })
    } else {
      if (!state.project) throw new Error("项目级 MCP 需要先选择项目目录。")
      const config = { ...(isPlainObject(server.config) ? server.config : {}), enabled: Boolean(enabled) }
      await apiRequest(`/mcp/${encodeName(server.name)}`, {
        method: "PUT",
        body: { config, scope: "project" },
        timeout: 65_000,
      })
    }
    await loadMcp({ quiet: true })
    toast(enabled ? "MCP 服务已启用。" : "MCP 服务已停用。", "success")
  } catch (error) {
    toast(messageOf(error), "error")
  } finally {
    endBusy(button)
  }
}

async function deleteMcp(server) {
  const ok = await confirmAction(
    "删除 MCP 服务",
    `确定从${server.scope === "project" ? "项目" : "全局"}配置中删除 "${server.name}" 吗？运行时会立即断开该服务。`,
    "删除",
  )
  if (!ok) return
  try {
    await apiRequest(`/mcp/${encodeName(server.name)}?scope=${encodeURIComponent(server.scope)}`, {
      method: "DELETE",
      timeout: 30_000,
    })
    await loadMcp({ quiet: true })
    toast("MCP 服务已删除。", "success")
  } catch (error) {
    toast(messageOf(error), "error")
  }
}

async function openTools(server) {
  const dialog = $("toolsDialog")
  setText("toolsTitle", `工具 · ${server.name}`)
  setText("toolsSummary", "正在等待服务响应…")
  renderLoading($("toolsList"), "正在读取工具列表…")
  if (dialog.open) dialog.close()
  dialog.showModal()

  const load = async () => {
    setText("toolsSummary", "正在读取工具列表…")
    renderLoading($("toolsList"), "正在读取工具列表…")
    try {
      const result = await apiRequest(`/mcp/${encodeName(server.name)}/tools`, { timeout: 65_000 })
      const tools = Array.isArray(result && result.tools) ? result.tools : []
      const status = result && result.status ? result.status : server.status
      const meta = STATUS_META[status && status.status] || STATUS_META.idle
      setText("toolsSummary", `${server.name} · ${meta.label} · 共 ${tools.length} 个工具`)
      const container = $("toolsList")
      container.replaceChildren()
      if (tools.length === 0) {
        renderEmptyState(container, {
          mark: "◇",
          title: "当前没有可列出的工具",
          description:
            status && status.status === "connected"
              ? "该服务已连接，但没有声明可用工具。"
              : `服务当前状态为“${meta.label}”，连接成功后再读取工具。`,
        })
        return
      }
      for (const tool of tools) {
        const card = el("article", "tool-card")
        const titleRow = el("div", "tool-title-row")
        titleRow.append(el("h3", "tool-name", tool.name || "未命名工具"))
        if (tool.id) titleRow.append(el("code", "tool-id", tool.id))
        card.append(titleRow)
        if (tool.description) card.append(el("p", "tool-description", tool.description))
        const parameters = Array.isArray(tool.parameters) ? tool.parameters : []
        const parameterHead = el("div", "parameter-head")
        parameterHead.append(el("span", "", "参数"), el("span", "parameter-count", String(parameters.length)))
        card.append(parameterHead)
        if (parameters.length === 0) {
          card.append(el("p", "parameter-empty", "无参数"))
        } else {
          for (const parameter of parameters) {
            const row = el("div", "parameter-row")
            const head = el("div", "parameter-title")
            head.append(el("code", "parameter-name", parameter.name || "参数"))
            head.append(
              createBadge(
                parameter.required ? "必填" : "可选",
                parameter.required ? "is-required" : "is-optional",
              ),
            )
            row.append(head)
            if (parameter.description) row.append(el("p", "parameter-description", parameter.description))
            card.append(row)
          }
        }
        container.append(card)
      }
    } catch (error) {
      setText("toolsSummary", "工具列表读取失败")
      renderErrorState($("toolsList"), messageOf(error), load)
    }
  }
  await load()
}

function openExternalLink(url) {
  return Promise.resolve()
    .then(() => window.deveco.openLink(String(url || "")))
    .catch((error) => {
      throw new Error(`无法打开浏览器：${messageOf(error)}`)
    })
}

async function startAuth(server, button) {
  beginBusy(button, "启动授权…")
  try {
    const result = await apiRequest(`/mcp/${encodeName(server.name)}/auth`, {
      method: "POST",
      timeout: 90_000,
    })
    const authDialog = $("authDialog")
    if (authDialog.open) authDialog.close()
    state.auth = {
      server,
      authorizationUrl: result && result.authorizationUrl ? String(result.authorizationUrl) : "",
      oauthState: result && result.oauthState ? String(result.oauthState) : "",
    }
    setText("authTitle", `授权 ${server.name}`)
    setInlineError("authError", "")
    $("authCode").value = ""
    authDialog.showModal()
    $("authOpenButton").disabled = !state.auth.authorizationUrl
    if (state.auth.authorizationUrl) {
      await openExternalLink(state.auth.authorizationUrl)
    } else {
      setInlineError(
        "authError",
        "运行时没有返回新的授权链接。可以尝试“自动等待授权”，或关闭窗口后刷新连接状态。",
      )
    }
  } catch (error) {
    toast(messageOf(error), "error")
  } finally {
    endBusy(button)
  }
}

async function reopenAuthPage() {
  if (!state.auth || !state.auth.authorizationUrl) {
    setInlineError("authError", "没有可用的授权链接，请重新发起授权。")
    return
  }
  try {
    await openExternalLink(state.auth.authorizationUrl)
  } catch (error) {
    setInlineError("authError", messageOf(error))
  }
}

async function waitForAuth() {
  if (!state.auth) return
  const button = $("authAuthenticateButton")
  beginBusy(button, "等待浏览器回调…")
  setInlineError("authError", "")
  try {
    await apiRequest(`/mcp/${encodeName(state.auth.server.name)}/auth/authenticate`, {
      method: "POST",
      timeout: 330_000,
    })
    $("authDialog").close()
    toast("授权完成。", "success")
    await loadMcp({ quiet: true })
  } catch (error) {
    setInlineError("authError", messageOf(error))
  } finally {
    endBusy(button)
  }
}

async function submitAuthCode(event) {
  if (event) event.preventDefault()
  if (!state.auth) {
    setInlineError("authError", "授权会话已结束，请重新发起授权。")
    return
  }
  const code = $("authCode").value.trim()
  if (!code) {
    setInlineError("authError", "请粘贴授权码。")
    return
  }
  const button = $("authSubmitButton")
  beginBusy(button, "提交中…")
  setInlineError("authError", "")
  try {
    await apiRequest(`/mcp/${encodeName(state.auth.server.name)}/auth/callback`, {
      method: "POST",
      body: { code },
      timeout: 90_000,
    })
    $("authDialog").close()
    toast("授权完成。", "success")
    await loadMcp({ quiet: true })
  } catch (error) {
    setInlineError("authError", messageOf(error))
  } finally {
    endBusy(button)
  }
}

async function clearAuth(server) {
  const ok = await confirmAction(
    "清除 OAuth 凭据",
    `确定清除 "${server.name}" 的 OAuth 凭据吗？下次连接时需要重新授权。`,
    "清除",
  )
  if (!ok) return
  try {
    await apiRequest(`/mcp/${encodeName(server.name)}/auth`, {
      method: "DELETE",
      timeout: 30_000,
    })
    toast("OAuth 凭据已清除。", "success")
    await loadMcp({ quiet: true })
  } catch (error) {
    toast(messageOf(error), "error")
  }
}

function clearSkillPreview() {
  state.skillPreview = null
  const preview = $("skillPreview")
  if (preview) preview.hidden = true
  setText("skillPreviewName", "—")
  setText("skillPreviewDescription", "—")
  setText("skillPreviewPath", "—")
  if ($("skillPreviewMeta")) setText("skillPreviewMeta", "—")
  setInstallStatus("")
  syncSkillInstallButton()
}

function syncSkillInstallButton() {
  const button = $("skillInstallButton")
  if (!button) return
  button.disabled = !state.skillPreview || state.loading.installSkill
}

function formatBytes(bytes) {
  const value = Number(bytes) || 0
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

function skillPreviewMeta(preview) {
  const stats = preview && isPlainObject(preview.stats) ? preview.stats : null
  if (!stats) return ""
  const parts = [`${Number(stats.files) || 0} 个文件`, formatBytes(stats.totalBytes)]
  if (Number(stats.scripts) > 0) parts.push(`${Number(stats.scripts)} 个脚本`)
  if (preview.nameMatchesDirectory === false) parts.push("安装名与目录名不同")
  return parts.join(" · ")
}

async function pickSkill() {
  const button = $("skillPickButton")
  beginBusy(button, "选择中…")
  setInlineError("skillInstallError", "")
  try {
    const selected = await extensionApi().pickSkillDirectory()
    if (!selected) return
    const inspected = await extensionApi().inspectSkill(selected)
    state.skillPreview = {
      name: String(inspected.name || ""),
      description: String(inspected.description || "未提供说明。"),
      path: String(inspected.path || selected),
      sha256: String(inspected.sha256 || ""),
      stats: isPlainObject(inspected.stats) ? inspected.stats : null,
      directoryName: String(inspected.directoryName || ""),
      nameMatchesDirectory: inspected.nameMatchesDirectory !== false,
    }
    $("skillPreview").hidden = false
    setText("skillPreviewName", state.skillPreview.name)
    setText("skillPreviewDescription", state.skillPreview.description)
    setText("skillPreviewPath", state.skillPreview.path)
    if ($("skillPreviewMeta")) setText("skillPreviewMeta", skillPreviewMeta(state.skillPreview))
    syncSkillInstallButton()
  } catch (error) {
    clearSkillPreview()
    setInlineError("skillInstallError", messageOf(error))
  } finally {
    endBusy(button)
    syncSkillInstallButton()
  }
}

async function installSkill(event) {
  if (event) event.preventDefault()
  setInlineError("skillInstallError", "")
  if (!state.skillPreview) {
    setInlineError("skillInstallError", "请先选择一个包含 SKILL.md 的目录。")
    return
  }
  const scope = $("skillScope").value === "project" ? "project" : "global"
  if (scope === "project" && !state.project) {
    setInlineError("skillInstallError", "项目级 Skill 需要先选择项目目录。")
    return
  }
  const button = $("skillInstallButton")
  const preview = state.skillPreview
  state.loading.installSkill = true
  beginBusy(button, "安装中…")
  try {
    const result = await extensionApi().installSkill({
      source: preview.path,
      scope,
      overwrite: $("skillOverwrite").checked,
      sha256: preview.sha256 || "",
    })
    const installedName = result && result.name ? result.name : preview.name
    clearSkillPreview()
    let refreshError = null
    try {
      await extensionApi().refreshService()
    } catch (error) {
      refreshError = error
    }
    let loaded = await loadSkills({ quiet: true })
    if (loaded.busy) {
      await new Promise((resolve) => setTimeout(resolve, 500))
      loaded = { ok: state.loaded.skills, skills: state.skills }
    }
    const discovered = loaded.ok
      ? loaded.skills.find((skill) => String(skill.name || "") === installedName)
      : null
    const summary = [
      result && result.fileCount != null ? `${result.fileCount} 个文件` : "",
      result && result.totalBytes != null ? formatBytes(result.totalBytes) : "",
      result && result.sha256 ? `sha256 ${String(result.sha256).slice(0, 12)}…` : "",
    ].filter(Boolean).join(" · ")
    if (refreshError) {
      setInstallStatus(`已安装到 ${result.target}，但刷新运行时失败。`)
      toast(`Skill "${installedName}" 已安装，但刷新运行时失败：${messageOf(refreshError)}`, "error")
    } else if (!loaded.ok) {
      setInstallStatus(`已安装到 ${result.target}，但无法读取运行时 Skill 状态。`)
      toast(`Skill "${installedName}" 已安装，但无法确认是否被发现。`, "error")
    } else if (!discovered) {
      setInstallStatus(`已安装到 ${result.target}，但运行时没有发现它。请检查 SKILL.md 的 name/description，或重启服务后复查。`)
      toast(`Skill "${installedName}" 已安装，但运行时未发现。`, "error")
    } else {
      setInstallStatus(`已安装并发现：${installedName}${summary ? ` · ${summary}` : ""}`)
      toast(`Skill "${installedName}" 已安装并发现${summary ? `（${summary}）` : ""}。`, "success")
    }
  } catch (error) {
    setInlineError("skillInstallError", messageOf(error))
  } finally {
    state.loading.installSkill = false
    endBusy(button)
    syncSkillInstallButton()
  }
}

function renderSkills() {
  const container = $("skillList")
  const scopeRank = { global: 0, project: 1, builtin: 2 }
  const skills = [...state.skills].sort((left, right) => {
    const rank = (scopeRank[left.scope] ?? 3) - (scopeRank[right.scope] ?? 3)
    if (rank !== 0) return rank
    return String(left.name || "").localeCompare(String(right.name || ""), "zh-CN")
  })
  state.skills = skills
  updateCounts()
  container.replaceChildren()
  if (skills.length === 0) {
    renderEmptyState(container, {
      mark: "✦",
      title: "还没有发现 Skill",
      description: "选择一个包含 SKILL.md 的目录，安装到全局或当前项目。",
      actionLabel: "选择本地 Skill",
      onAction: pickSkill,
    })
    return
  }

  for (const skill of skills) {
    const builtin = skill.scope === "builtin"
    const enabled = skill.enabled !== false
    const card = el("article", `entity-card skill-card${enabled || builtin ? "" : " is-disabled"}`)
    card.dataset.status = builtin ? "builtin" : enabled ? "connected" : "disabled"
    const main = el("div", "entity-main")
    const titleRow = el("div", "entity-title-row")
    titleRow.append(el("h2", "entity-name", skill.name || "未命名 Skill"))
    const badges = el("div", "badges")
    badges.append(scopeBadge(skill.scope))
    badges.append(
      builtin
        ? createBadge("只读", "badge-status is-builtin")
        : createBadge(enabled ? "已启用" : "已停用", `badge-status ${enabled ? "is-connected" : "is-disabled"}`),
    )
    main.append(titleRow, badges)
    main.append(el("p", "entity-description", skill.description || "未提供说明。"))
    card.append(main)

    const details = el("div", "entity-details")
    appendDetail(details, "位置", skill.location || "—")
    card.append(details)

    const actions = el("div", "card-actions")
    if (!builtin) {
      actions.append(
        makeButton(enabled ? "停用" : "启用", enabled ? "ghost" : "primary", (button) =>
          toggleSkill(skill, button),
        ),
      )
    }
    actions.append(
      makeButton("打开", "secondary", () => openSkillPath(skill)),
    )
    if (!builtin) {
      actions.append(
        makeButton("删除", "ghost danger-quiet", () => deleteSkill(skill)),
      )
    }
    card.append(actions)
    container.append(card)
  }
}

async function loadSkills(options = {}) {
  if (state.loading.skills) return { ok: false, busy: true, skills: state.skills }
  const startedAt = performance.now()
  state.loading.skills = true
  const quiet = Boolean(options.quiet) && state.loaded.skills
  if (!quiet) renderLoading($("skillList"), "正在扫描已发现的 Skill…")
  try {
    const result = await apiRequest("/skill/status", { timeout: 30_000 })
    state.skills = Array.isArray(result) ? result.filter(isPlainObject) : []
    state.loaded.skills = true
    markLoaded("skills", startedAt)
    renderSkills()
    setText("skillUpdatedAt", `更新于 ${timeLabel()}`)
    return { ok: true, skills: state.skills }
  } catch (error) {
    recordError("skills.load", error)
    setText("skillUpdatedAt", "刷新失败")
    if (!quiet) renderErrorState($("skillList"), messageOf(error), () => loadSkills({ quiet: false }))
    return { ok: false, error, skills: state.skills }
  } finally {
    state.loading.skills = false
    publishStatus()
  }
}

async function toggleSkill(skill, button) {
  const nextEnabled = skill.enabled === false
  beginBusy(button, nextEnabled ? "启用中…" : "停用中…")
  try {
    await apiRequest(`/skill/${encodeName(skill.name)}`, {
      method: "PATCH",
      body: { scope: skill.scope, enabled: nextEnabled },
      timeout: 30_000,
    })
    await loadSkills({ quiet: true })
    toast(nextEnabled ? `Skill "${skill.name}" 已启用。` : `Skill "${skill.name}" 已停用。`, "success")
  } catch (error) {
    toast(messageOf(error), "error")
  } finally {
    endBusy(button)
  }
}

async function openSkillPath(skill) {
  try {
    await extensionApi().openPath(skill.location)
  } catch (error) {
    toast(messageOf(error), "error")
  }
}

async function deleteSkill(skill) {
  const ok = await confirmAction(
    "删除 Skill",
    `确定删除 Skill "${skill.name}" 吗？将删除此 Skill 的整个目录：\n${skill.location}`,
    "删除",
  )
  if (!ok) return
  try {
    await extensionApi().deleteSkill({ location: skill.location, scope: skill.scope })
    let refreshError = null
    try {
      await extensionApi().refreshService()
    } catch (error) {
      refreshError = error
    }
    await loadSkills({ quiet: true })
    if (refreshError) {
      toast(`Skill 已删除，但刷新运行时失败：${messageOf(refreshError)}`, "error")
    } else {
      toast(`Skill "${skill.name}" 已删除。`, "success")
    }
  } catch (error) {
    toast(messageOf(error), "error")
  }
}

function pluginOptionsText(options) {
  if (!options) return ""
  if (typeof options === "string") return options
  if (isPlainObject(options) && Object.keys(options).length === 0) return ""
  return jsonText(options, "")
}

function renderPlugins() {
  const container = $("pluginList")
  const plugins = [...state.plugins].sort((left, right) => {
    const rank = (left.scope === "global" ? 0 : 1) - (right.scope === "global" ? 0 : 1)
    if (rank !== 0) return rank
    return String(left.spec || "").localeCompare(String(right.spec || ""), "zh-CN")
  })
  state.plugins = plugins
  updateCounts()
  container.replaceChildren()
  if (plugins.length === 0) {
    renderEmptyState(container, {
      mark: "⬡",
      title: "配置中还没有 Plugin",
      description: "通过上游 CLI 安装 npm 插件，安装记录会写入 deveco.jsonc。",
      actionLabel: "安装 npm 插件",
      onAction: focusPluginInstall,
    })
    return
  }

  for (const plugin of plugins) {
    const health = isPlainObject(plugin.health) ? plugin.health : null
    const failed = Boolean(health && health.status === "failed")
    const card = el("article", "entity-card plugin-card")
    card.dataset.status = failed ? "failed" : "configured"
    const main = el("div", "entity-main")
    const titleRow = el("div", "entity-title-row")
    titleRow.append(el("h2", "entity-name", plugin.spec || "未命名插件"))
    const badges = el("div", "badges")
    badges.append(scopeBadge(plugin.scope))
    badges.append(
      failed
        ? createBadge("加载失败", "badge-status is-failed")
        : createBadge("未验证加载", "badge-status is-warning"),
    )
    main.append(titleRow, badges)
    main.append(el("p", "entity-description", "运行时 npm 插件"))
    card.append(main)

    const details = el("div", "entity-details")
    appendDetail(details, "配置文件", plugin.file || "—")
    appendDetail(
      details,
      "加载状态",
      failed
        ? `本次运行时捕获到${health.failureStage ? ` ${health.failureStage} 阶段` : ""}错误`
        : "本次运行时未捕获到加载错误；重启服务后可复查",
    )
    const options = pluginOptionsText(plugin.options)
    if (options) appendDetail(details, "参数", options)
    card.append(details)
    if (failed && health.message) {
      card.append(el("p", "entity-error", health.message))
    }

    const actions = el("div", "card-actions")
    actions.append(
      makeButton("打开配置", "secondary", () => openPluginFile(plugin.file)),
      makeButton("移除配置", "ghost danger-quiet", () => deletePlugin(plugin)),
    )
    card.append(actions)
    container.append(card)
  }
}

async function loadPlugins(options = {}) {
  if (state.loading.plugins) return
  const startedAt = performance.now()
  state.loading.plugins = true
  const quiet = Boolean(options.quiet) && state.loaded.plugins
  if (!quiet) renderLoading($("pluginList"), "正在读取 Plugin 配置…")
  try {
    const result = await extensionApi().listPlugins()
    let health = []
    try {
      health = await extensionApi().pluginHealth()
    } catch (error) {
      recordError("plugins.health", error)
    }
    const healthBySpec = new Map(
      (Array.isArray(health) ? health : [])
        .filter(isPlainObject)
        .map((entry) => [String(entry.spec || ""), entry]),
    )
    state.plugins = (Array.isArray(result) ? result : [])
      .filter(isPlainObject)
      .map((plugin) => ({
        ...plugin,
        health: healthBySpec.get(String(plugin.spec || "")) || null,
      }))
    state.loaded.plugins = true
    markLoaded("plugins", startedAt)
    renderPlugins()
    setText("pluginUpdatedAt", `更新于 ${timeLabel()}`)
  } catch (error) {
    recordError("plugins.load", error)
    setText("pluginUpdatedAt", "刷新失败")
    if (!quiet) renderErrorState($("pluginList"), messageOf(error), () => loadPlugins({ quiet: false }))
  } finally {
    state.loading.plugins = false
    publishStatus()
  }
}

function focusPluginInstall() {
  setTab("plugins", { skipLoad: true })
  const input = $("pluginModule")
  input.scrollIntoView({ block: "center" })
  input.focus()
}

async function installPlugin(event) {
  if (event) event.preventDefault()
  setInlineError("pluginInstallError", "")
  const output = $("pluginOutput")
  output.hidden = true
  output.textContent = ""
  const moduleName = $("pluginModule").value.trim()
  if (!moduleName) {
    setInlineError("pluginInstallError", "请输入 npm 包名。")
    return
  }
  if (!/^(@[A-Za-z0-9._-]+\/)?[A-Za-z0-9._-]+(?:@[^\s@]+)?$/.test(moduleName)) {
    setInlineError("pluginInstallError", "npm 包名格式无效。")
    return
  }
  const scope = $("pluginScope").value === "project" ? "project" : "global"
  if (scope === "project" && !state.project) {
    setInlineError("pluginInstallError", "项目级 Plugin 需要先选择项目目录。")
    return
  }

  const button = $("pluginInstallButton")
  state.loading.installPlugin = true
  beginBusy(button, "安装中…")
  try {
    const result = await extensionApi().installPlugin({
      module: moduleName,
      scope,
      force: $("pluginForce").checked,
    })
    const terminal = String((result && result.output) || "")
    if (terminal) {
      output.textContent = terminal
      output.hidden = false
    }
    if (!result || result.ok !== true) {
      throw new Error(`安装命令失败${result && result.code != null ? `（退出码 ${result.code}）` : ""}。`)
    }
    let refreshError = null
    try {
      await extensionApi().refreshService()
    } catch (error) {
      refreshError = error
    }
    await loadPlugins({ quiet: true })
    $("pluginModule").value = ""
    const installed = state.plugins.find(
      (plugin) =>
        plugin.spec === moduleName ||
        plugin.spec.startsWith(`${moduleName}@`) ||
        moduleName.startsWith(`${plugin.spec}@`),
    )
    const health = installed && isPlainObject(installed.health) ? installed.health : null
    if (refreshError) {
      toast(`Plugin 已安装，但刷新运行时失败：${messageOf(refreshError)}`, "error")
    } else if (health && health.status === "failed") {
      toast(`Plugin 已配置，但本次运行时加载失败：${health.message || "请查看插件卡片中的错误信息。"}`, "error")
    } else if (!installed) {
      toast(`Plugin "${moduleName}" 已安装，但当前配置中没有找到对应条目。`, "error")
    } else {
      toast(`Plugin "${moduleName}" 已安装并配置；本次运行时未捕获到加载错误，如功能未生效请重启服务。`, "warning")
    }
  } catch (error) {
    setInlineError("pluginInstallError", messageOf(error))
  } finally {
    state.loading.installPlugin = false
    endBusy(button)
  }
}

async function refreshPluginConfig(button) {
  beginBusy(button, "刷新中…")
  try {
    await extensionApi().refreshService()
    await loadPlugins({ quiet: true })
    toast("运行时配置已刷新。", "success")
  } catch (error) {
    toast(messageOf(error), "error")
  } finally {
    endBusy(button)
  }
}

async function restartPluginService(button) {
  const ok = await confirmAction(
    "重启本地服务",
    "重启后当前会话会短暂断开，扩展中心也会自动重新加载。确定继续吗？",
    "重启",
  )
  if (!ok) return
  beginBusy(button, "重启中…")
  try {
    await extensionApi().restartService()
    toast("本地服务已重启。", "success")
  } catch (error) {
    toast(messageOf(error), "error")
  } finally {
    endBusy(button)
  }
}

async function openPluginConfig(scope, button) {
  if (scope === "project" && !state.project) {
    toast("请先选择项目目录。", "error")
    return
  }
  beginBusy(button, "打开中…")
  try {
    await extensionApi().openConfig(scope)
  } catch (error) {
    toast(messageOf(error), "error")
  } finally {
    endBusy(button)
  }
}

async function openPluginFile(file) {
  if (!file) {
    toast("配置文件路径为空。", "error")
    return
  }
  try {
    await extensionApi().openPath(file)
  } catch (error) {
    toast(messageOf(error), "error")
  }
}

async function deletePlugin(plugin) {
  const ok = await confirmAction(
    "移除 Plugin 配置",
    `确定从${plugin.scope === "project" ? "项目" : "全局"}配置中移除 "${plugin.spec}" 吗？\n只会删除 JSONC 配置条目，不会卸载 npm 包。`,
    "移除",
  )
  if (!ok) return
  try {
    const result = await extensionApi().deletePlugin({ spec: plugin.spec, scope: plugin.scope })
    let refreshError = null
    try {
      await extensionApi().refreshService()
    } catch (error) {
      refreshError = error
    }
    await loadPlugins({ quiet: true })
    if (refreshError) {
      toast(`Plugin 配置已移除，但刷新运行时失败：${messageOf(refreshError)}`, "error")
    } else {
      toast(result && result.output ? result.output : "Plugin 配置已移除。", "success")
    }
  } catch (error) {
    toast(messageOf(error), "error")
  }
}

function registryKindBadge(item) {
  const meta = REGISTRY_KIND_META[item.kind] || { label: item.kind || "未知", tone: "global" }
  return createBadge(meta.label, `badge-scope is-${meta.tone}`)
}

function registryTrustBadge(item) {
  const trust = isPlainObject(item.trust) ? item.trust : {}
  const meta = REGISTRY_TRUST_META[trust.level] || { label: "未标注", tone: "idle" }
  const label =
    trust.level === "community"
      ? trust.reviewed
        ? "社区 · 已复核"
        : "社区 · 未复核"
      : meta.label
  return createBadge(label, `badge-status is-${meta.tone}`)
}

function registrySupplyBadge(item) {
  const trust = isPlainObject(item.trust) ? item.trust : {}
  return trust.sourceVerified === true
    ? createBadge("锁定快照", "badge-verified")
    : null
}

function registryInstallBadge(item) {
  return item.installable
    ? createBadge("可预览安装", "badge-installable")
    : createBadge("仅来源", "badge-manual")
}

function registrySourceLabel(source) {
  const value = isPlainObject(source) ? source : {}
  return REGISTRY_SOURCE_META[value.type] || REGISTRY_SOURCE_META.unknown
}

function registryMatches(item, query) {
  if (!query) return true
  const haystack = [
    item.name,
    item.publisher,
    item.summary,
    item.description,
    ...(Array.isArray(item.tags) ? item.tags : []),
    ...(Array.isArray(item.requires) ? item.requires : []),
  ]
    .join(" ")
    .toLowerCase()
  return haystack.includes(query)
}

function filteredRegistryItems() {
  const rank = { mcp: 0, skill: 1, plugin: 2 }
  const query = state.registry.query.trim().toLowerCase()
  return state.registry.items
    .filter((item) => state.registry.filter === "all" || item.kind === state.registry.filter)
    .filter((item) => registryMatches(item, query))
    .sort((left, right) => {
      const trustRank = (left.trust && left.trust.level === "community" ? 1 : 0) -
        (right.trust && right.trust.level === "community" ? 1 : 0)
      if (trustRank !== 0) return trustRank
      const kindRank = (rank[left.kind] ?? 9) - (rank[right.kind] ?? 9)
      if (kindRank !== 0) return kindRank
      return String(left.name || "").localeCompare(String(right.name || ""), "zh-CN")
    })
}

function renderRegistryList() {
  const container = $("registryList")
  if (!container) return
  const items = filteredRegistryItems()
  setText("registryResultCount", `${items.length} / ${state.registry.items.length} 条`)
  container.replaceChildren()

  if (state.registry.error) {
    renderErrorState(container, state.registry.error, () => loadRegistry({ quiet: false }))
    return
  }
  if (!state.loaded.registry) {
    renderLoading(container, "正在读取精选目录与本地注册表…")
    return
  }
  if (state.registry.items.length === 0) {
    renderEmptyState(container, {
      mark: "D",
      title: "目录中还没有条目",
      description: "内置社区精选为空，或本地注册表没有可用条目。可点击“刷新目录”刷新。",
      actionLabel: "刷新目录",
      onAction: () => loadRegistry({ quiet: false }),
    })
    return
  }
  if (items.length === 0) {
    renderEmptyState(container, {
      mark: "◇",
      title: "没有匹配的条目",
      description: "调整类型筛选或搜索关键词后再试。",
      actionLabel: "清除筛选",
      onAction: () => {
        state.registry.filter = "all"
        state.registry.query = ""
        if ($("registrySearch")) $("registrySearch").value = ""
        syncRegistryFilters()
        renderRegistryList()
      },
    })
    return
  }

  for (const item of items) {
    const trust = isPlainObject(item.trust) ? item.trust : {}
    const installable = Boolean(item.installable)
    const card = el("article", "entity-card registry-card")
    card.dataset.status =
      trust.level === "community" ? "warning" : installable ? "connected" : "builtin"

    const main = el("div", "entity-main")
    const titleRow = el("div", "entity-title-row")
    titleRow.append(el("h2", "entity-name", item.name || "未命名条目"))
    main.append(titleRow)

    const badges = el("div", "badges")
    badges.append(registryKindBadge(item), registryTrustBadge(item), registryInstallBadge(item))
    const supplyBadge = registrySupplyBadge(item)
    if (supplyBadge) badges.append(supplyBadge)
    main.append(badges)
    main.append(
      el(
        "p",
        "entity-description",
        item.summary || item.description || "该条目没有提供说明。",
      ),
    )

    const tags = Array.isArray(item.tags) ? item.tags.filter(Boolean) : []
    if (tags.length > 0) {
      const tagRow = el("div", "registry-tags")
      for (const tag of tags) tagRow.append(el("span", "registry-tag", tag))
      main.append(tagRow)
    }
    card.append(main)

    const details = el("div", "entity-details")
    appendDetail(details, "发布者", item.publisher || "—")
    appendDetail(details, "版本", item.version || "未标注")
    appendDetail(details, "许可证", item.license || "未标注")
    appendDetail(details, "来源类型", registrySourceLabel(item.source))
    appendDetail(
      details,
      "来源地址",
      item.source && item.source.url ? item.source.url : "未提供",
    )
    appendDetail(
      details,
      "目录",
      item.provider && item.provider.name ? item.provider.name : "未标注",
    )
    if (trust.reviewedAt) appendDetail(details, "复核日期", trust.reviewedAt)
    if (trust.testedWith) appendDetail(details, "测试版本", trust.testedWith)
    if (item.source && item.source.commit) {
      appendDetail(details, "锁定 commit", item.source.commit.slice(0, 12))
    }
    if (item.requires && item.requires.length > 0) {
      appendDetail(details, "前置要求", item.requires.join(" · "))
    }
    card.append(details)

    if (item.risk) card.append(el("p", "registry-risk", `风险提示：${item.risk}`))

    const actions = el("div", "card-actions")
    actions.append(
      makeButton("查看详情", "secondary", () => openRegistryDialog(item)),
    )
    if (installable) {
      actions.append(
        makeButton("预览安装", "primary", () => openRegistryDialog(item)),
      )
    } else if (item.source && item.source.url) {
      actions.append(
        makeButton("打开来源", "primary", () => openRegistrySource(item)),
      )
    } else {
      actions.append(makeButton("无来源链接", "ghost", null, { disabled: true }))
    }
    card.append(actions)
    container.append(card)
  }
}

function renderRegistryWarnings() {
  const node = $("registryWarnings")
  if (!node) return
  node.replaceChildren()
  const warnings = Array.isArray(state.registry.warnings) ? state.registry.warnings : []
  if (warnings.length === 0) {
    node.hidden = true
    return
  }
  const head = el("div", "registry-warning-head")
  head.append(
    el("strong", "", `注册表提示 · ${warnings.length}`),
    el("span", "", "存在被忽略或读取失败的条目"),
  )
  node.append(head)
  const list = el("ul", "registry-warning-list")
  for (const warning of warnings.slice(0, 8)) list.append(el("li", "", warning))
  node.append(list)
  if (warnings.length > 8) {
    node.append(el("p", "registry-warning-more", `另有 ${warnings.length - 8} 条提示未展开。`))
  }
  node.hidden = false
}

function renderRegistryProviders() {
  const container = $("registryProviders")
  if (!container) return
  container.replaceChildren()
  const providers = Array.isArray(state.registry.providers) ? state.registry.providers : []
  if (providers.length === 0) {
    container.append(el("p", "provider-empty", "尚未读取到目录来源。"))
    return
  }
  for (const provider of providers) {
    const row = el("div", "provider-row")
    const copy = el("div", "provider-main")
    const title = el("div", "provider-title")
    title.append(el("strong", "", provider.name || "未命名来源"))
    title.append(
      createBadge(
        provider.ok ? "已读取" : "读取失败",
        provider.ok ? "badge-status is-connected" : "badge-status is-failed",
      ),
    )
    copy.append(title)
    if (provider.error) copy.append(el("p", "provider-error", provider.error))
    const files = Array.isArray(provider.files) && provider.files.length > 0
      ? provider.files
      : [{ file: provider.file || "—", ok: provider.ok }]
    for (const file of files) {
      const label = `${file.file || "—"}${file.ok === false ? "（读取失败）" : ""}`
      copy.append(el("code", "provider-file developer-only", label))
    }
    row.append(copy)
    row.append(el("span", "provider-count", `${Number(provider.count) || 0} 条`))
    container.append(row)
  }
}

function syncRegistryFilters() {
  for (const button of document.querySelectorAll("[data-registry-kind]")) {
    const active = button.dataset.registryKind === state.registry.filter
    button.classList.toggle("is-active", active)
    button.setAttribute("aria-pressed", active ? "true" : "false")
  }
}

function renderRegistry() {
  updateCounts()
  renderRegistryWarnings()
  renderRegistryProviders()
  renderRegistryList()
  syncRegistryFilters()
}

function applyRegistryPayload(result) {
  const payload = isPlainObject(result) ? result : {}
  state.registry.items = Array.isArray(payload.items) ? payload.items.filter(isPlainObject) : []
  state.registry.providers = Array.isArray(payload.providers)
    ? payload.providers.filter(isPlainObject)
    : []
  state.registry.warnings = Array.isArray(payload.warnings)
    ? payload.warnings.filter((warning) => typeof warning === "string")
    : []
  state.registry.loadedAt = String(payload.loadedAt || "")
  state.registry.error = null
  state.loaded.registry = true
}

async function loadRegistry(options = {}) {
  if (state.loading.registry) return
  const startedAt = performance.now()
  state.loading.registry = true
  const quiet = Boolean(options.quiet) && state.loaded.registry
  if (!quiet) {
    renderLoading($("registryList"), "正在读取精选目录与本地注册表…")
    setText("registryUpdatedAt", "读取中…")
  }
  try {
    const result = await extensionApi().registryList()
    applyRegistryPayload(result)
    markLoaded("registry", startedAt)
    renderRegistry()
    setText("registryUpdatedAt", `更新于 ${timeLabel()}`)
  } catch (error) {
    recordError("registry.load", error)
    state.registry.error = messageOf(error)
    setText("registryUpdatedAt", "读取失败")
    if (!quiet) renderRegistryList()
  } finally {
    state.loading.registry = false
    publishStatus()
  }
}

async function reloadRegistry(button) {
  if (state.loading.registry) return
  const startedAt = performance.now()
  if (button) beginBusy(button, "读取中…")
  else setText("registryUpdatedAt", "读取中…")
  state.loading.registry = true
  try {
    const result = await extensionApi().registryReload()
    applyRegistryPayload(result)
    markLoaded("registry", startedAt)
    renderRegistry()
    setText("registryUpdatedAt", `更新于 ${timeLabel()}`)
    toast(`目录已重新读取，共 ${state.registry.items.length} 条。`, "success")
  } catch (error) {
    state.registry.error = messageOf(error)
    setText("registryUpdatedAt", "读取失败")
    recordError("registry.reload", error)
    renderRegistryList()
    toast(`读取目录失败：${messageOf(error)}`, "error")
  } finally {
    state.loading.registry = false
    if (button) endBusy(button)
    publishStatus()
  }
}

function registryFact(label, value) {
  const row = el("div", "registry-fact")
  row.append(el("span", "registry-fact-label", label))
  row.append(el("span", "registry-fact-value", value === undefined || value === null || value === "" ? "—" : value))
  return row
}

function registryPreviewText(install, item) {
  if (!isPlainObject(install)) return ""
  if (install.kind === "mcp") {
    return install.commandText || (isPlainObject(install.config) ? JSON.stringify(install.config, null, 2) : "")
  }
  if (install.kind === "plugin") return install.commandText || install.spec || ""
  if (install.kind === "skill") {
    if (install.mode === "github") {
      return [
        `Skill: ${install.name || item.name || ""}`,
        `作用域: ${install.scope || "global"}`,
        `GitHub: ${install.repo}`,
        `Commit: ${install.ref}`,
        `路径: ${install.path}`,
        `SHA256: ${install.sha256}`,
      ].join("\n")
    }
    const inspected = isPlainObject(install.inspected) ? install.inspected : {}
    return [
      `Skill: ${install.name || inspected.name || item.name || ""}`,
      `作用域: ${install.scope || "global"}`,
      `来源目录: ${install.source || inspected.path || ""}`,
    ].join("\n")
  }
  return install.reason || ""
}

function renderRegistryPreview(preview) {
  const body = $("registryDialogBody")
  if (!body) return
  body.replaceChildren()
  const item = preview && isPlainObject(preview.item)
    ? preview.item
    : state.registry.selected
  const install = preview && isPlainObject(preview.install) ? preview.install : { kind: "manual" }
  if (!item) return

  const badges = el("div", "badges registry-preview-badges")
  badges.append(registryKindBadge(item), registryTrustBadge(item), registryInstallBadge(item))
  const supplyBadge = registrySupplyBadge(item)
  if (supplyBadge) badges.append(supplyBadge)
  body.append(badges)
  if (item.summary) body.append(el("p", "registry-preview-summary", item.summary))
  if (item.description) body.append(el("p", "registry-preview-description", item.description))

  const facts = el("div", "registry-facts")
  facts.append(
    registryFact("发布者", item.publisher),
    registryFact("版本", item.version),
    registryFact("许可证", item.license),
    registryFact("目录来源", item.provider && item.provider.name),
    registryFact("来源类型", registrySourceLabel(item.source)),
    registryFact("来源地址", item.source && item.source.url ? item.source.url : "未提供"),
    registryFact("复核日期", item.trust && item.trust.reviewedAt ? item.trust.reviewedAt : "未记录"),
    registryFact("测试版本", item.trust && item.trust.testedWith ? item.trust.testedWith : "未记录"),
  )
  body.append(facts)

  const checks = el("section", "registry-preview-section")
  checks.append(el("h3", "registry-section-title", "权限与前置要求"))
  const checkFacts = el("div", "registry-facts")
  checkFacts.append(
    registryFact(
      "权限",
      Array.isArray(item.permissions) && item.permissions.length > 0
        ? item.permissions.join(" · ")
        : "未声明",
    ),
    registryFact(
      "前置要求",
      Array.isArray(item.requires) && item.requires.length > 0
        ? item.requires.join(" · ")
        : "未声明",
    ),
  )
  checks.append(checkFacts)
  body.append(checks)

  if (item.risk) {
    const risk = el("div", "registry-callout is-warning")
    risk.append(el("strong", "", "风险提示"), el("p", "", item.risk))
    body.append(risk)
  }

  const installSection = el("section", "registry-preview-section")
  installSection.append(
    el(
      "h3",
      "registry-section-title",
      install.kind === "manual" ? "安装说明" : "安装预览",
    ),
  )
  const installFacts = el("div", "registry-facts")
  if (install.kind === "mcp") {
    installFacts.append(
      registryFact("服务名称", install.name),
      registryFact("作用域", install.scope === "project" ? "当前项目" : "全局"),
      registryFact("类型", install.config && install.config.type === "remote" ? "远程 HTTP" : "本地进程"),
    )
    installSection.append(installFacts)
    const command = el("pre", "terminal-output registry-command")
    command.textContent = registryPreviewText(install, item) || "—"
    installSection.append(command)
  } else if (install.kind === "plugin") {
    installFacts.append(
      registryFact("npm 模块", install.spec),
      registryFact("作用域", install.scope === "project" ? "当前项目" : "全局"),
    )
    installSection.append(installFacts)
    const command = el("pre", "terminal-output registry-command")
    command.textContent = registryPreviewText(install, item) || "—"
    installSection.append(command)
  } else if (install.kind === "skill") {
    if (install.mode === "github") {
      installFacts.append(
        registryFact("Skill 名称", install.name),
        registryFact("作用域", install.scope === "project" ? "当前项目" : "全局"),
        registryFact("GitHub 仓库", install.repo),
        registryFact("锁定 commit", String(install.ref || "").slice(0, 12)),
        registryFact("仓库内路径", install.path),
        registryFact("sha256", String(install.sha256 || "").slice(0, 16)),
      )
      installSection.append(installFacts)
      const command = el("pre", "terminal-output registry-command")
      command.textContent = registryPreviewText(install, item) || "—"
      installSection.append(command)
      installSection.append(
        el(
          "p",
          "registry-preview-note",
          "点击“带入安装表单”后会先下载到本地缓存并校验目录哈希；预览通过后仍需你点击安装。",
        ),
      )
      body.append(installSection)
      const sourceButton = $("registryOpenSource")
      const installButton = $("registryInstall")
      sourceButton.disabled = !(item.source && item.source.url)
      installButton.textContent = "准备并带入表单"
      installButton.disabled = false
      return
    }
    const inspected = isPlainObject(install.inspected) ? install.inspected : {}
    installFacts.append(
      registryFact("Skill 名称", install.name || inspected.name),
      registryFact("作用域", install.scope === "project" ? "当前项目" : "全局"),
      registryFact("来源目录", install.source || inspected.path),
      registryFact("说明", inspected.description || "未提供"),
      registryFact(
        "内容摘要",
        inspected.stats
          ? `${Number(inspected.stats.files) || 0} 个文件 · ${Math.round((Number(inspected.stats.totalBytes) || 0) / 1024)} KB`
          : "未计算",
      ),
      registryFact("sha256", String(install.sha256 || inspected.sha256 || "").slice(0, 16) || "未锁定"),
    )
    installSection.append(installFacts)
  } else {
    installSection.append(
      el("p", "registry-preview-note", install.reason || "该条目没有可用的安装配方，请打开来源后手动安装。"),
    )
  }
  installSection.append(
    el(
      "p",
      "registry-preview-note",
      install.kind === "manual"
        ? "DevEco 不会自动执行第三方安装脚本。请阅读来源说明后手动安装。"
        : "下一步只会把字段带入现有表单，仍需你核对并点击保存或安装。",
    ),
  )
  body.append(installSection)

  const sourceButton = $("registryOpenSource")
  const installButton = $("registryInstall")
  sourceButton.disabled = !(item.source && item.source.url)
  if (install.kind === "manual") {
    installButton.textContent = "打开来源"
    installButton.disabled = !(item.source && item.source.url)
  } else {
    installButton.textContent = "带入安装表单"
    installButton.disabled = false
  }
}

async function openRegistryDialog(item) {
  const dialog = $("registryDialog")
  state.registry.selected = item
  state.registry.preview = null
  setText("registryDialogTitle", item.name || "目录条目")
  const body = $("registryDialogBody")
  if (body) renderLoading(body, "正在读取安装预览…")
  $("registryOpenSource").disabled = !(item.source && item.source.url)
  $("registryInstall").textContent = "读取中…"
  $("registryInstall").disabled = true
  if (dialog.open) dialog.close()
  dialog.showModal()
  try {
    const preview = await extensionApi().registryPreview(item.id)
    if (!state.registry.selected || state.registry.selected.id !== item.id) return
    state.registry.preview = preview
    renderRegistryPreview(preview)
  } catch (error) {
    recordError("registry.preview", error)
    if (body) {
      renderErrorState(body, messageOf(error), () => openRegistryDialog(item))
    }
    $("registryInstall").textContent = "不可用"
    $("registryInstall").disabled = true
  }
}

function openRegistrySource(item) {
  const target = item || state.registry.selected || (state.registry.preview && state.registry.preview.item)
  const url = target && target.source && target.source.url
  if (!url) {
    toast("该条目没有可打开的来源链接。", "error")
    return
  }
  openExternalLink(url).catch((error) => toast(messageOf(error), "error"))
}

function fillMcpDialogFromRegistry(install) {
  const config = isPlainObject(install.config) ? install.config : {}
  openMcpDialog()
  $("mcpName").value = install.name || "service"
  const scope = install.scope === "project" && state.project ? "project" : "global"
  $("mcpScope").value = scope
  $("mcpType").value = config.type === "remote" ? "remote" : "local"
  $("mcpTimeout").value = String(config.timeout || 15000)
  $("mcpEnabled").checked = config.enabled !== false
  if (config.type === "remote") {
    $("mcpUrl").value = config.url || ""
    $("mcpHeaders").value =
      isPlainObject(config.headers) && Object.keys(config.headers).length > 0
        ? jsonText(config.headers, "")
        : ""
    $("mcpOAuth").value =
      config.oauth === false
        ? "false"
        : isPlainObject(config.oauth)
          ? jsonText(config.oauth, "")
          : ""
  } else {
    $("mcpCommand").value = Array.isArray(config.command) ? JSON.stringify(config.command) : ""
    $("mcpCwd").value = config.cwd || ""
    $("mcpEnvironment").value =
      isPlainObject(config.environment) && Object.keys(config.environment).length > 0
        ? jsonText(config.environment, "")
        : ""
  }
  toggleMcpTypeFields()
  syncScopeOptions()
  toast("已将安装预览带入 MCP 表单，请核对目录、命令与权限后保存。", "info")
}

function applyRegistryInstall() {
  const preview = state.registry.preview
  const item = state.registry.selected || (preview && preview.item)
  if (!preview || !isPlainObject(preview.install)) {
    toast("安装预览尚未就绪。", "error")
    return
  }
  const install = preview.install
  if (install.kind === "manual") {
    openRegistrySource(item)
    return
  }
  $("registryDialog").close()
  if (install.kind === "mcp") {
    fillMcpDialogFromRegistry(install)
    return
  }
  if (install.kind === "plugin") {
    setTab("plugins", { skipLoad: true })
    $("pluginModule").value = install.spec || ""
    const scope = install.scope === "project" && state.project ? "project" : "global"
    $("pluginScope").value = scope
    $("pluginInstallForm").scrollIntoView({ block: "center" })
    $("pluginModule").focus()
    toast("已将插件带入 npm 安装表单，请核对包名与作用域后安装。", "info")
    return
  }
  if (install.kind === "skill") {
    if (install.mode === "github") {
      setTab("skills", { skipLoad: true })
      clearSkillPreview()
      setInlineError("skillInstallError", "")
      $( "skillPreview" ).hidden = false
      setText("skillPreviewName", `正在准备 ${install.name || "Skill"}…`)
      setText("skillPreviewDescription", "正在从锁定 commit 下载并校验内容，请稍候。")
      setText("skillPreviewPath", `github:${install.repo}@${String(install.ref).slice(0, 12)}/${install.path}`)
      if ($("skillPreviewMeta")) setText("skillPreviewMeta", "仅下载到本地缓存，尚未安装")
      $( "skillInstallForm" ).scrollIntoView({ block: "center" })
      extensionApi()
        .prepareSkill({
          repo: install.repo,
          ref: install.ref,
          path: install.path,
          sha256: install.sha256,
        })
        .then((prepared) => {
          state.skillPreview = {
            name: String(prepared.name || install.name || ""),
            description: String(prepared.description || "未提供说明。"),
            path: String(prepared.path || ""),
            sha256: String(prepared.sha256 || install.sha256 || ""),
            stats: isPlainObject(prepared.stats) ? prepared.stats : null,
            directoryName: String(prepared.directoryName || ""),
            nameMatchesDirectory: prepared.nameMatchesDirectory !== false,
          }
          $( "skillPreview" ).hidden = false
          setText("skillPreviewName", state.skillPreview.name)
          setText("skillPreviewDescription", state.skillPreview.description)
          setText("skillPreviewPath", state.skillPreview.path)
          if ($("skillPreviewMeta")) setText("skillPreviewMeta", skillPreviewMeta(state.skillPreview))
          $( "skillScope" ).value = install.scope === "project" && state.project ? "project" : "global"
          syncSkillInstallButton()
          toast(`Skill "${state.skillPreview.name}" 已准备并校验，请确认后安装。`, "success")
        })
        .catch((error) => {
          clearSkillPreview()
          setInlineError("skillInstallError", messageOf(error))
          toast(`准备 Skill 失败：${messageOf(error)}`, "error")
        })
      return
    }
    const inspected = isPlainObject(install.inspected) ? install.inspected : {}
    state.skillPreview = {
      name: String(inspected.name || install.name || item.name || "skill"),
      description: String(inspected.description || "未提供说明。"),
      path: String(inspected.path || install.source || ""),
      sha256: String(inspected.sha256 || install.sha256 || ""),
      stats: isPlainObject(inspected.stats) ? inspected.stats : null,
      directoryName: String(inspected.directoryName || ""),
      nameMatchesDirectory: inspected.nameMatchesDirectory !== false,
    }
    $("skillPreview").hidden = false
    setText("skillPreviewName", state.skillPreview.name)
    setText("skillPreviewDescription", state.skillPreview.description)
    setText("skillPreviewPath", state.skillPreview.path)
    if ($("skillPreviewMeta")) setText("skillPreviewMeta", skillPreviewMeta(state.skillPreview))
    const scope = install.scope === "project" && state.project ? "project" : "global"
    $("skillScope").value = scope
    syncSkillInstallButton()
    setTab("skills", { skipLoad: true })
    $("skillInstallForm").scrollIntoView({ block: "center" })
    toast("已将 Skill 带入安装表单，请检查清单后安装。", "info")
  }
}

function renderPageActions() {
  const container = $("pageActions")
  container.replaceChildren()
  if (state.tab === "mcp") {
    container.append(
      makeButton("刷新状态", "ghost", () => loadMcp({ quiet: true })),
      makeButton("添加 MCP 服务", "primary", () => openMcpDialog()),
    )
    return
  }
  if (state.tab === "skills") {
    container.append(
      makeButton("刷新列表", "ghost", () => loadSkills({ quiet: true })),
      makeButton("选择本地技能", "primary", pickSkill),
    )
    return
  }
  if (state.tab === "discover") {
    container.append(
      makeButton("刷新扩展状态", "ghost", () => refreshEverything()),
      makeButton("刷新目录", "primary", (button) => reloadRegistry(button)),
    )
    return
  }
  container.append(
    makeButton("刷新列表", "ghost", () => loadPlugins({ quiet: true })),
    makeButton("安装 npm 插件", "primary", focusPluginInstall),
  )
}

function setTab(tab, options = {}) {
  const meta = TAB_META[tab]
  if (!meta) return
  state.tab = tab
  for (const button of document.querySelectorAll(".tab")) {
    const active = button.dataset.tab === tab
    button.classList.toggle("is-active", active)
    button.setAttribute("aria-selected", active ? "true" : "false")
    button.tabIndex = active ? 0 : -1
  }
  for (const panel of document.querySelectorAll(".panel")) {
    const active = panel.id === `panel-${tab}`
    panel.classList.toggle("is-active", active)
    panel.hidden = !active
  }
  setText("pageTitle", meta.title)
  setText("pageSubtitle", meta.subtitle)
  renderPageActions()
  publishStatus()

  if (options.skipLoad) return
  if (tab === "mcp" && !isFresh("mcp", TAB_FRESH_MS.mcp)) {
    loadMcp({ quiet: state.loaded.mcp })
  }
  if (tab === "skills" && !isFresh("skills", TAB_FRESH_MS.skills)) {
    loadSkills({ quiet: state.loaded.skills })
  }
  if (tab === "plugins" && !isFresh("plugins", TAB_FRESH_MS.plugins)) {
    loadPlugins({ quiet: state.loaded.plugins })
  }
  if (tab === "discover" && !isFresh("registry", TAB_FRESH_MS.registry)) {
    loadRegistry({ quiet: state.loaded.registry })
  }
}

function moveTabFocus(current, key) {
  const tabs = [...document.querySelectorAll(".tab[role='tab']")]
  const index = tabs.indexOf(current)
  if (index === -1) return
  let next = index
  if (key === "ArrowDown" || key === "ArrowRight") next = (index + 1) % tabs.length
  else if (key === "ArrowUp" || key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length
  else if (key === "Home") next = 0
  else if (key === "End") next = tabs.length - 1
  else return
  const tab = tabs[next]
  tab.focus()
  setTab(tab.dataset.tab)
}

function bindDialogBehavior() {
  for (const button of document.querySelectorAll("[data-close-dialog]")) {
    button.addEventListener("click", () => {
      const dialog = $(button.dataset.closeDialog)
      if (dialog && dialog.open) dialog.close()
    })
  }
  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close()
    })
  }
  $("mcpDialog").addEventListener("close", () => {
    state.mcpEditing = null
  })
  $("authDialog").addEventListener("close", () => {
    state.auth = null
  })
  const registryDialog = $("registryDialog")
  if (registryDialog) {
    registryDialog.addEventListener("close", () => {
      state.registry.selected = null
      state.registry.preview = null
    })
  }
}

function bindEvents() {
  for (const button of document.querySelectorAll("[data-density]")) {
    button.addEventListener("click", () => applyDensity(button.dataset.density))
  }
  for (const button of document.querySelectorAll(".tab")) {
    button.addEventListener("click", () => setTab(button.dataset.tab))
    button.addEventListener("keydown", (event) => {
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return
      event.preventDefault()
      moveTabFocus(button, event.key)
    })
  }
  const skipLink = document.querySelector(".skip-link")
  if (skipLink) {
    skipLink.addEventListener("click", (event) => {
      event.preventDefault()
      const main = $("mainContent")
      if (!main) return
      main.focus({ preventScroll: true })
      main.scrollIntoView({ block: "start" })
    })
  }
  $("projectButton").addEventListener("click", chooseProject)
  $("refreshButton").addEventListener("click", refreshEverything)
  $("mcpType").addEventListener("change", toggleMcpTypeFields)
  $("mcpForm").addEventListener("submit", saveMcp)
  $("skillPickButton").addEventListener("click", pickSkill)
  $("skillInstallForm").addEventListener("submit", installSkill)
  $("skillScope").addEventListener("change", () => {
    if ($("skillScope").value === "project" && !state.project) {
      $("skillScope").value = "global"
      toast("请先选择项目目录。", "error")
    }
  })
  $("pluginInstallForm").addEventListener("submit", installPlugin)
  $("pluginScope").addEventListener("change", () => {
    if ($("pluginScope").value === "project" && !state.project) {
      $("pluginScope").value = "global"
      toast("请先选择项目目录。", "error")
    }
  })
  $("pluginRefreshButton").addEventListener("click", (event) => refreshPluginConfig(event.currentTarget))
  $("pluginRestartButton").addEventListener("click", (event) => restartPluginService(event.currentTarget))
  $("pluginOpenGlobal").addEventListener("click", (event) => openPluginConfig("global", event.currentTarget))
  $("pluginOpenProject").addEventListener("click", (event) => openPluginConfig("project", event.currentTarget))
  $("authOpenButton").addEventListener("click", reopenAuthPage)
  $("authAuthenticateButton").addEventListener("click", waitForAuth)
  $("authForm").addEventListener("submit", submitAuthCode)
  if ($("registrySearch")) {
    $("registrySearch").addEventListener("input", (event) => {
      state.registry.query = String(event.currentTarget.value || "")
      renderRegistryList()
    })
  }
  for (const button of document.querySelectorAll("[data-registry-kind]")) {
    button.addEventListener("click", () => {
      state.registry.filter = String(button.dataset.registryKind || "all")
      syncRegistryFilters()
      renderRegistryList()
    })
  }
  if ($("registryReloadButton")) {
    $("registryReloadButton").addEventListener("click", (event) =>
      reloadRegistry(event.currentTarget),
    )
  }
  if ($("registryOpenSource")) {
    $("registryOpenSource").addEventListener("click", () => openRegistrySource())
  }
  if ($("registryInstall")) {
    $("registryInstall").addEventListener("click", applyRegistryInstall)
  }
  bindDialogBehavior()

  document.addEventListener("visibilitychange", () => {
    if (
      document.visibilityState === "visible" &&
      state.tab === "mcp" &&
      !state.loading.mcp &&
      !isFresh("mcp", TAB_FRESH_MS.mcp)
    ) {
      loadMcp({ quiet: true })
    }
  })
}

function startAutoRefresh() {
  if (state.refreshTimer) clearInterval(state.refreshTimer)
  state.refreshTimer = setInterval(() => {
    if (state.tab !== "mcp") return
    if (document.visibilityState !== "visible") return
    if (document.querySelector("dialog[open]")) return
    if (state.loading.mcp) return
    loadMcp({ quiet: true })
  }, 15_000)
}

async function init() {
  applyDensity(state.density, { persist: false })
  bindEvents()
  setTab(state.tab, { skipLoad: true })
  try {
    await loadContext()
  } catch {
    // loadContext already records and surfaces the error.
  }
  try {
    await loadRegistry({ quiet: false })
  } finally {
    state.ready = true
    state.timings.readyMs = Math.round(performance.now() - BOOT_STARTED_AT)
    updateCounts()
    publishStatus()
    startAutoRefresh()
    setTimeout(() => {
      Promise.allSettled([
        loadMcp({ quiet: false }),
        loadSkills({ quiet: false }),
        loadPlugins({ quiet: false }),
      ]).then(() => publishStatus())
    }, 30)
  }
}

window.addEventListener("error", (event) => {
  recordError("renderer", event.error || event.message || "渲染器错误")
})

window.addEventListener("unhandledrejection", (event) => {
  recordError("promise", event.reason || "未处理的异步错误")
})

init().catch((error) => {
  recordError("init", error)
  state.ready = true
  publishStatus()
  toast(`扩展中心初始化失败：${messageOf(error)}`, "error")
})
