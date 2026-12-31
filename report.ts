import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const root = join(import.meta.dirname, "data");
if (existsSync(root))
  for (const f of readdirSync(root, {
    recursive: true,
    encoding: "utf8",
  }).sort()) {
    if (!f.endsWith(".jsonl")) continue;
    const r = JSON.parse(readFileSync(join(root, f), "utf8"));
    console.log(
      r.time,
      r.session,
      r.event,
      r.turn ?? r.payload.promptId ?? "-",
      r.payload.tool_name ?? r.payload.reason ?? "",
    );
  }
