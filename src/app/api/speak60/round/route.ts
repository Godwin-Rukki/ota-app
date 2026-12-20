import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: prompts, error } = await sb
    .from("prompts")
    .select("id, text, type, topic, prep_words, level, duration_sec")
    .eq("kind", "speak")
    .eq("reviewed", true)
    .eq("active", true);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!prompts?.length) return NextResponse.json({ error: "No prompts available" }, { status: 404 });

  // shuffle and pick 3 (try to get different types)
  const shuffled = [...prompts].sort(() => Math.random() - 0.5);
  const picked: typeof prompts = [];
  const usedTypes = new Set<string>();
  for (const p of shuffled) {
    if (picked.length >= 3) break;
    if (!usedTypes.has(p.type ?? "")) {
      picked.push(p);
      usedTypes.add(p.type ?? "");
    }
  }
  // fill up if not enough distinct types
  for (const p of shuffled) {
    if (picked.length >= 3) break;
    if (!picked.includes(p)) picked.push(p);
  }

  return NextResponse.json({ prompts: picked.slice(0, 3) });
}
