param(
  [string]$Upstream = "",
  [switch]$Web,
  [switch]$Typecheck
)

$ErrorActionPreference = "Stop"
$appRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
if (-not $Upstream) {
  $Upstream = Join-Path $appRoot "..\upstream"
}
$upstreamRoot = Resolve-Path $Upstream
$appDir = Join-Path $upstreamRoot "packages\app"
$patchDir = Join-Path $appRoot "patches"

if (-not (Test-Path (Join-Path $appDir "package.json"))) {
  throw "未找到官方前端：$appDir"
}

$temporary = @(
  "src\entry.desktop.tsx",
  "src\brand\logo.tsx",
  "src\desktop-platform.ts",
  "src\desktop-chrome.css",
  "index.desktop.html",
  "vite.desktop.config.ts"
)

$replacements = @(
  @{
    Name = "桌面菜单社区链接"
    Target = Join-Path $appDir "src\desktop-menu.ts"
    Text = @(
      @{
        From = "https://opencode.ai/docs"
        To = "https://gitcode.com/openharmony-sig/deveco-code"
        Required = $false
      },
      @{
        From = "https://discord.com/invite/opencode"
        To = "https://gitcode.com/openharmony-sig/deveco-code/issues"
        Required = $false
      },
      @{
        From = "https://github.com/anomalyco/opencode/issues/new?template=feature_request.yml"
        To = "https://gitcode.com/openharmony-sig/deveco-code/issues"
        Required = $false
      },
      @{
        From = "https://github.com/anomalyco/opencode/issues/new?template=bug_report.yml"
        To = "https://gitcode.com/openharmony-sig/deveco-code/issues"
        Required = $false
      }
    )
  },
  @{
    Name = "社区主题"
    MergeTheme = Join-Path $patchDir "theme\deveco.json"
    Target = Join-Path $upstreamRoot "packages\ui\src\theme\themes\deveco.json"
  },
  @{
    Name = "设置页主题帮助链接"
    Target = Join-Path $appDir "src\components\settings-general.tsx"
    Text = @(
      @{
        From = "https://opencode.ai/docs/themes/"
        To = "https://gitcode.com/openharmony-sig/deveco-code"
        Required = $false
      }
    )
  },
  @{
    Name = "V2 设置页主题帮助链接"
    Target = Join-Path $appDir "src\components\settings-v2\general.tsx"
    Text = @(
      @{
        From = "https://opencode.ai/docs/themes/"
        To = "https://gitcode.com/openharmony-sig/deveco-code"
        Required = $false
      }
    )
  },
  @{
    Name = "自定义供应商帮助链接"
    Target = Join-Path $appDir "src\components\dialog-custom-provider.tsx"
    Text = @(
      @{
        From = "https://opencode.ai/docs/providers/#custom-provider"
        To = "https://gitcode.com/openharmony-sig/deveco-code"
        Required = $false
      }
    )
  },
  @{
    Name = "新会话品牌字标"
    Target = Join-Path $appDir "src\components\session\session-new-design-view.tsx"
    Text = @(
      @{
        From = 'import type { JSX } from "solid-js"'
        To = "import type { JSX } from `"solid-js`"`nimport { Logo } from `"@opencode-ai/ui/logo`""
        Required = $false
      },
      @{
        From = '<img src="/logo.jpg" alt="DevEco Code" class="h-auto w-full" />'
        To = '<Logo class="h-auto w-full" />'
      }
    )
  },
  @{
    Name = "首页帮助链接"
    Target = Join-Path $appDir "src\pages\home.tsx"
    Text = @(
      @{
        From = "https://opencode.ai/desktop-feedback"
        To = "https://gitcode.com/openharmony-sig/deveco-code/issues"
        Required = $false
      }
    )
  },
  @{
    Name = "错误页帮助链接"
    Target = Join-Path $appDir "src\pages\error.tsx"
    Text = @(
      @{
        From = "https://opencode.ai/desktop-feedback"
        To = "https://gitcode.com/openharmony-sig/deveco-code/issues"
        Required = $false
      }
    )
  },
  @{
    Name = "布局帮助链接"
    Target = Join-Path $appDir "src\pages\layout.tsx"
    Text = @(
      @{
        From = "https://opencode.ai/desktop-feedback"
        To = "https://gitcode.com/openharmony-sig/deveco-code/issues"
        Required = $false
      }
    )
  },
  @{
    Name = "项目头像来源"
    Target = Join-Path $appDir "src\pages\layout\helpers.ts"
    Text = @(
      @{
        From = 'if (id === DEVECO_PROJECT_ID) return "https://opencode.ai/favicon.svg"'
        To = "if (id === DEVECO_PROJECT_ID) return undefined"
        Required = $false
      }
    )
  },
  @{
    Name = "禁用上游变更日志拉取"
    Target = Join-Path $appDir "src\context\highlights.tsx"
    Text = @(
      @{
        From = 'const CHANGELOG_URL = "https://opencode.ai/changelog.json"'
        To = 'const CHANGELOG_URL = ""'
        Required = $false
      },
      @{
        From = @"
    const start = (previous: string) => {
      if (!settings.general.releaseNotes()) {
"@
        To = @"
    const start = (previous: string) => {
      if (!CHANGELOG_URL) {
        markSeen()
        return
      }

      if (!settings.general.releaseNotes()) {
"@
      }
    )
  },
  @{
    Name = "窗口应用菜单品牌"
    Target = Join-Path $appDir "src\components\windows-app-menu.tsx"
    Text = @(
      @{
        From = "DevEco Code menu"
        To = "DevEco Code Community menu"
        Required = $false
      },
      @{
        From = ">DevEco Code</DropdownMenu.GroupLabel>"
        To = ">DevEco Code Community</DropdownMenu.GroupLabel>"
        Required = $false
      }
    )
  },
  @{
    Name = "Web 通知图标"
    Target = Join-Path $appDir "src\entry.tsx"
    Text = @(
      @{
        From = "https://opencode.ai/favicon-96x96-v3.png"
        To = "/favicon-96x96-v3.png"
        Required = $false
      }
    )
  },
  @{
    Name = "主题缓存失效"
    Target = Join-Path $appDir "public\oc-theme-preload.js"
    Text = @(
      @{
        From = 'var key = "opencode-theme-id"'
        To = @"
var key = "opencode-theme-id"
  var cacheVersion = "community-2"
  if (localStorage.getItem("deveco-theme-cache-version") !== cacheVersion) {
    localStorage.removeItem("opencode-theme-css-light")
    localStorage.removeItem("opencode-theme-css-dark")
    localStorage.setItem("deveco-theme-cache-version", cacheVersion)
  }
  var communityTheme = "deveco"
  var communityMarker = "deveco.theme.community.v2"
  if (localStorage.getItem(communityMarker) !== "1") {
    var currentTheme = localStorage.getItem(key)
    if (!currentTheme || currentTheme === "oc-1" || currentTheme === "oc-2" || currentTheme === "opencode") {
      localStorage.setItem(key, communityTheme)
    }
    localStorage.setItem(communityMarker, "1")
  }
"@
      },
      @{
        From = 'var themeId = localStorage.getItem(key) || "oc-2"'
        To = 'var themeId = localStorage.getItem(key) || "deveco"'
      },
      @{
        From = 'isDark ? "#131010" : "#F8F7F7"'
        To = 'isDark ? "#0e1116" : "#f7f5f0"'
        Required = $false
      }
    )
  },
  @{
    Name = "社区默认主题"
    Target = Join-Path $appDir "src\app.tsx"
    Text = @(
      @{
        From = @"
      <ThemeProvider
        onThemeApplied={(_, mode) => {
"@
        To = @"
      <ThemeProvider
        defaultTheme="deveco"
        onThemeApplied={(_, mode) => {
"@
      }
    )
  },
  @{
    Name = "模型默认精简"
    Target = Join-Path $appDir "src\context\models.tsx"
    Text = @(
      @{
        From = 'import { createStore } from "solid-js/store"'
        To = 'import { createStore, produce } from "solid-js/store"'
      },
      @{
        From = @'
    const latestSet = createMemo(() => new Set(latest().map((x) => modelKey(x))))

    const visibility = createMemo(() => {
'@
        To = @'
    const latestSet = createMemo(() => new Set(latest().map((x) => modelKey(x))))

    const recentSet = createMemo(() => new Set(store.recent.map((x) => modelKey(x))))

    const defaultSet = createMemo(() => {
      const defaults = providers.default()
      return new Set(
        providers.connected().flatMap((provider) => {
          const modelID = defaults[provider.id]
          if (!modelID) return []
          return [modelKey({ providerID: provider.id, modelID })]
        }),
      )
    })

    const visibility = createMemo(() => {
'@
      },
      @{
        From = @'
      if (latestSet().has(key)) return true
      const date = release().get(key)
      if (!date?.isValid) return true
      return false
'@
        To = @'
      if (latestSet().has(key)) return true
      if (recentSet().has(key)) return true
      if (defaultSet().has(key)) return true
      return false
'@
      },
      @{
        From = @'
      setStore("user", store.user.length, { ...model, visibility: state })
    }

    const visible = (model: ModelKey) => {
'@
        To = @'
      setStore("user", store.user.length, { ...model, visibility: state })
    }

    function updateMany(models: ModelKey[], state: Visibility) {
      if (models.length === 0) return
      setStore(
        "user",
        produce((user) => {
          const index = new Map(user.map((item, position) => [modelKey(item), position]))
          for (const model of models) {
            const key = modelKey(model)
            const position = index.get(key)
            if (position !== undefined) {
              user[position] = { ...user[position], visibility: state }
              continue
            }
            index.set(key, user.length)
            user.push({ ...model, visibility: state })
          }
        }),
      )
    }

    const visible = (model: ModelKey) => {
'@
      },
      @{
        From = @'
      visible,
      setVisibility,
      recent: {
'@
        To = @'
      visible,
      setVisibility,
      setManyVisibility: (models: ModelKey[], state: boolean) => updateMany(models, state ? "show" : "hide"),
      recent: {
'@
      }
    )
  },
  @{
    Name = "新会话路由防重复"
    Target = Join-Path $appDir "src\app.tsx"
    Text = @(
      @{
        From = @'
    createEffect(() => {
      if (!settings.general.newLayoutDesigns()) return
      if (params.id || search.draftId) return
      if (!tabs.ready() || !sdk().directory) return
      tabs.newDraft({ server: server.key, directory: sdk().directory }, search.prompt)
    })
'@
        To = @'
    let creatingDraft = false
    createEffect(() => {
      if (creatingDraft) return
      if (!settings.general.newLayoutDesigns()) return
      if (params.id || search.draftId) return
      if (!tabs.ready() || !sdk().directory) return
      creatingDraft = true
      tabs.newDraft({ server: server.key, directory: sdk().directory }, search.prompt)
    })
'@
      }
    )
  },
  @{
    Name = "供应商缓存后台刷新"
    Target = Join-Path $appDir "src\app.tsx"
    Text = @(
      @{
        From = @'
function QueryProvider(props: ParentProps) {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnReconnect: false,
        refetchOnMount: false,
        refetchOnWindowFocus: false,
      },
    },
  })
  return <QueryClientProvider client={client}>{props.children}</QueryClientProvider>
}
'@
        To = @'
function QueryProvider(props: ParentProps) {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnReconnect: false,
        refetchOnMount: false,
        refetchOnWindowFocus: false,
      },
    },
  })
  const refreshProviders = () => {
    void client.refetchQueries({
      predicate: (query) => Array.isArray(query.queryKey) && query.queryKey.includes("providers"),
    })
  }
  window.addEventListener("deveco:provider-cache-refreshed", refreshProviders)
  onCleanup(() => window.removeEventListener("deveco:provider-cache-refreshed", refreshProviders))
  return <QueryClientProvider client={client}>{props.children}</QueryClientProvider>
}
'@
      }
    )
  },
  @{
    Name = "模型选择器增强"
    Target = Join-Path $appDir "src\components\dialog-select-model.tsx"
    Text = @(
      @{
        From = 'import { Component, ComponentProps, createMemo, JSX, Show, ValidComponent } from "solid-js"'
        To = 'import { Component, ComponentProps, createSignal, JSX, Show, ValidComponent } from "solid-js"'
      },
      @{
        From = @'
const isFree = (provider: string, cost: { input: number } | undefined) =>
  provider === "opencode" && (!cost || cost.input === 0)
'@
        To = @'
const isFree = (provider: string, cost: { input: number } | undefined) =>
  provider === "opencode" && (!cost || cost.input === 0)

const allModelsLabel = (locale: string, enabledOnly: boolean) => {
  if (locale === "zht") return enabledOnly ? "只看已啟用" : "全部模型"
  if (locale === "zh") return enabledOnly ? "只看已启用" : "全部模型"
  return enabledOnly ? "Enabled only" : "All models"
}
'@
      },
      @{
        From = @'
  action?: JSX.Element
  model?: ModelState
}> = (props) => {
'@
        To = @'
  action?: JSX.Element
  model?: ModelState
  all?: boolean
}> = (props) => {
'@
      },
      @{
        From = @'
  const models = createMemo(() =>
    model
      .list()
      .filter((m) => model.visible({ modelID: m.id, providerID: m.provider.id }))
      .filter((m) => (props.provider ? m.provider.id === props.provider : true)),
  )
'@
        To = @'
  const models = (filter: string) => {
    const items = model.list().filter((m) => (props.provider ? m.provider.id === props.provider : true))
    if (filter.trim() || props.all) return items
    return items.filter((m) => model.visible({ modelID: m.id, providerID: m.provider.id }))
  }
'@
      },
      @{
        From = @'
  }>({
    open: false,
    dismiss: null,
  })
  const dialog = useDialog()
'@
        To = @'
  }>({
    open: false,
    dismiss: null,
  })
  const [showAll, setShowAll] = createSignal(false)
  const dialog = useDialog()
'@
      },
      @{
        From = @'
  const handleManage = () => {
    close("manage")
    void import("./dialog-manage-models").then((x) => {
      dialog.show(() => <x.DialogManageModels />)
    })
  }

  const handleConnectProvider = () => {
    close("provider")
    void import("./dialog-select-provider").then((x) => {
      dialog.show(() => <x.DialogSelectProvider />)
    })
  }
'@
        To = @'
  const showDialog = (open: () => void) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(open)
    })
  }

  const handleManage = () => {
    close("manage")
    void import("./dialog-manage-models").then((x) => {
      showDialog(() => dialog.show(() => <x.DialogManageModels />))
    })
  }

  const handleConnectProvider = () => {
    close("provider")
    void import("./dialog-select-provider").then((x) => {
      showDialog(() => dialog.show(() => <x.DialogSelectProvider />))
    })
  }
'@
      },
      @{
        From = @'
            if (dismiss === "outside") event.preventDefault()
            if (dismiss === "escape" || dismiss === "select") {
'@
        To = @'
            if (dismiss === "outside" || dismiss === "manage" || dismiss === "provider") event.preventDefault()
            if (dismiss === "escape" || dismiss === "select") {
'@
      }
    )
  },
  @{
    Name = "模型选择器入口"
    Target = Join-Path $appDir "src\components\dialog-select-model.tsx"
    Text = @(
      @{
        From = @'
                <Tooltip placement="top" value={language.t("dialog.model.manage")}>
                  <IconButton
                    icon="sliders"
                    variant="ghost"
                    iconSize="normal"
                    class="size-6"
                    aria-label={language.t("dialog.model.manage")}
                    onClick={handleManage}
                  />
                </Tooltip>
'@
        To = ""
      },
      @{
        From = @'
          <ModelList
            provider={props.provider}
            model={props.model}
            onSelect={() => close("select")}
            class="p-1"
'@
        To = @'
          <ModelList
            provider={props.provider}
            model={props.model}
            all={showAll()}
            onSelect={() => close("select")}
            class="p-1"
'@
      },
      @{
        From = @'
              </div>
            }
          />
        </Kobalte.Content>
'@
        To = @'
              </div>
            }
          />
          <div class="mx-1 mt-1 flex shrink-0 items-center justify-between gap-1 border-t border-border-base pt-1">
            <Button
              variant="ghost"
              size="small"
              class="h-7 min-w-0 px-2 text-12-regular"
              data-action="prompt-model-all"
              aria-label={allModelsLabel(language.locale(), showAll())}
              onClick={() => setShowAll((value) => !value)}
            >
              {allModelsLabel(language.locale(), showAll())}
            </Button>
            <Button
              variant="ghost"
              size="small"
              class="h-7 min-w-0 px-2 text-12-regular"
              data-action="prompt-model-manage"
              aria-label={language.t("dialog.model.manage")}
              onClick={handleManage}
            >
              {language.t("dialog.model.manage")}
            </Button>
          </div>
        </Kobalte.Content>
'@
      },
      @{
        From = @'
export const DialogSelectModel: Component<{ provider?: string; model?: ModelState }> = (props) => {
  const dialog = useDialog()
  const language = useLanguage()
'@
        To = @'
export const DialogSelectModel: Component<{ provider?: string; model?: ModelState }> = (props) => {
  const dialog = useDialog()
  const language = useLanguage()
  const [showAll, setShowAll] = createSignal(false)
'@
      },
      @{
        From = '<ModelList provider={props.provider} model={props.model} onSelect={() => dialog.close()} />'
        To = '<ModelList provider={props.provider} model={props.model} all={showAll()} onSelect={() => dialog.close()} />'
      },
      @{
        From = @'
      <Button variant="ghost" class="ml-3 mt-5 mb-6 text-text-base self-start" onClick={manage}>
        {language.t("dialog.model.manage")}
      </Button>
'@
        To = @'
      <div class="ml-3 mt-5 mb-6 flex items-center gap-2 self-start">
        <Button variant="ghost" class="text-text-base" onClick={manage}>
          {language.t("dialog.model.manage")}
        </Button>
        <Button
          variant="ghost"
          class="text-text-base"
          data-action="dialog-model-all"
          onClick={() => setShowAll((value) => !value)}
        >
          {allModelsLabel(language.locale(), showAll())}
        </Button>
      </div>
'@
      }
    )
  },
  @{
    Name = "管理模型批量切换"
    Target = Join-Path $appDir "src\components\dialog-manage-models.tsx"
    Text = @(
      @{
        From = @'
  const setProviderVisibility = (providerID: string, checked: boolean) => {
    providerList(providerID).forEach((x) => {
      local.model.setVisibility({ modelID: x.id, providerID: x.provider.id }, checked)
    })
  }
'@
        To = @'
  const setProviderVisibility = (providerID: string, checked: boolean) => {
    local.model.setManyVisibility(
      providerList(providerID).map((x) => ({ modelID: x.id, providerID: x.provider.id })),
      checked,
    )
  }
'@
      }
    )
  },
  @{
    Name = "本地模型批量可见性"
    Target = Join-Path $appDir "src\context\local.tsx"
    Text = @(
      @{
        From = @'
      setVisibility(item: ModelKey, visible: boolean) {
        models.setVisibility(item, visible)
      },
      variant: {
'@
        To = @'
      setVisibility(item: ModelKey, visible: boolean) {
        models.setVisibility(item, visible)
      },
      setManyVisibility(items: ModelKey[], visible: boolean) {
        models.setManyVisibility(items, visible)
      },
      variant: {
'@
      }
    )
  },
  @{
    Name = "新建会话唯一草稿"
    Target = Join-Path $appDir "src\components\titlebar.tsx"
    Text = @(
      @{
        From = @'
import { base64Encode } from "@opencode-ai/core/util/encode"
'@
        To = ""
      },
      @{
        From = @'
            const newSessionHref = () => {
              if (params.dir) return `/${params.dir}/session`

              const project = layout.projects.list()[0]
              if (!project) return "/"

              return `/${base64Encode(project.worktree)}/session`
            }

'@
        To = ""
      },
      @{
        From = @'
            const openNewTab = () => navigate(newSessionHref())
'@
        To = @'
            const openNewTab = () => {
              if (!tabs.ready()) return
              const route = layout.route()
              if (route.type === "draft") {
                const draft = tabsStore.find((item) => item.type === "draft" && item.draftID === route.draftID)
                if (draft?.type === "draft") {
                  tabsStoreActions.newDraft({
                    server: draft.server,
                    directory: draft.directory,
                    worktree: draft.worktree,
                  })
                  return
                }
              }
              if (route.type === "session" || route.type === "dir-new-sesssion") {
                tabsStoreActions.newDraft({ server: route.server ?? server.key, directory: route.dir })
                return
              }
              const project = layout.projects.list()[0]
              if (!project) {
                navigate("/")
                return
              }
              tabsStoreActions.newDraft({ server: server.key, directory: project.worktree })
            }
'@
      },
      @{
        From = @'
                    icon={<IconV2 name="plus" />}
                    as="a"
                    href={newSessionHref()}
                    aria-label={language.t("command.session.new")}
'@
        To = @'
                    icon={<IconV2 name="plus" />}
                    onClick={openNewTab}
                    disabled={!tabs.ready()}
                    aria-label={language.t("command.session.new")}
'@
      }
    )
  },
  @{
    Name = "模型按钮加载占位（经典布局）"
    Target = Join-Path $appDir "src\components\prompt-input.tsx"
    Text = @(
      @{
        From = @'
                    <Show when={!providersLoading()}>
                      <Show when={store.mode !== "shell"}>
'@
        To = @'
                    <Show
                      when={!providersLoading()}
                      fallback={
                        <Show when={store.mode !== "shell"}>
                          <Button
                            data-action="prompt-model"
                            as="div"
                            variant="ghost"
                            size="normal"
                            class="min-w-0 max-w-[220px] text-13-regular text-text-base opacity-60"
                            style={control()}
                            disabled
                          >
                            <span class="truncate">{language.t("dialog.model.select.title")}</span>
                            <Icon name="chevron-down" size="small" class="shrink-0" />
                          </Button>
                        </Show>
                      }
                    >
                      <Show when={store.mode !== "shell"}>
'@
      }
    )
  },
  @{
    Name = "模型按钮加载占位（新布局）"
    Target = Join-Path $appDir "src\components\prompt-input.tsx"
    Text = @(
      @{
        From = @'
function ComposerModelControl(props: { state: ComposerModelControlState }) {
  return (
    <Show when={!props.state.loading}>
'@
        To = @'
function ComposerModelControl(props: { state: ComposerModelControlState }) {
  return (
    <Show
      when={!props.state.loading}
      fallback={
        <TooltipKeybind placement="top" gutter={4} title={props.state.title} keybind={props.state.keybind}>
          <Button
            data-action="prompt-model"
            as="div"
            variant="ghost"
            size="normal"
            class="min-w-0 max-w-[220px] justify-start text-[13px] font-[440] leading-5 text-v2-text-text-faint opacity-60"
            style={props.state.style}
            disabled
          >
            <span class="truncate">{props.state.modelName}</span>
            <Icon name="chevron-down" size="small" class="shrink-0 text-v2-icon-icon-muted" />
          </Button>
        </TooltipKeybind>
      }
    >
'@
      }
    )
  },
  @{
    Name = "Provider 不阻塞首屏"
    Target = Join-Path $appDir "src\context\global-sync\bootstrap.ts"
    Text = @(
      @{
        From = @'
  const slow = [
    () => input.queryClient.fetchQuery(loadGlobalConfigQuery(input.scope, input.serverSDK)),
    () => input.queryClient.fetchQuery(loadProvidersQuery(input.scope, null, input.serverSDK)),
    () => input.queryClient.fetchQuery(loadPathQuery(input.scope, null, input.serverSDK)),
    () =>
      input.queryClient
        .fetchQuery(loadProjectsQuery(input.scope, input.serverSDK))
        .then((data) => input.setGlobalStore("project", data)),
  ]
  await runAll(slow)
'@
        To = @'
  const slow = [
    () => input.queryClient.fetchQuery(loadGlobalConfigQuery(input.scope, input.serverSDK)),
    () => input.queryClient.fetchQuery(loadPathQuery(input.scope, null, input.serverSDK)),
    () =>
      input.queryClient
        .fetchQuery(loadProjectsQuery(input.scope, input.serverSDK))
        .then((data) => input.setGlobalStore("project", data)),
  ]
  void input.queryClient.fetchQuery(loadProvidersQuery(input.scope, null, input.serverSDK)).catch(() => {})
  await runAll(slow)
'@
      }
    )
  }
)

$backups = @{}
foreach ($item in $replacements) {
  if ($item.Source -and -not (Test-Path -LiteralPath $item.Source)) {
    throw "缺少补丁文件：$($item.Source)"
  }
  if ($item.MergeTheme -and -not (Test-Path -LiteralPath $item.MergeTheme)) {
    throw "缺少主题补丁：$($item.MergeTheme)"
  }
  if (-not (Test-Path -LiteralPath $item.Target)) {
    throw "未找到上游目标文件：$($item.Target)"
  }
  $backups[$item.Target] = [System.IO.File]::ReadAllBytes($item.Target)
}

function Remove-Temporary {
  foreach ($name in $temporary) {
    $file = Join-Path $appDir $name
    $parent = Split-Path -Parent $file
    if (-not (Test-Path -LiteralPath $parent)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
    if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file -Force }
  }
}

function Restore-Replacements {
  foreach ($item in $replacements) {
    [System.IO.File]::WriteAllBytes($item.Target, $backups[$item.Target])
  }
}

try {
  Remove-Temporary
  foreach ($name in $temporary) {
    $source = Join-Path $patchDir $name
    $target = Join-Path $appDir $name
    $parent = Split-Path -Parent $target
    if (-not (Test-Path -LiteralPath $parent)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
    Copy-Item -LiteralPath $source -Destination $target -Force
  }
  foreach ($item in $replacements) {
    if ($item.Source) {
      [System.IO.File]::WriteAllBytes($item.Target, [System.IO.File]::ReadAllBytes($item.Source))
    }
    elseif ($item.MergeTheme) {
      $mergeScript = Join-Path $PSScriptRoot "apply-theme-patch.mjs"
      & node $mergeScript $item.Target $item.MergeTheme
      if ($LASTEXITCODE -ne 0) { throw "主题合并失败：$($item.Name)" }
    }
    else {
      $text = [System.IO.File]::ReadAllText($item.Target)
      $text = $text.Replace("`r`n", "`n")
      foreach ($replacement in $item.Text) {
        $from = $replacement.From.Replace("`r`n", "`n")
        $to = $replacement.To.Replace("`r`n", "`n")
        $required = $true
        if ($null -ne $replacement.Required) { $required = [bool]$replacement.Required }
        if (-not $text.Contains($from)) {
          if ($required) {
            throw "补丁目标已变化，未找到文本：$($item.Name) -> $from"
          }
          Write-Warning "跳过可选补丁 $($item.Name)：未找到锚点"
          continue
        }
        $text = $text.Replace($from, $to)
      }
      [System.IO.File]::WriteAllText($item.Target, $text, [System.Text.UTF8Encoding]::new($false))
    }
    Write-Host "已注入$($item.Name)：$($item.Target)"
  }

  if ($Typecheck) {
    $tsgo = Join-Path $appDir "node_modules\.bin\tsgo.exe"
    if (-not (Test-Path -LiteralPath $tsgo)) { throw "未找到 tsgo：$tsgo" }
    Push-Location $appDir
    try {
      & $tsgo -b
      if ($LASTEXITCODE -ne 0) { throw "TypeScript 检查失败（退出码 $LASTEXITCODE）" }
    }
    finally {
      Pop-Location
    }
  }

  Push-Location $appDir
  try {
    $viteEntry = Join-Path $appDir "node_modules\vite\bin\vite.js"
    if (Test-Path -LiteralPath $viteEntry) {
      & node $viteEntry build --config vite.desktop.config.ts
    } else {
      & npx --no-install vite build --config vite.desktop.config.ts
    }
    if ($LASTEXITCODE -ne 0) { throw "桌面 UI 构建失败（退出码 $LASTEXITCODE）" }
  }
  finally {
    Pop-Location
  }

  $built = Join-Path $appRoot "ui\index.desktop.html"
  $index = Join-Path $appRoot "ui\index.html"
  if (Test-Path -LiteralPath $built) {
    Move-Item -LiteralPath $built -Destination $index -Force
  }
  if (-not (Test-Path -LiteralPath $index)) { throw "构建产物缺少 app\ui\index.html" }

  $assets = Join-Path $appRoot "ui\assets\*.js"
  $forbidden = @(
    "opencode.ai/docs",
    "discord.com/invite/opencode",
    "anomalyco/opencode/issues",
    "opencode.ai/changelog.json",
    "opencode.ai/desktop-feedback"
  )
  foreach ($pattern in $forbidden) {
    if (Select-String -Path $assets -Pattern $pattern -SimpleMatch -Quiet) {
      throw "构建产物仍包含上游品牌链接：$pattern"
    }
  }
  if (-not (Get-Content -LiteralPath $index -Raw).Contains("DevEco Code Community")) {
    throw "构建产物标题未包含社区品牌。"
  }
  if (-not (Select-String -Path $assets -Pattern "CODE COMMUNITY" -SimpleMatch -Quiet)) {
    throw "构建产物未包含社区 Logo。"
  }
  $preload = Join-Path $appRoot "ui\oc-theme-preload.js"
  if (-not (Test-Path -LiteralPath $preload) -or -not (Get-Content -LiteralPath $preload -Raw).Contains("deveco-theme-cache-version")) {
    throw "构建产物缺少主题缓存失效标记。"
  }
  if (-not (Get-Content -LiteralPath $preload -Raw).Contains('communityMarker = "deveco.theme.community.v2"')) {
    throw "构建产物缺少社区主题迁移标记。"
  }

  Write-Host "桌面 UI 已构建：$index"
}
finally {
  Restore-Replacements
  Remove-Temporary
}
