import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { markDailyTaskDone, computeLevel } from "@/lib/daily-set-helper";

export async function POST(req: NextRequest) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { prompt_id, transcript, duration_sec, overall_score, xp_earned } = await req.json() as {
    prompt_id: string;
    transcript: string;
    duration_sec: number;
    overall_score: number;
    xp_earned: number;
  };

  const startedAt = new Date(Date.now() - duration_sec * 1000).toISOString();

  const { data: session, error: sessionError } = await sb
    .from("sessions")
    .insert({
      user_id: user.id,
      kind: "free",
      started_at: startedAt,
      completed_at: new Date().toISOString(),
      xp_earned,
    })
    .select("id")
    .single();

  if (sessionError) return NextResponse.json({ error: sessionError.message }, { status: 500 });

  await sb.from("attempts").insert({
    session_id: session.id,
    user_id: user.id,
    game: "speak_60",
    prompt_id,
    input_mode: "voice",
    answer_text: transcript,
    is_correct: overall_score >= 50,
    score: overall_score,
    time_ms: duration_sec * 1000,
    hints_used: 0,
  });

  const { data: profile } = await sb
    .from("profiles")
    .select("xp")
    .eq("id", user.id)
    .single();

  const newXp = (profile?.xp ?? 0) + xp_earned;
  await sb.from("profiles").update({
    xp: newXp,
    level: computeLevel(newXp),
  }).eq("id", user.id);

  await markDailyTaskDone(user.id, "speak_60", sb);

  return NextResponse.json({ ok: true, xp_earned });
}
