import fs from "node:fs"

const [targetPath, patchPath] = process.argv.slice(2)
if (!targetPath || !patchPath) {
  console.error("usage: node apply-theme-patch.mjs <target-theme.json> <community-overrides.json>")
  process.exit(2)
}

const target = JSON.parse(fs.readFileSync(targetPath, "utf8"))
const patch = JSON.parse(fs.readFileSync(patchPath, "utf8"))

if (patch.name) target.name = patch.name
if (patch.id) target.id = patch.id

for (const mode of ["light", "dark"]) {
  const next = patch[mode]
  if (!next) continue
  target[mode] = target[mode] && typeof target[mode] === "object" ? target[mode] : {}
  if (next.palette) {
    target[mode].palette = next.palette
    delete target[mode].seeds
  }
  if (next.overrides) {
    target[mode].overrides = { ...(target[mode].overrides || {}), ...next.overrides }
  }
}

fs.writeFileSync(targetPath, `${JSON.stringify(target, null, 2)}\n`)
