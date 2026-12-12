#!/usr/bin/env node
// Check the links the CLI prints after a scaffold.
//
// The CLI used to end on a Discord invite that expired. The URL kept
// answering 200 (Discord serves its app and says "invite expired" in the
// page), so nothing failed and new users were sent nowhere. This check fails
// when:
//
// - an entry in templates/links.json names a folder that does not exist;
// - an entry has a key other than `docs` and `modelPage`, or a value that is
//   not an https URL;
// - a link in templates/links.json or a literal URL in bin/ is on a host
//   Reactor does not own. Invite links expire without their URL failing;
// - with network access (the default), any of those URLs does not answer
//   2xx after redirects.
//
// Usage: node scripts/check-links.mjs [--offline]
//        --offline skips the requests and checks only the structure.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export const ALLOWED_HOSTS = new Set([
  "reactor.inc",
  "www.reactor.inc",
  "docs.reactor.inc",
]);

const LINK_KEYS = new Set(["docs", "modelPage"]);

// A literal https URL in source. Template literals (`https://${host}`) are
// skipped: they are built at runtime, like the GitHub clone URL.
const SOURCE_URL = /https:\/\/[^\s`"'()<>\\]+/g;

export function hostProblem(where, url) {
  let host;
  try {
    host = new URL(url).hostname;
  } catch {
    return `${where}: not a URL: ${url}`;
  }
  if (ALLOWED_HOSTS.has(host)) return undefined;
  return `${where}: ${url} is not on a Reactor-owned host (${[...ALLOWED_HOSTS].join(", ")})`;
}

// Structure and host checks. Returns the URLs to request and any problems.
export function collectLinks({ templateDirs, linksJson, sources }) {
  const errors = [];
  const urls = new Map(); // url -> first place it was seen

  let links;
  try {
    links = JSON.parse(linksJson);
  } catch (error) {
    return { errors: [`templates/links.json: ${error.message}`], urls };
  }

  for (const [name, entry] of Object.entries(links)) {
    const where = `templates/links.json "${name}"`;
    if (!templateDirs.includes(name)) {
      errors.push(`${where}: no folder templates/${name}`);
    }
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      errors.push(`${where}: must be an object`);
      continue;
    }
    for (const [key, url] of Object.entries(entry)) {
      if (!LINK_KEYS.has(key)) {
        errors.push(`${where}: unknown key "${key}"`);
        continue;
      }
      if (typeof url !== "string" || !url.startsWith("https://")) {
        errors.push(`${where}.${key}: must be an https URL`);
        continue;
      }
      const problem = hostProblem(`${where}.${key}`, url);
      if (problem) errors.push(problem);
      else if (!urls.has(url)) urls.set(url, `${where}.${key}`);
    }
  }

  for (const [file, text] of Object.entries(sources)) {
    for (const match of text.matchAll(SOURCE_URL)) {
      const url = match[0];
      if (url.includes("${")) continue;
      // The CLI talks to the GitHub API; that is not a link it prints.
      if (url.startsWith("https://api.github.com/")) continue;
      const problem = hostProblem(file, url);
      if (problem) errors.push(problem);
      else if (!urls.has(url)) urls.set(url, file);
    }
  }

  return { errors, urls };
}

export async function checkUrl(url, fetchImpl = fetch) {
  let last;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchImpl(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return undefined;
      last = `HTTP ${res.status}`;
      if (res.status < 500) break;
    } catch (error) {
      last = error.message;
    }
  }
  return last;
}

function readInputs() {
  const templatesDir = join(ROOT, "templates");
  const templateDirs = readdirSync(templatesDir).filter((name) =>
    statSync(join(templatesDir, name)).isDirectory()
  );
  const linksJson = readFileSync(join(templatesDir, "links.json"), "utf8");
  const sources = {};
  for (const name of readdirSync(join(ROOT, "bin"))) {
    if (name.endsWith(".ts") && !name.endsWith(".test.ts")) {
      sources[`bin/${name}`] = readFileSync(join(ROOT, "bin", name), "utf8");
    }
  }
  return { templateDirs, linksJson, sources };
}

export async function main(args, fetchImpl = fetch) {
  const offline = args.includes("--offline");
  const { errors, urls } = collectLinks(readInputs());

  if (!offline) {
    const results = await Promise.all(
      [...urls].map(async ([url, where]) => {
        const problem = await checkUrl(url, fetchImpl);
        return problem && `${where}: ${url} answered ${problem}`;
      })
    );
    errors.push(...results.filter(Boolean));
  }

  for (const error of errors) console.error(error);
  if (errors.length) {
    console.error(`links: ${errors.length} problem(s)`);
    return 1;
  }
  console.log(
    `links: ${urls.size} link(s) ${offline ? "well formed" : "well formed and reachable"}`
  );
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
