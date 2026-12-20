import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: prompts, error } = await sb
    .from("prompts")
    .select("id, text, topic, bridge_phrase, level")
    .eq("kind", "quick_fire")
    .eq("reviewed", true)
    .eq("active", true);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!prompts?.length) return NextResponse.json({ error: "No questions available" }, { status: 404 });

  const shuffled = [...prompts].sort(() => Math.random() - 0.5).slice(0, 6);
  return NextResponse.json({ prompts: shuffled });
}
