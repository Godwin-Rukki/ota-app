import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

function readJson(filePath) {
  const buf = readFileSync(filePath);
  if (buf[0] === 0xFF && buf[1] === 0xFE) return JSON.parse(buf.toString("utf16le").replace(/^﻿/, ""));
  if (buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) return JSON.parse(buf.slice(3).toString("utf8"));
  return JSON.parse(buf.toString("utf8"));
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const envText = readFileSync(resolve(__dirname, "../.env.local"), "utf8");
const env = {};
for (const line of envText.split("\n")) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const eq = trimmed.indexOf("=");
  if (eq < 0) continue;
  let val = trimmed.slice(eq + 1);
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    val = val.slice(1, -1);
  }
  env[trimmed.slice(0, eq)] = val;
}

const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const CONTENT = resolve(__dirname, "../design-system/content");
const WORD_FILES = ["words.adult.json", "words.teen.json", "words.preteen.json", "words.child.json"];

// ── Words ────────────────────────────────────────────────────────────────────
let total = 0, errors = 0;

for (const file of WORD_FILES) {
  const rows = readJson(resolve(CONTENT, file));
  console.log(`\nSeeding ${file} (${rows.length} words)...`);

  for (const row of rows) {
    const { clues: clueRows, ...wordData } = row;
    const { data: existing } = await sb.from("words").select("id").eq("lemma", row.lemma).maybeSingle();

    let word = existing;
    let error = null;

    if (!existing) {
      const res = await sb.from("words").insert({ ...wordData, reviewed: true }).select("id").single();
      word = res.data;
      error = res.error;
    }

    if (error) { console.error("  ERR word", row.lemma, error.message); errors++; continue; }

    for (const clue of clueRows ?? []) {
      const { error: ce } = await sb.from("clues").insert({ ...clue, word_id: word.id, reviewed: true });
      if (ce) console.error("  ERR clue for", row.lemma, ce.message);
    }

    total++;
    process.stdout.write(".");
  }
}

console.log(`\n\nWords done. ${total} seeded, ${errors} errors.`);

// ── Prompts (speak + quick_fire) ─────────────────────────────────────────────
for (const file of ["prompts.json", "quickfire.json"]) {
  const path = resolve(CONTENT, file);
  if (!existsSync(path)) { console.log(`\nSkipping ${file} (not generated yet).`); continue; }
  const rows = readJson(path);
  console.log(`\nSeeding ${file} (${rows.length} prompts)...`);
  const BATCH = 200;
  let inserted = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH).map(r => ({ ...r, reviewed: true, active: true }));
    const { error } = await sb.from("prompts").insert(chunk);
    if (error) { console.error(`  ERR batch ${i}-${i + BATCH}:`, error.message); }
    else { inserted += chunk.length; process.stdout.write("."); }
  }
  console.log(`\n  ${inserted}/${rows.length} inserted.`);
}

// ── Topic cards ───────────────────────────────────────────────────────────────
const topicsPath = resolve(CONTENT, "topics.json");
if (!existsSync(topicsPath)) {
  console.log("\nSkipping topics.json (not generated yet).");
} else {
  const rows = readJson(topicsPath);
  console.log(`\nSeeding topics.json (${rows.length} topic cards)...`);
  const { error } = await sb.from("topic_cards").insert(rows.map(r => ({ ...r, reviewed: true, active: true })));
  if (error) console.error("  ERR topic_cards:", error.message);
  else console.log(`  ${rows.length} inserted.`);
}

console.log("\nAll done.");
