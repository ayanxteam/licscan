import { parseArgs } from "node:util";

import { parseDenyList } from "./rules.ts";
import { scanTree } from "./scan.ts";
import type { ScanResult } from "./scan.ts";

const USAGE = [
  "usage: licscan <dir> [--deny <license>]... [--json] [--max-depth <n>]",
  "",
  "exit codes: 0 clean, 1 denied license found, 2 usage or io error",
].join("\n");

export function renderText(result: ScanResult): string {
  const lines: string[] = [];
  lines.push("scanned " + result.scanned.length + " manifest(s) under " + result.root);
  for (const record of result.scanned) {
    const license = record.license === null ? "(no license field)" : record.license;
    lines.push("  " + record.path + " [" + record.kind + "] " + license);
  }
  for (const finding of result.findings) {
    lines.push("denied: " + finding.record.path + " -> " + finding.match.declared + " (" + finding.match.reason + ")");
  }
  if (result.skipped.length > 0) {
    lines.push("skipped: " + result.skipped.join(", "));
  }
  return lines.join("\n");
}

export function run(argv: readonly string[]): number {
  let values: { deny?: string[]; json?: boolean; "max-depth"?: string; help?: boolean };
  let positionals: string[];
  try {
    const parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        deny: { type: "string", multiple: true },
        json: { type: "boolean" },
        "max-depth": { type: "string" },
        help: { type: "boolean", short: "h" },
      },
    });
    values = parsed.values;
    positionals = parsed.positionals;
  } catch {
    process.stderr.write(USAGE + "\n");
    return 2;
  }

  if (values.help === true || positionals.length === 0) {
    process.stdout.write(USAGE + "\n");
    return values.help === true ? 0 : 2;
  }

  const depth = values["max-depth"] === undefined ? 4 : Number.parseInt(values["max-depth"], 10);
  if (!Number.isInteger(depth) || depth < 0 || depth > 12) {
    process.stderr.write("max-depth must be an integer between 0 and 12\n");
    return 2;
  }

  const rules = parseDenyList(values.deny ?? []);
  let result: ScanResult;
  try {
    result = scanTree(positionals[0], rules, depth);
  } catch (error) {
    process.stderr.write("scan failed: " + String(error) + "\n");
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  } else {
    process.stdout.write(renderText(result) + "\n");
  }
  return result.findings.length > 0 ? 1 : 0;
}

if (import.meta.url === "file://" + process.argv[1]) {
  process.exitCode = run(process.argv.slice(2));
}
