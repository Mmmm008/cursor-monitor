import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";

function redact(key: string, value: unknown) {
  if (
    /^(env|environment|headers|cookies?|authorization|password|secret|api[_-]?key|access_token|refresh_token|token)$/i.test(
      key,
    )
  )
    return "[redacted]";
  if (typeof value !== "string") return value;
  return value
    .replace(
      /(Bearer\s+|(?:password|secret|token|api[_-]?key)\s*[:=]\s*["']?)[^\s"',;]+/gi,
      "$1[redacted]",
    )
    .replace(/\b(?:sk-|ghp_)[\w-]{16,}/g, "[redacted]");
}
try {
  const payload = JSON.parse(readFileSync(0, "utf8").replace(/^\uFEFF/, ""));
  const time = new Date().toISOString();
  const id = randomUUID();
  const event = process.argv[2] || payload.hook_event_name;
  const session =
    payload.conversation_id ?? payload.session_id ?? payload.sessionId ?? null;
  const turn =
    payload.generation_id ?? payload.turn_id ?? payload.promptId ?? null;
  const dir = join(import.meta.dirname, "data", time.slice(0, 10));
  mkdirSync(dir, { recursive: true });
  const record = { time, id, event, session, turn, payload };
  writeFileSync(
    join(dir, Date.now() + "-" + id + ".jsonl"),
    JSON.stringify(record, redact) + "\n",
    { flag: "wx", mode: 0o600 },
  );
} catch {
  console.error("cursor-monitor: capture failed");
}
