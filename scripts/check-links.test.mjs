import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkUrl, collectLinks, hostProblem } from "./check-links.mjs";

const DOCS = "https://docs.reactor.inc/model-api-reference/helios/overview";
const PAGE = "https://www.reactor.inc/models/helios";

function collect({
  templateDirs = ["helios"],
  links = { helios: { docs: DOCS, modelPage: PAGE } },
  sources = {},
} = {}) {
  return collectLinks({
    templateDirs,
    linksJson: JSON.stringify(links),
    sources,
  });
}

describe("templates/links.json", () => {
  it("accepts a template without an entry", () => {
    const { errors, urls } = collect({
      templateDirs: ["helios", "other"],
    });
    assert.deepEqual(errors, []);
    assert.deepEqual([...urls.keys()], [DOCS, PAGE]);
  });

  it("rejects an entry without a folder", () => {
    const { errors } = collect({
      links: { helios: { docs: DOCS }, removed: { docs: DOCS } },
    });
    assert.match(errors.join("\n"), /no folder templates\/removed/);
  });

  it("rejects unknown keys, non-https values and outside hosts", () => {
    const { errors } = collect({
      links: {
        helios: {
          playground: PAGE,
          docs: "http://docs.reactor.inc/x",
          modelPage: "https://discord.gg/abc",
        },
      },
    });
    assert.equal(errors.length, 3, errors.join("\n"));
    assert.match(errors[0], /unknown key "playground"/);
    assert.match(errors[1], /must be an https URL/);
    assert.match(errors[2], /not on a Reactor-owned host/);
  });

  it("reports a file that is not JSON", () => {
    const { errors } = collectLinks({
      templateDirs: [],
      linksJson: "{",
      sources: {},
    });
    assert.match(errors[0], /^templates\/links.json: /);
  });
});

describe("URLs in the CLI source", () => {
  it("collects Reactor links and skips runtime and API URLs", () => {
    const { errors, urls } = collect({
      sources: {
        "bin/lib.ts": [
          'const A = "https://www.reactor.inc/account/api-keys";',
          "const B = `https://${token}@${REPO_URL}`;",
          "fetch(`https://api.github.com/repos/x/y`);",
        ].join("\n"),
      },
    });
    assert.deepEqual(errors, []);
    assert.ok(urls.has("https://www.reactor.inc/account/api-keys"));
    assert.equal(urls.size, 3); // DOCS, PAGE and the api-keys link
  });

  it("rejects an invite link", () => {
    const { errors } = collect({
      sources: {
        "bin/create-reactor-app.ts":
          "console.log(`  Discord: https://discord.gg/xSbBWECQRk\\n`);",
      },
    });
    assert.equal(errors.length, 1);
    assert.match(
      errors[0],
      /discord\.gg\/xSbBWECQRk is not on a Reactor-owned host/
    );
  });
});

describe("hostProblem", () => {
  it("allows only Reactor hosts", () => {
    assert.equal(hostProblem("x", PAGE), undefined);
    assert.match(
      hostProblem("x", "https://join.slack.com/t/a"),
      /not on a Reactor-owned host/
    );
  });
});

describe("checkUrl", () => {
  const respond = (...statuses) => {
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(url);
      const status = statuses[Math.min(calls.length - 1, statuses.length - 1)];
      return { ok: status >= 200 && status < 300, status };
    };
    return { calls, fetchImpl };
  };

  it("passes a 2xx", async () => {
    assert.equal(await checkUrl(PAGE, respond(200).fetchImpl), undefined);
  });

  it("fails a 404 without retrying", async () => {
    const { calls, fetchImpl } = respond(404);
    assert.equal(await checkUrl(PAGE, fetchImpl), "HTTP 404");
    assert.equal(calls.length, 1);
  });

  it("retries a 5xx once", async () => {
    const { calls, fetchImpl } = respond(503, 200);
    assert.equal(await checkUrl(PAGE, fetchImpl), undefined);
    assert.equal(calls.length, 2);
  });

  it("reports a network error", async () => {
    const fetchImpl = async () => {
      throw new Error("getaddrinfo ENOTFOUND");
    };
    assert.equal(await checkUrl(PAGE, fetchImpl), "getaddrinfo ENOTFOUND");
  });
});
