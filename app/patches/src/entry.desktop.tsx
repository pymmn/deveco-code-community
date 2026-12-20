// @refresh reload

import "./desktop-chrome.css"
import { render } from "solid-js/web"
import { createEffect, createSignal } from "solid-js"
import { AppBaseProviders, AppInterface } from "@/app"
import { PlatformProvider } from "@/context/platform"
import { useSettings } from "@/context/settings"
import pkg from "../package.json"
import { ServerConnection } from "./context/server"
import { connectDesktopEvents, createDesktopPlatform } from "./desktop-platform"

const root = document.getElementById("root")
const COMMUNITY_THEME_MARKER = "deveco.theme.community.v2"
const COMMUNITY_THEME_ID = "deveco"
const REASONING_SUMMARIES_MARKER = "deveco.settings.reasoning-summaries.v1"
const EXTENSIONS_SHORTCUT_ATTRIBUTE = "data-deveco-extensions-shortcut"
const ACCOUNT_SHORTCUT_ATTRIBUTE = "data-deveco-account-shortcut"
const SVG_NAMESPACE = "http://www.w3.org/2000/svg"
const TABS_STORAGE_KEY = "opencode.global.dat:tabs"
const TABS_RECENT_STORAGE_KEY = "opencode.global.dat:tabs.recent"
const DRAFT_STORAGE_PREFIX = "opencode.draft."
const KEEP_EMPTY_DRAFTS = 0

declare global {
  interface Window {
    __devecoDesktopStatus?: {
      reasoningSummaries: boolean | null
      reasoningDefaultMigrated: boolean
      extensionsShortcut: "pending" | "mounted"
      accountShortcut: "pending" | "mounted"
      accountStatus: "pending" | "loaded" | "error"
      accountLoggedIn: boolean | null
    }
    __devecoRequestCache?: {
      hits: number
      misses: number
      coalesced: number
      invalidations: number
      providerHits?: number
      providerMisses?: number
      providerWrites?: number
      providerRefreshes?: number
      providerCacheBytes?: number
    }
  }
}

let bootstrapCacheInstalled = false

function ensureCommunityTheme() {
  try {
    if (localStorage.getItem(COMMUNITY_THEME_MARKER) === "1") return
    const current = localStorage.getItem("opencode-theme-id")
    if (!current || current === "oc-1" || current === "oc-2" || current === "opencode") {
      localStorage.setItem("opencode-theme-id", COMMUNITY_THEME_ID)
    }
    localStorage.removeItem("opencode-theme-css-light")
    localStorage.removeItem("opencode-theme-css-dark")
    localStorage.setItem(COMMUNITY_THEME_MARKER, "1")
  } catch {
    // Restricted storage should not prevent the app from loading.
  }
}

const CACHEABLE_PATHS = new Set([
  "/global/product-agreement",
  "/global/config",
  "/project",
  "/path",
  "/provider",
  "/agent",
  "/command",
  "/config",
  "/mcp",
])

