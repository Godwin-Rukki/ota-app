import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: rows, error } = await sb
    .from("user_words")
    .select(`
      word_id,
      status,
      box,
      next_review_at,
      times_correct,
      times_wrong,
      updated_at,
      words (lemma, part_of_speech, definition, level)
    `)
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ words: rows ?? [] });
}
