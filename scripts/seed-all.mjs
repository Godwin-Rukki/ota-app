import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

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

const FILES = [
  "words.adult.json",
  "words.teen.json",
  "words.preteen.json",
  "words.child.json",
];

let total = 0, errors = 0;

for (const file of FILES) {
  const rows = JSON.parse(readFileSync(resolve(__dirname, "../design-system/content", file), "utf8"));
  console.log(`\nSeeding ${file} (${rows.length} words)...`);

  for (const row of rows) {
    const { clues: clueRows, ...wordData } = row;
    // Check if lemma already exists before inserting
    const { data: existing } = await sb
      .from("words")
      .select("id")
      .eq("lemma", row.lemma)
      .maybeSingle();

    let word = existing;
    let error = null;

    if (!existing) {
      const res = await sb
        .from("words")
        .insert({ ...wordData, reviewed: true })
        .select("id")
        .single();
      word = res.data;
      error = res.error;
    }

    if (error) {
      console.error("  ERR word", row.lemma, error.message);
      errors++;
      continue;
    }

    for (const clue of clueRows ?? []) {
      const { error: ce } = await sb
        .from("clues")
        .insert({ ...clue, word_id: word.id, reviewed: true });
      if (ce) console.error("  ERR clue for", row.lemma, ce.message);
    }

    total++;
    process.stdout.write(".");
  }
}

console.log(`\n\nDone. ${total} words seeded, ${errors} errors.`);
