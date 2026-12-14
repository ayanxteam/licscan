import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { matchDeclared, parseDenyList } from "../src/rules.ts";

describe("deny list intersection", () => {
  it("keeps rules stable when lists overlap", () => {
    const rules = parseDenyList(["GPL-3.0", "AGPL-3.0"]);
    const first = matchDeclared("AGPL-3.0", rules);
    const second = matchDeclared("GPL-3.0", rules);
    assert.equal(first?.rule.raw, "AGPL-3.0");
    assert.equal(second?.rule.raw, "GPL-3.0");
  });
});
