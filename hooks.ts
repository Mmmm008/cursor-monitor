import {
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
  unlinkSync,
  lstatSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { randomUUID } from "node:crypto";

export function commandPrefix() {
  return [process.execPath, join(import.meta.dirname, "collect.ts")]
    .map((raw) => {
      if (process.platform !== "win32")
        return "'" + raw.replaceAll("'", "'\\''") + "'";
      const p = raw.replaceAll("\\", "/");
      if (/[%!"\r\n]/.test(p)) throw Error("unsupported path");
      return /[^a-zA-Z0-9_:./-]/.test(p) ? '"' + p + '"' : p;
    })
    .join(" ");
}

const events =
  "sessionStart sessionEnd beforeSubmitPrompt postToolUse postToolUseFailure subagentStart subagentStop afterAgentResponse preCompact stop".split(
    " ",
  );
function read(file: string) {
  try {
    if (!lstatSync(file).isFile()) throw Error("not a regular file");
    return readFileSync(file, "utf8");
  } catch (e: any) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}
export function ideHooks(
  action: "status" | "install" | "remove",
  home = homedir(),
) {
  const file = join(home, ".cursor", "hooks.json");
  const before = read(file);
  const cfg =
    before === null
      ? { version: 1, hooks: {} }
      : JSON.parse(before.replace(/^\uFEFF/, ""));
  if (
    !cfg ||
    typeof cfg !== "object" ||
    Array.isArray(cfg) ||
    (cfg.version != null && cfg.version !== 1)
  )
    throw Error("unsupported config");
  cfg.hooks ??= {};
  if (typeof cfg.hooks !== "object" || Array.isArray(cfg.hooks))
    throw Error("invalid hooks");
  let count = 0,
    changed = false;
  for (const event of events) {
    const command = commandPrefix() + " " + event;
    const list = cfg.hooks[event] ?? [];
    if (!Array.isArray(list)) throw Error("invalid list");
    const mine = (h: any) => h?.command === command;
    const has = list.some(mine);
    if (has) count++;
    if (action === "install" && !has) {
      cfg.hooks[event] = [...list, { command, timeout: 3 }];
      changed = true;
    }
    if (action === "remove" && has) {
      cfg.hooks[event] = list.filter((h: any) => !mine(h));
      changed = true;
    }
  }
  if (changed) {
    mkdirSync(dirname(file), { recursive: true });
    const unique = file + ".monitor-" + randomUUID();
    const tmp = unique + ".tmp";
    const opts = { flag: "wx", mode: 0o600 };
    if (before !== null) writeFileSync(unique + ".bak", before, opts);
    writeFileSync(tmp, JSON.stringify(cfg, null, 2) + "\n", opts);
    try {
      if (read(file) !== before) throw Error("configuration changed");
      renameSync(tmp, file);
    } catch (e) {
      unlinkSync(tmp);
      throw e;
    }
    return ideHooks("status", home);
  }
  return {
    enabled: count === events.length,
    partial: count > 0 && count < events.length,
  };
}
