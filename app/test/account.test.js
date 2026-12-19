const assert = require("node:assert/strict")
const test = require("node:test")
const { createAccountService } = require("../src/main/account")

function response(body, status = 200) {
  return new Response(body === undefined ? "" : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

function serviceFor(fetchImpl, onChanged = () => {}) {
  return createAccountService({
    backend: {
      url: "http://127.0.0.1:4096",
      headers: () => ({ authorization: "Basic test" }),
    },
    fetchImpl,
    onChanged,
  })
}

test("status reports a saved deveco OAuth credential without exposing it", async () => {
  const service = serviceFor(async (input) => {
    assert.match(String(input), /^http:\/\/127\.0\.0\.1:4096\/auth$/)
    return response([{ providerID: "deveco", type: "oauth", removable: true, isRealName: true }])
  })

  assert.deepEqual(await service.status(), {
    ok: true,
    loggedIn: true,
    type: "oauth",
    isRealName: true,
  })
})

test("login follows the official HUAWEI OAuth flow and refreshes providers", async () => {
  const calls = []
  const changed = []
  const service = serviceFor(async (input, init) => {
    const url = new URL(String(input))
    const method = String(init?.method || "GET")
    calls.push({
      method,
      path: url.pathname,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
      authHeader: init?.headers?.["authorization"] || init?.headers?.Authorization,
    })
    if (url.pathname === "/provider/auth") {
      return response({ deveco: [{ type: "oauth", label: "Sign in with HUAWEI ID" }] })
    }
    if (url.pathname === "/provider/deveco/oauth/authorize") {
      return response({ url: "", method: "auto", instructions: "Opening browser for login..." })
    }
    if (url.pathname === "/provider/deveco/oauth/callback") return response(true)
    if (url.pathname === "/global/dispose") return response(true)
    if (url.pathname === "/auth") {
      return response([{ providerID: "deveco", type: "oauth", removable: true, isRealName: false }])
    }
    return response({}, 404)
  }, (status) => changed.push(status))

  const result = await service.login()

  assert.deepEqual(result, {
    ok: true,
    loggedIn: true,
    type: "oauth",
    isRealName: false,
    refreshed: true,
  })
  assert.deepEqual(
    calls.map(({ method, path }) => `${method} ${path}`),
    [
      "GET /provider/auth",
      "POST /provider/deveco/oauth/authorize",
      "POST /provider/deveco/oauth/callback",
      "POST /global/dispose",
      "GET /auth",
    ],
  )
  assert.deepEqual(calls[1].body, { method: 0 })
  assert.deepEqual(calls[2].body, { method: 0 })
  assert.equal(calls.every((call) => call.authHeader === "Basic test"), true)
  assert.equal(changed.length, 1)
  assert.equal(changed[0].loggedIn, true)
  assert.equal(service.pending(), false)
})

test("login returns a localized error when HUAWEI authorization fails", async () => {
  const service = serviceFor(async (input) => {
    const path = new URL(String(input)).pathname
    if (path === "/provider/auth") {
      return response({ deveco: [{ type: "oauth", label: "Sign in with HUAWEI ID" }] })
    }
    return response({ name: "ProviderAuthOauthCallbackFailed", data: {} }, 400)
  })

  const result = await service.login()

  assert.equal(result.ok, false)
  assert.match(result.error, /登录未完成/)
  assert.equal(service.pending(), false)
})

test("cancel stops an in-flight callback and resolves login as canceled", async () => {
  let callbackStarted
  let releaseCallback
  const started = new Promise((resolve) => {
    callbackStarted = resolve
  })
  const callback = new Promise((resolve) => {
    releaseCallback = resolve
  })
  const service = serviceFor(async (input) => {
    const path = new URL(String(input)).pathname
    if (path === "/provider/auth") {
      return response({ deveco: [{ type: "oauth", label: "Sign in with HUAWEI ID" }] })
    }
    if (path === "/provider/deveco/oauth/authorize") {
      return response({ url: "", method: "auto", instructions: "Opening browser for login..." })
    }
    if (path === "/provider/deveco/oauth/callback") {
      callbackStarted()
      return callback
    }
    if (path === "/provider/deveco/oauth/cancel") return response(true)
    return response({}, 404)
  })

  const login = service.login()
  await started
  assert.deepEqual(await service.cancel(), { ok: true, canceled: true })
  releaseCallback(response({ name: "ProviderAuthOauthCallbackFailed", data: {} }, 400))

  const result = await login
  assert.equal(result.ok, false)
  assert.equal(result.canceled, true)
  assert.match(result.error, /取消/)
})