function installBootstrapRequestCache() {
  const original = globalThis.fetch
  if (bootstrapCacheInstalled || typeof original !== "function") return
  bootstrapCacheInstalled = true

  const cache = new Map<string, { at: number; response?: Response; pending?: Promise<Response> }>()
  const TTL_MS = 5_000
  const stats = {
    hits: 0,
    misses: 0,
    coalesced: 0,
    invalidations: 0,
    providerHits: 0,
    providerMisses: 0,
    providerWrites: 0,
    providerRefreshes: 0,
    providerCacheBytes: 0,
  }
  window.__devecoRequestCache = stats
  const PROVIDER_CACHE_PREFIX = "deveco.provider-cache.v2."
  const PROVIDER_CACHE_NAME = `${PROVIDER_CACHE_PREFIX}list`
  const PROVIDER_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000
  const PROVIDER_MEMORY_TTL_MS = 30_000
  const PROVIDER_REFRESH_DELAY_MS = 4_000
  const PROVIDER_CACHE_LIMIT = 2
  let providerMemory: { at: number; text: string } | null = null
  let providerPending: Promise<{ status: number; statusText: string; text: string }> | null = null
  const providerServed = new Set<string>()
  let providerNotified = false
  const providerDecoding = new Map<string, Promise<string | null>>()
  let providerRefreshTimer: ReturnType<typeof setTimeout> | undefined
  let providerRefreshRequest: { input: RequestInfo | URL; init?: RequestInit } | null = null

  const cacheableUrl = (url: string) => {
    try {
      const parsed = new URL(url, location.href)
      if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") return
      if (!CACHEABLE_PATHS.has(parsed.pathname)) return
      return parsed.origin + parsed.pathname + parsed.search
    } catch {
      return
    }
  }

  const providerCacheKeys = () => {
    const keys: string[] = []
    try {
      for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index)
        if (key?.startsWith(PROVIDER_CACHE_PREFIX)) keys.push(key)
      }
    } catch {
      return keys
    }
    return keys
  }

  const providerCacheInvalidates = (url: string) => {
    try {
      const parsed = new URL(url, location.href)
      return (
        ["/provider", "/config", "/global/config", "/auth", "/project"].includes(parsed.pathname) ||
        parsed.pathname.startsWith("/provider/") ||
        parsed.pathname.startsWith("/auth/")
      )
    } catch {
      return false
    }
  }

  const clearProviderCache = () => {
    providerMemory = null
    providerServed.clear()
    providerNotified = false
    providerDecoding.clear()
    providerRefreshRequest = null
    if (providerRefreshTimer !== undefined) clearTimeout(providerRefreshTimer)
    providerRefreshTimer = undefined
    for (const key of providerCacheKeys()) {
      try {
        localStorage.removeItem(key)
      } catch {
        // A failed cache cleanup must not affect the request.
      }
    }
  }

  const trimProviderText = (text: string) => {
    try {
      const parsed = JSON.parse(text) as {
        all?: Array<{ id?: string; models?: Record<string, unknown> }>
        connected?: string[]
      }
      if (!Array.isArray(parsed.all) || !Array.isArray(parsed.connected)) return text
      const connected = new Set(parsed.connected)
      const all = parsed.all.map((provider) =>
        provider?.id && connected.has(provider.id) ? provider : { ...provider, models: {} },
      )
      return JSON.stringify({ ...parsed, all })
    } catch {
      return text
    }
  }

  const bytesToBase64 = (bytes: Uint8Array) => {
    let binary = ""
    const chunk = 0x8000
    for (let index = 0; index < bytes.length; index += chunk) {
      binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
    }
    return btoa(binary)
  }

  const decodeProviderCache = async (name: string) => {
    const existing = providerDecoding.get(name)
    if (existing) return existing
    const pending = (async () => {
      try {
        if (typeof DecompressionStream !== "function") return null
        const raw = localStorage.getItem(name)
        if (!raw) return null
        const record = JSON.parse(raw) as { version?: number; savedAt?: number; data?: string }
        if (
          record.version !== 1 ||
          typeof record.savedAt !== "number" ||
          typeof record.data !== "string" ||
          Date.now() - record.savedAt > PROVIDER_CACHE_TTL_MS
        ) {
          localStorage.removeItem(name)
          return null
        }
        const binary = atob(record.data)
        const bytes = new Uint8Array(binary.length)
        for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))
        const text = await new Response(stream).text()
        if (!text.trimStart().startsWith("{")) {
          localStorage.removeItem(name)
          return null
        }
        return text
      } catch {
        try {
          localStorage.removeItem(name)
        } catch {
          // Ignore storage failures and fall back to the network.
        }
        return null
      }
    })()
    providerDecoding.set(name, pending)
    return pending
  }

  const readProviderCache = async () => {
    const primary = await decodeProviderCache(PROVIDER_CACHE_NAME)
    if (primary) return primary
    for (const key of providerCacheKeys()) {
      if (key === PROVIDER_CACHE_NAME) continue
      const legacy = await decodeProviderCache(key)
      if (legacy) return legacy
    }
    return null
  }

  const storeProviderCache = async (name: string, text: string) => {
    try {
      if (typeof CompressionStream !== "function") return
      const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))
      const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
      const record = JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        data: bytesToBase64(bytes),
      })
      localStorage.setItem(name, record)
      stats.providerWrites++
      stats.providerCacheBytes = record.length
      const entries = providerCacheKeys()
        .map((key) => {
          try {
            const value = JSON.parse(localStorage.getItem(key) || "{}") as { savedAt?: number }
            return { key, at: Number(value.savedAt) || 0 }
          } catch {
            return { key, at: 0 }
          }
        })
        .sort((a, b) => b.at - a.at)
      for (const entry of entries.slice(PROVIDER_CACHE_LIMIT)) localStorage.removeItem(entry.key)
    } catch {
      // Storage quotas and compression failures fall back to the network path.
    }
  }

  const notifyProviderRefresh = () => {
    if (providerNotified) return
    providerNotified = true
    stats.providerRefreshes++
    window.dispatchEvent(new CustomEvent("deveco:provider-cache-refreshed"))
  }

  const providerResponse = (text: string, status = 200, statusText = "") =>
    new Response(text, {
      status,
      statusText,
      headers: { "content-type": "application/json; charset=utf-8" },
    })

  const fetchProvider = (input: RequestInfo | URL, init: RequestInit | undefined) => {
    if (providerMemory && Date.now() - providerMemory.at < PROVIDER_MEMORY_TTL_MS) {
      return Promise.resolve(
        providerResponse(providerMemory.text),
      )
    }
    if (providerPending) {
      stats.coalesced++
      return providerPending.then((value) => providerResponse(value.text, value.status, value.statusText))
    }
    stats.providerMisses++
    const request = original
      .call(globalThis, input, init)
      .then(async (response) => {
        const raw = await response.text()
        const text = response.ok ? trimProviderText(raw) : raw
        if (response.ok) {
          providerMemory = { at: Date.now(), text }
          void storeProviderCache(PROVIDER_CACHE_NAME, text)
        }
        return {
          status: response.status,
          statusText: response.statusText,
          text,
        }
      })
      .finally(() => {
        providerPending = null
      })
    providerPending = request
    return request.then((value) => providerResponse(value.text, value.status, value.statusText))
  }

  const scheduleProviderRefresh = (input: RequestInfo | URL, init: RequestInit | undefined) => {
    if (providerRefreshTimer !== undefined || providerNotified) return
    providerRefreshRequest = { input, init }
    providerRefreshTimer = setTimeout(() => {
      providerRefreshTimer = undefined
      const request = providerRefreshRequest
      providerRefreshRequest = null
      if (!request) return
      providerServed.clear()
      void fetchProvider(request.input, request.init)
        .then(() => notifyProviderRefresh())
        .catch(() => {})
    }, PROVIDER_REFRESH_DELAY_MS)
  }

  const wrapped = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : null
    const url = request ? request.url : String(input)
    const method = String(init?.method || request?.method || "GET").toUpperCase()
    const key = cacheableUrl(url)
    if (!key) return original.call(globalThis, input, init)

    if (method !== "GET") {
      cache.clear()
      stats.invalidations++
      if (providerCacheInvalidates(url)) clearProviderCache()
      try {
        return await original.call(globalThis, input, init)
      } finally {
        cache.clear()
      }
    }

    if (init?.cache === "no-store" || new Headers(init?.headers).has("range")) {
      return original.call(globalThis, input, init)
    }

    try {
      const parsed = new URL(key)
      if (parsed.pathname === "/provider") {
        const first = !providerServed.has(key)
        providerServed.add(key)
        if (providerMemory && Date.now() - providerMemory.at < PROVIDER_MEMORY_TTL_MS) {
          return providerResponse(providerMemory.text)
        }
        if (!first) return fetchProvider(input, init)
        const cached = await readProviderCache()
        if (!cached) return fetchProvider(input, init)
        stats.providerHits++
        scheduleProviderRefresh(input, init)
        return providerResponse(cached)
      }
    } catch {
      // Fall through to the in-memory bootstrap cache.
    }

    const entry = cache.get(key)
    if (entry?.response && Date.now() - entry.at < TTL_MS) {
      stats.hits++
      return entry.response.clone()
    }
    if (entry?.pending) {
      stats.coalesced++
      return (await entry.pending).clone()
    }

    stats.misses++
    const pending = original
      .call(globalThis, input, init)
      .then(async (response) => {
        if (!response.ok) {
          cache.delete(key)
          return response
        }
        const body = await response.arrayBuffer()
        const cached = new Response(body, {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers,
        })
        cache.set(key, { at: Date.now(), response: cached })
        return cached
      })
      .catch((error) => {
        cache.delete(key)
        throw error
      })
    cache.set(key, { at: 0, pending })
    return (await pending).clone()
  }

  globalThis.fetch = wrapped as typeof fetch
}

