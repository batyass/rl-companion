// Auto-refresh for the RL shop data pipeline.
//
// The in-game shop rotates daily, so this module watches
// app/public/shop.json and re-runs tools/fetch-shop/fetch-itemshop.py in the
// background whenever the data goes stale — the site then always shows today's
// items with no manual steps.
//
// Guardrails:
//  - a state file throttles failed attempts to one per hour, so a network
//    outage logs a clear message instead of retrying in a tight loop
//  - the refresh child runs detached, so it survives the server process
//  - the fetch script writes atomically and refuses to overwrite a good file
//    with a failed or smaller answer (see fetch-itemshop.py)
//
// ESM so it bundles cleanly into Vite's config; server.js (CJS) loads it via
// require(esm), which Node >= 22.12 supports.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SHOP_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SHOP_DIR, "..", "..");
const SHOP_FILE = path.join(ROOT_DIR, "app", "public", "shop.json");
const FETCH_SCRIPT = path.join(SHOP_DIR, "fetch-itemshop.py");
const LOG_FILE = path.join(SHOP_DIR, "refresh.log");
const STATE_FILE = path.join(SHOP_DIR, ".auto-refresh-state");

// Refresh when the data is older than this. This is a fallback safety net:
// the primary trigger is rotation-aware scheduling (see installAutoRefresh),
// which fires shortly after the earliest item endDate in the data.
const STALE_MS = 2 * 60 * 60 * 1000;
// Don't retry a failed refresh more than once an hour.
const RETRY_MS = 60 * 60 * 1000;
// Refresh this long after the earliest future item endDate.
const ROTATION_BUFFER_MS = 2 * 60 * 1000;
// Never schedule the rotation timer closer than this (avoids hot loops).
const MIN_ROTATION_DELAY_MS = 30 * 1000;

function openLog() {
  try {
    return fs.openSync(LOG_FILE, "a");
  } catch {
    return null;
  }
}

function writeLog(log, msg) {
  try {
    if (log) fs.writeSync(log, msg);
  } catch {
    /* keep going even if logging fails */
  }
}

export function isStale() {
  try {
    return Date.now() - fs.statSync(SHOP_FILE).mtimeMs > STALE_MS;
  } catch {
    return true; // missing data counts as stale
  }
}

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return {};
  }
}

function writeState(state) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state));
  } catch {
    /* best effort — a failed write just loses the throttle */
  }
}

let running = false;

// opts:
//  - force: refresh even when the data file is younger than STALE_MS — used
//    by the rotation trigger, which fires right at the endDate.
//  - onDone(code): called with the fetch script exit code after it finishes
//    (only when a refresh was actually started).
export function maybeRefresh(opts = {}) {
  if (running) return false;
  if (!opts.force && !isStale()) return false;
  const state = readState();
  if (state.lastAttempt && Date.now() - state.lastAttempt < RETRY_MS) return false;

  running = true;
  writeState({ ...state, lastAttempt: Date.now() });

  let log;
  try {
    log = fs.openSync(LOG_FILE, "a");
  } catch {
    log = null;
  }
  const stamp = () => new Date().toISOString();
  const write = (msg) => {
    try {
      if (log) fs.writeSync(log, msg);
    } catch {
      /* keep going even if logging fails */
    }
  };

  const reason = opts.force ? "rotation" : "stale data";
  write(`\n[${stamp()}] auto-refresh: ${reason}, running fetch-itemshop.py\n`);

  const child = spawn("python3", [FETCH_SCRIPT, "--quiet"], {
    detached: true,
    stdio: ["ignore", log, log],
  });
  child.unref();
  child.on("exit", (code) => {
    write(`[${stamp()}] auto-refresh: fetch-itemshop.py finished (exit ${code})\n`);
    if (log) {
      try {
        fs.closeSync(log);
      } catch {
        /* already closed */
      }
    }
    running = false;
    if (typeof opts.onDone === "function") opts.onDone(code);
  });
  return true;
}

// Earliest future item endDate (seconds) in the current shop data, or null
// if there is none (missing/corrupt file, or no future endDate).
export function nextRotationSeconds() {
  try {
    const data = JSON.parse(fs.readFileSync(SHOP_FILE, "utf8"));
    const nowS = Date.now() / 1000;
    let next = Infinity;
    for (const item of data.items || []) {
      const e = item.endDate;
      if (typeof e === "number" && e > nowS) next = Math.min(next, e);
    }
    return Number.isFinite(next) ? next : null;
  } catch {
    return null;
  }
}

// Check shortly after startup, then on a fallback timer, and — the primary
// trigger — refresh shortly after the next item rotation in the data.
export function installAutoRefresh(intervalMs = 60 * 60 * 1000) {
  const log = openLog();
  writeLog(
    log,
    `\n[${new Date().toISOString()}] auto-refresh armed: shop=${SHOP_FILE} staleMs=${STALE_MS} fallbackCheckMs=${intervalMs}\n`
  );

  // Re-arm the rotation timer after any successful refresh, from the freshly
  // written file.
  let rotationTimer;
  const armRotation = () => {
    if (rotationTimer) clearTimeout(rotationTimer);
    const next = nextRotationSeconds();
    if (next == null) {
      writeLog(
        log,
        `[${new Date().toISOString()}] auto-refresh: no future endDate in data, relying on ${intervalMs / 60000}-min fallback\n`
      );
      return;
    }
    const delay = Math.max(MIN_ROTATION_DELAY_MS, next * 1000 + ROTATION_BUFFER_MS - Date.now());
    writeLog(
      log,
      `[${new Date().toISOString()}] auto-refresh: next rotation ${new Date(next * 1000).toISOString()}, refreshing in ${Math.round(delay / 60000)} min\n`
    );
    rotationTimer = setTimeout(() => {
      maybeRefresh({
        force: true,
        onDone: (code) => {
          if (code === 0) armRotation();
        },
      });
    }, delay);
    if (typeof rotationTimer.unref === "function") rotationTimer.unref();
  };

  // Fallback path: refresh only when the data is actually stale, and re-arm
  // the rotation timer once a refresh lands.
  const refresh = () => {
    maybeRefresh({
      onDone: (code) => {
        if (code === 0) armRotation();
      },
    });
  };

  const first = setTimeout(refresh, 5 * 1000);
  const timer = setInterval(refresh, intervalMs);
  if (typeof first.unref === "function") first.unref();
  if (typeof timer.unref === "function") timer.unref();

  armRotation();

  return () => {
    clearTimeout(first);
    clearInterval(timer);
    if (rotationTimer) clearTimeout(rotationTimer);
  };
}
