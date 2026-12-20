import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { word_id, transcript, guessed, guessed_in_ms, xp_earned } = await req.json() as {
    word_id: string;
    transcript: string;
    guessed: boolean;
    guessed_in_ms: number;
    xp_earned: number;
  };

  const { data: session, error: sessionError } = await sb
    .from("sessions")
    .insert({
      user_id: user.id,
      kind: "free",
      started_at: new Date(Date.now() - (guessed_in_ms || 30000)).toISOString(),
      completed_at: new Date().toISOString(),
      xp_earned,
    })
    .select("id")
    .single();

  if (sessionError) return NextResponse.json({ error: sessionError.message }, { status: 500 });

  await sb.from("attempts").insert({
    session_id: session.id,
    user_id: user.id,
    game: "talk_around_it",
    word_id,
    input_mode: "voice",
    answer_text: transcript,
    is_correct: guessed,
    score: xp_earned,
    time_ms: guessed_in_ms,
    hints_used: 0,
  });

  const { data: profile } = await sb.from("profiles").select("xp").eq("id", user.id).single();
  await sb.from("profiles").update({ xp: (profile?.xp ?? 0) + xp_earned }).eq("id", user.id);

  return NextResponse.json({ ok: true });
}
