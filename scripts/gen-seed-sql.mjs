import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

function readJson(name) {
  return JSON.parse(readFileSync(resolve(root, "design-system/content", name), "utf8"));
}

function readJsonIfExists(name) {
  const p = resolve(root, "design-system/content", name);
  return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : [];
}

function esc(v) {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return `ARRAY[${v.map(x => `'${String(x).replace(/'/g, "''")}'`).join(",")}]`;
  return `'${String(v).replace(/'/g, "''")}'`;
}

const lines = ["-- Ota seed data"];

// words + clues — merge sample + per-band generated files
const wordMap = new Map();
for (const w of [
  ...readJson("words.sample.json"),
  ...readJsonIfExists("words.adult.json"),
  ...readJsonIfExists("words.teen.json"),
  ...readJsonIfExists("words.preteen.json"),
  ...readJsonIfExists("words.child.json"),
]) wordMap.set(w.lemma, w);
const words = [...wordMap.values()];
lines.push("\n-- words");
for (const w of words) {
  const { clues, ...wd } = w;
  const ageBands = esc(wd.age_bands ?? ["adult"]);
  lines.push(
    `INSERT INTO words (lemma, part_of_speech, definition, example, level, age_bands, reviewed) VALUES (${esc(wd.lemma)}, ${esc(wd.part_of_speech)}, ${esc(wd.definition)}, ${esc(wd.example)}, ${esc(wd.level)}, ${ageBands}, ${esc(wd.reviewed !== false)}) ON CONFLICT (lemma) DO UPDATE SET definition=EXCLUDED.definition, reviewed=EXCLUDED.reviewed;`
  );
}

lines.push("\n-- clues (via word lemma join)");
for (const w of words) {
  for (const c of w.clues ?? []) {
    const answers = esc(c.accepted_answers);
    lines.push(
      `INSERT INTO clues (word_id, clue_text, accepted_answers, reviewed) SELECT id, ${esc(c.clue_text)}, ${answers}, ${esc(w.reviewed !== false)} FROM words WHERE lemma=${esc(w.lemma)} ON CONFLICT DO NOTHING;`
    );
  }
}

// prompts
const prompts = [...readJson("prompts.sample.json"), ...readJson("quickfire.sample.json")];
lines.push("\n-- prompts");
for (const p of prompts) {
  lines.push(
    `INSERT INTO prompts (kind, type, topic, region, text, prep_words, bridge_phrase, level, age_bands, duration_sec, reviewed, active) VALUES (${esc(p.kind)}, ${esc(p.type ?? null)}, ${esc(p.topic ?? null)}, ${esc(p.region ?? "global")}, ${esc(p.text)}, ${esc(p.prep_words ?? null)}, ${esc(p.bridge_phrase ?? null)}, ${esc(p.level ?? 3)}, ${esc(p.age_bands ?? ["adult"])}, ${esc(p.duration_sec ?? 60)}, TRUE, TRUE) ON CONFLICT DO NOTHING;`
  );
}

// topic_cards
const topics = readJson("topics.sample.json");
lines.push("\n-- topic_cards");
for (const t of topics) {
  lines.push(
    `INSERT INTO topic_cards (topic, title, body, new_words, source_url, level, age_bands, reviewed, active) VALUES (${esc(t.topic)}, ${esc(t.title)}, ${esc(t.body)}, ${esc(t.new_words ?? null)}, ${esc(t.source_url ?? null)}, ${esc(t.level ?? 3)}, ${esc(t.age_bands ?? ["adult"])}, TRUE, TRUE) ON CONFLICT DO NOTHING;`
  );
}

process.stdout.write(lines.join("\n") + "\n");
