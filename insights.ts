import { readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { readUsage } from "./usage.ts";
export function normalize(r: any) {
  const x = r.payload;
  const event =
    (
      {
        beforeSubmitPrompt: "UserPromptSubmit",
        afterAgentResponse: "Response",
        afterAgentThought: "Thought",
      } as any
    )[r.event] || r.event[0].toUpperCase() + r.event.slice(1);
  return {
    ...x,
    event,
    time: r.time,
    cwd: x.cwd || x.workspace_roots?.[0],
    ide: !!x.conversation_id && /^[a-z]/.test(r.event),
    tool_response: x.tool_response ?? x.tool_output,
    duration_ms: x.duration_ms ?? x.duration,
    lastAssistantMessage:
      event === "Response" ? x.text : x.lastAssistantMessage,
  };
}
export function usageOf(id: string, a: any[]) {
  if (!a.some((x) => x.ide)) return readUsage(id);
  const turns: any[] = [],
    model = a.find((x) => x.model)?.model;
  for (const x of a) {
    if (x.event === "UserPromptSubmit")
      turns.push({ turnNumber: turns.length + 1, model: x.model || model });
    const t = turns.at(-1),
      u = x.usage || x.token_usage;
    if (t && x.event === "Stop" && u) {
      const inputTokens = u.input_tokens ?? u.inputTokens,
        outputTokens = u.output_tokens ?? u.outputTokens;
      if (Number.isFinite(inputTokens) && Number.isFinite(outputTokens))
        Object.assign(t, {
          inputTokens,
          outputTokens,
          totalTokens: inputTokens + outputTokens,
          model: x.model || t.model,
        });
    }
  }
  const models: any[] = [];
  if (!turns.length || turns.some((t) => t.totalTokens == null))
    return { model, turns, models };
  const add = (list: any[]) =>
    Object.fromEntries(
      ["inputTokens", "outputTokens", "totalTokens"].map((k) => [
        k,
        list.reduce((s, t) => s + t[k], 0),
      ]),
    );
  for (const name of new Set(turns.map((t) => t.model)))
    models.push({ model: name, ...add(turns.filter((t) => t.model === name)) });
  return { model, turns, models, ...add(turns) };
}
export function classify(x: any) {
  const r = x.tool_response;
  const err = String(x.error?.message || x.error || r?.error || "");
  if (x.event === "PermissionDenied" || /denied|not allowed/i.test(err))
    return "权限拒绝";
  if (r?.timed_out || /timeout|timed out/i.test(err)) return "超时";
  if (/cancel|abort/i.test(err)) return "已取消";
  if (r?.exit_code) return "Exit " + r.exit_code;
  if (x.event === "PostToolUseFailure" || x.event === "StopFailure" || r?.error)
    return "执行失败";
}
export function insights(id: string, a: any[]) {
  let effort = "";
  if (/^[a-f0-9-]{36}$/i.test(id))
    try {
      const s = readFileSync(
        join(
          homedir(),
          ".grok",
          "agent-host",
          "sessions",
          id,
          "grok-session-effort",
        ),
        "utf8",
      )
        .trim()
        .split(/\r?\n/)
        .at(-1)!;
      if (/^[\w-]{1,32}$/.test(s)) effort = s;
    } catch {}
  const agents = new Map(),
    skills = new Set(),
    events: any[] = [];
  let turn = 0,
    tools = 0;
  for (const x of a) {
    if (x.event === "UserPromptSubmit") turn++;
    if (x.event === "PreToolUse" || (x.ide && x.event === "PostToolUse"))
      tools++;
    const i = x.tool_input || x.toolInput || {};
    const path =
      i.target_file || i.file_path || i.path || i.command || x.file_path || "";
    for (const m of String(path).matchAll(
      /(?:^|[\\/])skills[\\/]([^\\/]+)[\\/](?:SKILL\.md|scripts[\\/])/gi,
    ))
      skills.add(m[1]);
    const fail = classify(x);
    if (fail || /^(PreCompact|PostCompact|PermissionDenied)$/.test(x.event))
      events.push({
        time: x.time,
        turn,
        label: fail || (x.event === "PreCompact" ? "压缩前" : "压缩后"),
        detail: x.tool_name || x.trigger || x.reason || "",
        tokens: x.context_tokens ?? x.context_size,
        fail: !!fail,
      });
    if (/^Subagent(Start|Stop)$/.test(x.event)) {
      const key =
        x.agent_id || x.agentId || x.subagent_id || x.tool_use_id || x.time;
      const node = agents.get(key) || { id: key, start: x.time, turn };
      node.parent = x.parent_agent_id || x.parentAgentId || node.parent;
      node.name =
        x.agent_type || x.agentType || x.subagent_type || node.name || key;
      node.task = x.task || x.description || x.prompt || node.task;
      node.status =
        x.status || (x.event === "SubagentStop" ? "已结束" : "运行中");
      node.summary = x.summary || x.last_assistant_message || node.summary;
      node.call = x.tool_use_id || node.call;
      agents.set(key, node);
    }
  }
  return {
    effort,
    tools,
    skills: [...skills],
    agents: [...agents.values()],
    events,
  };
}
