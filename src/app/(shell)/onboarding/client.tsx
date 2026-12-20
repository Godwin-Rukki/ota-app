"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

type Step = "goal" | "daily_goal" | "placement" | "done";

type Question = {
  clue_id: string;
  clue_text: string;
  accepted_answers: string[];
  word_id: string;
  lemma: string;
  level: number;
};

const GOALS = [
  { key: "work",       label: "Work",       desc: "Impress in meetings and emails",  emoji: "💼" },
  { key: "social",     label: "Social",     desc: "Speak with more confidence",       emoji: "🗣️" },
  { key: "confidence", label: "Confidence", desc: "Feel less stuck for words",        emoji: "✨" },
  { key: "exams",      label: "Exams",      desc: "IELTS, TOEFL or school English",  emoji: "📝" },
];

const GOAL_MINS = [
  { value: 5,  label: "5 min",  desc: "Quick daily habit" },
  { value: 10, label: "10 min", desc: "Steady progress" },
  { value: 20, label: "20 min", desc: "Fast improvement" },
];

function normalise(s: string): string {
  return s.toLowerCase().replace(/[^a-z\s]/g, "").trim();
}

function isCorrect(answer: string, accepted: string[]): boolean {
  const a = normalise(answer);
  return accepted.some(acc => normalise(acc) === a);
}

function scoreToWordLevel(correct: number, total: number): number {
  const pct = total > 0 ? correct / total : 0;
  if (pct <= 0.2) return 2;
  if (pct <= 0.4) return 3;
  if (pct <= 0.55) return 4;
  if (pct <= 0.7) return 5;
  if (pct <= 0.8) return 6;
  if (pct <= 0.9) return 7;
  return 8;
}