function draftChecksum(content: string) {
  let hash = 0x811c9dc5
  for (let index = 0; index < content.length; index++) {
    hash ^= content.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

function draftStorageName(draftID: string) {
  const head = (draftID.slice(0, 12) || "draft").replace(/[^a-zA-Z0-9._-]/g, "-")
  return `${DRAFT_STORAGE_PREFIX}${head}.${draftChecksum(draftID)}.dat`
}

function isDraftTab(value: unknown): value is { type: "draft"; draftID: string; [key: string]: unknown } {
  if (!value || typeof value !== "object") return false
  const tab = value as { type?: unknown; draftID?: unknown }
  return tab.type === "draft" && typeof tab.draftID === "string" && !!tab.draftID
}

function maintainDraftTabs() {
  try {
    const raw = localStorage.getItem(TABS_STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return

    const tabs = parsed.filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    const drafts = tabs.filter(isDraftTab)
    const liveStorage = new Set(drafts.map((draft) => draftStorageName(draft.draftID)))
    const contentStorage = new Set<string>()
    let activeDraftID = ""
    try {
      activeDraftID = new URL(location.href).searchParams.get("draftId") || ""
    } catch {
      activeDraftID = ""
    }

    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index)
      if (!key?.startsWith(DRAFT_STORAGE_PREFIX)) continue
      const separator = key.indexOf(":", DRAFT_STORAGE_PREFIX.length)
      if (separator < 0) continue
      const storage = key.slice(0, separator)
      if (!liveStorage.has(storage)) {
        localStorage.removeItem(key)
        index--
        continue
      }
      contentStorage.add(storage)
    }

    const keep = new Set<string>()
    let empty = 0
    for (let index = drafts.length - 1; index >= 0; index--) {
      const draft = drafts[index]
      if (!contentStorage.has(draftStorageName(draft.draftID)) && draft.draftID !== activeDraftID) {
        if (empty >= KEEP_EMPTY_DRAFTS) continue
        empty++
      }
      keep.add(draft.draftID)
    }

    const removed = drafts.filter((draft) => !keep.has(draft.draftID))
    if (removed.length === 0) return

    const next = tabs.filter((tab) => !isDraftTab(tab) || keep.has(tab.draftID))
    localStorage.setItem(TABS_STORAGE_KEY, JSON.stringify(next))

    for (const draft of removed) {
      const storage = draftStorageName(draft.draftID)
      for (let index = localStorage.length - 1; index >= 0; index--) {
        const key = localStorage.key(index)
        if (key?.startsWith(`${storage}:`)) localStorage.removeItem(key)
      }
    }

    const recent = localStorage.getItem(TABS_RECENT_STORAGE_KEY)
    if (!recent) return
    const value = JSON.parse(recent) as { key?: unknown }
    const key = typeof value?.key === "string" ? value.key : ""
    if (!key.startsWith("draft:")) return
    const id = key.slice("draft:".length)
    if (keep.has(id) || !drafts.some((draft) => draft.draftID === id)) return
    const fallback = next.find(isDraftTab)
    localStorage.setItem(
      TABS_RECENT_STORAGE_KEY,
      JSON.stringify(fallback ? { key: `draft:${fallback.draftID}` } : {}),
    )
  } catch {
    // Draft cleanup must never block the app from starting.
  }
}

ensureCommunityTheme()
maintainDraftTabs()
installBootstrapRequestCache()

function desktopStatus() {
  if (!window.__devecoDesktopStatus) {
    window.__devecoDesktopStatus = {
      reasoningSummaries: null,
      reasoningDefaultMigrated: false,
      extensionsShortcut: "pending",
      accountShortcut: "pending",
      accountStatus: "pending",
      accountLoggedIn: null,
    }
  }
  return window.__devecoDesktopStatus
}

function appendSvgElement(parent: SVGElement, name: string, attributes: Record<string, string>) {
  const node = document.createElementNS(SVG_NAMESPACE, name)
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
  parent.append(node)
  return node
}

function createExtensionsShortcut() {
  const button = document.createElement("button")
  button.type = "button"
  button.id = "deveco-extensions-shortcut"
  button.className = "deveco-extensions-shortcut"
  button.setAttribute(EXTENSIONS_SHORTCUT_ATTRIBUTE, "")
  button.setAttribute("aria-label", "打开扩展中心，默认显示发现扩展")
  button.title = "打开扩展中心（发现扩展、MCP、技能、插件）"

  const icon = document.createElementNS(SVG_NAMESPACE, "svg")
  icon.setAttribute("viewBox", "0 0 16 16")
  icon.setAttribute("aria-hidden", "true")
  icon.setAttribute("focusable", "false")
  appendSvgElement(icon, "circle", { cx: "7", cy: "7", r: "4.35" })
  appendSvgElement(icon, "path", { d: "M10.25 10.25 13.4 13.4" })
  appendSvgElement(icon, "path", { d: "M7 4.85v4.3M4.85 7h4.3" })

  const label = document.createElement("span")
  label.className = "deveco-extensions-shortcut__label"
  label.textContent = "扩展中心"

  const badge = document.createElement("span")
  badge.className = "deveco-extensions-shortcut__badge"
  badge.textContent = "发现"

  button.append(icon, label, badge)
  button.addEventListener("click", (event) => {
    event.preventDefault()
    event.stopPropagation()
    if (button.disabled) return
    button.disabled = true
    void window.deveco
      .openExtensions()
      .catch((error) => {
        console.error("Failed to open DevEco extensions", error)
      })
      .finally(() => {
        button.disabled = false
      })
  })
  return button
}

type AccountStatus = {
  ok: boolean
  loggedIn: boolean
  type?: string | null
  isRealName?: boolean
  error?: string
}

let accountButtonElement: HTMLButtonElement | null = null
let accountDialogElement: HTMLDialogElement | null = null
let accountLoginBusy = false
let accountLoginSucceeded = false
let accountLoggedIn: boolean | null = null
let accountRealName = false
let accountStatusError = ""
let accountDialogError = ""
let accountStatusTask: Promise<AccountStatus> | null = null
let accountStatusCheckedAt = 0

function makeAccountElement(tag: string, className = "", text = "") {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text) node.textContent = text
  return node
}

