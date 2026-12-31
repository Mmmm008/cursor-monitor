import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const [major, minor] = process.versions.node.split(".").map(Number);
if (!(major >= 24 || (major === 22 && minor >= 18)))
  throw Error("Use Node.js 22.18+ (22.x) or Node.js 24 LTS");
function npm(args) {
  const result = spawnSync("npm", args, {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (!existsSync("node_modules/vite/package.json"))
  npm(["ci", "--include=dev", "--no-audit", "--no-fund"]);
npm(["run", "build"]);
await import("../server.ts");
