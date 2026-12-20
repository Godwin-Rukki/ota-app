import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const topic = searchParams.get("topic");

  let query = sb
    .from("topic_cards")
    .select("id, topic, title, body, new_words, level")
    .eq("reviewed", true)
    .eq("active", true);

  if (topic && topic !== "random") query = query.eq("topic", topic);

  const { data: cards, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!cards?.length) return NextResponse.json({ error: "No cards available" }, { status: 404 });

  const card = cards[Math.floor(Math.random() * cards.length)];
  return NextResponse.json({ card });
}
