const { Menu, app } = require("electron")

function build({ actions, dev }) {
  const isMac = process.platform === "darwin"
  const template = []

  if (isMac) {
    template.push({
      label: app.getName(),
      submenu: [
        { label: "关于 DevEco Code Community", click: () => actions.about() },
        { type: "separator" },
        { label: "检查更新…", click: () => actions.checkForUpdates() },
        { type: "separator" },
        { role: "hide", label: "隐藏 DevEco Code" },
        { role: "hideOthers", label: "隐藏其他应用" },
        { role: "unhide", label: "全部显示" },
        { type: "separator" },
        { label: "退出 DevEco Code", accelerator: "Cmd+Q", click: () => actions.quit() },
      ],
    })
  }

  template.push({
    label: "文件",
    submenu: [
      {
        label: "新建窗口",
        accelerator: "CmdOrCtrl+Shift+N",
        click: () => actions.newWindow(),
      },
      {
        label: "打开项目…",
        accelerator: "CmdOrCtrl+O",
        click: () => actions.openProject(),
      },
      {
        label: "扩展中心",
        accelerator: "CmdOrCtrl+Shift+E",
        click: () => actions.openExtensions(),
      },
      { type: "separator" },
      {
        label: "重新加载",
        accelerator: "CmdOrCtrl+R",
        click: () => actions.reload(),
      },
      {
        label: "重启本地服务",
        click: () => actions.restartBackend(),
      },
      {
        label: "重新启动应用",
        click: () => actions.relaunch(),
      },
      { type: "separator" },
      isMac
        ? { role: "close", label: "关闭窗口", accelerator: "Cmd+W" }
        : { label: "退出", accelerator: "Alt+F4", click: () => actions.quit() },
    ],
  })

  template.push({
    label: "编辑",
    submenu: [
      { role: "undo", label: "撤销", accelerator: "CmdOrCtrl+Z" },
      { role: "redo", label: "重做", accelerator: "CmdOrCtrl+Shift+Z" },
      { type: "separator" },
      { role: "cut", label: "剪切", accelerator: "CmdOrCtrl+X" },
      { role: "copy", label: "复制", accelerator: "CmdOrCtrl+C" },
      { role: "paste", label: "粘贴", accelerator: "CmdOrCtrl+V" },
      { role: "delete", label: "删除" },
      { type: "separator" },
      { role: "selectAll", label: "全选", accelerator: "CmdOrCtrl+A" },
    ],
  })

  template.push({
    label: "视图",
    submenu: [
      {
        label: "实际大小",
        accelerator: "CmdOrCtrl+0",
        click: () => actions.resetZoom(),
      },
      {
        label: "放大",
        accelerator: "CmdOrCtrl+Plus",
        click: () => actions.zoomIn(),
      },
      {
        label: "缩小",
        accelerator: "CmdOrCtrl+-",
        click: () => actions.zoomOut(),
      },
      { type: "separator" },
      {
        label: "切换全屏",
        accelerator: isMac ? "Ctrl+Cmd+F" : "F11",
        click: () => actions.toggleFullscreen(),
      },
      ...(dev
        ? [
            { type: "separator" },
            {
              label: "开发者工具",
              accelerator: isMac ? "Alt+Cmd+I" : "F12",
              click: () => actions.toggleDevTools(),
            },
          ]
        : []),
    ],
  })

  template.push({
    label: "窗口",
    submenu: [
      { label: "最小化", accelerator: "CmdOrCtrl+M", click: () => actions.minimize() },
      { label: "最大化 / 还原", click: () => actions.toggleMaximize() },
      { type: "separator" },
      { label: "关闭窗口", accelerator: "CmdOrCtrl+W", click: () => actions.closeWindow() },
    ],
  })

  template.push({
    label: "帮助",
    submenu: [
      { label: "上游文档（DevEco Code）", click: () => actions.openDocs() },
      { label: "上游问题反馈", click: () => actions.reportIssue() },
      { type: "separator" },
      { label: "检查更新…", click: () => actions.checkForUpdates() },
      { label: "导出诊断日志", click: () => actions.exportLogs() },
      { label: "打开数据目录", click: () => actions.showDataFolder() },
      { type: "separator" },
      { label: "关于 DevEco Code Community", click: () => actions.about() },
    ],
  })

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

module.exports = { build }
