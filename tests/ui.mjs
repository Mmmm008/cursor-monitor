import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import assert from "node:assert/strict";
const home = mkdtempSync(join(tmpdir(), "monitor-ui-"));
const url = "http://127.0.0.1:17983";
const server = spawn(process.execPath, ["server.ts"], {
  env: {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    CURSOR_MONITOR_PORT: "17983",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("server failed");
    }),
  ]);
  assert.equal(
    (await fetch(url + "/api/ide/install", { method: "POST" })).status,
    403,
  );
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(url);
  const toggle = page.getByRole("switch");
  await toggle.click();
  await page.getByText(/请重启 Cursor，创建一个新对话/).waitFor();
  await page.reload();
  await page.locator('[aria-checked="true"]').waitFor();
  await toggle.click();
  await page.locator('[aria-checked="false"]').waitFor();
  console.log("IDE toggle passed");
} finally {
  await browser?.close();
  server.kill();
  rmSync(home, { recursive: true, force: true });
}