function updateAccountButton() {
  const button = accountButtonElement
  if (!button) return
  const signedIn = accountLoggedIn === true
  const full = button.querySelector(".deveco-account-shortcut__full")
  const short = button.querySelector(".deveco-account-shortcut__short")
  const dot = button.querySelector(".deveco-account-shortcut__dot")
  const pending = accountLoginBusy || accountLoginSucceeded

  button.classList.toggle("is-signed-in", signedIn)
  button.classList.toggle("is-pending", accountLoginBusy)
  button.disabled = accountLoginBusy
  button.setAttribute("aria-busy", accountLoginBusy ? "true" : "false")
  if (full) {
    full.textContent = accountLoginSucceeded
      ? "已登录"
      : accountLoginBusy
        ? "等待授权…"
        : signedIn
          ? "华为账号"
          : "登录华为账号"
  }
  if (short) {
    short.textContent = accountLoginSucceeded
      ? "已登录"
      : accountLoginBusy
        ? "等待"
        : signedIn
          ? "账号"
          : "登录"
  }
  if (dot instanceof HTMLElement) {
    dot.classList.toggle("is-visible", signedIn)
    dot.classList.toggle("is-pending", accountLoginBusy)
  }

  const title = accountLoginSucceeded
    ? "华为账号已登录"
    : pending
      ? "正在等待浏览器完成华为账号授权"
      : signedIn
        ? accountRealName
          ? "华为账号已登录（已实名）"
          : "华为账号已登录"
        : accountStatusError
          ? `登录华为账号（状态读取失败：${accountStatusError}）`
          : "登录华为账号（仅支持中国大陆账号）"
  button.title = title
  button.setAttribute("aria-label", title)
}

