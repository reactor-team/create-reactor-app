#!/usr/bin/env node
// Check the docs region markers in the templates.
//
// The docs site copies code samples out of the templates instead of keeping
// its own copy. It finds a sample by file and region name, between two marker
// lines written in the file's own comment style:
//
//   // docs:start token-route
//   ...
//   // docs:end token-route
//
// In JSX children, where `//` is text, use `{/* docs:start name */}`. The docs
// read a template at a released tag, so a broken region breaks a docs page
// only after a release. This check fails when:
//
// - a marker is not a whole line in a comment style the docs read for that
//   file type (`//` or `/* */` in .ts/.mjs, also `{/* */}` in .tsx/.jsx, `#`
//   in .py);
// - a region is opened and never closed, or closed without being opened;
// - regions overlap instead of nesting (an end must close the innermost one);
// - a region name repeats in one file;
// - a region has no lines besides blank lines and markers (the docs copier
//   rejects an empty region);
// - in .tsx/.jsx, a `//` or `/* */` marker sits in JSX children, where
//   TypeScript reads it as text that the page renders, not as a comment;
// - a marker has no name, or a name that is not lowercase-kebab-case;
// - a file outside templates/ has a marker.
//
// A region name is part of the contract with the docs: rename one only
// together with the docs page that reads it.
//
// Usage: node scripts/check-docs-regions.mjs [FILE ...]
//        (default: every file git knows about)

import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const MARKER = /docs:(start|end)\b(.*)/;
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const LINE_HASH = ["#", ""];
const LINE_SLASH = ["//", ""];
const BLOCK_C = ["/*", "*/"];
const BLOCK_JSX = ["{/*", "*/}"];
const BLOCK_HTML = ["<!--", "-->"];

// The comment styles the docs copier accepts per file type. A marker written
// any other way would pass a loose check here and then fail in the docs.
export const COMMENT_STYLES = {
  ".py": [LINE_HASH],
  ".sh": [LINE_HASH],
  ".toml": [LINE_HASH],
  ".yml": [LINE_HASH],
  ".yaml": [LINE_HASH],
  ".js": [LINE_SLASH, BLOCK_C],
  ".mjs": [LINE_SLASH, BLOCK_C],
  ".cjs": [LINE_SLASH, BLOCK_C],
  ".ts": [LINE_SLASH, BLOCK_C],
  ".mts": [LINE_SLASH, BLOCK_C],
  ".jsx": [LINE_SLASH, BLOCK_C, BLOCK_JSX],
  ".tsx": [LINE_SLASH, BLOCK_C, BLOCK_JSX],
  ".html": [BLOCK_HTML],
};

// Files that describe the markers rather than mark a region.
const SELF = new Set([
  "AGENTS.md",
  "scripts/check-docs-regions.mjs",
  "scripts/check-docs-regions.test.mjs",
]);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

function markerPatterns(path) {
  const styles = COMMENT_STYLES[extname(path).toLowerCase()] ?? [];
  return styles.map(
    ([open, close]) =>
      new RegExp(
        `^\\s*${escape(open)}\\s*docs:(start|end)(?:\\s+(\\S+))?\\s*${escape(close)}\\s*$`
      )
  );
}

const JSX_KINDS = {
  ".tsx": ts.ScriptKind.TSX,
  ".jsx": ts.ScriptKind.JSX,
};

/**
 * The 1-based lines of a .tsx/.jsx file where TypeScript parses a `docs:`
 * marker as JSX text. Empty for any other file type.
 */
