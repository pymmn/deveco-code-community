# DevEco Code Workbench

[![Release](https://img.shields.io/github/v/release/pymmn/deveco-code-workbench?display_name=release)](https://github.com/pymmn/deveco-code-workbench/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64-0078D4.svg)](#下载)
[![Status](https://img.shields.io/badge/status-open--source%20preview-orange.svg)](ROADMAP.md)

> **Independent open-source project.** DevEco Code Workbench 是独立的桌面与 WebUI 工作台，不是华为官方产品，也不隶属于 DevEco Code 上游维护者或华为。项目只复用上游运行时与 SolidJS 前端，不暗示任何官方认证、合作或背书。

> **Rename notice.** The project was published as **DevEco Code Community
> Desktop** through `v0.1.5`. It is now **DevEco Code Workbench**. An interim
> name, **Tessera Workbench**, appeared briefly in the repository but was never
> shipped as a release. The `v0.1.5` tag, binary names, UI branding, and hashes
> remain historical and were not silently replaced.

**English at a glance:** An independent open-source desktop and WebUI wrapper
for the upstream DevEco Code runtime, with an upstream-following build, a
hardened Electron bridge, in-app HUAWEI ID login, and a modular MCP / Skill /
Plugin extension center.

![DevEco Code Workbench](docs/assets/deveco-code-workbench.png)

## 下载

当前公开版本：**0.1.5**，Windows 10/11 x64。

| 下载 | 适用场景 |
| --- | --- |
| [安装版](https://github.com/pymmn/deveco-code-workbench/releases/download/v0.1.5/DevEco.Code-0.1.5-x64.exe) | 需要开始菜单、桌面快捷方式和卸载入口 |
| [便携版](https://github.com/pymmn/deveco-code-workbench/releases/download/v0.1.5/DevEco.Code-0.1.5-portable.exe) | 不想安装，直接运行体验 |
| [校验值](https://github.com/pymmn/deveco-code-workbench/releases/download/v0.1.5/SHA256SUMS.txt) | 下载后核对文件完整性 |
| [法律声明包](https://github.com/pymmn/deveco-code-workbench/releases/download/v0.1.5/deveco-code-community-0.1.5-legal.zip) | LICENSE、NOTICE、商标与第三方归属 |
| [SBOM](https://github.com/pymmn/deveco-code-workbench/releases/download/v0.1.5/sbom.spdx.json) | 软件物料清单 |

`v0.1.5` 的二进制、文件名和界面品牌均产生于重命名之前，因此仍显示旧名称；
这不是又一次静默改名。后续源码构建和下一次发布使用 **DevEco Code Workbench**。

安装版和便携版都已包含官方运行时。下载后建议先核对：

```powershell
Get-FileHash '.\DevEco.Code-0.1.5-portable.exe' -Algorithm SHA256
```

期望值：

```text
9A52D97B2A3761C116DE62FE9E63EBAC7FC94C0308617F5AFBD1F07808BF179F
```

当前构建**未代码签名**，Windows SmartScreen 可能显示“未知发布者”。SHA-256
只能证明文件与发布页一致，不能替代发布者身份认证。需要可验证发布者身份时，
请等待签名版本或从源码构建。

> 本文中的“上游/官方”仅用于说明技术来源，不代表本项目获得官方认证或合作身份。

## 项目定位

- **Desktop**：Electron 窗口加载官方 SolidJS UI，提供目录选择、文件拖放、通知、缩放、菜单、托盘、日志导出等原生能力。
- **WebUI**：启动官方 `deveco serve`，在系统浏览器中打开同一套官方 Web 界面。
- **扩展中心**：独立窗口管理 MCP、Skill、Plugin，并通过内置精选目录与本地注册表发现扩展；所有变更都写入本地配置并交由上游运行时加载。
- **跟随上游**：上游源码保持在 `upstream/`，桌面适配集中在 `app/patches/`，每次构建临时注入、构建后清理，不向上游提交补丁。

## 名称与历史

项目现名为 **DevEco Code Workbench**。名称中的 “DevEco Code” 只用于说明
封装的上游运行时与兼容对象；“Workbench”表示桌面端与 WebUI 共用、可自由拼接
MCP、Skill 与 Plugin 的工作台。项目是独立的非官方开源项目，不代表华为、DevEco
Code 上游维护者或任何官方渠道，也不暗示认证、合作或背书。

历史发布保留原名以便审计：

- `v0.1.5` 及更早版本仍以 **DevEco Code Community Desktop** 发布；
- 仓库曾短暂使用 **Tessera Workbench** 作为过渡名，该名称没有对应任何发布；
- 已有标签、资产文件名、哈希和发布说明不会被覆盖；
- 旧 GitHub 地址会重定向到 `pymmn/deveco-code-workbench`；
- `DevEco Code` 仅用于事实性描述上游运行时、官方 SolidJS UI 与兼容关系。

## 版本与发布

| 版本 | 日期 | 状态 | 重点 |
| --- | --- | --- | --- |
| 0.1.5 | 2026-12-19 | 当前公开版 | 应用内华为账号登录、完整打包验收 |
| 0.1.4 | 2026-12-18 | 历史版本 | 启动、模型管理、扩展中心修复 |
| 0.1.3 | - | 未发布 | 版本号跳过，无安装包 |
| 0.1.2 | 2026-12-17 | 历史版本 | 性能、发现页、精选目录 |
| 0.1.1 | 2026-12-16 | 历史版本 | 社区视觉与标题栏入口 |
| 0.1.0 | 2026-12-15 | 历史版本 | 初始 Desktop / WebUI 封装 |

- [更新日志](CHANGELOG.md)
- [历史版本、文件大小与 SHA-256](docs/RELEASE-HISTORY.md)
- [0.1.5 发布说明](docs/releases/v0.1.5.md)
- [版本策略](VERSIONING.md)

首个公开仓库版本为 0.1.5。0.1.0、0.1.1、0.1.2、0.1.4 是公开前的真实开发构建；
0.1.3 未发布。历史记录保留大小和哈希，但不把旧快照伪造成新的 Git 提交历史。

## 目录结构

```text
deveco-code-workbench/
├─ upstream/                    官方源码（bootstrap 拉取，独立 Git 仓库）
├─ scripts/bootstrap.ps1        拉取上游、校验运行时、构建 UI
├─ app/
│  ├─ src/main/                 Electron 主进程
│  │  ├─ index.js               窗口、生命周期、IPC、smoke、WebUI
│  │  ├─ backend.js             启动并守护 deveco serve
│  │  ├─ account.js             官方华为账号 OAuth 桥接
│  │  ├─ extensions.js          MCP / Skill / Plugin 后端
│  │  ├─ registry.js            精选目录与本地注册表
│  │  ├─ protocol.js            oc://renderer 与 oc://extensions
│  │  ├─ security.js            CSP、导航与权限限制
│  │  ├─ menu.js                中文应用菜单
│  │  ├─ settings.js            窗口尺寸、主题、最近目录
│  │  └─ profile.js             旧配置目录的安全迁移
│  ├─ patches/                  桌面入口、平台桥接、Vite 配置
│  ├─ ui/                       官方 SolidJS UI 构建产物
│  ├─ extensions/               独立扩展中心（HTML/CSS/DOM）
│  │  └─ registry/
│  │     ├─ catalog.json        MCP / Plugin 精选目录
│  │     └─ skills.json         锁定 commit 的精选 Skill
│  ├─ vendor/runtime/           官方运行时（bootstrap 下载，不进 Git）
│  └─ scripts/sync-upstream.ps1 构建官方 UI 并清理临时补丁
├─ docs/                        架构、安全、合规、发布与历史
├─ third_party/deveco-code/     上游许可与 NOTICE
└─ outputs/                     本地构建产物（不进 Git）
```

## 从源码构建

### 环境要求

- Windows 10/11 x64
- Node.js 22 或更高版本
- Bun 1.4.2+（源码构建官方 UI 时使用）
- Git 与 PowerShell 5.1+（推荐 PowerShell 7）
- 仅重建官方 UI 时需要 `upstream/packages/app` 的依赖

```powershell
git clone https://github.com/pymmn/deveco-code-workbench.git
cd deveco-code-workbench
pwsh -NoProfile -File scripts/bootstrap.ps1
cd app
npm start
```

`bootstrap.ps1` 会校验运行时 SHA-256、拉取发布时记录的 upstream commit、安装依赖
并构建官方 UI。它不会把 `upstream/` 或运行时提交进源码仓库。

### Desktop

```powershell
npm start
```

桌面模式会：

1. 在回环地址上启动随包的 `deveco serve`，随机端口、随机 Basic Auth 密码。
2. 通过 `oc://renderer/` 加载 `app/ui` 中的官方 SolidJS UI。
3. 注入最小化 `window.deveco` 桌面桥接，不修改官方路由和状态管理。

快捷键：`Ctrl+Shift+E` 打开扩展中心，`Ctrl+O` 打开项目，`Ctrl+Shift+N` 新建窗口。

主窗口右上角常驻“扩展中心”按钮，并带“发现”徽标；点击后默认进入“发现扩展”。扩展中心左侧导航固定为“发现扩展 → MCP 服务 → Skills → Plugins”，首次打开不会先落在 MCP 页面。

桌面端首次启动会把官方 `general.showReasoningSummaries` 迁移为开启，之后可在“设置 → 通用 → 显示推理摘要”中自行关闭。它只展示供应商实际返回的 reasoning summary，不会、也不能补出模型未提供的隐藏思维链；如果时间线仍没有摘要，通常是当前模型或供应商没有返回 summary。

### WebUI

```powershell
npm run webui
```

WebUI 只监听 `127.0.0.1`，启动后自动用默认浏览器打开。扩展中心仍可通过托盘菜单或第二次启动 `--webui` 打开。WebUI 模式为本地回环、无 Basic Auth 的既定场景，**不要将端口转发或反向代理到局域网/公网，也不要让不可信本机进程访问该端口**。

### 华为账号登录

桌面版标题栏常驻“登录华为账号”按钮。点击后会在默认浏览器中打开华为账号授权页，完成后返回应用即可；无需打开终端，也不需要手动复制授权码。

- 登录直接复用上游运行时的官方 OAuth 流程，账号密码只在浏览器和华为账号页面之间传递，应用与渲染器不会接收或保存密码。
- 登录凭据由上游运行时保存在本地，桌面版与 WebUI 共用同一份登录状态；应用只读取 `providerID`、凭据类型和实名标记，不读取 token。
- WebUI 使用官方“连接提供商”流程登录 HUAWEI ID，登录后同样会刷新内置模型列表。
- 仅支持中国大陆账号；未实名账号可以登录，但部分上游能力可能受限。
- 如系统浏览器无法完成授权，上游 CLI 的 `deveco auth login` 仍可作为兜底方式。

## 扩展能力

扩展中心通过 `window.deveco.extensions` IPC 调用主进程，不直接访问网络，也不使用 `innerHTML` 渲染后端数据。

### MCP

- 读写官方 `/mcp/detail`、`/mcp`、`/mcp/:name/*` API。
- 支持全局与项目作用域、同名覆盖提示、增删改、启停、连接/断开、工具发现、OAuth 授权与清除授权。
- `ide` 为保留名称；所有名称都经过路径编码；项目级条目不会被误操作成全局条目。
- 配置写入官方 `deveco.jsonc` / `deveco.json` / `config.json`，不维护第二份副本。

### Skill

- 扫描官方全局、项目和内置 Skill。
- 安装时要求目录中存在合法 `SKILL.md`，校验名称、描述与文件树，防止路径穿越、符号链接与超大目录。
- 精选 Skill 使用**锁定 commit + 目录 SHA-256**：先从 GitHub 下载到本地缓存，校验通过后才进入安装表单；哈希不一致会中止安装。
- 缓存位于 Electron `userData/skill-cache/<sha256>/`，同一快照重复安装会直接复用缓存。
- 安装后调用官方刷新接口；运行时可读取 `SKILL.md` 与附带资料。远程 Skill 的许可证以来源仓库为准。
- 可启用/停用、打开、删除；内置 Skill 只读。
- 全局安装目录：`%USERPROFILE%\.config\deveco\skills\<name>\`
- 项目安装目录：`<project>\.deveco\skills\<name>\`

### Plugin

- 列表来自官方配置的 `plugin` 数组。
- 安装调用官方 CLI：`deveco plugin <npm-spec> [--global] [--force]`。
- 删除只移除 JSONC 中的插件条目，**不会**执行 `npm uninstall` 或删除全局 npm 包。
- 提供刷新配置、重启运行时、打开全局/项目配置。
- 监听官方 `/global/event` 捕获插件安装/兼容性/加载错误；插件卡片显示“加载失败”或“未验证加载”。**未捕获错误不等于已成功加载**，如功能未生效请重启运行时复查。

### 发现扩展

“发现扩展”页读取两个来源并合并展示：

1. **内置精选目录**（只读）：`app/extensions/registry/catalog.json` 与 `skills.json`，打包后位于 `resources/extensions/registry/`。读取时合并为同一个 `builtin` provider，不会显示成两个重复来源。
2. **本地注册表**（可追加）：
   - 全局：`%USERPROFILE%\.config\deveco\registry.jsonc` 或 `registry.json`
   - 项目：`<project>\.deveco\registry.jsonc` 或 `registry.json`
   - 额外文件：`DEVECO_REGISTRY_FILES`，多个路径用系统路径分隔符（Windows 为 `;`）分隔

内置条目优先；本地注册表与内置条目 ID 重复时，本地条目会被忽略并给出提示。目录只负责“发现与预览”，不会静默安装：

- **MCP**：预览启动命令、作用域与权限后，带入现有 MCP 表单，仍需用户核对并保存。
- **Plugin**：预览 npm 包名后带入现有插件表单，仍需用户点击安装，实际安装由官方 CLI 完成。
- **Skill**：远程条目预览 GitHub 仓库、锁定 commit、仓库内路径与 SHA-256；点击“带入安装表单”后先下载到本地缓存并校验目录哈希，再由用户确认安装。注册表内的本地 Skill 必须位于注册表目录内，绝对路径和 `..` 越界会被拒绝。

当前内置 26 条：8 条 MCP/Plugin 与 18 条 Skill。Skill 来源包括 Anthropic、OpenAI、Microsoft、Cloudflare、Supabase、obra/superpowers 与 Vercel Labs；其中 OpenAI 两条和 Vercel `web-design-guidelines` 标记为 `community`，其余为 `curated`。没有声明许可证的条目会原样标注，使用或再分发前请向来源确认。

本地注册表最小示例：

```jsonc
{
  "schemaVersion": 2,
  "name": "我的追加目录",
  "items": [
    {
      "id": "mcp-my-service",
      "kind": "mcp",
      "name": "My Service",
      "publisher": "My Team",
      "summary": "内部工具服务",
      "source": { "type": "git", "url": "https://example.com/my-service" },
      "trust": { "level": "local" },
      "install": {
        "kind": "mcp",
        "name": "my-service",
        "scope": "global",
        "config": {
          "type": "local",
          "command": ["npx", "-y", "@my-scope/service@latest"]
        }
      }
    }
  ]
}
```

同一个文件也可以通过 `skills` 数组提供 Skill；内置目录就是把 `catalog.json` 的 `items` 与 `skills.json` 的 `skills` 合并读取。远程 Skill 的最小安装配方：

```jsonc
{
  "id": "skill-example",
  "kind": "skill",
  "name": "Example Skill",
  "publisher": "Example",
  "version": "0123456789ab",
  "source": {
    "type": "git",
    "url": "https://github.com/owner/repo/tree/<commit>/skills/example",
    "commit": "<40 位 commit>",
    "sha256": "<64 位目录哈希>"
  },
  "trust": { "level": "community", "reviewed": false },
  "install": {
    "kind": "skill",
    "name": "example",
    "scope": "global",
    "remote": {
      "repo": "owner/repo",
      "ref": "<40 位 commit>",
      "path": "skills/example",
      "sha256": "<64 位目录哈希>"
    }
  }
}
```

`source.commit`、`install.remote.ref` 与两处 `sha256` 必须一致，否则读取器会移除安装配方，只保留来源说明。维护者可用以下命令生成新的锁定条目（需要 Node 22+，并允许访问 GitHub）：

```powershell
cd app
node --use-system-ca scripts/pin-skill.js --repo owner/repo --ref <40 位 commit> --path skills/example
```

`trust.level` 语义：

- `curated`：内置精选目录，经过人工筛选。
- `community`：第三方社区条目；`reviewed: false` 会显示为“社区 · 未复核”。
- `local`：用户自己的本地注册表，不作为官方背书。

`trust.sourceVerified` 由内置目录中的锁定 `commit + sha256` 计算得出，表示来源快照经过哈希校验，**不代表官方认证或安全审计**。

### 界面与信息密度

扩展中心采用“运行观测台”风格：深墨黑底色、社区紫品牌信号、青绿运行状态、琥珀待处理、红色危险，配合等宽字体标记运行时状态。默认进入**简洁**模式，面向日常安装与启停操作；需要排查时可随时切换，不改变任何功能。

- **简洁**：保留名称、状态、作用域和全部操作按钮；收起说明、路径、命令与配置细节。
- **标准**：在简洁基础上恢复服务说明、卡片描述和关键上下文。
- **开发者**：显示项目/全局配置路径、启动命令、参数、环境变量与配置文件位置。

选择结果写入 `localStorage` 的 `deveco.extensions.density`，重载窗口后保持。动效仅使用 CSS 过渡与一次性面板入场，不引入动画库；`prefers-reduced-motion: reduce` 下自动关闭位移与入场动画。

视觉与布局矩阵可用以下命令验收：

```powershell
cd app
npm run smoke:extensions -- --visual-matrix
```

该命令会注入演示 MCP 服务与 Plugin，依次检查 1120×780、980×740、1440×900 三档窗口，覆盖发现扩展、MCP、Skills、Plugins 四个页面，确认三档密度均无横向溢出、操作按钮全部可见，验证发现扩展页安装预览链路，并确认密度选择与默认首页在重载后仍然生效。截图输出到 `app/smoke-extensions-*.png`。

### 性能基线

- 启动页由正式主窗口直接承载，后端就绪后原位切换到主界面，不再创建第二个 splash 窗口。
- 后端健康检查间隔为 `100ms`；Vite 生成的带哈希静态资源使用一年期 `immutable` 缓存，`index.html` 保持 `no-cache`。
- 桌面入口对启动阶段频繁访问的本地元数据 GET 做 5 秒短缓存（协议、配置、项目、路径、Provider、Agent、命令与 MCP），同源并发请求合并为一次；非 GET 请求会立即失效缓存，协议验收流程不被绕过。
- 主进程不再抢跑扫描 Provider。模型选择器默认只展示最近使用、供应商默认与显式可见的模型，输入搜索词时检索完整目录；管理模型仍保留全量列表，并支持按供应商一次性批量切换。
- 扩展中心首屏只阻塞等待默认“发现扩展”目录；MCP、Skills、Plugins 在首屏发布就绪后后台预热，切页时复用新鲜度缓存。MCP 只请求 `/mcp/detail`，不再额外等待可能阻塞的 `/mcp`。

### 自由拼接的边界

当前“自由拼接”覆盖**运行时扩展**：MCP 服务、Skill 目录、Plugin 包，均由官方运行时解释和加载。

发现扩展页采用**受控精选目录 + 本地可插拔注册表**，不嵌入第三方市场网页、不使用 `webview`/`iframe`，也不从远程自动更新或静默安装。这样可以自由追加来源，同时保持 CSP、IPC 校验和用户确认边界不被绕过。

不包含向官方 UI 注入任意 React/shadcn 组件。官方前端使用 **SolidJS**，其路由、响应式状态和样式体系与 React 不同；强行注入会破坏上游 UI 并让未来升级不可控。因此扩展中心使用独立窗口、独立 CSP 和纯 DOM 实现，只与稳定的官方 API/IPC 交互。

## 安全模型

- Electron 渲染器启用 `contextIsolation`、沙箱和受控 preload，不直接获得 Node、文件系统或任意命令能力。
- Desktop 模式的本地后端只监听 `127.0.0.1`，使用随机端口和每次启动随机生成的 Basic Auth 凭证。
- WebUI 模式的本地后端同样只监听 `127.0.0.1`，但按设计不启用 Basic Auth；不得做端口转发、公网/局域网反向代理，也不得让不可信本机进程访问。
- 官方 UI 与扩展中心都从本地协议加载；外部链接交给系统浏览器，`webview`、`iframe` 和非可信导航被阻止。
- 扩展中心不使用 `innerHTML` 渲染后端或注册表数据；MCP、Skill、Plugin 的变更都经过 IPC 校验。
- 华为账号密码只进入系统浏览器中的官方授权页；OAuth token 由官方运行时保存，包装层只读取高层账号状态。
- 当前安装包未签名，发布页提供 SHA-256。签名状态与后续方案见 [docs/CODE-SIGNING.md](docs/CODE-SIGNING.md)。

**MCP、Skill 和 Plugin 本质上是第三方代码或第三方指令，不是安全沙箱。** 安装
MCP 或 Plugin 可能以你的用户权限执行本地代码；Skill 可能影响 Agent 行为。
请查看来源、许可证和安装内容，高风险扩展应放在容器或虚拟机中运行。

安全问题和威胁边界详见：

- [SECURITY.md](SECURITY.md)
- [docs/THREAT-MODEL.md](docs/THREAT-MODEL.md)
- [docs/EXTENSIONS.md](docs/EXTENSIONS.md)
- [docs/SUPPLY-CHAIN.md](docs/SUPPLY-CHAIN.md)

## 上游 UI 如何复用（不锁定 upstream）

上游 `packages/app` 没有稳定的“任意 UI 扩展点”。桌面端采用**增量补丁**，不复制上游业务文件，也不固定 upstream commit：

1. `sync-upstream.ps1` 只复制上游原本不存在的新文件（桌面入口、平台桥接、品牌 Logo、桌面样式、Vite 配置）。
2. 使用 `vite.desktop.config.ts` 把入口切换到 `entry.desktop.tsx`。
3. `desktop-platform.ts` 实现官方 `Platform` 接口，桥接 Electron 的文件、通知、目录选择等能力。
4. 对已有上游文件做锚点式文本修改，只改品牌链接、Logo 和主题缓存标记；可选锚点缺失会跳过，必需锚点缺失会明确报错。
5. 主题通过 `apply-theme-patch.mjs` 增量合并，保留上游新增字段。
6. 构建输出到 `app/ui`，并执行品牌/链接契约校验。
7. `finally` 中恢复全部修改并删除临时文件，保证 `git -C upstream status --short` 为空。

补丁策略详见 `app/patches/README.md`。

更新官方代码：

```powershell
git -C upstream fetch
git -C upstream switch develop
git -C upstream pull --ff-only
pwsh -NoProfile -File app/scripts/sync-upstream.ps1
```

构建前请确认 `upstream` 没有本地改动；脚本只接受干净的临时文件，不会覆盖业务源码。

## 构建与验收

### 重建官方 UI

```powershell
cd <repository-root>
pwsh -NoProfile -File app/scripts/sync-upstream.ps1
git -C upstream status --short
```

最后一条命令必须无输出。

### 静态检查与单元测试

```powershell
cd app
npm test
Get-ChildItem src -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
node --check extensions\app.js
```

### Desktop smoke

```powershell
cd app
npx electron . --smoke --out smoke.png --extensions --ext-out smoke-extensions.png --report smoke-report.json
```

通过标准：`ok: true`、`rootChildren > 0`、标题栏“扩展中心”入口可见、推理摘要默认开启、扩展中心默认页为“发现扩展”、截图存在、`rendererErrors` 为空。

### WebUI smoke

```powershell
npx electron . --webui --smoke --report webui-smoke.json
```

通过标准：`/global/health` 返回 200 且 `healthy: true`，`/` 返回 HTML 并包含 `id="root"`。

### 目录包与安装包

```powershell
cd app
npx electron-builder --dir
.\dist\win-unpacked\"DevEco Code Workbench.exe" --smoke --report packaged-smoke.json

npx electron-builder --win nsis portable
```

产物：

- `app/dist/DevEco Code Workbench-0.1.5-x64.exe`（NSIS 安装包）
- `app/dist/DevEco Code Workbench-0.1.5-portable.exe`（便携版）
- `outputs/` 中保留同名交付副本与 `SHA256SUMS.txt`

GitHub Release 会把上传资产名中的空格规范化为点，因此公开下载页使用
`DevEco.Code.Workbench-...`；本地构建产物保留 `DevEco Code Workbench-...` 名称。
已发布的 `v0.1.5` 历史资产仍使用 `DevEco.Code-...`。

安装包未签名，Windows SmartScreen 会提示“未知发布者”。正式分发前应配置代码签名证书。

## 已验证范围

- Desktop 官方 UI 渲染、桌面桥接、标题栏扩展中心入口、华为账号登录入口与登录状态弹窗、扩展中心四标签页、无项目状态。
- MCP 列表/空态/自动刷新、Skill 扫描与只读内置项、Plugin 列表空态。
- 发现扩展页 26 条精选目录、筛选搜索、安装预览、社区风险提示、锁定来源与哈希状态。
- 18 条精选 Skill 的注册表解析、`skills.json` 合并、远程安装预览、哈希不一致拒绝与本地安装复制。
- 注册表重复 ID、非法 npm 包名、非法 MCP URL、Skill 路径越界的拒绝逻辑。
- WebUI 健康检查与首页加载。
- 打包目录版与便携版启动、扩展中心 smoke（见交付说明）。

## 未验证范围

- DevEco Studio、HarmonyOS SDK、Hvigor、HDC、模拟器/真机的完整构建与调试链路。
- 第三方 MCP 服务的真实 OAuth、第三方 Skill 的运行时行为、第三方 Plugin 的安装与执行。
- macOS/Linux 打包与官方运行时分发。

## 数据与日志

- 应用设置：Electron `userData/settings.json`
- 旧版设置迁移：首次以新名称启动时，会从 `%APPDATA%\DevEco Code\` 复制
  `settings.json`、`skill-cache/`、`Local Storage/` 与 `IndexedDB/` 到新配置目录；
  不迁移日志、GPU、网络等缓存，且绝不覆盖已经存在的新配置目录。
- 全局配置：`%USERPROFILE%\.config\deveco\`
- 项目配置：`<project>\.deveco\`
- 诊断日志：菜单“帮助 → 导出诊断日志”

## 参与与支持

- [贡献指南](CONTRIBUTING.md)
- [行为准则](CODE_OF_CONDUCT.md)
- [治理方式](GOVERNANCE.md)
- [支持范围](SUPPORT.md)
- [路线图](ROADMAP.md)
- [常见问题](docs/FAQ.md)
- [安全漏洞上报](SECURITY.md)

本项目是志愿维护的社区项目，不提供商业 SLA，也不代表华为官方支持渠道。

## 许可、归属与非官方声明

- DevEco Code Workbench 封装层、扩展中心、脚本和文档采用 [Apache-2.0](LICENSE)。
- 上游 DevEco Code 采用 Apache-2.0，并源自 OpenCode；上游 NOTICE 与 MIT
  声明完整保存在 [third_party/deveco-code](third_party/deveco-code/)。
- 官方运行时作为单独 Release 资产分发，内部保留其 `LICENSE`、`LICENSING.md`、
  `NOTICE` 和 `LICENSES/MIT.txt`。
- 第三方 MCP、Skill、Plugin 不属于本项目，许可证和安全责任归各自来源。
- **DevEco**、**DevEco Code**、**DevEco Studio**、**HUAWEI**、**HarmonyOS**
  是其各自权利人的名称或商标。本项目只做事实性兼容说明，不附带商标授权。
- 本项目不是华为官方产品，不声称认证、合作、雇佣关系或官方背书。

更多信息：

- [LICENSING.md](LICENSING.md)
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
- [TRADEMARKS.md](TRADEMARKS.md)
- [合规与再分发评估](docs/COMPLIANCE.md)

本文档中的合规分析基于发布时公开的上游文件，不构成法律意见。