function refreshAccountStatus(): Promise<AccountStatus> {
  if (accountStatusTask) return accountStatusTask
  accountStatusCheckedAt = Date.now()
  const task = window.deveco
    .accountStatus()
    .then((status): AccountStatus => {
      const value = status || { ok: false, loggedIn: false, error: "无法读取登录状态。" }
      accountLoggedIn = Boolean(value.loggedIn)
      accountRealName = Boolean(value.isRealName)
      accountStatusError = value.ok === false ? String(value.error || "无法读取登录状态。") : ""
      const desktop = desktopStatus()
      desktop.accountLoggedIn = accountLoggedIn
      desktop.accountStatus = value.ok === false ? "error" : "loaded"
      updateAccountButton()
      renderAccountDialog()
      return value
    })
    .catch((error): AccountStatus => {
      accountLoggedIn = null
      accountRealName = false
      accountStatusError = String((error && error.message) || error || "无法读取登录状态。")
      const desktop = desktopStatus()
      desktop.accountLoggedIn = null
      desktop.accountStatus = "error"
      updateAccountButton()
      renderAccountDialog()
      return { ok: false, loggedIn: false, error: accountStatusError }
    })
    .finally(() => {
      if (accountStatusTask === task) accountStatusTask = null
    })
  accountStatusTask = task
  return task
}

function clearProviderCache() {
  try {
    const keys: string[] = []
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index)
      if (key?.startsWith("deveco.provider-cache.v2.")) keys.push(key)
    }
    for (const key of keys) localStorage.removeItem(key)
  } catch {}
}

