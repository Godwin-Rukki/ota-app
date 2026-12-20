import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: words, error } = await sb
    .from("words")
    .select("id, lemma, part_of_speech, definition, example, level")
    .eq("reviewed", true)
    .gte("level", 3);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!words?.length) return NextResponse.json({ error: "No words available" }, { status: 404 });

  const word = words[Math.floor(Math.random() * words.length)];

  // get accepted answers from clues
  const { data: clues } = await sb
    .from("clues")
    .select("accepted_answers")
    .eq("word_id", word.id)
    .limit(1)
    .single();

  const accepted_answers: string[] = clues?.accepted_answers ?? [word.lemma];

  return NextResponse.json({ word: { ...word, accepted_answers } });
}
