import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Read .env.local manually
const envPath = resolve(__dirname, "../.env.local");
const envText = readFileSync(envPath, "utf8");
const env = Object.fromEntries(
  envText.split("\n").filter(l => l && !l.startsWith("#")).map(l => l.split("=").map(s => s.trim()))
);

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const sb = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function readJson(name) {
  return JSON.parse(readFileSync(resolve(__dirname, "../design-system/content", name), "utf8"));
}

async function seedWords() {
  const rows = readJson("words.sample.json");
  for (const row of rows) {
    const { clues: clueRows, ...wordData } = row;
    const { data: word, error } = await sb
      .from("words")
      .upsert({ ...wordData, reviewed: true }, { onConflict: "lemma" })
      .select("id")
      .single();
    if (error) { console.error("word", row.lemma, error.message); continue; }
    for (const clue of clueRows ?? []) {
      const { error: ce } = await sb.from("clues").upsert({ ...clue, word_id: word.id, reviewed: true });
      if (ce) console.error("clue for", row.lemma, ce.message);
    }
    console.log("word:", row.lemma);
  }
}

async function seedPrompts() {
  const rows = readJson("prompts.sample.json");
  const { error } = await sb.from("prompts").upsert(rows.map(r => ({ ...r, reviewed: true, active: true })));
  if (error) console.error("prompts", error.message);
  else console.log(`prompts: ${rows.length} upserted`);
}

async function seedTopics() {
  const rows = readJson("topics.sample.json");
  const { error } = await sb.from("topic_cards").upsert(rows.map(r => ({ ...r, reviewed: true, active: true })));
  if (error) console.error("topic_cards", error.message);
  else console.log(`topic_cards: ${rows.length} upserted`);
}

console.log("Seeding Ota...");
await seedWords();
await seedPrompts();
await seedTopics();
console.log("Done.");
