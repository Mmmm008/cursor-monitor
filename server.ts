import { ideHooks } from "./hooks.ts";
import { normalize, insights, usageOf, classify } from "./insights.ts";
import { readUsage } from "./usage.ts";
import { createServer } from "node:http";
import {
  readFileSync,
  readdirSync,
  statSync,
  realpathSync,
  existsSync,
} from "node:fs";
import { join, basename, extname, relative, isAbsolute } from "node:path";
import { homedir } from "node:os";
import { diffLines } from "diff";
process.chdir(import.meta.dirname);
const root = join(homedir(), ".grok", "agent-host", "projects");
const sessions = new Map<string, any[]>(),
  seen = new Set<string>(),
  streams = new Set<any>();
function safe(file: string, id: string) {
  try {
    const f = realpathSync(file),
      rel = relative(root, f);
    return !rel.startsWith("..") &&
      !isAbsolute(rel) &&
      basename(f) === id + ".jsonl" &&
      /[\\/]agent-transcripts[\\/]/.test(f)
      ? f
      : "";
  } catch {
    return "";
  }
}
function lines(s: string) {
  return s.split(/\r?\n/).flatMap((l) => {
    try {
      return [JSON.parse(l)];
    } catch {
      return [];
    }
  });
}
let version = "";
function scan() {
  let stamp = "";
  if (existsSync("data"))
    for (const f of readdirSync("data", {
      recursive: true,
      encoding: "utf8",
    }).sort()) {
      if (!f.endsWith(".jsonl") || seen.has(f)) continue;
      try {
        const r = JSON.parse(readFileSync(join("data", f), "utf8"));
        if (!r.session || !r.payload) continue;
        const a = sessions.get(r.session) || [];
        a.push(normalize(r));
        a.sort((a, b) => a.time.localeCompare(b.time));
        sessions.set(r.session, a);
        seen.add(f);
      } catch {}
    }
  for (const [id, a] of sessions) {
    stamp += readUsage(id)?.stamp || "";
    const f = pathOf(a, id);
    if (f)
      try {
        stamp += statSync(f).mtimeMs + ";";
      } catch {}
  }
  stamp += seen.size;
  if (stamp !== version) {
    version = stamp;
    for (const s of streams) s.write("data: update\n\n");
  }
}
function pathOf(a: any[], id: string) {
  const p = a.find((x) => x.transcriptPath || x.transcript_path);
  return safe(p?.transcriptPath || p?.transcript_path, id);
}
function list() {
  return Array.from(sessions, ([id, a]) => {
    const last = a.at(-1),
      first = a.find((x) => x.prompt);
    return {
      id,
      usage: usageOf(id, a),
      source: a[0].ide ? "IDE" : "CLI",
      tools: a.filter(
        (x) => x.event === "PreToolUse" || (x.ide && x.event === "PostToolUse"),
      ).length,
      failures: a.filter(classify).length,
      cwd: first?.cwd || a[0].cwd || "",
      title: first?.prompt?.slice(0, 140) || id,
      time: last.time,
      start: a[0].time,
      count: a.length,
      state:
        last.event === "StopFailure"
          ? "失败"
          : last.event === "SessionEnd" || last.reason === "shutdown"
            ? "已结束"
            : last.event === "Stop"
              ? "已完成"
              : "进行中",
    };
  }).sort((a, b) => b.time.localeCompare(a.time));
}
function detail(id: string) {
  const a = sessions.get(id)!,
    file = pathOf(a, id);
  const transcript = file ? lines(readFileSync(file, "utf8")) : [];
  const rows: any[] = [],
    calls = new Map(),
    users = a.filter((x) => x.event === "UserPromptSubmit");
  let turn = 0;
  for (const r of transcript) {
    const content = r.message?.content;
    for (const part of typeof content === "string"
      ? [{ type: "text", text: content }]
      : content || []) {
      if (part.type === "text") {
        const user = r.role === "user";
        if (user) turn++;
        const text = user
          ? part.text.match(
              /<user_query>\s*([\s\S]*?)\s*<\/user_query>/,
            )?.[1] || part.text
          : part.text;
        rows.push({
          kind: user ? "user" : "agent",
          text,
          time: user ? users[turn - 1]?.time : null,
          turn,
        });
      } else if (part.type === "tool_use") {
        const row = {
          kind: "tool",
          id: part.id,
          name: part.name,
          input: part.input,
          turn,
        };
        calls.set(part.id, row);
        rows.push(row);
      }
    }
  }
  let n = 0;
  function insert(row: any) {
    const i = rows.findIndex(
      (x) => x.turn > n || (x.turn === n && x.time && x.time > row.time),
    );
    rows.splice(i < 0 ? rows.length : i, 0, row);
  }
  for (const x of a) {
    if (x.event === "UserPromptSubmit") {
      n++;
      if (n > turn)
        insert({ kind: "user", turn: n, text: x.prompt, time: x.time });
    }
    const key = /^((Pre|Post)ToolUse(Failure)?|PermissionDenied)$/.test(x.event)
      ? x.tool_use_id || x.toolUseId
      : undefined;
    if (key) {
      let row = calls.get(key);
      if (!row) {
        row = {
          kind: "tool",
          turn: n,
          id: key,
          name: x.tool_name || x.toolName,
          input: x.tool_input || x.toolInput,
        };
        calls.set(key, row);
        insert(row);
      }
      row.time ??= x.time;
      if (x.event !== "PreToolUse") {
        const r = x.tool_response ?? x.toolResponse ?? x.error;
        row.done = true;
        row.ms = x.duration_ms ?? x.durationMs;
        row.exit = r?.exit_code;
        row.failure = classify(x);
        row.failed =
          !!row.failure ||
          x.event === "PostToolUseFailure" ||
          !!row.exit ||
          !!r?.timed_out;
        const edit = r?.EditsApplied;
        if (
          edit &&
          typeof edit.old_string === "string" &&
          typeof edit.new_string === "string"
        ) {
          row.changes = diffLines(edit.old_string, edit.new_string, {
            timeout: 200,
          })?.map((d) => ({
            type: d.added ? "add" : d.removed ? "del" : "same",
            text: d.value,
            count: d.count,
          }));
        }
        row.output = Array.isArray(r?.output)
          ? Buffer.from(r.output).toString("utf8") +
            (r.truncated ? "\n[输出已截断]" : "")
          : (r?.FileContent?.content ?? JSON.stringify(r, null, 2));
      }
    }
    const text = x.lastAssistantMessage || x.last_assistant_message;
    if (text) {
      const row = rows.findLast(
        (y) =>
          y.turn === n && y.kind === "agent" && y.text.trim() === text.trim(),
      );
      if (row) row.time = x.time;
      else insert({ kind: "agent", text, time: x.time, turn: n });
    }
    if (x.event === "StopFailure")
      insert({
        kind: "agent",
        text: x.error?.message || "本轮执行失败",
        time: x.time,
        turn: n,
      });
  }
  return {
    rows,
    usage: usageOf(id, a),
    info: insights(id, a),
    transcript: !!transcript.length,
  };
}
scan();
setInterval(scan, 1000);
const port = Number(process.env.CURSOR_MONITOR_PORT || 17890);
const host = "127.0.0.1:" + port;
createServer((req, res) => {
  const url = req.url || "/";
  if (
    req.headers.host !== host ||
    req.headers["sec-fetch-site"] === "cross-site"
  )
    return res.writeHead(403).end();
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  );
  try {
    if (url === "/api/ide/status" && req.method === "GET")
      return res
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify(ideHooks("status")));
    if (
      req.method === "POST" &&
      (url === "/api/ide/install" || url === "/api/ide/remove")
    ) {
      if (
        req.headers.origin !== "http://" + host ||
        req.headers["x-cursor-monitor"] !== "settings"
      )
        return res.writeHead(403).end();
      const state = ideHooks(url.endsWith("/install") ? "install" : "remove");
      return res
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify(state));
    }
    if (req.method !== "GET") return res.writeHead(405).end();
    if (url === "/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      streams.add(res);
      res.write("data: ready\n\n");
      res.on("close", () => streams.delete(res));
      return;
    }
    if (
      url === "/sessions" ||
      (sessions.has(url.slice(9)) && url.startsWith("/session/"))
    ) {
      res.setHeader("Content-Type", "application/json");
      return res.end(
        JSON.stringify(url === "/sessions" ? list() : detail(url.slice(9)))
          .replace(
            /(Bearer\s+|(?:password|secret|token|api[_-]?key)\s*[:=]\s*)[^\s"',;\\]+/gi,
            "$1[redacted]",
          )
          .replace(/\b(?:sk-|ghp_)[\w-]{16,}/g, "[redacted]"),
      );
    }
    const f =
      url === "/"
        ? "index.html"
        : /^\/assets\/[\w.-]+\.(css|js)$/.test(url)
          ? url.slice(1)
          : "";
    if (!f) return res.writeHead(404).end();
    res.setHeader(
      "Content-Type",
      {
        ".html": "text/html; charset=utf-8",
        ".css": "text/css",
        ".js": "text/javascript",
      }[extname(f)]!,
    );
    res.end(readFileSync(join("dist", f)));
  } catch {
    res.writeHead(500).end();
  }
}).listen(port, "127.0.0.1", () => console.log("http://" + host));
