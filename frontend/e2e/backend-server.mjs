import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const backend = resolve(dirname(fileURLToPath(import.meta.url)), "../../backend");
const env = process.env;

function run(args, input) {
  const result = spawnSync("uv", ["run", ...args], {
    cwd: backend,
    env,
    input,
    stdio: [input === undefined ? "inherit" : "pipe", "inherit", "inherit"],
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

rmSync(resolve(backend, "var/e2e"), { recursive: true, force: true });
mkdirSync(resolve(backend, "var/e2e/storage"), { recursive: true });
run(["alembic", "upgrade", "head"]);
for (const [role, email] of [
  ["analyst", env.E2E_ANALYST_EMAIL],
  ["board", env.E2E_BOARD_EMAIL],
  ["admin", env.E2E_ADMIN_EMAIL],
]) {
  run(
    [
      "python",
      "-m",
      "app.cli",
      "create-user",
      "--email",
      email,
      "--full-name",
      `E2E ${role}`,
      "--role",
      role,
      "--password-stdin",
    ],
    `${env.E2E_STAFF_PASSWORD}\n`,
  );
}

const server = spawn(
  "uv",
  [
    "run",
    "uvicorn",
    "app.main:create_app",
    "--factory",
    "--host",
    "127.0.0.1",
    "--port",
    env.E2E_BACKEND_PORT,
  ],
  { cwd: backend, env, stdio: "inherit" },
);
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.kill();
    process.exit(0);
  });
}
server.on("exit", (code) => {
  process.exit(code ?? 0);
});
