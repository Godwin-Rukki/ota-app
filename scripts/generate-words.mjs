/**
 * Admin script: generate retrieval-gap words for a given age band.
 * Usage:
 *   node scripts/generate-words.mjs --band adult    --count 100 --levels 5-9
 *   node scripts/generate-words.mjs --band teen     --count 80  --levels 4-7
 *   node scripts/generate-words.mjs --band preteen  --count 60  --levels 3-6
 *   node scripts/generate-words.mjs --band child    --count 30  --levels 1-4
 *
 * Outputs JSON to stdout. Pipe to a file:
 *   node scripts/generate-words.mjs --band adult --count 100 >> design-system/content/words.adult.json
 *
 * Env: GROQ_API_KEY must be set (or pass --key <key>)
 */

import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

// Load .env.local if present
const envPath = resolve(dirname(fileURLToPath(import.meta.url)), "../.env.local");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const __dirname = dirname(fileURLToPath(import.meta.url));

// ── CLI args ────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
function arg(name) {
  const i = args.indexOf(`--${name}`);
  return i !== -1 ? args[i + 1] : null;
}

const BAND       = arg("band")   ?? "adult";
const COUNT      = parseInt(arg("count")  ?? "50", 10);
const LEVELS_RAW = arg("levels") ?? "5-9";
const API_KEY    = arg("key")    ?? process.env.GROQ_API_KEY;
const BATCH_SIZE = 6; // keep under 1000 output tokens/min on free tier

if (!API_KEY) {
  console.error("GROQ_API_KEY not set. Pass --key or export GROQ_API_KEY.");
  process.exit(1);
}

const [levelMin, levelMax] = LEVELS_RAW.split("-").map(Number);

// Band → age description + guidance for the model
const BAND_META = {
  child:   { ages: "6–8",   guidance: "simple but not baby words; words like 'frustrate', 'concentrate', 'generous', 'patient', 'grateful' that children hear but struggle to say" },
  preteen: { ages: "9–12",  guidance: "words heard in class or books but tricky to produce: 'perceive', 'contradict', 'determine', 'evident', 'significant', 'adequate'" },
  teen:    { ages: "13–17", guidance: "academic and social-emotional retrieval-gap words: 'ambiguous', 'anticipate', 'consequently', 'integrity', 'perspective', 'resilient', 'validate'" },
  adult:   { ages: "18+",   guidance: "professional eloquence words — not obscure, but hard to retrieve under pressure: 'astute', 'candid', 'cogent', 'discern', 'fervent', 'forthright', 'incisive', 'lucid', 'nuanced', 'ostensible', 'ponder', 'rapport', 'scrutinise', 'tenacious', 'ubiquitous', 'zealous'" },
};

const meta = BAND_META[BAND];
if (!meta) { console.error(`Unknown band: ${BAND}. Use child|preteen|teen|adult`); process.exit(1); }

// ── Load existing words to avoid duplicates ─────────────────────────────────
function loadExisting() {
  const paths = [
    resolve(__dirname, "../design-system/content/words.sample.json"),
    resolve(__dirname, `../design-system/content/words.${BAND}.json`),
  ];
  const existing = new Set();
  for (const p of paths) {
    if (existsSync(p)) {
      try {
        const arr = JSON.parse(readFileSync(p, "utf8"));
        for (const w of arr) existing.add(w.lemma.toLowerCase());
      } catch {}
    }
  }
  return existing;
}

// ── Groq call ───────────────────────────────────────────────────────────────
async function generate(existing, batchN) {
  const avoidList = [...existing].slice(0, 80).join(", ");
  const prompt = `You are building a vocabulary database for an English eloquence and articulation app.
Target users: ages ${meta.ages}.
Task: generate ${batchN} DIFFERENT words that belong to the retrieval gap — words people recognise when they hear them but struggle to produce naturally under pressure.
Focus: ${meta.guidance}.
Do NOT include very common words (top 2000 frequency). Do NOT include extremely rare or archaic words. Do NOT repeat any of these already-added words: ${avoidList || "none yet"}.

Return a JSON array. Each object must have exactly these keys:
- "lemma": string (the base form, lowercase)
- "part_of_speech": "noun" | "verb" | "adjective" | "adverb" | "phrase"
- "level": integer ${levelMin}–${levelMax} (difficulty, ${levelMin}=easier, ${levelMax}=harder)
- "definition": string (max 15 words, plain English, no jargon)
- "example": string (one natural sentence a ${meta.ages}-year-old might say or hear; must contain the word)
- "clue_text": string (a clue for a word-guessing game; max 12 words; must NOT contain the lemma or its root)
- "accepted_answers": array of strings (the lemma plus any true alternatives a learner could fairly give)

Return only the JSON array. No commentary.`;

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({
      model: "qwen/qwen3.8-27b",
      temperature: 0.7,
      max_tokens: 900,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: prompt + '\n\nRespond with: {"words": [/* array here */]}' }],
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Groq error ${res.status}: ${err}`);
  }

  const json = await res.json();
  const text = json.choices?.[0]?.message?.content ?? "{}";
  const parsed = JSON.parse(text);
  return Array.isArray(parsed) ? parsed : (parsed.words ?? []);
}

// ── Shape raw output to words.sample.json format ────────────────────────────
function shape(raw, band) {
  const bandArr = band === "child" ? ["kid"] :
                  band === "preteen" ? ["tween"] :
                  band === "teen" ? ["teen", "adult"] :
                  ["adult"];

  return raw
    .filter(w => w.lemma && w.definition && w.clue_text)
    .map(w => ({
      lemma: String(w.lemma).toLowerCase().trim(),
      part_of_speech: w.part_of_speech ?? "adjective",
      level: Math.min(Math.max(Number(w.level) || levelMin, levelMin), levelMax),
      definition: String(w.definition).trim(),
      example: String(w.example ?? "").trim(),
      age_bands: bandArr,
      reviewed: false,
      clues: [{
        clue_text: String(w.clue_text).trim(),
        accepted_answers: Array.isArray(w.accepted_answers) ? w.accepted_answers.map(a => String(a).toLowerCase().trim()) : [w.lemma],
      }],
    }));
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  const existing = loadExisting();
  const all = [];
  let attempts = 0;

  while (all.length < COUNT && attempts < 20) {
    attempts++;
    const need = Math.min(BATCH_SIZE, COUNT - all.length);
    process.stderr.write(`Batch ${attempts}: need ${need}, have ${all.length}/${COUNT}...\n`);

    try {
      const raw = await generate(existing, need);
      const shaped = shape(raw, BAND);
      for (const w of shaped) {
        if (!existing.has(w.lemma) && !all.find(x => x.lemma === w.lemma)) {
          all.push(w);
          existing.add(w.lemma);
        }
      }
    } catch (e) {
      process.stderr.write(`Error: ${e.message}\n`);
      // parse "try again in Xs" from rate limit messages
      const retryMatch = e.message.match(/try again in ([\d.]+)s/i);
      const waitMs = retryMatch ? Math.ceil(parseFloat(retryMatch[1]) * 1000) + 2000 : 65000;
      process.stderr.write(`Waiting ${Math.round(waitMs/1000)}s for rate limit...\n`);
      await new Promise(r => setTimeout(r, waitMs));
      attempts--; // don't count rate-limit waits as attempts
      continue;
    }

    if (all.length < COUNT) await new Promise(r => setTimeout(r, 62000)); // ~1 min between batches
  }

  process.stderr.write(`Done. Generated ${all.length} words.\n`);
  process.stdout.write(JSON.stringify(all, null, 2) + "\n");
}

main();