export default function OnboardingClient() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("goal");
  const [goal, setGoal] = useState("");
  const [dailyGoalMin, setDailyGoalMin] = useState(10);

  // placement
  const [questions, setQuestions] = useState<Question[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [answer, setAnswer] = useState("");
  const [results, setResults] = useState<boolean[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function loadPlacement() {
    setLoading(true);
    try {
      const r = await fetch("/api/onboarding/placement");
      const d = await r.json();
      if (d.error) { setError(d.error); return; }
      setQuestions(d.questions);
      setQIdx(0);
      setResults([]);
      setRevealed(false);
      setAnswer("");
    } catch {
      setError("Could not load placement test");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (step === "placement") loadPlacement();
  }, [step]);

  useEffect(() => {
    if (step === "placement" && inputRef.current) {
      inputRef.current.focus();
    }
  }, [qIdx, step]);

  function submitAnswer() {
    if (!questions[qIdx]) return;
    const correct = isCorrect(answer, questions[qIdx].accepted_answers);
    const newResults = [...results, correct];
    setResults(newResults);
    setRevealed(true);
  }

  function nextQuestion() {
    if (qIdx + 1 >= questions.length) {
      finishPlacement();
    } else {
      setQIdx(q => q + 1);
      setAnswer("");
      setRevealed(false);
    }
  }

  async function finishPlacement() {
    const correctCount = results.filter(Boolean).length;
    const wordLevel = scoreToWordLevel(correctCount, results.length);
    await completeOnboarding(wordLevel);
  }

  async function skipPlacement() {
    await completeOnboarding(3);
  }

  async function completeOnboarding(wordLevel: number) {
    setLoading(true);
    try {
      await fetch("/api/onboarding/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal, daily_goal_min: dailyGoalMin, word_level: wordLevel }),
      });
      setStep("done");
    } catch {
      // Still proceed
      setStep("done");
    } finally {
      setLoading(false);
    }
  }

  if (step === "goal") {
    return (
      <div className="flex flex-col min-h-screen p-5 max-w-md mx-auto">
        <div className="mt-10 mb-8">
          <div className="text-xs font-bold uppercase tracking-widest mb-2" style={{ color: "var(--muted)" }}>
            Step 1 of 3
          </div>
          <h1 className="text-3xl font-extrabold mb-2" style={{ color: "var(--ink)" }}>
            What's your goal?
          </h1>
          <p className="text-sm font-semibold" style={{ color: "var(--muted)" }}>
            Ota will personalise your sessions.
          </p>
        </div>

        <div className="flex flex-col gap-3 flex-1">
          {GOALS.map(g => (
            <button key={g.key} onClick={() => setGoal(g.key)}
              className="rounded-2xl border-[2.5px] p-5 text-left transition-all"
              style={{
                background: goal === g.key ? "var(--lime)" : "var(--card)",
                borderColor: "var(--ink)",
                boxShadow: goal === g.key ? "var(--shadow)" : "none",
              }}>
              <div className="flex items-center gap-3 mb-1">
                <span className="text-2xl">{g.emoji}</span>
                <span className="font-extrabold text-lg" style={{ color: "var(--ink)" }}>{g.label}</span>
                {goal === g.key && <span className="ml-auto text-lg">✓</span>}
              </div>
              <p className="text-sm font-semibold pl-9" style={{ color: "var(--ink)", opacity: 0.6 }}>{g.desc}</p>
            </button>
          ))}
        </div>

        <button
          onClick={() => goal && setStep("daily_goal")}
          disabled={!goal}
          className="mt-6 w-full py-5 rounded-2xl font-extrabold text-lg border-[2.5px]"
          style={{
            background: goal ? "var(--lime)" : "var(--soft)",
            borderColor: "var(--ink)",
            boxShadow: goal ? "var(--shadow)" : "none",
            opacity: goal ? 1 : 0.5,
          }}>
          Continue
        </button>
      </div>
    );
  }

  if (step === "daily_goal") {
    return (
      <div className="flex flex-col min-h-screen p-5 max-w-md mx-auto">
        <button onClick={() => setStep("goal")} className="mt-4 mb-8 text-sm font-bold"
          style={{ color: "var(--muted)", textAlign: "left" }}>
          Back
        </button>
        <div className="mb-8">
          <div className="text-xs font-bold uppercase tracking-widest mb-2" style={{ color: "var(--muted)" }}>
            Step 2 of 3
          </div>
          <h1 className="text-3xl font-extrabold mb-2" style={{ color: "var(--ink)" }}>
            Daily goal
          </h1>
          <p className="text-sm font-semibold" style={{ color: "var(--muted)" }}>
            How long can you practise each day?
          </p>
        </div>

        <div className="flex flex-col gap-3 flex-1">
          {GOAL_MINS.map(g => (
            <button key={g.value} onClick={() => setDailyGoalMin(g.value)}
              className="rounded-2xl border-[2.5px] p-5 text-left"
              style={{
                background: dailyGoalMin === g.value ? "var(--aqua)" : "var(--card)",
                borderColor: "var(--ink)",
                boxShadow: dailyGoalMin === g.value ? "var(--shadow)" : "none",
              }}>
              <div className="flex items-center gap-3">
                <span className="font-extrabold text-2xl" style={{ color: "var(--ink)" }}>{g.label}</span>
                <span className="font-semibold text-sm flex-1" style={{ color: "var(--ink)", opacity: 0.6 }}>{g.desc}</span>
                {dailyGoalMin === g.value && <span className="text-lg">✓</span>}
              </div>
            </button>
          ))}
        </div>

        <button onClick={() => setStep("placement")}
          className="mt-6 w-full py-5 rounded-2xl font-extrabold text-lg border-[2.5px]"
          style={{ background: "var(--lime)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
          Continue
        </button>
      </div>
    );
  }

  if (step === "placement") {
    if (loading && !questions.length) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen gap-4">
          <span className="w-10 h-10 rounded-full border-4 animate-spin"
            style={{ borderColor: "var(--lilac)", borderTopColor: "var(--ink)" }} />
          <p className="text-sm font-semibold" style={{ color: "var(--muted)" }}>Preparing your test…</p>
        </div>
      );
    }

    if (error || !questions.length) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen gap-4 p-5">
          <p className="font-bold text-center" style={{ color: "var(--ink)" }}>
            {error || "No questions available"}
          </p>
          <button onClick={skipPlacement}
            className="px-6 py-3 rounded-xl font-bold border-[2px]"
            style={{ background: "var(--lime)", borderColor: "var(--ink)" }}>
            Skip and start at level 3
          </button>
        </div>
      );
    }

    const q = questions[qIdx];
    const correctCount = results.filter(Boolean).length;

    return (
      <div className="flex flex-col min-h-screen p-5 max-w-md mx-auto">
        <div className="mt-4 mb-6">
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs font-bold uppercase tracking-widest" style={{ color: "var(--muted)" }}>
              Step 3 of 3 · Placement
            </div>
            <div className="text-xs font-bold" style={{ color: "var(--muted)" }}>
              {qIdx + 1}/{questions.length}
            </div>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: "var(--soft)" }}>
            <div className="h-full rounded-full transition-all"
              style={{ width: `${((qIdx) / questions.length) * 100}%`, background: "var(--ink)" }} />
          </div>
        </div>

        <div className="rounded-2xl border-[2.5px] p-6 mb-6"
          style={{ background: "var(--lilac)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
          <div className="text-xs font-bold uppercase mb-3 opacity-50" style={{ color: "var(--ink)" }}>
            What word is this?
          </div>
          <p className="text-base font-semibold leading-relaxed" style={{ color: "var(--ink)" }}>
            {q.clue_text}
          </p>
        </div>

        {!revealed ? (
          <div className="flex flex-col gap-3">
            <input
              ref={inputRef}
              type="text"
              value={answer}
              onChange={e => setAnswer(e.target.value)}
              onKeyDown={e => e.key === "Enter" && answer.trim() && submitAnswer()}
              placeholder="Type the word…"
              className="rounded-xl border-[2px] p-4 text-base font-semibold outline-none"
              style={{ background: "var(--card)", borderColor: "var(--ink)", color: "var(--ink)" }}
            />
            <button
              onClick={submitAnswer}
              disabled={!answer.trim()}
              className="py-4 rounded-2xl font-extrabold border-[2.5px]"
              style={{
                background: answer.trim() ? "var(--lime)" : "var(--soft)",
                borderColor: "var(--ink)",
                boxShadow: answer.trim() ? "var(--shadow)" : "none",
                opacity: answer.trim() ? 1 : 0.5,
              }}>
              Check
            </button>
            <button onClick={skipPlacement} className="text-sm font-semibold py-2"
              style={{ color: "var(--muted)" }}>
              Skip test
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="rounded-2xl border-[2px] p-4"
              style={{
                background: results[results.length - 1] ? "var(--mint)" : "var(--butter)",
                borderColor: "var(--ink)",
              }}>
              <p className="font-extrabold text-base mb-1" style={{ color: "var(--ink)" }}>
                {results[results.length - 1] ? "Correct!" : "Not quite"}
              </p>
              <p className="text-sm font-semibold" style={{ color: "var(--ink)", opacity: 0.7 }}>
                The word is <strong>{q.lemma}</strong>
              </p>
            </div>
            <div className="text-sm font-semibold text-center" style={{ color: "var(--muted)" }}>
              {correctCount} correct so far
            </div>
            <button onClick={nextQuestion}
              className="py-4 rounded-2xl font-extrabold border-[2.5px]"
              style={{ background: "var(--lime)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
              {qIdx + 1 >= questions.length ? "See my results" : "Next"}
            </button>
          </div>
        )}
      </div>
    );
  }

  if (step === "done") {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-5 text-center">
        <div className="text-6xl mb-4">🎉</div>
        <h1 className="text-3xl font-extrabold mb-3" style={{ color: "var(--ink)" }}>
          You're all set.
        </h1>
        <p className="text-sm font-semibold mb-10 max-w-xs" style={{ color: "var(--muted)" }}>
          Ota has calibrated your word level. Your first daily set is waiting.
        </p>
        <button
          onClick={() => router.push("/")}
          className="px-10 py-5 rounded-2xl font-extrabold text-lg border-[2.5px]"
          style={{ background: "var(--lime)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
          Start learning
        </button>
      </div>
    );
  }

  return null;
}