function jsxTextMarkerLines(path, text) {
  const kind = JSX_KINDS[extname(path).toLowerCase()];
  const lines = new Set();
  if (kind === undefined) return lines;
  const source = ts.createSourceFile(
    path,
    text,
    ts.ScriptTarget.Latest,
    false,
    kind
  );
  const visit = (node) => {
    if (node.kind === ts.SyntaxKind.JsxText) {
      const chunk = text.slice(node.pos, node.end);
      for (const m of chunk.matchAll(/docs:(?:start|end)\b/g)) {
        const at = source.getLineAndCharacterOfPosition(node.pos + m.index);
        lines.add(at.line + 1);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return lines;
}

/** Every problem with the markers in one file's `text`, as `path:line: message`. */
export function checkText(path, text) {
  const errors = [];
  const open = []; // [name, line, has content]
  const seen = new Map();
  const patterns = markerPatterns(path);
  const jsxText = text.includes("docs:")
    ? jsxTextMarkerLines(path, text)
    : new Set();
  let hasMarker = false;

  text.split(/\r?\n/).forEach((line, index) => {
    const number = index + 1;
    const loose = MARKER.exec(line);
    if (!loose) {
      if (line.trim()) for (const region of open) region[2] = true;
      return;
    }
    hasMarker = true;
    const where = `${path}:${number}`;

    if (MARKER.test(loose[2])) {
      errors.push(`${where}: more than one docs marker on a line`);
      return;
    }
    const match = patterns.map((p) => p.exec(line)).find(Boolean);
    if (!match) {
      const styles = (COMMENT_STYLES[extname(path).toLowerCase()] ?? [])
        .map(([o, c]) => `${o} docs:${loose[1]} <name>${c ? ` ${c}` : ""}`)
        .join(" or ");
      errors.push(
        styles
          ? `${where}: a marker must be a whole line, written ${styles}`
          : `${where}: the docs cannot read regions in ${extname(path) || "this"} files`
      );
      return;
    }
    if (jsxText.has(number)) {
      errors.push(
        `${where}: this marker is JSX text, which the page renders, not a comment; in JSX children write {/* docs:${loose[1]} <name> */}`
      );
      return;
    }
    const [, kind, name] = match;
    if (!name) {
      errors.push(`${where}: docs:${kind} needs a region name`);
      return;
    }
    if (!NAME.test(name)) {
      errors.push(
        `${where}: region name '${name}' must be one lowercase-kebab-case word (a-z, 0-9, '-')`
      );
      return;
    }

    if (kind === "start") {
      if (seen.has(name)) {
        errors.push(
          `${where}: region '${name}' is already used in this file (line ${seen.get(name)})`
        );
        return;
      }
      seen.set(name, number);
      open.push([name, number, false]);
      return;
    }
    if (!open.some(([n]) => n === name)) {
      errors.push(`${where}: docs:end ${name} has no matching docs:start`);
      return;
    }
    const [innermost, started] = open[open.length - 1];
    if (innermost !== name) {
      errors.push(
        `${where}: docs:end ${name} closes over '${innermost}' (opened on line ${started}); regions must nest`
      );
    }
    // Close it either way, so one mistake reports once.
    const [[, opened, hasContent]] = open.splice(
      open.findIndex(([n]) => n === name),
      1
    );
    if (!hasContent) {
      errors.push(`${path}:${opened}: region '${name}' is empty`);
    }
  });

  for (const [name, started] of open) {
    errors.push(
      `${path}:${started}: docs:start ${name} has no matching docs:end`
    );
  }
  if (hasMarker && !path.startsWith("templates/")) {
    errors.push(
      `${path}: docs regions belong in templates/, which the docs read`
    );
  }
  return errors;
}

function trackedFiles() {
  const out = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    { cwd: ROOT }
  );
  return [...new Set(out.toString().split("\0").filter(Boolean))].sort();
}

export function main(argv, cwd = process.cwd()) {
  // A file named on the command line must be read. A file from the default
  // listing may have been deleted since `git ls-files` ran, so skip it.
  const explicit = argv.length > 0;
  const paths = explicit
    ? argv.map((p) => relative(ROOT, resolve(cwd, p)))
    : trackedFiles();
  const errors = [];
  let regions = 0;
  for (const rel of paths) {
    if (SELF.has(rel)) continue;
    const file = join(ROOT, rel);
    let text;
    try {
      if (!statSync(file).isFile()) {
        if (explicit) errors.push(`${rel}: not a file`);
        continue;
      }
      text = readFileSync(file, "utf8");
    } catch {
      if (explicit) errors.push(`${rel}: cannot read file`);
      continue;
    }
    if (text.includes("\0") || !text.includes("docs:")) continue;
    errors.push(...checkText(rel, text));
    regions += text.split("\n").filter((l) => /docs:start\b/.test(l)).length;
  }
  for (const error of errors) console.error(error);
  if (errors.length) {
    console.error(`docs regions: ${errors.length} problem(s)`);
    return 1;
  }
  console.log(`docs regions: ${regions} region(s), all well formed`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
