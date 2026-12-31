import { commandPrefix } from "./hooks.ts";
import { mkdirSync, writeFileSync, readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
const dir = join(homedir(), ".grok", "hooks");
const file = join(dir, "cursor-monitor.json");
const hooks: Record<string, unknown> = {};
const prefix = commandPrefix();
for (const name of "SessionStart SessionEnd UserPromptSubmit PreToolUse PostToolUse PostToolUseFailure Stop StopFailure PermissionDenied Notification SubagentStart SubagentStop PreCompact PostCompact".split(
  " ",
)) {
  hooks[name] = [
    { hooks: [{ type: "command", command: prefix + " " + name, timeout: 3 }] },
  ];
}
const config = JSON.stringify({ hooks }, null, 2) + "\n";
mkdirSync(dir, { recursive: true });
if (process.argv[2] === "install") {
  if (readFileSyncIfPresent() !== config)
    writeFileSync(file, config, { flag: "wx" });
} else if (process.argv[2] === "remove" && readFileSyncIfPresent() === config)
  unlinkSync(file);
function readFileSyncIfPresent() {
  try {
    return readFileSync(file, "utf8");
  } catch (e: any) {
    if (e.code !== "ENOENT") throw e;
  }
}
