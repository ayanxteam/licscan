import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";

import { matchDeclared, parseDenyList } from "../src/rules.ts";
import { scanTree } from "../src/scan.ts";

let root = "";

function fixture(relPath: string, body: string): void {
  const full = join(root, relPath);
  mkdirSync(join(full, ".."), { recursive: true });
  writeFileSync(full, body, "utf8");
}

before(() => {
  root = mkdtempSync(join(tmpdir(), "licscan-"));
  fixture("package.json", JSON.stringify({ name: "alpha", license: "MIT" }));
  fixture("nested/package.json", JSON.stringify({ name: "beta", license: "GPL-3.0" }));
  fixture("nested/composer.json", JSON.stringify({ name: "gamma/pkg", license: "GPL-3.0-or-later" }));
  fixture("pyproject.toml", "[project]\nname = \"delta\"\nlicense = \"Apache-2.0\"\n");
  fixture("node_modules/pkg/package.json", JSON.stringify({ name: "ignored", license: "GPL-3.0" }));
});

after(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("parseDenyList", () => {
  it("normalizes and deduplicates entries", () => {
    const rules = parseDenyList(["GPL-3.0", " gpl-3.0 ", ""]);
    assert.equal(rules.length, 1);
    assert.equal(rules[0].normalized, "gpl-3.0");
  });
});

describe("matchDeclared", () => {
  it("matches versioned variants", () => {
    const match = matchDeclared("GPL-3.0-or-later", parseDenyList(["GPL-3.0"]));
    assert.notEqual(match, null);
    assert.equal(match?.declared, "GPL-3.0-or-later");
  });

  it("leaves unrelated licenses alone", () => {
    assert.equal(matchDeclared("MIT", parseDenyList(["GPL-3.0"])), null);
  });
});

describe("scanTree", () => {
  it("finds manifests and skips vendored directories", () => {
    const result = scanTree(root, parseDenyList(["GPL-3.0"]), 4);
    const paths = result.scanned.map((record) => record.path).sort();
    assert.deepEqual(paths, ["nested/composer.json", "nested/package.json", "package.json", "pyproject.toml"]);
    assert.equal(result.findings.length, 2);
  });

  it("reports the toml license field", () => {
    const result = scanTree(root, [], 4);
    const toml = result.scanned.find((record) => record.path === "pyproject.toml");
    assert.equal(toml?.license, "Apache-2.0");
  });
});
