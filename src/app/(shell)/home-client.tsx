"use client";

import { useRouter } from "next/navigation";
import { GAME_HREFS, type DailyItem } from "@/lib/daily-set-helper";

type Profile = {
  xp: number;
  level: number;
  xpProgress: number;
  tier: string;
  streak_current: number;
  streak_best: number;
  last_daily_date: string | null;
};

type DailySet = {
  id: string;
  items: DailyItem[];
  completed: boolean;
  date: string;
} | null;

export default function HomeClient({
  profile,
  dailySet,
  wordCount,
  greeting,
}: {
  profile: Profile;
  dailySet: DailySet;
  wordCount: number;
  greeting: string;
}) {
  const router = useRouter();
  const items: DailyItem[] = dailySet?.items ?? [];
  const doneCount = items.filter(i => i.done).length;
  const nextTask = items.find(i => !i.done);

  return (
    <div className="p-5 md:p-10 max-w-2xl pb-28">
      <h1 className="text-4xl font-extrabold mb-1" style={{ color: "var(--ink)" }}>
        {greeting}
      </h1>
      <p className="text-sm font-semibold mb-6" style={{ color: "var(--muted)" }}>
        {doneCount === 4 ? "Daily set done. Well played." : `${doneCount}/4 tasks done today.`}
      </p>

      {/* Level + XP */}
      <div className="rounded-2xl border-[2.5px] p-5 mb-4"
        style={{ background: "var(--lilac)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold uppercase tracking-widest" style={{ color: "var(--ink)", opacity: 0.5 }}>
            {profile.tier}
          </span>
          <span className="text-sm font-extrabold" style={{ color: "var(--ink)" }}>
            Level {profile.level} · {profile.xp} XP
          </span>
        </div>
        <div className="h-3 rounded-full overflow-hidden" style={{ background: "rgba(0,0,0,0.1)" }}>
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${profile.xpProgress}%`, background: "var(--ink)" }}
          />
        </div>
        <p className="text-xs mt-1 font-semibold" style={{ color: "var(--ink)", opacity: 0.5 }}>
          {100 - profile.xpProgress} XP to level {profile.level + 1}
        </p>
      </div>

      {/* Streak */}
      <div className="rounded-2xl border-[2.5px] p-5 mb-5 flex items-center gap-4"
        style={{ background: "var(--pink)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
        <span className="text-4xl">🔥</span>
        <div>
          <div className="font-extrabold text-xl" style={{ color: "var(--ink)" }}>
            {profile.streak_current}-day streak
          </div>
          <div className="text-xs font-semibold" style={{ color: "var(--ink)", opacity: 0.6 }}>
            {profile.streak_current === 0
              ? "Play today to start one."
              : profile.streak_best > profile.streak_current
                ? `Best: ${profile.streak_best} days`
                : "Personal best!"}
          </div>
        </div>
      </div>

      {/* Daily set */}
      <div className="mb-5">
        <div className="flex items-center justify-between mb-3">
          <div className="text-xs font-bold uppercase tracking-widest" style={{ color: "var(--muted)" }}>
            Today&apos;s set
          </div>
          {dailySet?.completed && (
            <span className="text-xs font-bold px-2 py-0.5 rounded-full"
              style={{ background: "var(--mint)", color: "var(--mint-ink)" }}>
              Complete +25 XP
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {items.map((item) => (
            <button
              key={item.game}
              onClick={() => !item.done && router.push(GAME_HREFS[item.game] ?? "/play")}
              disabled={item.done}
              className="flex items-center gap-4 rounded-2xl border-[2.5px] p-4 text-left transition-opacity"
              style={{
                background: item.done ? "var(--soft)" : "var(--card)",
                borderColor: "var(--ink)",
                boxShadow: item.done ? "none" : "var(--shadow)",
                opacity: item.done ? 0.6 : 1,
                cursor: item.done ? "default" : "pointer",
              }}
            >
              <span className="text-2xl">{item.emoji}</span>
              <span className="font-bold flex-1" style={{ color: "var(--ink)" }}>{item.label}</span>
              {item.done ? (
                <span className="text-lg">✓</span>
              ) : (
                <span className="text-sm font-bold" style={{ color: "var(--ink)", opacity: 0.4 }}>Play →</span>
              )}
            </button>
          ))}
        </div>

        {nextTask && !dailySet?.completed && (
          <button
            onClick={() => router.push(GAME_HREFS[nextTask.game] ?? "/play")}
            className="w-full mt-3 py-4 rounded-2xl font-extrabold text-base border-[2.5px]"
            style={{ background: "var(--lime)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}
          >
            Start {nextTask.label}
          </button>
        )}
      </div>

      {/* Word bank teaser */}
      {wordCount > 0 && (
        <button
          onClick={() => router.push("/words")}
          className="w-full rounded-2xl border-[2.5px] p-4 flex items-center gap-4"
          style={{ background: "var(--butter)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
          <span className="text-2xl">📚</span>
          <div className="text-left">
            <div className="font-extrabold" style={{ color: "var(--ink)" }}>{wordCount} words collected</div>
            <div className="text-xs font-semibold" style={{ color: "var(--ink)", opacity: 0.5 }}>Tap to review</div>
          </div>
        </button>
      )}
    </div>
  );
}
