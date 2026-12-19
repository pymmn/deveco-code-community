const PROVIDER_ID = "deveco"
const DEFAULT_TIMEOUT_MS = 20_000
const LOGIN_TIMEOUT_MS = 11 * 60 * 1000
const DISPOSE_TIMEOUT_MS = 30_000

function messageOf(error) {
  return String((error && error.message) || error || "未知错误")
}

function isTimeout(error) {
  return Boolean(error && (error.name === "TimeoutError" || error.name === "AbortError"))
}

function parseJson(text) {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function authEntry(list) {
  if (!Array.isArray(list)) return null
  return list.find((entry) => entry && entry.providerID === PROVIDER_ID) || null
}

function authMethodFor(methods) {
  const group = methods && methods[PROVIDER_ID]
  if (!Array.isArray(group)) return null
  const index = group.findIndex(
    (method) =>
      method &&
      method.type === "oauth" &&
      (String(method.label || "").toUpperCase().includes("HUAWEI") ||
        String(method.label || "").includes("华为") ||
        group.length === 1),
  )
  if (index < 0) return null
  return { index, method: group[index] }
}

function oauthErrorMessage(response) {
  const name = response && response.data && response.data.name
  if (name === "ProviderAuthOauthCallbackFailed") {
    return "登录未完成：浏览器授权被取消、账号不符合中国大陆地区要求，或等待超时。请重试。"
  }
  if (name === "ProviderAuthOauthMissing") {
    return "登录会话已失效，请重新点击登录。"
  }
  if (name === "ProviderAuthOauthCodeMissing") {
    return "登录授权码缺失，请重新点击登录。"
  }
  if (name === "ProviderAuthValidationFailed") {
    const message = response.data && response.data.message
    return message ? `登录参数无效：${message}` : "登录参数无效，请重试。"
  }
  if (response && (response.status === 401 || response.status === 403)) {
    return "本地服务拒绝登录请求，请重启应用后重试。"
  }
  if (response && response.status >= 500) {
    return "本地服务暂时不可用，请稍后重试。"
  }
  return `登录失败${response && response.status ? `（HTTP ${response.status}）` : ""}。请重试。`
}

function createAccountService(options = {}) {
  const backend = options.backend || {}
  const fetchImpl = options.fetchImpl || fetch
  const onChanged = options.onChanged || (() => {})
  const log = options.log || (() => {})
  let pending = null
  let cancelRequested = false

  function baseUrl() {
    const url = typeof backend.url === "function" ? backend.url() : backend.url
    if (!url) throw new Error("本地服务尚未就绪。")
    return String(url).replace(/\/$/, "")
  }

  function headers() {
    return typeof backend.headers === "function" ? backend.headers() : backend.headers || {}
  }

  async function request(path, init = {}, timeout = DEFAULT_TIMEOUT_MS) {
    const method = String(init.method || "GET").toUpperCase()
    const hasBody = init.body !== undefined
    const requestHeaders = { ...headers(), ...(init.headers || {}) }
    if (hasBody) requestHeaders["content-type"] = "application/json"
    const response = await fetchImpl(`${baseUrl()}${path}`, {
      method,
      headers: requestHeaders,
      body: hasBody ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(timeout),
    })
    const text = await response.text()
    return {
      ok: response.ok,
      status: response.status,
      data: parseJson(text),
      text,
    }
  }

  async function status() {
    try {
      const response = await request("/auth", {}, 10_000)
      if (!response.ok) {
        return {
          ok: false,
          loggedIn: false,
          error: `无法读取登录状态（HTTP ${response.status}）。`,
        }
      }
      const entry = authEntry(response.data)
      return {
        ok: true,
        loggedIn: Boolean(entry),
        type: entry ? String(entry.type || "") : null,
        isRealName: Boolean(entry && entry.isRealName),
      }
    } catch (error) {
      return {
        ok: false,
        loggedIn: false,
        error: isTimeout(error) ? "读取登录状态超时，请重试。" : messageOf(error),
      }
    }
  }

  async function runLogin() {
    const methodsResponse = await request("/provider/auth", {}, 15_000)
    if (!methodsResponse.ok) {
      return { ok: false, error: `无法读取登录方式（HTTP ${methodsResponse.status}）。` }
    }
    const method = authMethodFor(methodsResponse.data)
    if (!method) {
      return {
        ok: false,
        error: "当前运行时没有提供华为账号登录入口，请确认运行时版本后重试。",
      }
    }

    const authorize = await request(`/provider/${PROVIDER_ID}/oauth/authorize`, {
      method: "POST",
      body: { method: method.index },
    })
    if (!authorize.ok) {
      return { ok: false, error: oauthErrorMessage(authorize) }
    }
    if (!authorize.data || authorize.data.method !== "auto") {
      return {
        ok: false,
        error: "当前登录方式需要在终端输入授权码，请使用上游 CLI 完成登录。",
      }
    }

    log("[account] huawei login started\n")
    const callback = await request(
      `/provider/${PROVIDER_ID}/oauth/callback`,
      {
        method: "POST",
        body: { method: method.index },
      },
      LOGIN_TIMEOUT_MS,
    )
    if (!callback.ok) {
      if (cancelRequested) {
        log("[account] huawei login cancelled\n")
        return { ok: false, canceled: true, error: "登录已取消。" }
      }
      log(`[account] huawei login failed status=${callback.status}\n`)
      return { ok: false, error: oauthErrorMessage(callback) }
    }

    let refreshed = false
    try {
      const dispose = await request("/global/dispose", { method: "POST" }, DISPOSE_TIMEOUT_MS)
      if (!dispose.ok) throw new Error(`HTTP ${dispose.status}`)
      refreshed = true
    } catch (error) {
      log(`[account] provider refresh failed: ${messageOf(error)}\n`)
    }

    const current = await status()
    if (!current.ok || !current.loggedIn) {
      return {
        ok: false,
        error: current.error || "登录已完成，但未能确认登录状态，请重启应用后重试。",
      }
    }

    log("[account] huawei login succeeded\n")
    try {
      onChanged(current)
    } catch {}
    return {
      ok: true,
      loggedIn: true,
      type: current.type,
      isRealName: current.isRealName,
      refreshed,
    }
  }

  async function login() {
    if (pending) {
      return { ok: false, busy: true, error: "已有登录流程正在进行。" }
    }
    cancelRequested = false
    const task = runLogin()
      .catch((error) => {
        if (cancelRequested) {
          return { ok: false, canceled: true, error: "登录已取消。" }
        }
        return {
          ok: false,
          error: isTimeout(error) ? "登录等待超时，请重试。" : messageOf(error),
        }
      })
      .finally(() => {
        if (pending === task) pending = null
      })
    pending = task
    return task
  }

  async function cancel() {
    if (!pending) return { ok: true, canceled: false }
    cancelRequested = true
    try {
      const response = await request(`/provider/${PROVIDER_ID}/oauth/cancel`, {
        method: "POST",
        body: {},
      })
      return response.ok
        ? { ok: true, canceled: true }
        : { ok: false, error: `取消登录失败（HTTP ${response.status}）。` }
    } catch (error) {
      return {
        ok: false,
        error: isTimeout(error) ? "取消登录超时。" : messageOf(error),
      }
    }
  }

  return {
    status,
    login,
    cancel,
    pending: () => Boolean(pending),
  }
}

module.exports = { createAccountService }