function renderAccountDialog() {
  const dialog = accountDialogElement
  if (!dialog) return
  const signedIn = accountLoggedIn === true
  const stateText = dialog.querySelector("#deveco-account-state-text")
  const stateDot = dialog.querySelector("#deveco-account-state-dot")
  const description = dialog.querySelector("#deveco-account-description")
  const error = dialog.querySelector("#deveco-account-error")
  const progress = dialog.querySelector("#deveco-account-progress")
  const progressText = dialog.querySelector("#deveco-account-progress-text")
  const primary = dialog.querySelector("#deveco-account-primary")
  const dismiss = dialog.querySelector("#deveco-account-dismiss")

  if (stateText) {
    stateText.textContent = accountLoginSucceeded
      ? "已登录"
      : accountLoginBusy
        ? "等待浏览器授权…"
        : signedIn
          ? accountRealName
            ? "已登录 · 已实名"
            : "已登录 · 未实名"
          : "未登录"
  }
  if (stateDot instanceof HTMLElement) {
    stateDot.classList.toggle("is-signed-in", signedIn || accountLoginSucceeded)
    stateDot.classList.toggle("is-pending", accountLoginBusy)
  }
  if (description) {
    description.textContent = accountLoginSucceeded
      ? "华为账号登录成功，内置模型通道和账号相关能力已经可用。"
      : signedIn
        ? "当前会话已使用华为账号登录，可以重新登录以刷新授权。"
        : accountStatusError
          ? `暂时无法读取登录状态：${accountStatusError}。仍然可以点击下方按钮重试。`
          : "登录后可使用 DevEco Code 内置免费模型通道、积分和账号相关能力。"
  }
  if (error instanceof HTMLElement) {
    error.hidden = !accountDialogError
    error.textContent = accountDialogError
    error.classList.toggle("is-success", accountLoginSucceeded)
  }
  if (progress instanceof HTMLElement) {
    progress.hidden = !accountLoginBusy && !accountLoginSucceeded
    progress.classList.toggle("is-success", accountLoginSucceeded)
  }
  if (progressText) {
    progressText.textContent = accountLoginSucceeded
      ? "登录成功，正在刷新模型列表…"
      : "已打开浏览器，请在浏览器完成登录后返回此窗口。"
  }
  if (primary instanceof HTMLButtonElement) {
    primary.disabled = accountLoginBusy || accountLoginSucceeded
    primary.textContent = accountLoginSucceeded
      ? "已登录"
      : accountLoginBusy
        ? "等待授权…"
        : signedIn
          ? "重新登录"
          : "打开浏览器并登录"
  }
  if (dismiss instanceof HTMLButtonElement) {
    dismiss.textContent = accountLoginBusy ? "取消登录" : "关闭"
  }
}

function ensureAccountDialog(): HTMLDialogElement {
  if (accountDialogElement?.isConnected) return accountDialogElement

  const dialog = document.createElement("dialog")
  dialog.id = "deveco-account-dialog"
  dialog.className = "deveco-account-dialog"
  dialog.setAttribute("aria-labelledby", "deveco-account-title")

  const card = makeAccountElement("div", "deveco-account-card")
  const head = makeAccountElement("header", "deveco-account-head")
  const mark = document.createElementNS(SVG_NAMESPACE, "svg")
  mark.setAttribute("viewBox", "0 0 20 20")
  mark.setAttribute("aria-hidden", "true")
  mark.setAttribute("focusable", "false")
  appendSvgElement(mark, "circle", { cx: "10", cy: "6.7", r: "2.7" })
  appendSvgElement(mark, "path", { d: "M5.2 15.6c.45-2.55 2.35-4.1 4.8-4.1s4.35 1.55 4.8 4.1" })
  const heading = makeAccountElement("div", "deveco-account-heading")
  const title = makeAccountElement("h2", "", "华为账号")
  title.id = "deveco-account-title"
  const subtitle = makeAccountElement("p", "", "DevEco Code 内置模型通道")
  heading.append(title, subtitle)
  const close = makeAccountElement("button", "deveco-account-icon-button", "×")
  close.setAttribute("type", "button")
  close.setAttribute("aria-label", "关闭登录窗口")
  close.addEventListener("click", () => dismissAccountDialog())
  head.append(mark, heading, close)

  const body = makeAccountElement("div", "deveco-account-body")
  const state = makeAccountElement("div", "deveco-account-state")
  const stateDot = makeAccountElement("span", "deveco-account-state-dot")
  stateDot.id = "deveco-account-state-dot"
  const stateText = makeAccountElement("span", "", "正在检查登录状态…")
  stateText.id = "deveco-account-state-text"
  state.append(stateDot, stateText)
  const description = makeAccountElement("p", "deveco-account-description")
  description.id = "deveco-account-description"
  const note = makeAccountElement(
    "p",
    "deveco-account-note",
    "仅支持中国大陆账号。登录会在默认浏览器中完成，应用不会接收或保存你的账号密码。",
  )
  const error = makeAccountElement("p", "deveco-account-error")
  error.id = "deveco-account-error"
  error.hidden = true
  const progress = makeAccountElement("div", "deveco-account-progress")
  progress.id = "deveco-account-progress"
  progress.hidden = true
  const spinner = makeAccountElement("span", "deveco-account-spinner")
  spinner.setAttribute("aria-hidden", "true")
  const progressText = makeAccountElement("span", "", "已打开浏览器，请在浏览器完成登录后返回此窗口。")
  progressText.id = "deveco-account-progress-text"
  progress.append(spinner, progressText)
  body.append(state, description, note, error, progress)

  const actions = makeAccountElement("footer", "deveco-account-actions")
  const dismiss = makeAccountElement("button", "deveco-account-button is-ghost", "关闭")
  dismiss.id = "deveco-account-dismiss"
  dismiss.setAttribute("type", "button")
  dismiss.addEventListener("click", () => dismissAccountDialog())
  const primary = makeAccountElement("button", "deveco-account-button is-primary", "打开浏览器并登录")
  primary.id = "deveco-account-primary"
  primary.setAttribute("type", "button")
  primary.addEventListener("click", () => void startAccountLogin())
  actions.append(dismiss, primary)

  card.append(head, body, actions)
  dialog.append(card)
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault()
    dismissAccountDialog()
  })
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dismissAccountDialog()
  })
  document.body.append(dialog)
  accountDialogElement = dialog
  return dialog
}

