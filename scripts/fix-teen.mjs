import { readFileSync, writeFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const file = resolve(__dirname, "../design-system/content/words.teen.json");
const raw = readFileSync(file, "utf8");

// Find first complete JSON array by bracket counting (skip strings)
let depth = 0, inStr = false, escape = false, end = -1;
for (let i = 0; i < raw.length; i++) {
  const c = raw[i];
  if (escape) { escape = false; continue; }
  if (c === "\\") { escape = true; continue; }
  if (c === '"') { inStr = !inStr; continue; }
  if (inStr) continue;
  if (c === "[") depth++;
  if (c === "]") { depth--; if (depth === 0) { end = i; break; } }
}

const arr = JSON.parse(raw.slice(0, end + 1));
console.log("Teen words fixed:", arr.length);
writeFileSync(file, JSON.stringify(arr, null, 2));
