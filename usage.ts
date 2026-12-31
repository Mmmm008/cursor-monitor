import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
const cache = new Map<string, any>();
const fields = [
  "inputTokens",
  "outputTokens",
  "cachedReadTokens",
  "cacheCreationTokens",
  "reasoningTokens",
  "totalTokens",
  "modelCalls",
  "turnNumber",
];
function stats(s: any) {
  const values = Object.fromEntries(
    fields
      .filter((k) => Number.isSafeInteger(s[k]) && s[k] >= 0)
      .map((k) => [k, s[k]]),
  );
  return {
    ...values,
    model: typeof s.primaryModelId === "string" ? s.primaryModelId : null,
  };
}
export function readUsage(id: string) {
  if (!/^[a-f0-9-]{36}$/i.test(id)) return;
  const dir = join(homedir(), ".grok", "agent-host", "sessions", id);
  const file = join(dir, "usage.json"),
    modelFile = join(dir, "grok-session-model");
  const stamp = [file, modelFile]
    .map((p) => {
      try {
        return statSync(p).mtimeMs;
      } catch {
        return 0;
      }
    })
    .join("/");
  const prev = cache.get(id);
  if (prev?.stamp === stamp) return prev;
  let model;
  try {
    model = readFileSync(modelFile, "utf8").trim().slice(0, 100);
  } catch {}
  let data: any = { stamp, model };
  if (stamp.split("/")[0] !== "0") {
    try {
      const r = JSON.parse(readFileSync(file, "utf8"));
      if (r.sessionId !== id) return;
      const s = r.session;
      data = {
        stamp,
        ...stats(s),
        model: s.primaryModelId || model,
        updated: r.updatedAt,
        models: Object.entries(s.modelUsage || {}).map(([name, v]) => ({
          ...stats(v),
          model: name,
        })),
        turns: (r.turns || []).map(stats),
      };
    } catch {
      return prev || data;
    }
  }
  cache.set(id, data);
  return data;
}
