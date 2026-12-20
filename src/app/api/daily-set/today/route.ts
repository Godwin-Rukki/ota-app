import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getOrCreateDailySet, computeLevel, xpProgress, getTier } from "@/lib/daily-set-helper";

export async function GET() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: profile } = await sb
    .from("profiles")
    .select("xp, level, streak_current, streak_best, last_daily_date, daily_goal_min")
    .eq("id", user.id)
    .single();

  const dailySet = await getOrCreateDailySet(user.id, sb);

  const xp = profile?.xp ?? 0;
  const level = computeLevel(xp);
  const progress = xpProgress(xp);

  return NextResponse.json({
    dailySet,
    profile: {
      xp,
      level,
      xpProgress: progress,
      tier: getTier(level),
      streak_current: profile?.streak_current ?? 0,
      streak_best: profile?.streak_best ?? 0,
      last_daily_date: profile?.last_daily_date ?? null,
      daily_goal_min: profile?.daily_goal_min ?? 10,
    },
  });
}
