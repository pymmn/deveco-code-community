const { spawn } = require("node:child_process")
const crypto = require("node:crypto")
const fs = require("node:fs")
const net = require("node:net")
const path = require("node:path")

const USERNAME = "deveco"
const READY_TIMEOUT_MS = 90_000
const READY_POLL_MS = 100

function executableName() {
  return process.platform === "win32" ? "deveco.exe" : "deveco"
}

function uniqueExisting(candidates) {
  const seen = new Set()
  for (const candidate of candidates) {
    if (!candidate) continue
    const resolved = path.resolve(candidate)
    if (seen.has(resolved)) continue
    seen.add(resolved)
    if (fs.existsSync(resolved)) return resolved
  }
  return null
}

function resolveExe() {
  const name = executableName()
  const vendor = path.join(__dirname, "..", "..", "vendor", "runtime", "bin", name)
  const packaged = process.resourcesPath ? path.join(process.resourcesPath, "runtime", "bin", name) : null
  const direct = uniqueExisting([vendor, packaged, process.env.DEVECO_EXE])
  if (direct) return direct

  const roots = [process.env.APPDATA, process.env.LOCALAPPDATA, process.env.ProgramFiles].filter(Boolean)
  const candidates = []
  for (const root of roots) {
    candidates.push(path.join(root, "npm", "node_modules", "@deveco", "deveco-code", "bin", name))
    candidates.push(path.join(root, "node_modules", "@deveco", "deveco-code", "bin", name))
  }
  const global = uniqueExisting(candidates)
  if (global) return global

  const pathEntries = (process.env.PATH || "").split(path.delimiter).filter(Boolean)
  for (const entry of pathEntries) {
    const candidate = path.join(entry, name)
    if (fs.existsSync(candidate)) return candidate
  }

  const error = new Error(
    "未找到 deveco 可执行文件。请重新安装 DevEco Code Workbench，或设置环境变量 DEVECO_EXE 指向 deveco 可执行文件。",
  )
  error.code = "DEVECO_NOT_FOUND"
  throw error
}

function findFreePort(hostname = "127.0.0.1") {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.on("error", reject)
    server.listen(0, hostname, () => {
      const address = server.address()
      const port = typeof address === "object" && address ? address.port : 0
      server.close(() => (port ? resolve(port) : reject(new Error("无法分配本地端口"))))
    })
  })
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

class Backend {
  constructor(options = {}) {
    this.exe = options.exe || resolveExe()
    this.cwd = options.cwd || process.env.USERPROFILE || process.cwd()
    this.debug = Boolean(options.debug)
    this.noAuth = Boolean(options.noAuth)
    this.hostname = options.hostname || "127.0.0.1"
    this.requestedPort = options.port || 0
    this.child = null
    this.url = null
    this.port = null
    this.password = null
    this.authorization = null
    this.stopping = false
    this.onLog = options.onLog || null
    this.onEvent = options.onEvent || null
    this.eventAbort = null
    this.eventTask = null
  }

  log(message) {
    if (this.onLog) this.onLog(message)
  }

  async start() {
    if (this.child) return this.url
    this.stopping = false
    this.password = this.noAuth ? null : crypto.randomBytes(32).toString("base64url")
    this.authorization =
      this.password === null
        ? null
        : `Basic ${Buffer.from(`${USERNAME}:${this.password}`).toString("base64")}`
    this.port = this.requestedPort || (await findFreePort(this.hostname))
    this.url = `http://${this.hostname}:${this.port}`

    const env = { ...process.env }
    delete env.DEVECO_SERVER_PASSWORD
    delete env.DEVECO_SERVER_USERNAME
    if (this.password) {
      env.DEVECO_SERVER_PASSWORD = this.password
      env.DEVECO_SERVER_USERNAME = USERNAME
    }
    if (this.debug) env.DEVECO_LOG_LEVEL = env.DEVECO_LOG_LEVEL || "INFO"

    this.child = spawn(
      this.exe,
      ["serve", "--hostname", this.hostname, "--port", String(this.port)],
      {
        cwd: this.cwd,
        env,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      },
    )

    this.child.stdout.setEncoding("utf8")
    this.child.stderr.setEncoding("utf8")
    this.child.stdout.on("data", (chunk) => this.log(chunk))
    this.child.stderr.on("data", (chunk) => this.log(chunk))
    this.child.on("error", (error) => this.log(`[backend] ${error.message}\n`))
    this.child.on("exit", (code, signal) => {
      this.child = null
      if (!this.stopping) this.log(`[backend] exited code=${code} signal=${signal}\n`)
    })

    await this.waitHealthy()
    this.startEvents()
    this.log(`[backend] ready at ${this.url}\n`)
    return this.url
  }

  startEvents() {
    if (!this.onEvent || this.eventTask) return
    const controller = new AbortController()
    this.eventAbort = controller
    const run = async () => {
      while (!this.stopping && this.child) {
        try {
          const response = await fetch(`${this.url}/global/event`, {
            headers: { ...this.headers(), Accept: "text/event-stream" },
            signal: controller.signal,
          })
          if (!response.ok || !response.body) {
            throw new Error(`event stream HTTP ${response.status}`)
          }
          const reader = response.body.getReader()
          const decoder = new TextDecoder()
          let buffer = ""
          while (!this.stopping) {
            const { done, value } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            const frames = buffer.split(/\r?\n\r?\n/)
            buffer = frames.pop() || ""
            for (const frame of frames) this.handleEventFrame(frame)
          }
        } catch (error) {
          if (this.stopping || controller.signal.aborted) return
          this.log(`[backend] event stream: ${error.message}\n`)
        }
        if (!this.stopping) await delay(1500)
      }
    }
    this.eventTask = run().finally(() => {
      this.eventTask = null
    })
  }

  handleEventFrame(frame) {
    const data = frame
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n")
    if (!data) return
    let event
    try {
      event = JSON.parse(data)
    } catch {
      return
    }
    try {
      this.onEvent(event)
    } catch {
      // A consumer error must not stop the event stream.
    }
  }

  headers() {
    return this.authorization ? { Authorization: this.authorization } : {}
  }

  async waitHealthy() {
    const deadline = Date.now() + READY_TIMEOUT_MS
    while (Date.now() < deadline) {
      if (!this.child) throw new Error("deveco 服务进程已退出，请检查运行时是否完整。")
      try {
        const response = await fetch(`${this.url}/global/health`, {
          headers: this.headers(),
          signal: AbortSignal.timeout(3000),
        })
        if (response.ok) return true
      } catch {
        // keep polling until the deadline
      }
      await delay(READY_POLL_MS)
    }
    throw new Error("deveco 服务启动超时。")
  }

  async stop() {
    this.stopping = true
    if (this.eventAbort) {
      this.eventAbort.abort()
      this.eventAbort = null
    }
    const child = this.child
    this.child = null
    if (!child || !child.pid) return
    const pid = child.pid
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 2500)
      child.once("exit", () => {
        clearTimeout(timer)
        resolve()
      })
      try {
        child.kill()
      } catch {
        clearTimeout(timer)
        resolve()
      }
    })
    if (process.platform === "win32") {
      await new Promise((resolve) => {
        const killer = spawn("taskkill", ["/pid", String(pid), "/T", "/F"], {
          windowsHide: true,
          stdio: "ignore",
        })
        killer.on("exit", () => resolve())
        killer.on("error", () => resolve())
      })
    }
  }
}

module.exports = { Backend, resolveExe, findFreePort, USERNAME }
