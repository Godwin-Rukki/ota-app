import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  // Fetch words at levels 2-9 for placement test
  const { data: wordRows, error: wordError } = await sb
    .from("words")
    .select("id, lemma, part_of_speech, definition, level")
    .eq("reviewed", true)
    .gte("level", 2)
    .lte("level", 9);

  if (wordError || !wordRows?.length) {
    return NextResponse.json({ error: "No words available for placement" }, { status: 404 });
  }

  const wordMap = Object.fromEntries(wordRows.map(w => [w.id, w]));

  const { data: clueRows, error: clueError } = await sb
    .from("clues")
    .select("id, word_id, clue_text, accepted_answers")
    .eq("reviewed", true)
    .in("word_id", Object.keys(wordMap));

  if (clueError || !clueRows?.length) {
    return NextResponse.json({ error: "No clues for placement" }, { status: 404 });
  }

  // Pick 10 questions spread across levels 2-9
  const byLevel: Record<number, typeof clueRows> = {};
  for (const c of clueRows) {
    const lvl = wordMap[c.word_id]?.level ?? 2;
    if (!byLevel[lvl]) byLevel[lvl] = [];
    byLevel[lvl].push(c);
  }

  const levels = [2, 3, 4, 5, 5, 6, 6, 7, 8, 9];
  const selected: typeof clueRows = [];
  const usedIds = new Set<string>();

  for (const lvl of levels) {
    const pool = (byLevel[lvl] ?? []).filter(c => !usedIds.has(c.id));
    if (!pool.length) {
      // Fall back to any available clue
      const any = clueRows.find(c => !usedIds.has(c.id));
      if (any) { selected.push(any); usedIds.add(any.id); }
      continue;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    selected.push(pick);
    usedIds.add(pick.id);
  }

  const questions = selected.map(c => ({
    clue_id: c.id,
    clue_text: c.clue_text,
    accepted_answers: c.accepted_answers,
    word_id: c.word_id,
    lemma: wordMap[c.word_id]?.lemma ?? "",
    level: wordMap[c.word_id]?.level ?? 2,
  }));

  return NextResponse.json({ questions });
}