function openAccountDialog() {
  const dialog = ensureAccountDialog()
  accountDialogError = ""
  accountLoginSucceeded = false
  renderAccountDialog()
  if (!dialog.open) dialog.showModal()
  requestAnimationFrame(() => {
    const primary = dialog.querySelector("#deveco-account-primary")
    if (primary instanceof HTMLButtonElement && !primary.disabled) primary.focus()
  })
  void refreshAccountStatus()
}

function dismissAccountDialog() {
  if (accountLoginBusy) void window.deveco.accountCancel().catch(() => {})
  accountDialogElement?.close()
}

async function startAccountLogin() {
  if (accountLoginBusy) return
  accountLoginBusy = true
  accountLoginSucceeded = false
  accountDialogError = ""
  renderAccountDialog()
  updateAccountButton()
  try {
    const result = await window.deveco.accountLogin()
    if (result && result.ok) {
      accountLoggedIn = true
      accountRealName = Boolean(result.isRealName)
      accountLoginBusy = false
      accountLoginSucceeded = true
      accountDialogError = ""
      const desktop = desktopStatus()
      desktop.accountLoggedIn = true
      desktop.accountStatus = "loaded"
      clearProviderCache()
      renderAccountDialog()
      updateAccountButton()
      window.setTimeout(() => location.reload(), 900)
      return
    }
    accountLoginBusy = false
    accountDialogError =
      result && result.canceled
        ? "登录已取消。"
        : result && result.error
          ? result.error
          : "登录失败，请重试。"
    renderAccountDialog()
  } catch (error) {
    accountLoginBusy = false
    accountDialogError =
      error instanceof Error && error.message
        ? error.message
        : typeof error === "string" && error
          ? error
          : "登录失败，请重试。"
    renderAccountDialog()
  } finally {
    updateAccountButton()
  }
}

function createAccountShortcut() {
  const button = document.createElement("button")
  button.type = "button"
  button.id = "deveco-account-shortcut"
  button.className = "deveco-account-shortcut"
  button.setAttribute(ACCOUNT_SHORTCUT_ATTRIBUTE, "")
  button.setAttribute("aria-label", "登录华为账号")
  button.title = "登录华为账号（仅支持中国大陆账号）"

  const icon = document.createElementNS(SVG_NAMESPACE, "svg")
  icon.setAttribute("viewBox", "0 0 16 16")
  icon.setAttribute("aria-hidden", "true")
  icon.setAttribute("focusable", "false")
  appendSvgElement(icon, "circle", { cx: "8", cy: "5.2", r: "2.1" })
  appendSvgElement(icon, "path", { d: "M4.1 12.7c.34-1.95 1.78-3.05 3.9-3.05s3.56 1.1 3.9 3.05" })

  const labelFull = makeAccountElement("span", "deveco-account-shortcut__full", "登录华为账号")
  const labelShort = makeAccountElement("span", "deveco-account-shortcut__short", "登录")
  const dot = makeAccountElement("span", "deveco-account-shortcut__dot")
  dot.setAttribute("aria-hidden", "true")
  button.append(icon, labelFull, labelShort, dot)
  button.addEventListener("click", (event) => {
    event.preventDefault()
    event.stopPropagation()
    openAccountDialog()
  })
  return button
}

