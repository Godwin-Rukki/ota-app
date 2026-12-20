import type { SupabaseClient } from "@supabase/supabase-js";

export type DailyItem = {
  game: string;
  label: string;
  emoji: string;
  done: boolean;
};

export const DAILY_GAMES: DailyItem[] = [
  { game: "word_hunt",  label: "Word Hunt",  emoji: "🔍", done: false },
  { game: "use_it",     label: "Use It",     emoji: "✍️", done: false },
  { game: "speak_60",   label: "Speak 60",   emoji: "🎙️", done: false },
  { game: "quick_fire", label: "Quick Fire", emoji: "⚡", done: false },
];

export const GAME_HREFS: Record<string, string> = {
  word_hunt:  "/play/word-hunt",
  use_it:     "/play/use-it",
  speak_60:   "/play/speak-60",
  quick_fire: "/play/quick-fire",
};

const BOX_DAYS = [0, 1, 2, 4, 7, 14];
const STATUS_RANK: Record<string, number> = { seen: 0, recalled: 1, used: 2, spoken: 3 };

export function nextReviewDate(box: number): string {
  const days = BOX_DAYS[Math.min(box, 5)] ?? 1;
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function upgradeStatus(current: string | undefined, candidate: string): string {
  const curr = STATUS_RANK[current ?? "seen"] ?? 0;
  const next = STATUS_RANK[candidate] ?? 0;
  return next > curr ? candidate : (current ?? "seen");
}

export function computeLevel(xp: number): number {
  return Math.min(50, Math.floor(xp / 100) + 1);
}

export function xpProgress(xp: number): number {
  return xp % 100;
}

export function getTier(level: number): string {
  if (level <= 5) return "Starter";
  if (level <= 15) return "Talker";
  if (level <= 25) return "Speaker";
  if (level <= 38) return "Storyteller";
  return "Orator";
}

export async function getOrCreateDailySet(userId: string, sb: SupabaseClient) {
  const today = new Date().toISOString().slice(0, 10);

  const { data: existing } = await sb
    .from("daily_sets")
    .select("id, items, completed, completed_at, date")
    .eq("user_id", userId)
    .eq("date", today)
    .single();

  if (existing) return existing;

  const items: DailyItem[] = DAILY_GAMES.map(g => ({ ...g }));

  const { data: newSet } = await sb
    .from("daily_sets")
    .insert({ user_id: userId, date: today, items })
    .select("id, items, completed, completed_at, date")
    .single();

  return newSet;
}

export async function markDailyTaskDone(userId: string, gameSlug: string, sb: SupabaseClient) {
  const today = new Date().toISOString().slice(0, 10);

  const { data: dailySet } = await sb
    .from("daily_sets")
    .select("id, items, completed")
    .eq("user_id", userId)
    .eq("date", today)
    .single();

  if (!dailySet || dailySet.completed) return;

  const items = (dailySet.items as DailyItem[]).map(item =>
    item.game === gameSlug ? { ...item, done: true } : item
  );

  const allDone = items.every(i => i.done);

  await sb.from("daily_sets").update({
    items,
    ...(allDone ? { completed: true, completed_at: new Date().toISOString() } : {}),
  }).eq("id", dailySet.id);

  if (allDone) {
    const { data: profile } = await sb
      .from("profiles")
      .select("streak_current, streak_best, last_daily_date, xp")
      .eq("id", userId)
      .single();

    if (profile) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().slice(0, 10);
      const wasYesterday = profile.last_daily_date === yesterdayStr;
      const streakCurrent = wasYesterday ? (profile.streak_current ?? 0) + 1 : 1;
      const bonusXp = 25;
      const newXp = (profile.xp ?? 0) + bonusXp;

      await sb.from("profiles").update({
        streak_current: streakCurrent,
        streak_best: Math.max(profile.streak_best ?? 0, streakCurrent),
        last_daily_date: today,
        xp: newXp,
        level: computeLevel(newXp),
      }).eq("id", userId);
    }
  }
}
