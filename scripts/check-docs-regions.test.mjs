import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { describe, it, mock } from "node:test";
import { fileURLToPath } from "node:url";

import { checkText, main } from "./check-docs-regions.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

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
      "// docs:start a\n// docs:start b\nx\n// docs:end a\n// docs:end b\n",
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

  it("empty region", () => {
    for (const body of [
      "",
      "\n\n",
      "  \n// docs:start inner\nx\n// docs:end inner\n",
    ]) {
      const text = `// docs:start a\n${body}// docs:end a\n`;
      const found = errors(text);
      const empty = found.filter((e) => e.includes("region 'a' is empty"));
      if (body.includes("x")) {
        assert.deepEqual(found, [], JSON.stringify(body));
      } else {
        assert.equal(found.length, 1, found.join("\n"));
        assert.ok(empty[0].startsWith(`${TSX}:1:`), empty[0]);
      }
    }
  });

  it("empty region nested in one with content", () => {
    assertOne(
      "// docs:start a\nx\n// docs:start b\n\n// docs:end b\n// docs:end a\n",
      "region 'b' is empty"
    );
  });

  it("marker that TypeScript parses as JSX text", () => {
    for (const marker of ["// docs:start a", "/* docs:start a */"]) {
      const end = marker.replace("start", "end");
      const text = `export const A = () => (\n  <div>\n    ${marker}\n    <p>x</p>\n    ${end}\n  </div>\n);\n`;
      for (const path of [TSX, "templates/x/app/A.jsx"]) {
        const found = errors(text, path);
        assert.equal(found.length, 2, `${path}: ${found.join("\n")}`);
        assert.ok(
          found[0].startsWith(`${path}:3: this marker is JSX text`),
          found[0]
        );
        assert.ok(
          found[1].startsWith(`${path}:5: this marker is JSX text`),
          found[1]
        );
      }
    }
  });

  it("comment markers outside JSX children in a .tsx file pass", () => {
    const text =
      "// docs:start a\nexport const A = () => (\n  <div>\n    {/* docs:start b */}\n    <p>x</p>\n    {/* docs:end b */}\n  </div>\n);\n// docs:end a\n" +
      "function f() {\n  /* docs:start c */\n  return 1;\n  /* docs:end c */\n}\n";
    assert.deepEqual(errors(text), []);
  });

  it("reports line numbers", () => {
    const [first] = errors("x\ny\n// docs:start a\n");
    assert.ok(first.startsWith(`${TSX}:3:`), first);
  });
});

describe("main", () => {
  // Runs main() with console output captured; returns its exit code and lines.
  function run(argv, cwd) {
    const out = [];
    const log = mock.method(console, "log", (line) => out.push(line));
    const error = mock.method(console, "error", (line) => out.push(line));
    try {
      return { code: main(argv, cwd), out };
    } finally {
      log.mock.restore();
      error.mock.restore();
    }
  }

  const MARKED = "templates/helios/app/components/CommandError.tsx";

  it("checks a file given by an absolute path", () => {
    const { code, out } = run([join(ROOT, MARKED)], "/");
    assert.equal(code, 0, out.join("\n"));
    assert.match(out.at(-1), /^docs regions: [1-9]\d* region\(s\)/);
  });

  it("resolves a relative path against the working directory", () => {
    const { code, out } = run(
      ["components/CommandError.tsx"],
      join(ROOT, "templates/helios/app")
    );
    assert.equal(code, 0, out.join("\n"));
    assert.match(out.at(-1), /^docs regions: [1-9]\d* region\(s\)/);
  });

  it("fails on a named file that does not exist", () => {
    const { code, out } = run(["templates/helios/app/Nope.tsx"], ROOT);
    assert.equal(code, 1);
    assert.ok(
      out.includes("templates/helios/app/Nope.tsx: cannot read file"),
      out.join("\n")
    );
  });

  it("fails on a named directory", () => {
    const { code, out } = run(["templates/helios"], ROOT);
    assert.equal(code, 1);
    assert.ok(out.includes("templates/helios: not a file"), out.join("\n"));
  });

  it("skips AGENTS.md, which shows the markers as examples", () => {
    const { code, out } = run(["AGENTS.md"], ROOT);
    assert.equal(code, 0, out.join("\n"));
    assert.equal(out.at(-1), "docs regions: 0 region(s), all well formed");
  });

  it("passes on every file git lists", () => {
    const { code, out } = run([], ROOT);
    assert.equal(code, 0, out.join("\n"));
  });
});
