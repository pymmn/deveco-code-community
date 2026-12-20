const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { prepareRemoteSkill } = require("../src/main/extensions")

function arg(name) {
  const index = process.argv.indexOf(`--${name}`)
  return index >= 0 ? String(process.argv[index + 1] || "") : ""
}

async function main() {
  const repo = arg("repo")
  const ref = arg("ref")
  const remotePath = arg("path")
  if (!repo || !ref || !remotePath) {
    throw new Error("用法：node --use-system-ca scripts/pin-skill.js --repo <owner/repo> --ref <40位commit> --path <仓库内目录>")
  }

  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "deveco-pin-skill-"))
  let snapshot = null
  try {
    try {
      await prepareRemoteSkill(
        {
          repo,
          ref,
          path: remotePath,
          sha256: "0".repeat(64),
        },
        {
          cacheDir,
          onSnapshot: (value) => {
            snapshot = value
          },
        },
      )
    } catch (error) {
      if (!snapshot) throw error
    }
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true })
  }

  if (!snapshot) throw new Error("未能读取远程 Skill 快照。")
  const result = {
    id: `skill-${snapshot.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-")}`,
    kind: "skill",
    name: snapshot.name,
    publisher: repo.split("/")[0],
    version: ref,
    license: snapshot.license || "见来源仓库",
    summary: snapshot.description,
    description: snapshot.description,
    source: {
      type: "git",
      url: `https://github.com/${repo}/tree/${ref}/${remotePath}`,
      ref,
      commit: ref,
      sha256: snapshot.sha256,
    },
    tags: [],
    permissions: ["作为提示词载入 Skill 内容", "可能读取附带的参考资料", "可能运行 Skill 自带的脚本"],
    requires: ["Node.js 18 或更高版本", "能够访问 GitHub"],
    risk: "安装前请阅读 SKILL.md、脚本与许可证；锁定快照只会校验内容，不会自动获得上游后续更新。",
    trust: {
      level: "curated",
      reviewed: true,
      reviewedAt: new Date().toISOString().slice(0, 10),
      testedWith: "DevEco Code Workbench 0.1.4",
    },
    install: {
      kind: "skill",
      name: snapshot.name,
      scope: "global",
      remote: {
        repo,
        ref,
        path: remotePath,
        sha256: snapshot.sha256,
      },
    },
    snapshot: {
      fileCount: snapshot.stats.files,
      totalBytes: snapshot.stats.totalBytes,
      scriptCount: snapshot.stats.scripts,
    },
  }
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
}

main().catch((error) => {
  console.error(String((error && error.message) || error))
  process.exitCode = 1
})
