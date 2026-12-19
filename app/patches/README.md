# 上游补丁策略

本项目不锁定 upstream 版本，也不复制上游业务文件。每次构建只做三类增量修改，构建结束后恢复 `upstream/`。

## 1. 新增文件

`sync-upstream.ps1` 把以下文件临时复制进 `upstream/packages/app`：

- `src/entry.desktop.tsx`
- `src/brand/logo.tsx`
- `src/desktop-platform.ts`
- `src/desktop-chrome.css`
- `index.desktop.html`
- `vite.desktop.config.ts`

这些文件在上游原本不存在，因此不会覆盖或丢失上游更新。Logo 通过 Vite alias 替换 `@opencode-ai/ui/logo`，上游页面代码不变。

## 2. 锚点式文本修改

对上游已有文件只替换明确锚点，例如品牌链接、Logo 图片和主题缓存标记：

- 锚点存在：只改锚点，保留上游其余内容。
- 可选锚点不存在：输出 warning 并跳过，不阻断构建。
- 必需锚点不存在：构建失败，并指出文件与锚点，提醒维护者适配新上游。

不再使用“整文件复制上游文件”的方式。这样可以跟随 upstream 的新功能、新页面和新字段。

## 3. 主题增量合并

`theme/deveco.json` 是社区覆盖层，不是完整主题文件。`apply-theme-patch.mjs` 会把它合并进当前上游主题：

- 保留上游新增的字段和 `v2Overrides`；
- 只替换 palette、合并 overrides、设置社区名称；
- `id` 设置为 `deveco`，与主题文件名和 localStorage 中的主题 id 对齐；
- 旧的 `oc-2` / `opencode` 存储值由 preload 和桌面入口一次性迁移到 `deveco`；
- 构建结束按字节恢复上游主题文件。

## 4. 构建后契约校验

UI 构建完成后会扫描 `app/ui`：

- 不允许残留 `opencode.ai/docs`、OpenCode Discord、anomalyco issue、desktop-feedback、changelog 拉取；
- 必须包含 `DevEco Code Community` 标题；
- 必须包含 `CODE COMMUNITY` 品牌字标；
- 必须包含主题缓存失效标记和 `deveco.theme.community.v2` 迁移标记。

因此上游变化不会被静默忽略，也不会用旧文件覆盖新上游。

## 5. 跟随上游更新

```powershell
git -C upstream pull
pwsh -NoProfile -File app/scripts/sync-upstream.ps1
git -C upstream status --short
```

最后一条命令必须为空。若构建报“未找到锚点”，按报错文件检查上游对应位置，更新 `sync-upstream.ps1` 中的锚点即可，不需要锁 upstream commit。
