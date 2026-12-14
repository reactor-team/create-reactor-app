import { describe, expect, it } from "vitest";
import {
  resolveTemplateFolder,
  formatAvailableModels,
  formatNextSteps,
  parseArgs,
  readTemplateLinks,
} from "./lib.js";

describe("resolveTemplateFolder", () => {
  it("returns the name unchanged when there is no alias", () => {
    expect(resolveTemplateFolder("helios")).toBe("helios");
  });
});

describe("formatAvailableModels", () => {
  it("lists remaining folders sorted, with a placeholder when empty", () => {
    expect(formatAvailableModels(["lingbot", "helios"])).toBe(
      "  helios\n  lingbot"
    );
    expect(formatAvailableModels([])).toBe("  (none)");
  });
});

describe("parseArgs", () => {
  it("parses a project name and --model=<name>", () => {
    expect(parseArgs(["my-app", "--model=helios"])).toEqual({
      help: false,
      projectName: "my-app",
      model: "helios",
    });
  });

  it("parses --model/-m and --token/-t as separate flag+value pairs", () => {
    expect(
      parseArgs(["--model", "lingbot", "my-app", "--token", "ghp_x"])
    ).toEqual({
      help: false,
      projectName: "my-app",
      model: "lingbot",
      token: "ghp_x",
    });
  });

  it("sets help on --help/-h", () => {
    expect(parseArgs(["--help"]).help).toBe(true);
    expect(parseArgs(["-h"]).help).toBe(true);
  });

  it("leaves projectName undefined when no positional arg is given", () => {
    expect(parseArgs(["--model=helios"]).projectName).toBeUndefined();
  });
});

describe("readTemplateLinks", () => {
  const raw = JSON.stringify({
    helios: {
      docs: "https://docs.reactor.inc/model-api-reference/helios/overview",
      modelPage: "https://www.reactor.inc/models/helios",
    },
    empty: {},
    odd: { docs: "http://insecure.example", modelPage: 3 },
  });

  it("returns the template's links", () => {
    expect(readTemplateLinks(raw, "helios")).toEqual({
      docs: "https://docs.reactor.inc/model-api-reference/helios/overview",
      modelPage: "https://www.reactor.inc/models/helios",
    });
  });

  it("returns no links for an empty, missing or malformed entry", () => {
    expect(readTemplateLinks(raw, "empty")).toEqual({});
    expect(readTemplateLinks(raw, "missing")).toEqual({});
    expect(readTemplateLinks(raw, "odd")).toEqual({});
  });

  it("returns no links when the file is absent or not JSON", () => {
    expect(readTemplateLinks(undefined, "helios")).toEqual({});
    expect(readTemplateLinks("{not json", "helios")).toEqual({});
  });
});

describe("formatNextSteps", () => {
  it("names the API key and links the model's pages", () => {
    expect(
      formatNextSteps({
        projectName: "my-app",
        isSingleProject: true,
        links: {
          docs: "https://docs.reactor.inc/model-api-reference/fast-h3-omni/overview",
          modelPage: "https://www.reactor.inc/models/fast-h3-omni",
        },
      })
    ).toBe(
      [
        "Next steps:",
        "  cd my-app",
        "  cp .env.example .env.local",
        "  # Set REACTOR_API_KEY in .env.local. Create a key at https://www.reactor.inc/account/api-keys",
        "  pnpm dev",
        "",
        "Learn more:",
        "  Model docs:  https://docs.reactor.inc/model-api-reference/fast-h3-omni/overview",
        "  Model page:  https://www.reactor.inc/models/fast-h3-omni",
        "  Usage:       https://www.reactor.inc/account/usage",
        "  Help:        https://www.reactor.inc/account/support",
        "",
      ].join("\n")
    );
  });

  it("falls back to the quickstart for a template without links", () => {
    expect(
      formatNextSteps({
        projectName: "stream",
        isSingleProject: false,
        links: {},
      })
    ).toBe(
      [
        "Next steps:",
        "  cd stream",
        "  # This template runs as more than one part.",
        "  # README.md has the setup for each one.",
        "  # Create a Reactor API key at https://www.reactor.inc/account/api-keys",
        "",
        "Learn more:",
        "  Docs:   https://docs.reactor.inc/quickstart",
        "  Usage:  https://www.reactor.inc/account/usage",
        "  Help:   https://www.reactor.inc/account/support",
        "",
      ].join("\n")
    );
  });

  it("never prints a community invite link", () => {
    const out = formatNextSteps({
      projectName: "x",
      isSingleProject: true,
      links: {},
    });
    expect(out).not.toMatch(/discord|slack/i);
  });
});
