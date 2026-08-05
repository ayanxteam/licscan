import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import { matchDeclared } from "./rules.ts";
import type { DenyRule, RuleMatch } from "./rules.ts";

export type ManifestKind = "npm" | "composer" | "pep621";

export type ManifestRecord = {
  readonly path: string;
  readonly kind: ManifestKind;
  readonly license: string | null;
};

export type ScanFinding = {
  readonly record: ManifestRecord;
  readonly match: RuleMatch;
};

export type ScanResult = {
  readonly root: string;
  readonly scanned: ManifestRecord[];
  readonly findings: ScanFinding[];
  readonly skipped: string[];
};

const MANIFEST_NAMES = new Set(["package.json", "composer.json", "pyproject.toml"]);
const IGNORED_DIRS = new Set(["node_modules", ".git", "dist", "build", ".venv", "vendor"]);

function kindOf(name: string): ManifestKind | null {
  if (name === "package.json" || name === "composer.json") {
    return name === "package.json" ? "npm" : "composer";
  }
  if (name === "pyproject.toml") {
    return "pep621";
  }
  return null;
}

function readJsonLicense(text: string): string | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null) {
      return null;
    }
    const license = (parsed as Record<string, unknown>)["license"];
    if (typeof license === "string") {
      return license.trim();
    }
    if (typeof license === "object" && license !== null) {
      const type = (license as Record<string, unknown>)["type"];
      return typeof type === "string" ? type.trim() : null;
    }
    return null;
  } catch {
    return null;
  }
}

function readTomlLicense(text: string): string | null {
  const pattern = /^\s*license\s*=\s*["']([^"']+)["']/m;
  const match = pattern.exec(text);
  if (match === null) {
    return null;
  }
  return match[1].trim();
}

function readLicense(path: string, kind: ManifestKind): string | null {
  const text = readFileSync(path, "utf8");
  return kind === "pep621" ? readTomlLicense(text) : readJsonLicense(text);
}

export function collectManifests(root: string, maxDepth: number): { records: ManifestRecord[]; skipped: string[] } {
  const base = resolve(root);
  const records: ManifestRecord[] = [];
  const skipped: string[] = [];

  function walk(dir: string, depth: number): void {
    let entries: string[];
    try {
      entries = readdirSync(dir).sort();
    } catch {
      skipped.push(relative(base, dir) || ".");
      return;
    }
    for (const entry of entries) {
      const full = join(dir, entry);
      let isDir = false;
      try {
        isDir = statSync(full).isDirectory();
      } catch {
        skipped.push(relative(base, full));
        continue;
      }
      if (isDir) {
        if (IGNORED_DIRS.has(entry) || depth >= maxDepth) {
          continue;
        }
        walk(full, depth + 1);
        continue;
      }
      if (!MANIFEST_NAMES.has(entry)) {
        continue;
      }
      const kind = kindOf(entry);
      if (kind === null) {
        continue;
      }
      let license: string | null = null;
      try {
        license = readLicense(full, kind);
      } catch {
        skipped.push(relative(base, full));
        continue;
      }
      records.push({ path: relative(base, full) || entry, kind, license });
    }
  }

  walk(base, 0);
  return { records, skipped };
}

export function scanTree(root: string, rules: readonly DenyRule[], maxDepth = 4): ScanResult {
  const { records, skipped } = collectManifests(root, maxDepth);
  const findings: ScanFinding[] = [];
  for (const record of records) {
    if (record.license === null) {
      continue;
    }
    const match = matchDeclared(record.license, rules);
    if (match !== null) {
      findings.push({ record, match });
    }
  }
  return { root: resolve(root), scanned: records, findings, skipped };
}
