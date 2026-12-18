import fs from "node:fs";
import net from "node:net";
import path from "node:path";

const ROOT = process.cwd();
const PORT = Number(process.env.PORT || 3000);
const ALLOWED_CLEAN_DIRS = new Set([".next", ".next-dev"]);

function checkPortInUse(port, host) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(500);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", (err) => {
      socket.destroy();
      if (err && (err.code === "ECONNREFUSED" || err.code === "EADDRNOTAVAIL")) {
        resolve(false);
      } else {
        resolve(null);
      }
    });
    socket.connect(port, host);
  });
}

async function isPortOccupied(port) {
  const [v4, v6] = await Promise.all([
    checkPortInUse(port, "127.0.0.1"),
    checkPortInUse(port, "::1"),
  ]);
  if (v4 === true || v6 === true) return true;
  if (v4 === null && v6 === null) return null;
  return false;
}

function fail(message) {
  console.error(`[next-safety] ERROR: ${message}`);
  process.exit(1);
}

async function runPreflight(mode) {
  const occupied = await isPortOccupied(PORT);
  if (occupied === null) {
    fail(
      `Cannot determine whether port ${PORT} is in use. Verify manually before running ${mode}.`,
    );
  }

  if (mode === "dev" || mode === "start") {
    if (occupied) {
      fail(
        `Port ${PORT} is already in use. Stop the existing server in its owning terminal before starting "${mode}".`,
      );
    }
  }

  if (mode === "build") {
    if (occupied) {
      fail(
        `Port ${PORT} is currently occupied. Stop any running production server using ".next" before running "next build".`,
      );
    }
  }

  if (mode === "start") {
    const nextDir = path.join(ROOT, ".next");
    const buildIdPath = path.join(nextDir, "BUILD_ID");
    const devStaticDir = path.join(nextDir, "static", "development");

    if (!fs.existsSync(buildIdPath)) {
      fail(
        `Missing ".next/BUILD_ID". Run "npm run build" and verify it succeeds before starting production.`,
      );
    }
    if (fs.existsSync(devStaticDir)) {
      fail(
        `".next/static/development" exists inside ".next". Clean ".next" safely and run a fresh "npm run build".`,
      );
    }
  }

  console.log(`[next-safety] Preflight passed for "${mode}" (port ${PORT}).`);
}

async function runClean(targetArg) {
  const target = targetArg || ".next";
  if (!ALLOWED_CLEAN_DIRS.has(target)) {
    fail(
      `Refusing to clean "${target}". Only ".next" or ".next-dev" may be cleaned.`,
    );
  }

  const occupied = await isPortOccupied(PORT);
  if (occupied === null) {
    fail(
      `Cannot determine whether port ${PORT} is in use. Stop all Next.js servers before cleaning "${target}".`,
    );
  }
  if (occupied) {
    fail(
      `Port ${PORT} is still occupied. Stop the running server in its owning terminal before cleaning "${target}".`,
    );
  }

  const fullPath = path.resolve(ROOT, target);
  if (fullPath !== path.join(ROOT, target)) {
    fail(`Invalid target path "${fullPath}".`);
  }

  if (!fs.existsSync(fullPath)) {
    console.log(`[next-safety] "${target}" does not exist; nothing to clean.`);
    return;
  }

  fs.rmSync(fullPath, { recursive: true, force: true });
  console.log(`[next-safety] Removed "${target}".`);
}

const [, , command, arg] = process.argv;

if (command === "preflight" && (arg === "dev" || arg === "build" || arg === "start")) {
  await runPreflight(arg);
} else if (command === "clean") {
  await runClean(arg);
} else {
  fail(
    "Usage: node scripts/next-safety.mjs <preflight dev|build|start | clean [.next|.next-dev]>",
  );
}
