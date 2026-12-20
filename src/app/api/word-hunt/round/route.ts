import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: profile } = await sb
    .from("profiles")
    .select("word_level")
    .eq("id", user.id)
    .single();
  const wordLevel = profile?.word_level ?? 3;

  const { data: wordRows, error: wordError } = await sb
    .from("words")
    .select("id, lemma, part_of_speech, definition, example, level")
    .eq("reviewed", true)
    .lte("level", wordLevel);

  if (wordError) return NextResponse.json({ error: wordError.message }, { status: 500 });
  if (!wordRows?.length) return NextResponse.json({ error: "No words at your level" }, { status: 404 });

  const wordMap = Object.fromEntries(wordRows.map(w => [w.id, w]));

  const { data: clueRows, error: clueError } = await sb
    .from("clues")
    .select("id, word_id, clue_text, accepted_answers")
    .eq("reviewed", true)
    .in("word_id", Object.keys(wordMap));

  if (clueError) return NextResponse.json({ error: clueError.message }, { status: 500 });
  if (!clueRows?.length) return NextResponse.json({ error: "No clues available" }, { status: 404 });

  const shuffled = [...clueRows].sort(() => Math.random() - 0.5).slice(0, 10);

  const clues = shuffled.map(c => ({
    clue_id: c.id,
    clue_text: c.clue_text,
    accepted_answers: c.accepted_answers,
    word_id: c.word_id,
    lemma: wordMap[c.word_id]?.lemma ?? "",
    part_of_speech: wordMap[c.word_id]?.part_of_speech ?? "",
    definition: wordMap[c.word_id]?.definition ?? "",
    example: wordMap[c.word_id]?.example ?? "",
    level: wordMap[c.word_id]?.level ?? 1,
  }));

  return NextResponse.json({ clues });
}
