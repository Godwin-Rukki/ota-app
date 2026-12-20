import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  markDailyTaskDone,
  upgradeStatus,
  nextReviewDate,
  computeLevel,
} from "@/lib/daily-set-helper";

type AttemptData = {
  clue_id: string;
  word_id: string;
  outcome: "correct" | "close" | "wrong" | "timeout";
  answerGiven: string;
  xpEarned: number;
  timeTakenMs: number;
};

export async function POST(req: NextRequest) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { results, totalXp }: { results: AttemptData[]; totalXp: number } = await req.json();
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
      game: "word_hunt",
      clue_id: r.clue_id,
      word_id: r.word_id,
      input_mode: "text",
      answer_text: r.answerGiven,
      is_correct: r.outcome === "correct",
      score: r.xpEarned,
      time_ms: r.timeTakenMs,
      hints_used: 0,
    }))
  );

  if (attemptsError) return NextResponse.json({ error: attemptsError.message }, { status: 500 });

  // Update user_words (Leitner boxes)
  const wordIds = results.map(r => r.word_id);
  const { data: existing } = await sb
    .from("user_words")
    .select("word_id, box, status, times_correct, times_wrong")
    .eq("user_id", user.id)
    .in("word_id", wordIds);

  const existingMap = Object.fromEntries((existing ?? []).map(e => [e.word_id, e]));

  const upserts = results.map(r => {
    const curr = existingMap[r.word_id];
    const isCorrect = r.outcome === "correct";
    const isClose = r.outcome === "close";
    const newBox = isCorrect
      ? Math.min(5, (curr?.box ?? 1) + 1)
      : isClose
        ? (curr?.box ?? 1)
        : Math.max(1, (curr?.box ?? 1) - 1);
    const candidateStatus = isCorrect ? "recalled" : "seen";
    const newStatus = upgradeStatus(curr?.status, candidateStatus);
    return {
      user_id: user.id,
      word_id: r.word_id,
      status: newStatus,
      box: newBox,
      next_review_at: nextReviewDate(newBox),
      times_correct: (curr?.times_correct ?? 0) + (isCorrect || isClose ? 1 : 0),
      times_wrong: (curr?.times_wrong ?? 0) + (!isCorrect && !isClose ? 1 : 0),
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
  await markDailyTaskDone(user.id, "word_hunt", sb);

  return NextResponse.json({ ok: true, totalXp });
}
