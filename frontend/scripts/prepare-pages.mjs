import { copyFile, readdir, writeFile } from "node:fs/promises";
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
}
