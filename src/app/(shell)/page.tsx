import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOrCreateDailySet, computeLevel, xpProgress, getTier } from "@/lib/daily-set-helper";
import HomeClient from "./home-client";

function getGreeting(): string {
  const hour = new Date().getUTCHours() + 1; // WAT offset
  if (hour >= 5 && hour < 12) return "Good morning.";
  if (hour >= 12 && hour < 17) return "Good afternoon.";
  return "Good evening.";
}

export default async function HomePage() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");

  // New user check: 0 sessions = hasn't completed onboarding
  const { count: sessionCount } = await sb
    .from("sessions")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id);

  if (!sessionCount) redirect("/onboarding");

  const [profileResult, dailySet, wordCountResult] = await Promise.all([
    sb.from("profiles")
      .select("xp, level, streak_current, streak_best, last_daily_date, daily_goal_min")
      .eq("id", user.id)
      .single(),
    getOrCreateDailySet(user.id, sb),
    sb.from("user_words")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id),
  ]);

  const profile = profileResult.data;
  const xp = profile?.xp ?? 0;
  const level = computeLevel(xp);

  return (
    <HomeClient
      profile={{
        xp,
        level,
        xpProgress: xpProgress(xp),
        tier: getTier(level),
        streak_current: profile?.streak_current ?? 0,
        streak_best: profile?.streak_best ?? 0,
        last_daily_date: profile?.last_daily_date ?? null,
      }}
      dailySet={dailySet}
      wordCount={wordCountResult.count ?? 0}
      greeting={getGreeting()}
    />
  );
}
