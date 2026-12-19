import type { Platform } from "@/context/platform"
import { handleNotificationClick } from "@/utils/notification-click"

type BridgeFile = {
  name: string
  mime: string
  data: Uint8Array
}

type BridgeInfo = {
  url: string
  appVersion: string
  os: "macos" | "windows" | "linux"
  zoom: number
  pinchZoom: boolean
}

type DevecoBridge = {
  info(): Promise<BridgeInfo>
  openExtensions(): Promise<void>
  accountStatus(): Promise<{
    ok: boolean
    loggedIn: boolean
    type?: string | null
    isRealName?: boolean
    error?: string
  }>
  accountLogin(): Promise<{
    ok: boolean
    loggedIn?: boolean
    canceled?: boolean
    busy?: boolean
    isRealName?: boolean
    refreshed?: boolean
    error?: string
  }>
  accountCancel(): Promise<{ ok: boolean; canceled?: boolean; error?: string }>
  onAccountChanged(callback: (status: unknown) => void): () => void
  openLink(url: string): Promise<void>
  restart(): Promise<void>
  notify(title: string, description?: string, href?: string): Promise<void>
  openDirectoryPickerDialog(opts?: { title?: string; multiple?: boolean }): Promise<string | string[] | null>
  pickAttachments(opts?: {
    title?: string
    multiple?: boolean
    accept?: string[]
    extensions?: string[]
    defaultPath?: string
  }): Promise<Array<{ path: string; name: string; mime: string }>>
  readPickedFile(path: string): Promise<BridgeFile | null>
  getPathForFile(file: File): string
  saveFilePickerDialog(opts?: { title?: string; defaultPath?: string }): Promise<string | null>
  openPath(path: string, app?: string): Promise<void>
  checkAppExists(app: string): Promise<boolean>
  readClipboardImage(): Promise<BridgeFile | null>
  exportDebugLogs(): Promise<string>
  recordFatalRendererError(payload: unknown): Promise<void>
  getPinchZoomEnabled(): Promise<boolean>
  setPinchZoomEnabled(enabled: boolean): Promise<void>
  runDesktopMenuAction(action: string): Promise<void>
  onZoomChanged(callback: (zoom: number) => void): () => void
  onNotificationClick(callback: (href: string) => void): () => void
  extensions: {
    context(): Promise<{ project: string | null; globalConfigDir: string; version: string }>
    pickProject(): Promise<string | null>
    request(input: {
      method: string
      path: string
      scope?: "global" | "project"
      body?: unknown
      project?: string | null
      timeout?: number
    }): Promise<unknown>
    listPlugins(project?: string | null): Promise<
      Array<{ spec: string; options: unknown; scope: "global" | "project"; file: string }>
    >
    installPlugin(input: {
      module: string
      scope: "global" | "project"
      force?: boolean
    }): Promise<{ ok: boolean; output: string }>
    deletePlugin(input: {
      spec: string
      scope: "global" | "project"
    }): Promise<{ ok: boolean; removed: number; output: string }>
    refreshService(): Promise<boolean>
    restartService(): Promise<void>
    pickSkillDirectory(): Promise<string | null>
    inspectSkill(path: string): Promise<{ name: string; description: string; path: string }>
    installSkill(input: {
      source: string
      scope: "global" | "project"
      overwrite?: boolean
    }): Promise<{ name: string; target: string }>
    deleteSkill(input: { location: string; scope: "global" | "project" }): Promise<{ ok: boolean }>
    openPath(path: string): Promise<void>
    openConfig(scope: "global" | "project"): Promise<void>
  }
}

declare global {
  interface Window {
    deveco: DevecoBridge
  }
}

export function createDesktopPlatform(info: BridgeInfo, zoom: (value: number) => void): Platform {
  const bridge = window.deveco
  const picked = new WeakMap<File, string>()
  const fileFrom = (input: BridgeFile): File => {
    const bytes = input.data instanceof Uint8Array ? input.data : new Uint8Array(input.data as ArrayBuffer)
    return new File([bytes as unknown as BlobPart], input.name, { type: input.mime || "application/octet-stream" })
  }

  return {
    platform: "desktop",
    os: info.os,
    version: info.appVersion,
    openLink: (url) => {
      void bridge.openLink(url)
    },
    openPath: (path, app) => bridge.openPath(path, app),
    restart: () => bridge.restart(),
    back: () => window.history.back(),
    forward: () => window.history.forward(),
    notify: (title, description, href) => bridge.notify(title, description, href),
    openDirectoryPickerDialog: (opts) => bridge.openDirectoryPickerDialog(opts),
    openAttachmentPickerDialog: async (opts, onFile) => {
      const files = await bridge.pickAttachments(opts)
      for (const entry of files) {
        const data = await bridge.readPickedFile(entry.path)
        if (!data) continue
        const file = fileFrom(data)
        picked.set(file, entry.path)
        await onFile(file)
      }
    },
    getPathForFile: (file) => {
      try {
        return bridge.getPathForFile(file) || picked.get(file) || ""
      } catch {
        return picked.get(file) || ""
      }
    },
    saveFilePickerDialog: (opts) => bridge.saveFilePickerDialog(opts),
    webviewZoom: () => info.zoom,
    getPinchZoomEnabled: () => bridge.getPinchZoomEnabled(),
    setPinchZoomEnabled: (enabled) => bridge.setPinchZoomEnabled(enabled),
    runDesktopMenuAction: (action) => bridge.runDesktopMenuAction(action),
    checkAppExists: (name) => bridge.checkAppExists(name),
    readClipboardImage: async () => {
      const data = await bridge.readClipboardImage()
      if (!data) return null
      const file = fileFrom(data)
      if (data.name === "clipboard.png") picked.delete(file)
      return file
    },
    exportDebugLogs: () => bridge.exportDebugLogs(),
    recordFatalRendererError: (payload) => bridge.recordFatalRendererError(payload),
  }
}

export function connectDesktopEvents() {
  const bridge = window.deveco
  bridge.onNotificationClick((href) => handleNotificationClick(href))
  return {
    zoom: bridge.onZoomChanged,
  }
}
