import { spawnSync } from "node:child_process";
import process from "node:process";

const mode = process.argv[2] ?? "all";
const fix = process.argv.includes("--fix");
const npmCli = process.env.npm_execpath;
const uv = process.platform === "win32" ? "uv.exe" : "uv";
const failures = [];

function run(label, command, args) {
  console.log(`\n> ${label}\n  ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    stdio: "inherit",
    shell: false,
  });
  if (result.error) {
    console.error(result.error.message);
    failures.push(label);
    return;
  }
  if (result.status !== 0) failures.push(label);
}

function runNpm(label, args) {
  if (!npmCli) {
    console.error("npm_execpath is unavailable. Run this command through an npm script.");
    failures.push(label);
    return;
  }
  run(label, process.execPath, [npmCli, ...args]);
}

function frontend() {
  runNpm("Frontend and config formatting/checks", [
    "exec",
    "--",
    "biome",
    "check",
    ...(fix ? ["--write"] : []),
    "app/frontend",
    "app/config/services.json",
  ]);
  runNpm("Frontend lint", ["exec", "--", "biome", "lint", "app/frontend"]);
  runNpm("Frontend typecheck", ["run", "typecheck"]);
  runNpm("Frontend production build", ["run", "build"]);
}

function backend() {
  run("Backend formatting", uv, ["run", "--project", "app/backend", "ruff", "format", ...(fix ? [] : ["--check"]), "app/backend/app"]);
  run("Backend lint", uv, ["run", "--project", "app/backend", "ruff", "check", ...(fix ? ["--fix"] : []), "app/backend/app"]);
}

if (mode === "all" || mode === "frontend") frontend();
else if (mode === "backend") backend();
else if (mode === "format") {
  runNpm("Frontend and config formatting", [
    "exec",
    "--",
    "biome",
    "format",
    ...(fix ? ["--write"] : ["--check"]),
    "app/frontend",
    "app/config/services.json",
  ]);
  run("Backend formatting", uv, ["run", "--project", "app/backend", "ruff", "format", ...(fix ? [] : ["--check"]), "app/backend/app"]);
} else {
  console.error(`Unknown review target: ${mode}`);
  process.exit(2);
}

if (failures.length) {
  console.error(`\nReview failed: ${failures.join(", ")}`);
  process.exit(1);
}
console.log("\nReview completed successfully.");
