import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { markDailyTaskDone, computeLevel } from "@/lib/daily-set-helper";

type Answer = {
  prompt_id: string;
  transcript: string;
  start_latency_ms: number;
  word_count: number;
  filler_count: number;
  bridge_used: boolean;
  xp: number;
};

export async function POST(req: NextRequest) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { answers, total_xp }: { answers: Answer[]; total_xp: number } = await req.json();
  if (!Array.isArray(answers)) return NextResponse.json({ error: "Bad payload" }, { status: 400 });

  const { data: session, error: sessionError } = await sb
    .from("sessions")
    .insert({
      user_id: user.id,
      kind: "free",
      started_at: new Date(Date.now() - answers.length * 15000).toISOString(),
      completed_at: new Date().toISOString(),
      xp_earned: total_xp,
    })
    .select("id")
    .single();

  if (sessionError) return NextResponse.json({ error: sessionError.message }, { status: 500 });

  await sb.from("attempts").insert(
    answers.map(a => ({
      session_id: session.id,
      user_id: user.id,
      game: "quick_fire",
      prompt_id: a.prompt_id,
      input_mode: "voice",
      answer_text: a.transcript,
      is_correct: a.start_latency_ms < 3000,
      score: a.xp,
      time_ms: a.start_latency_ms,
      hints_used: 0,
    }))
  );

  const { data: profile } = await sb.from("profiles").select("xp").eq("id", user.id).single();
  const newXp = (profile?.xp ?? 0) + total_xp;
  await sb.from("profiles").update({
    xp: newXp,
    level: computeLevel(newXp),
  }).eq("id", user.id);

  await markDailyTaskDone(user.id, "quick_fire", sb);

  return NextResponse.json({ ok: true, total_xp });
}
