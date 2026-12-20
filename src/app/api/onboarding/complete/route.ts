import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { computeLevel } from "@/lib/daily-set-helper";

export async function POST(req: NextRequest) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { goal, daily_goal_min, word_level } = await req.json() as {
    goal: string;
    daily_goal_min: number;
    word_level: number;
  };

  const safeWordLevel = Math.max(2, Math.min(9, word_level ?? 3));
  const safeGoalMin = [5, 10, 20].includes(daily_goal_min) ? daily_goal_min : 10;

  await sb.from("profiles").update({
    daily_goal_min: safeGoalMin,
    word_level: safeWordLevel,
  }).eq("id", user.id);

  // Create a placement session so home page doesn't redirect to onboarding again
  await sb.from("sessions").insert({
    user_id: user.id,
    kind: "free",
    started_at: new Date().toISOString(),
    completed_at: new Date().toISOString(),
    xp_earned: 0,
  });

  return NextResponse.json({ ok: true, word_level: safeWordLevel });
}
