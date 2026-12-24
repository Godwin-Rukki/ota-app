import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { computeLevel, xpProgress, getTier } from "@/lib/daily-set-helper";

const TIER_EMOJI: Record<string, string> = {
  Starter: "🌱",
  Talker: "🗣️",
  Speaker: "🎙️",
  Storyteller: "📖",
  Orator: "🏛️",
};

const WORD_LEVEL_LABEL: Record<number, string> = {
  2: "Beginner",
  3: "Elementary",
  4: "Pre-Intermediate",
  5: "Intermediate",
  6: "Upper-Intermediate",
  7: "Advanced",
  8: "Proficient",
  9: "Expert",
};

export default async function PathPage() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await sb
    .from("profiles")
    .select("xp, level, streak_current, streak_best, word_level, daily_goal_min")
    .eq("id", user.id)
    .single();

  const xp = profile?.xp ?? 0;
  const level = profile?.level ?? computeLevel(xp);
  const progress = xpProgress(xp);
  const tier = getTier(level);
  const streakCurrent = profile?.streak_current ?? 0;
  const streakBest = profile?.streak_best ?? 0;
  const wordLevel = profile?.word_level ?? 5;
  const dailyGoal = profile?.daily_goal_min ?? 10;

  return (
    <div className="p-5 md:p-10 max-w-2xl space-y-5">
      <h1 className="text-3xl font-extrabold" style={{ color: "var(--ink)" }}>
        Your path
      </h1>

      {/* Level card */}
      <div
        className="rounded-2xl border-[2.5px] p-6"
        style={{ background: "var(--lilac)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}
      >
        <div className="text-5xl mb-2 text-center">{TIER_EMOJI[tier]}</div>
        <div className="text-center font-extrabold text-2xl mb-1">
          Level {level} · {tier}
        </div>
        <div className="text-center text-sm font-semibold mb-5" style={{ color: "var(--ink)", opacity: 0.7 }}>
          {xp} XP total
        </div>

        {/* XP bar */}
        <div
          className="h-3 rounded-full border-[2px] overflow-hidden"
          style={{ borderColor: "var(--ink)", background: "var(--soft)" }}
        >
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${progress}%`, background: "var(--ink)" }}
          />
        </div>
        <div className="flex justify-between text-xs font-semibold mt-1" style={{ color: "var(--ink)", opacity: 0.6 }}>
          <span>{progress} / 100 XP</span>
          <span>{level < 50 ? `Level ${level + 1}` : "Max level"}</span>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 gap-4">
        <div className="card p-4 text-center">
          <div className="text-3xl font-extrabold">{streakCurrent}</div>
          <div className="text-xs font-semibold mt-1" style={{ color: "var(--muted)" }}>Day streak</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-3xl font-extrabold">{streakBest}</div>
          <div className="text-xs font-semibold mt-1" style={{ color: "var(--muted)" }}>Best streak</div>
        </div>
      </div>

      {/* Settings summary */}
      <div className="card p-4 space-y-3">
        <div className="flex justify-between items-center">
          <span className="text-sm font-semibold">Word difficulty</span>
          <span className="text-sm font-bold">{WORD_LEVEL_LABEL[wordLevel] ?? `Level ${wordLevel}`}</span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-sm font-semibold">Daily goal</span>
          <span className="text-sm font-bold">{dailyGoal} min / day</span>
        </div>
      </div>

      {/* Tier ladder */}
      <div>
        <div className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: "var(--muted)" }}>
          Tiers
        </div>
        <div className="space-y-2">
          {[
            { label: "Starter", range: "1-5", emoji: "🌱" },
            { label: "Talker", range: "6-15", emoji: "🗣️" },
            { label: "Speaker", range: "16-25", emoji: "🎙️" },
            { label: "Storyteller", range: "26-38", emoji: "📖" },
            { label: "Orator", range: "39-50", emoji: "🏛️" },
          ].map((t) => (
            <div
              key={t.label}
              className="flex items-center gap-3 rounded-xl px-4 py-2 border-[2px] text-sm font-semibold"
              style={{
                borderColor: t.label === tier ? "var(--ink)" : "transparent",
                background: t.label === tier ? "var(--lime)" : "var(--soft)",
                fontWeight: t.label === tier ? 800 : 600,
              }}
            >
              <span>{t.emoji}</span>
              <span className="flex-1">{t.label}</span>
              <span style={{ color: "var(--muted)" }}>Levels {t.range}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