function installTitlebarActions() {
  const extensionButton = createExtensionsShortcut()
  const accountButton = createAccountShortcut()
  accountButtonElement = accountButton
  let frame = 0

  const sync = () => {
    const target = document.getElementById("opencode-titlebar-right")
    if (!(target instanceof HTMLElement)) return
    if (!target.querySelector(`[${EXTENSIONS_SHORTCUT_ATTRIBUTE}]`)) target.append(extensionButton)
    if (!target.querySelector(`[${ACCOUNT_SHORTCUT_ATTRIBUTE}]`)) {
      const extension = target.querySelector(`[${EXTENSIONS_SHORTCUT_ATTRIBUTE}]`)
      if (extension) extension.before(accountButton)
      else target.append(accountButton)
    }
    desktopStatus().extensionsShortcut = "mounted"
    desktopStatus().accountShortcut = "mounted"
  }
  const schedule = () => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      sync()
    })
  }

  const observer = new MutationObserver(schedule)
  observer.observe(document.body, { childList: true, subtree: true })
  schedule()
  void refreshAccountStatus()
  window.deveco.onAccountChanged(() => {
    void refreshAccountStatus()
  })
  window.addEventListener("focus", () => {
    if (accountLoginBusy || Date.now() - accountStatusCheckedAt < 5000) return
    void refreshAccountStatus()
  })
  window.addEventListener("beforeunload", () => observer.disconnect(), { once: true })
}

function DesktopDefaults() {
  const settings = useSettings()
  let applied = false

  createEffect(() => {
    if (applied || !settings.ready()) return
    applied = true

    let migrate = true
    try {
      migrate = localStorage.getItem(REASONING_SUMMARIES_MARKER) !== "1"
    } catch {
      // Restricted storage should not prevent the desktop default from applying.
    }
    if (migrate) {
      settings.general.setShowReasoningSummaries(true)
      try {
        localStorage.setItem(REASONING_SUMMARIES_MARKER, "1")
      } catch {
        // The in-memory setting still applies for this launch.
      }
    }

    const status = desktopStatus()
    status.reasoningSummaries = settings.general.showReasoningSummaries()
    status.reasoningDefaultMigrated = migrate
  })

  return null
}

async function start() {
  if (!(root instanceof HTMLElement)) throw new Error("Missing #root")

  const bridge = window.deveco
  const info = await bridge.info()
  const [zoom, setZoom] = createSignal(info.zoom)
  const platform = createDesktopPlatform({ ...info, zoom: zoom() }, setZoom)
  platform.webviewZoom = zoom

  const events = connectDesktopEvents()
  events.zoom(setZoom)

  const server: ServerConnection.Sidecar = {
    type: "sidecar",
    variant: "base",
    http: { url: info.url },
  }
  const key = ServerConnection.key(server)

  render(
    () => (
      <PlatformProvider value={platform}>
        <AppBaseProviders>
          <AppInterface
            defaultServer={ServerConnection.Key.make(key)}
            canonicalLocalServer={ServerConnection.Key.make(key)}
            servers={[server]}
          >
            <DesktopDefaults />
          </AppInterface>
        </AppBaseProviders>
      </PlatformProvider>
    ),
    root,
  )
  installTitlebarActions()

  window.addEventListener("error", (event) => {
    void bridge.recordFatalRendererError({
      error: String(event.error?.stack || event.message || "unknown renderer error"),
      url: location.href,
      version: pkg.version,
      platform: "desktop",
      os: info.os,
    })
  })
  window.addEventListener("unhandledrejection", (event) => {
    void bridge.recordFatalRendererError({
      error: String(event.reason?.stack || event.reason || "unhandled rejection"),
      url: location.href,
      version: pkg.version,
      platform: "desktop",
      os: info.os,
    })
  })
}

void start().catch((error) => {
  const message = String(error?.stack || error)
  document.body.innerHTML = `<pre style="padding:24px;white-space:pre-wrap;color:#f2eeee;background:#131010;font:13px/1.6 Consolas,monospace">DevEco Code Workbench 桌面 UI 启动失败\n\n${message.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c] ?? c)}</pre>`
})
