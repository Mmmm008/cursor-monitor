import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ideHooks } from "../hooks.ts";
import { classify, insights, normalize, usageOf } from "../insights.ts";
test("toggle is idempotent, backs up prior settings and preserves unrelated commands", (t) => {
  const home = mkdtempSync(join(tmpdir(), "monitor-test-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const run = (action) => ideHooks(action, home);
  assert.equal(run("status").enabled, false);
  assert.equal(run("install").enabled, true);
  const dir = join(home, ".cursor"),
    file = join(dir, "hooks.json");
  const original = readFileSync(file, "utf8");
  run("install");
  assert.equal(readFileSync(file, "utf8"), original);
  const cfg = JSON.parse(original);
  cfg.hooks.stop.unshift({ command: "keep-me" });
  cfg.hooks.sessionStart = [];
  const before = JSON.stringify(cfg);
  writeFileSync(file, before);
  assert.equal(run("status").partial, true);
  run("install");
  assert.equal(
    readFileSync(
      join(
        dir,
        readdirSync(dir).find((f) => f.endsWith(".bak")),
      ),
      "utf8",
    ),
    before,
  );
  assert.equal(run("remove").enabled, false);
  assert.deepEqual(JSON.parse(readFileSync(file)).hooks.stop, [
    { command: "keep-me" },
  ]);
  writeFileSync(file, "invalid");
  assert.throws(() => run("install"));
  assert.equal(readFileSync(file, "utf8"), "invalid");
});
test("IDE usage and CLI failure mapping", () => {
  const events = ["beforeSubmitPrompt", "stop"].map((event) =>
    normalize({
      event,
      payload: {
        conversation_id: "sample",
        model: "test",
        usage: { input_tokens: 7, output_tokens: 2 },
      },
    }),
  );
  assert.equal(usageOf("sample", events).totalTokens, 9);
  assert.equal(classify({ tool_response: { timed_out: true } }), "超时");
  assert.equal(
    insights("", [
      { event: "SubagentStart", agent_id: "b", parent_agent_id: "a" },
    ]).agents[0].parent,
    "a",
  );
});
