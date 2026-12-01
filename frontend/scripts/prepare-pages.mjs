import { copyFile, readFile, readdir, writeFile } from "node:fs/promises";

// Anything shipped to GitHub Pages is public. Fail the build if a provider key leaked in.
const KEY_PATTERNS = [
  /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}/, // OpenAI / Anthropic / DeepSeek / Moonshot style
  /\bpplx-[A-Za-z0-9]{20,}/, // Perplexity
  /\bAIza[0-9A-Za-z_-]{30,}/, // Google / Gemini
];

async function assertNoSecrets(dir) {
  const files = await readdir(dir, { recursive: true, withFileTypes: true });
  const hits = [];
  for (const f of files) {
    if (!f.isFile() || !/\.(js|html|txt|json|map)$/.test(f.name)) continue;
    const path = join(f.parentPath ?? f.path, f.name);
    const text = await readFile(path, "utf8");
    for (const re of KEY_PATTERNS) {
      const m = text.match(re);
      if (m) hits.push(`${relative(dir, path)}: ${m[0].slice(0, 8)}…`);
    }
  }
  if (hits.length) {
    console.error("✖ Possible API keys found in the static export:\n  " + hits.join("\n  "));
    console.error("  Keys belong on the backend only — never in NEXT_PUBLIC_* variables.");
    process.exit(1);
  }
}
import { join, relative, sep } from "node:path";

if (process.env.NEXT_PUBLIC_PAGES_EXPORT === "1") {
  const output = "out";
  const entries = await readdir(output, { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".txt")) continue;
    const parent = entry.parentPath ?? entry.path;
    const parts = relative(output, parent).split(sep);
    const segmentIndex = parts.findIndex((part) => part.startsWith("__next."));
    if (segmentIndex < 0) continue;

    // The static client requests dotted paths for nested Next.js segment payloads.
    const source = join(parent, entry.name);
    const routeDirectory = join(output, ...parts.slice(0, segmentIndex));
    const segment = [...parts.slice(segmentIndex), entry.name].join(".");
    await copyFile(source, join(routeDirectory, segment));
  }
  await writeFile(join(output, ".nojekyll"), "");
  await assertNoSecrets(output);
}
