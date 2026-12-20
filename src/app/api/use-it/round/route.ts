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
  const wordLevel = profile?.word_level ?? 10;

  const { data: words, error } = await sb
    .from("words")
    .select("id, lemma, part_of_speech, definition, example, level")
    .eq("reviewed", true)
    .lte("level", wordLevel);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!words?.length) return NextResponse.json({ error: "No words available" }, { status: 404 });

  const shuffled = [...words].sort(() => Math.random() - 0.5).slice(0, 5);
  return NextResponse.json({ words: shuffled });
}
