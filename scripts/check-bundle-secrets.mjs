// Controlla la build di produzione (dist/): niente source map, niente segreti privati.
// Uso: bun run build && node scripts/check-bundle-secrets.mjs [dist]
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { findSecrets } from "./secret-patterns.mjs";

const dist = path.resolve(process.argv[2] ?? "dist");
const TEXT = /\.(js|mjs|css|html|json|txt|webmanifest|svg|map)$/i;
const problems = [];

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else {
      const rel = path.relative(dist, full);
      if (/\.map$/i.test(entry.name)) problems.push(`${rel}: source map pubblicata`);
      if (!TEXT.test(entry.name)) continue;
      const text = await readFile(full, "utf8");
      if (/\/\/# sourceMappingURL=/.test(text)) problems.push(`${rel}: riferimento a source map`);
      for (const hit of findSecrets(text)) problems.push(`${rel}: ${hit}`);
    }
  }
}

try {
  await walk(dist);
} catch (e) {
  console.error(`Impossibile leggere ${dist}: ${e.message} (esegui prima "bun run build")`);
  process.exit(2);
}

if (problems.length) {
  console.error("Segreti o source map trovati nella build:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`OK: nessun segreto privato né source map in ${path.relative(process.cwd(), dist) || "dist"}`);
