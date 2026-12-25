import { spawnSync } from "node:child_process";
import process from "node:process";

const mode = process.argv[2] ?? "all";
const fix = process.argv.includes("--fix");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const uv = process.platform === "win32" ? "uv.exe" : "uv";
const failures = [];

function run(label, command, args) {
  console.log(`\n> ${label}\n  ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) {
    console.error(result.error.message);
    failures.push(label);
    return;
  }
  if (result.status !== 0) failures.push(label);
}

function frontend() {
  if (fix) {
    run("Frontend formatting and safe fixes", npm, ["exec", "--", "biome", "check", "--write", "app/frontend"]);
  }
  run("Frontend lint", npm, ["exec", "--", "biome", "lint", "app/frontend"]);
  run("Frontend typecheck", npm, ["run", "typecheck"]);
  run("Frontend production build", npm, ["run", "build"]);
}

function backend() {
  run("Backend formatting", uv, ["run", "--project", "app/backend", "ruff", "format", ...(fix ? [] : ["--check"]), "app/backend/app"]);
  run("Backend lint", uv, ["run", "--project", "app/backend", "ruff", "check", ...(fix ? ["--fix"] : []), "app/backend/app"]);
}

if (mode === "all" || mode === "frontend") frontend();
else if (mode === "backend") backend();
else if (mode === "format") {
  run("Frontend formatting", npm, ["exec", "--", "biome", "format", ...(fix ? ["--write"] : ["--check"]), "app/frontend"]);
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
