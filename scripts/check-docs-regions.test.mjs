import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkText } from "./check-docs-regions.mjs";

const TSX = "templates/helios/app/HeliosApp.tsx";

const errors = (text, path = TSX) => checkText(path, text);

function assertOne(text, fragment, path = TSX) {
  const found = errors(text, path);
  assert.equal(found.length, 1, found.join("\n"));
  assert.ok(found[0].includes(fragment), found[0]);
}

describe("well-formed regions", () => {
  it("accepts a file without markers", () => {
    assert.deepEqual(errors("const a = 1;\n"), []);
  });

  it("accepts each comment style the docs read", () => {
    const cases = {
      "templates/x/app/route.ts": "// docs:start a\nx\n// docs:end a\n",
      "templates/x/app/lib.mjs": "/* docs:start a */\nx\n/* docs:end a */\n",
      [TSX]: "{/* docs:start a */}\nx\n{/* docs:end a */}\n",
      "templates/x/streamer/main.py": "# docs:start a\nx\n# docs:end a\n",
    };
    for (const [path, text] of Object.entries(cases)) {
      assert.deepEqual(errors(text, path), [], path);
    }
  });

  it("accepts indented markers", () => {
    assert.deepEqual(errors("  // docs:start a\n  x\n  // docs:end a\n"), []);
  });

  it("accepts nested and sibling regions", () => {
    const text =
      "// docs:start outer\n// docs:start inner\nx\n// docs:end inner\n// docs:end outer\n" +
      "// docs:start b-2\ny\n// docs:end b-2\n";
    assert.deepEqual(errors(text), []);
  });
});

describe("broken regions", () => {
  it("start without end", () => {
    assertOne("// docs:start a\nx\n", "docs:start a has no matching docs:end");
  });

  it("end without start", () => {
    assertOne("x\n// docs:end a\n", "docs:end a has no matching docs:start");
  });

  it("repeated name", () => {
    const found = errors(
      "// docs:start a\nx\n// docs:end a\n// docs:start a\n// docs:end a\n"
    );
    assert.ok(
      found[0].includes("region 'a' is already used in this file (line 1)"),
      found[0]
    );
  });

  it("overlap", () => {
    assertOne(
      "// docs:start a\n// docs:start b\n// docs:end a\n// docs:end b\n",
      "closes over 'b'"
    );
  });

  it("missing name", () => {
    assertOne("// docs:start\nx\n", "needs a region name");
  });

  it("name that is not kebab-case", () => {
    for (const name of ["Connect", "send_command", "-a"]) {
      const found = errors(`// docs:start ${name}\nx\n// docs:end ${name}\n`);
      assert.ok(
        found.some((e) => e.includes("lowercase-kebab-case")),
        `${name}: ${found}`
      );
    }
  });

  it("marker that is not a whole comment line", () => {
    assertOne("const a = 1; // docs:start a\n", "must be a whole line");
  });

  it("comment style the docs do not read for the file type", () => {
    assertOne(
      "# docs:start a\n",
      "must be a whole line",
      "templates/x/app/route.ts"
    );
    assertOne(
      "{/* docs:start a */}\n",
      "must be a whole line",
      "templates/x/app/route.ts"
    );
  });

  it("file type the docs cannot read", () => {
    assertOne("docs:start a\n", "cannot read regions", "templates/x/README.md");
  });

  it("two markers on one line", () => {
    assertOne("// docs:start a docs:end a\n", "more than one docs marker");
  });

  it("marker outside templates/", () => {
    assertOne(
      "// docs:start a\nx\n// docs:end a\n",
      "belong in templates/",
      "bin/lib.ts"
    );
  });

  it("reports line numbers", () => {
    const [first] = errors("x\ny\n// docs:start a\n");
    assert.ok(first.startsWith(`${TSX}:3:`), first);
  });
});
