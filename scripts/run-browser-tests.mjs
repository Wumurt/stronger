import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = mkdtempSync(join(tmpdir(), "silnee-browser-"));
const child = spawn(
  process.execPath,
  ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)],
  {
    detached: true,
    stdio: "inherit",
    env: {
      ...process.env,
      TMPDIR: directory,
      CLAUDE_CODE_TMPDIR: directory,
      SILNEE_TEST_ARTIFACTS: directory,
    },
  },
);

function terminate(signal) {
  if (!child.pid) return;
  try {
    process.kill(-child.pid, signal);
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
}
function cleanup() {
  terminate("SIGKILL");
  rmSync(directory, { recursive: true, force: true });
}

process.on("exit", cleanup);
for (const [signal, code] of [
  ["SIGHUP", 129],
  ["SIGINT", 130],
  ["SIGTERM", 143],
]) {
  process.once(signal, () => {
    process.exitCode = code;
    terminate("SIGTERM");
    setTimeout(() => terminate("SIGKILL"), 2500).unref();
  });
}

const deadline = setTimeout(() => {
  console.error("Истекло время браузерных тестов.");
  process.exitCode = 1;
  terminate("SIGTERM");
  setTimeout(() => terminate("SIGKILL"), 2500).unref();
}, 300000);
child.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
  clearTimeout(deadline);
});
child.on("close", (code) => {
  clearTimeout(deadline);
  process.exitCode ||= code ?? 1;
});
