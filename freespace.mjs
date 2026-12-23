#!/usr/bin/env node
// kulum: report free space on mounted drives.
import { execFileSync } from "node:child_process";
import { readFileSync, statfsSync } from "node:fs";
import { parseArgs } from "node:util";

const PSEUDO = new Set("proc sysfs devtmpfs devpts devfs cgroup cgroup2 autofs mqueue debugfs tracefs securityfs pstore bpf configfs fusectl hugetlbfs squashfs".split(" "));

export function parseProcMounts(text) {
  const unescape = (s) => s.replace(/\\([0-7]{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)));
  return text.split("\n").filter(Boolean).map((line) => {
    const [device, mount, type] = line.split(" ");
    return { device: unescape(device), mount: unescape(mount), type };
  });
}

export function parseMountCommand(text) {
  return text.split("\n").map((line) => line.match(/^(.+?) on (.+) \(([^,)]+)/)).filter(Boolean)
    .map(([, device, mount, type]) => ({ device, mount, type }));
}

function listMounts() {
  if (process.platform === "linux") return parseProcMounts(readFileSync("/proc/mounts", "utf8"));
  if (process.platform === "win32") throw new Error("pass paths explicitly on Windows");
  return parseMountCommand(execFileSync("mount", { encoding: "utf8" }));
}

export function usage({ bsize, blocks, bfree, bavail }) {
  const used = (blocks - bfree) * bsize, free = bavail * bsize;
  return { size: blocks * bsize, used, free, percent: used + free ? Math.ceil((used / (used + free)) * 100) : 0 };
}

export function human(bytes) {
  const units = ["B", "K", "M", "G", "T", "P"];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
  return `${bytes >= 10 || i === 0 ? Math.round(bytes) : bytes.toFixed(1)}${units[i]}`;
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { all: { type: "boolean", short: "a" }, json: { type: "boolean" }, warn: { type: "string", default: "90" } },
  });
  const warn = Number(values.warn);
  if (!(warn >= 0 && warn <= 100)) throw new Error("--warn must be between 0 and 100");
  const explicit = positionals.length > 0;
  const mounts = explicit ? positionals.map((p) => ({ mount: p, device: "-", type: "-" })) : listMounts();
  const rows = [], failures = [];
  for (const m of mounts) {
    if (!explicit && !values.all && PSEUDO.has(m.type)) continue;
    try {
      const u = usage(statfsSync(m.mount));
      if (!explicit && !values.all && u.size === 0) continue;
      rows.push({ ...m, ...u, low: u.percent >= warn });
    } catch (err) {
      failures.push(`${m.mount}: ${err.code ?? err.message}`);
    }
  }
  if (values.json) console.log(JSON.stringify(rows, null, 2));
  else {
    console.log("  SIZE   USED   FREE  USE%  MOUNT");
    for (const r of rows.sort((a, b) => b.percent - a.percent)) {
      console.log(`${[r.size, r.used, r.free].map((n) => human(n).padStart(6)).join(" ")}  ${String(r.percent).padStart(3)}%  ${r.mount}${r.low ? "  <-- low" : ""}`);
    }
  }
  failures.forEach((f) => console.error(`freespace: ${f}`));
  process.exitCode = explicit && failures.length ? 2 : rows.some((r) => r.low) ? 1 : 0;
}

try { main(); } catch (err) { console.error(`freespace: ${err.message}`); process.exitCode = 2; }
