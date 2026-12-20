import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  markDailyTaskDone,
  upgradeStatus,
  nextReviewDate,
  computeLevel,
} from "@/lib/daily-set-helper";

type UseItResult = {
  word_id: string;
  sentence: string;
  verdict: "correct" | "almost" | "wrong";
  xpEarned: number;
  timeTakenMs: number;
};

export async function POST(req: NextRequest) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { results, totalXp }: { results: UseItResult[]; totalXp: number } = await req.json();
  if (!Array.isArray(results)) return NextResponse.json({ error: "Bad payload" }, { status: 400 });

  const totalMs = results.reduce((s, r) => s + r.timeTakenMs, 0);
  const startedAt = new Date(Date.now() - totalMs).toISOString();

  const { data: session, error: sessionError } = await sb
    .from("sessions")
    .insert({
      user_id: user.id,
      kind: "free",
      started_at: startedAt,
      completed_at: new Date().toISOString(),
      xp_earned: totalXp,
    })
    .select("id")
    .single();

  if (sessionError) return NextResponse.json({ error: sessionError.message }, { status: 500 });

  const { error: attemptsError } = await sb.from("attempts").insert(
    results.map(r => ({
      session_id: session.id,
      user_id: user.id,
      game: "use_it",
      word_id: r.word_id,
      input_mode: "text",
      answer_text: r.sentence,
      is_correct: r.verdict === "correct",
      score: r.xpEarned,
      time_ms: r.timeTakenMs,
      hints_used: 0,
    }))
  );

  if (attemptsError) return NextResponse.json({ error: attemptsError.message }, { status: 500 });

  // Update user_words
  const wordIds = results.map(r => r.word_id);
  const { data: existing } = await sb
    .from("user_words")
    .select("word_id, box, status, times_correct, times_wrong")
    .eq("user_id", user.id)
    .in("word_id", wordIds);

  const existingMap = Object.fromEntries((existing ?? []).map(e => [e.word_id, e]));

  const upserts = results.map(r => {
    const curr = existingMap[r.word_id];
    const isGood = r.verdict === "correct" || r.verdict === "almost";
    const newBox = isGood
      ? Math.min(5, (curr?.box ?? 1) + 1)
      : Math.max(1, (curr?.box ?? 1) - 1);
    const candidateStatus = isGood ? "used" : "seen";
    const newStatus = upgradeStatus(curr?.status, candidateStatus);
    return {
      user_id: user.id,
      word_id: r.word_id,
      status: newStatus,
      box: newBox,
      next_review_at: nextReviewDate(newBox),
      times_correct: (curr?.times_correct ?? 0) + (isGood ? 1 : 0),
      times_wrong: (curr?.times_wrong ?? 0) + (isGood ? 0 : 1),
      updated_at: new Date().toISOString(),
    };
  });

  await sb.from("user_words").upsert(upserts, { onConflict: "user_id,word_id" });

  // Update profile XP + level
  const { data: profile } = await sb
    .from("profiles")
    .select("xp")
    .eq("id", user.id)
    .single();

  const newXp = (profile?.xp ?? 0) + totalXp;
  await sb.from("profiles").update({
    xp: newXp,
    level: computeLevel(newXp),
  }).eq("id", user.id);

  // Mark daily task done
  await markDailyTaskDone(user.id, "use_it", sb);

  return NextResponse.json({ ok: true, totalXp });
}
