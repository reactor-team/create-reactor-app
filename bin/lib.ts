import chalk from "chalk";

// Aliases for cases where a model's public name differs from its template
// folder in the repo. Leave empty when names map 1:1 to folders.
export const MODEL_MAP: Record<string, string> = {};

export function resolveTemplateFolder(name: string): string {
  return MODEL_MAP[name] ?? name;
}

export function formatAvailableModels(repoTemplates: string[]): string {
  const lines: string[] = [];

  // Section 1: explicit name → folder aliases, with the resolved folder
  // shown in a lighter, italic style.
  const mappings = Object.entries(MODEL_MAP).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  for (const [name, folder] of mappings) {
    if (repoTemplates.includes(folder)) {
      lines.push(`  ${name}${chalk.dim.italic(` → ${folder}`)}`);
    }
  }

  // Section 2: remaining folders that aren't already covered by an alias.
  const mappedTargets = new Set(Object.values(MODEL_MAP));
  const remaining = repoTemplates
    .filter((folder) => !mappedTargets.has(folder))
    .sort();
  for (const folder of remaining) {
    lines.push(`  ${folder}`);
  }

  if (lines.length === 0) {
    lines.push("  (none)");
  }

  return lines.join("\n");
}

// Links printed after a scaffold. Every link the CLI prints must stay on a
// Reactor-owned host: an invite link (Discord, Slack) expires without its URL
// failing, so nothing would tell us it broke. `pnpm check:links` enforces that.
export const API_KEYS_URL = "https://www.reactor.inc/account/api-keys";
export const USAGE_URL = "https://www.reactor.inc/account/usage";
export const SUPPORT_URL = "https://www.reactor.inc/account/support";
export const QUICKSTART_URL = "https://docs.reactor.inc/quickstart";

// The file in templates/ that names each template's public pages. It ships
// from the default branch with the templates, so a new link needs no release.
export const TEMPLATE_LINKS_FILE = "links.json";

export type TemplateLinks = { docs?: string; modelPage?: string };

// Reads one template's entry from links.json. Anything missing or malformed
// yields no links, and the closing message falls back to the quickstart:
// a scaffold that already succeeded must never fail on its farewell.
export function readTemplateLinks(
  raw: string | undefined,
  template: string
): TemplateLinks {
  if (raw === undefined) return {};
  let entry: unknown;
  try {
    entry = (JSON.parse(raw) as Record<string, unknown>)[template];
  } catch {
    return {};
  }
  if (typeof entry !== "object" || entry === null) return {};
  const links: TemplateLinks = {};
  for (const key of ["docs", "modelPage"] as const) {
    const value = (entry as Record<string, unknown>)[key];
    if (typeof value === "string" && value.startsWith("https://")) {
      links[key] = value;
    }
  }
  return links;
}

export function formatNextSteps(options: {
  projectName: string;
  isSingleProject: boolean;
  links: TemplateLinks;
}): string {
  const { projectName, isSingleProject, links } = options;
  const lines = [chalk.cyan("Next steps:"), `  cd ${projectName}`];
  if (isSingleProject) {
    lines.push(
      "  cp .env.example .env.local",
      `  # Set REACTOR_API_KEY in .env.local. Create a key at ${API_KEYS_URL}`,
      "  pnpm dev"
    );
  } else {
    lines.push(
      "  # This template runs as more than one part.",
      "  # README.md has the setup for each one.",
      `  # Create a Reactor API key at ${API_KEYS_URL}`
    );
  }

  const learnMore: [string, string][] = links.docs
    ? [["Model docs", links.docs]]
    : [["Docs", QUICKSTART_URL]];
  if (links.modelPage) learnMore.push(["Model page", links.modelPage]);
  learnMore.push(["Usage", USAGE_URL], ["Help", SUPPORT_URL]);
  const width = Math.max(...learnMore.map(([label]) => label.length)) + 3;

  lines.push("", chalk.cyan("Learn more:"));
  for (const [label, url] of learnMore) {
    lines.push(`  ${`${label}:`.padEnd(width)}${url}`);
  }
  return lines.map((line) => chalk.white(line)).join("\n") + "\n";
}

export function parseArgs(args: string[]): {
  projectName?: string;
  model?: string;
  token?: string;
  help: boolean;
} {
  const result: {
    projectName?: string;
    model?: string;
    token?: string;
    help: boolean;
  } = { help: false };
  const positionalArgs: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--help" || arg === "-h") {
      result.help = true;
    } else if (arg === "--token" || arg === "-t") {
      result.token = args[++i];
    } else if (arg.startsWith("--token=")) {
      result.token = arg.split("=")[1];
    } else if (arg === "--model" || arg === "-m") {
      result.model = args[++i];
    } else if (arg.startsWith("--model=")) {
      result.model = arg.slice("--model=".length);
    } else if (!arg.startsWith("-")) {
      positionalArgs.push(arg);
    }
  }

  result.projectName = positionalArgs[0];

  return result;
}
