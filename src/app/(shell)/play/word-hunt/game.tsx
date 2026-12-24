"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MicButton } from "@/components/mic-button";

type ClueItem = {
  clue_id: string;
  clue_text: string;
  accepted_answers: string[];
  word_id: string;
  lemma: string;
  part_of_speech: string;
  definition: string;
  example: string;
  level: number;
};

type Outcome = "correct" | "close" | "wrong" | "timeout";

type AttemptResult = {
  clue: ClueItem;
  outcome: Outcome;
  answerGiven: string;
  xpEarned: number;
  timeTakenMs: number;
};

const TIMER_SEC = 20;
const BASE_XP_CORRECT = 15;
const BASE_XP_CLOSE = 7;
const RADIUS = 38;
const CIRC = 2 * Math.PI * RADIUS;

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  const prev = Array.from({ length: n + 1 }, (_, j) => j);
  const curr = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      curr[j] = a[i - 1] === b[j - 1]
        ? prev[j - 1]
        : 1 + Math.min(prev[j], curr[j - 1], prev[j - 1]);
    }
    prev.splice(0, n + 1, ...curr);
  }
  return prev[n];
}

function normalize(s: string): string {
  return s.toLowerCase().trim().replace(/[^a-z\s]/g, "").trim();
}

function checkAnswer(input: string, accepted: string[]): Outcome {
  const norm = normalize(input);
  if (!norm) return "wrong";
  if (accepted.some(a => normalize(a) === norm)) return "correct";
  const isClose = accepted.some(a => {
    const na = normalize(a);
    return na.length > 5 && levenshtein(na, norm) === 1;
  });
  return isClose ? "close" : "wrong";
}

function TimerRing({ timeLeft }: { timeLeft: number }) {
  const urgent = timeLeft <= 5;
  const offset = CIRC * (1 - timeLeft / TIMER_SEC);
  return (
    <div className="relative flex items-center justify-center" style={{ width: 96, height: 96 }}>
      <svg width="96" height="96" viewBox="0 0 96 96" style={{ transform: "rotate(-90deg)" }}>
        <circle cx="48" cy="48" r={RADIUS} fill="none" stroke="var(--soft)" strokeWidth="6" />
        <circle
          cx="48" cy="48" r={RADIUS}
          fill="none"
          stroke={urgent ? "var(--coral)" : "var(--lime)"}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={CIRC}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.9s linear, stroke 0.3s" }}
        />
      </svg>
      <span
        className="absolute text-2xl font-extrabold"
        style={{ color: urgent ? "var(--coral)" : "var(--ink)", fontVariantNumeric: "tabular-nums" }}
      >
        {timeLeft}
      </span>
    </div>
  );
}

export default function WordHuntGame() {
  const router = useRouter();
  const [phase, setPhase] = useState<"intro" | "loading" | "error" | "playing" | "feedback" | "result">("intro");
  const [errorMsg, setErrorMsg] = useState("");
  const [clues, setClues] = useState<ClueItem[]>([]);
  const [index, setIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TIMER_SEC);
  const [answer, setAnswer] = useState("");
  const [results, setResults] = useState<AttemptResult[]>([]);
  const [streak, setStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [saving, setSaving] = useState(false);
  const [inputMode, setInputMode] = useState<"text" | "voice">("text");
  const [livePreview, setLivePreview] = useState("");

  const startTimeRef = useRef<number>(Date.now());
  const submittedRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function startGame() {
    setPhase("loading");
    fetch("/api/word-hunt/round")
      .then(r => r.json())
      .then(data => {
        if (data.error) { setErrorMsg(data.error); setPhase("error"); return; }
        setClues(data.clues);
        setPhase("playing");
      })
      .catch(e => { setErrorMsg(String(e)); setPhase("error"); });
  }

  useEffect(() => {
    if (phase === "playing") {
      setTimeLeft(TIMER_SEC);
      setAnswer("");
      setLivePreview("");
      submittedRef.current = false;
      startTimeRef.current = Date.now();
      if (inputMode === "text") setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [phase, index]);

  const comboMultiplier = Math.min(1 + streak * 0.5, 3);

  const doSubmit = useCallback((val: string, isTimeout: boolean) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    const clue = clues[index];
    if (!clue) return;
    const outcome: Outcome = isTimeout ? "timeout" : checkAnswer(val, clue.accepted_answers);
    const timeTakenMs = Date.now() - startTimeRef.current;
    const xpEarned = outcome === "correct"
      ? Math.round(BASE_XP_CORRECT * comboMultiplier)
      : outcome === "close" ? BASE_XP_CLOSE : 0;

    setStreak(s => outcome === "correct" ? s + 1 : 0);
    setScore(s => s + xpEarned);
    setResults(prev => [...prev, { clue, outcome, answerGiven: val, xpEarned, timeTakenMs }]);
    setPhase("feedback");
  }, [clues, index, comboMultiplier]);

  useEffect(() => {
    if (phase !== "playing") return;
    if (timeLeft <= 0) { doSubmit("", true); return; }
    const t = setTimeout(() => setTimeLeft(tl => tl - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, timeLeft, doSubmit]);

  const handleNext = useCallback(async (latestResults: AttemptResult[], latestScore: number) => {
    const nextIndex = index + 1;
    const total = clues.length;
    if (nextIndex >= total) {
      setSaving(true);
      try {
        await fetch("/api/word-hunt/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            results: latestResults.map(r => ({
              clue_id: r.clue.clue_id,
              word_id: r.clue.word_id,
              outcome: r.outcome,
              answerGiven: r.answerGiven,
              xpEarned: r.xpEarned,
              timeTakenMs: r.timeTakenMs,
            })),
            totalXp: latestScore,
          }),
        });
      } catch {}
      setSaving(false);
      setPhase("result");
    } else {
      setIndex(nextIndex);
      setPhase("playing");
    }
  }, [index, clues.length]);

  const currentClue = clues[index];
  const total = clues.length || 10;
  const correctCount = results.filter(r => r.outcome === "correct").length;
  const closeCount = results.filter(r => r.outcome === "close").length;

  if (phase === "intro") {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center px-6" style={{ background: "var(--bg)" }}>
        <div className="w-full max-w-sm flex flex-col gap-6">
          <div className="text-center">
            <div className="text-5xl mb-3">🔍</div>
            <h1 className="text-2xl font-extrabold mb-2" style={{ color: "var(--ink)" }}>Word Hunt</h1>
            <p className="text-sm font-semibold" style={{ color: "var(--muted)" }}>
              You get a clue. Guess the word.
            </p>
          </div>
          <div className="space-y-3">
            {[
              { icon: "⏱", text: "20 seconds per word" },
              { icon: "🎯", text: "Type or speak your answer" },
              { icon: "🔥", text: "Chain correct answers for a combo bonus" },
            ].map(({ icon, text }) => (
              <div key={text} className="card p-3 flex items-center gap-3">
                <span className="text-xl">{icon}</span>
                <span className="text-sm font-semibold" style={{ color: "var(--ink)" }}>{text}</span>
              </div>
            ))}
          </div>
          <button
            onClick={startGame}
            className="w-full py-5 rounded-2xl font-extrabold text-lg border-[2.5px] transition-transform active:translate-x-[3px] active:translate-y-[3px]"
            style={{ background: "var(--lime)", borderColor: "var(--ink)", color: "var(--ink)", boxShadow: "4px 4px 0 var(--ink)" }}
          >
            Start hunting
          </button>
          <button onClick={() => router.push("/play")} className="text-sm font-semibold text-center" style={{ color: "var(--muted)" }}>
            Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={{ background: "var(--bg)" }}>
      {/* Top bar */}
      <div
        className="flex items-center gap-3 px-4 py-3 border-b-[2.5px] shrink-0"
        style={{ background: "var(--card)", borderColor: "var(--ink)" }}
      >
        <button
          onClick={() => router.push("/play")}
          className="flex items-center justify-center w-10 h-10 rounded-xl border-[2.5px] font-extrabold text-lg transition-transform active:translate-x-[3px] active:translate-y-[3px]"
          style={{ borderColor: "var(--ink)", background: "var(--card)", color: "var(--ink)", boxShadow: "3px 3px 0 var(--ink)" }}
          aria-label="Quit"
        >
          ✕
        </button>

        <div className="flex-1 flex items-center gap-2">
          <div
            className="flex-1 h-3 rounded-full border-[2px] overflow-hidden"
            style={{ borderColor: "var(--ink)", background: "var(--soft)" }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${((phase === "result" ? total : index) / total) * 100}%`,
                background: "var(--lime)",
              }}
            />
          </div>
          <span className="text-sm font-bold" style={{ color: "var(--muted)", minWidth: 40 }}>
            {phase === "result" ? total : index}/{total}
          </span>
        </div>

        {streak >= 2 && (
          <div
            className="px-3 py-1 rounded-full border-[2px] text-sm font-extrabold"
            style={{ background: "var(--pink)", borderColor: "var(--ink)", color: "var(--ink)", boxShadow: "2px 2px 0 var(--ink)" }}
          >
            🔥 ×{comboMultiplier % 1 === 0 ? comboMultiplier.toFixed(0) : comboMultiplier.toFixed(1)}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col items-center justify-center px-5 py-6 overflow-y-auto">
        {phase === "loading" && (
          <div className="flex flex-col items-center gap-4">
            <div
              className="w-12 h-12 rounded-full border-[3px] border-t-transparent animate-spin"
              style={{ borderColor: "var(--lime)", borderTopColor: "transparent" }}
            />
            <p className="font-semibold" style={{ color: "var(--muted)" }}>Loading round...</p>
          </div>
        )}

        {phase === "error" && (
          <div className="text-center max-w-xs">
            <p className="text-lg font-bold mb-2" style={{ color: "var(--coral-ink)" }}>Could not load round</p>
            <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>{errorMsg}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-3 rounded-xl border-[2.5px] font-bold"
              style={{ background: "var(--lime)", borderColor: "var(--ink)", color: "var(--ink)", boxShadow: "3px 3px 0 var(--ink)" }}
            >
              Try again
            </button>
          </div>
        )}

        {phase === "playing" && currentClue && (
          <div className="w-full max-w-lg flex flex-col items-center gap-6">
            <TimerRing timeLeft={timeLeft} />
            <p className="text-center text-2xl md:text-3xl font-extrabold leading-snug" style={{ color: "var(--ink)" }}>
              {currentClue.clue_text}
            </p>

            {/* Type / Speak toggle */}
            <div
              className="flex rounded-2xl border-[2.5px] overflow-hidden"
              style={{ borderColor: "var(--ink)" }}
            >
              {(["text", "voice"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => { setInputMode(mode); setLivePreview(""); }}
                  className="px-5 py-2 text-sm font-extrabold capitalize"
                  style={{
                    background: inputMode === mode ? "var(--ink)" : "var(--card)",
                    color: inputMode === mode ? "var(--on-ink)" : "var(--muted)",
                  }}
                >
                  {mode === "text" ? "Type" : "Speak"}
                </button>
              ))}
            </div>

            {inputMode === "text" ? (
              <>
                <form
                  onSubmit={e => { e.preventDefault(); doSubmit(answer, false); }}
                  className="w-full flex gap-3"
                >
                  <input
                    ref={inputRef}
                    type="text"
                    value={answer}
                    onChange={e => setAnswer(e.target.value)}
                    placeholder="Type the word..."
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    className="flex-1 px-4 py-3 rounded-2xl border-[2.5px] text-lg font-bold outline-none"
                    style={{
                      borderColor: "var(--ink)",
                      background: "var(--card)",
                      color: "var(--ink)",
                      boxShadow: "4px 4px 0 var(--ink)",
                    }}
                  />
                  <button
                    type="submit"
                    className="px-5 py-3 rounded-2xl border-[2.5px] font-extrabold text-xl transition-transform active:translate-x-[3px] active:translate-y-[3px]"
                    style={{ background: "var(--lime)", borderColor: "var(--ink)", color: "var(--ink)", boxShadow: "4px 4px 0 var(--ink)" }}
                  >
                    →
                  </button>
                </form>
                <p className="text-xs font-semibold" style={{ color: "var(--muted)" }}>Enter to submit</p>
              </>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <MicButton
                  onResult={(text) => doSubmit(text, false)}
                  onLivePreview={setLivePreview}
                />
                {livePreview ? (
                  <p className="text-sm font-semibold italic text-center" style={{ color: "var(--ink)" }}>
                    &ldquo;{livePreview}&rdquo;
                  </p>
                ) : (
                  <p className="text-xs font-semibold" style={{ color: "var(--muted)" }}>Hold to speak</p>
                )}
              </div>
            )}
          </div>
        )}

        {phase === "feedback" && results.length > 0 && (
          <FeedbackCard
            result={results[results.length - 1]}
            onNext={() => handleNext(results, score)}
            saving={saving}
          />
        )}

        {phase === "result" && (
          <ResultScreen
            total={total}
            totalXp={score}
            correctCount={correctCount}
            closeCount={closeCount}
            wrongCount={total - correctCount - closeCount}
            onPlayAgain={() => window.location.reload()}
            onBack={() => router.push("/play")}
          />
        )}
      </div>
    </div>
  );
}

function FeedbackCard({
  result, onNext, saving,
}: {
  result: AttemptResult;
  onNext: () => void;
  saving: boolean;
}) {
  const { outcome, clue, xpEarned, answerGiven } = result;
  const isCorrect = outcome === "correct";
  const isClose = outcome === "close";
  const bg = isCorrect ? "var(--mint-tint)" : isClose ? "var(--butter)" : "var(--coral-tint)";
  const ink = isCorrect ? "var(--mint-ink)" : isClose ? "var(--ink)" : "var(--coral-ink)";
  const icon = isCorrect ? "✓" : isClose ? "≈" : "✗";
  const title = isCorrect
    ? `Nailed it! +${xpEarned} XP`
    : isClose
    ? `So close! Check the spelling`
    : outcome === "timeout"
    ? `Time's up.`
    : `Not quite.`;

  return (
    <div className="w-full max-w-lg flex flex-col gap-4">
      <div
        className="rounded-2xl border-[2.5px] p-5"
        style={{ background: bg, borderColor: "var(--ink)", boxShadow: "4px 4px 0 var(--ink)" }}
      >
        <div className="flex items-center gap-3 mb-1">
          <span className="text-2xl font-extrabold" style={{ color: ink }}>{icon}</span>
          <p className="text-lg font-extrabold" style={{ color: ink }}>{title}</p>
        </div>
        {(isClose || !isCorrect) && (
          <p className="text-sm font-semibold mt-1" style={{ color: "var(--muted)" }}>
            {isClose && answerGiven ? `You said: "${answerGiven}" · ` : ""}
            The word is <span className="font-extrabold" style={{ color: ink }}>{clue.lemma}</span>
          </p>
        )}
      </div>

      <div
        className="rounded-2xl border-[2.5px] p-5"
        style={{ background: "var(--card)", borderColor: "var(--ink)", boxShadow: "4px 4px 0 var(--ink)" }}
      >
        <div className="flex items-baseline gap-2 mb-3">
          <span className="text-2xl font-extrabold" style={{ color: "var(--ink)" }}>{clue.lemma}</span>
          {clue.part_of_speech && (
            <span
              className="text-xs font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border-[1.5px]"
              style={{ borderColor: "var(--ink)", color: "var(--muted)" }}
            >
              {clue.part_of_speech}
            </span>
          )}
        </div>
        {clue.definition && (
          <p className="text-sm font-semibold mb-2" style={{ color: "var(--ink)" }}>{clue.definition}</p>
        )}
        {clue.example && (
          <p className="text-sm italic" style={{ color: "var(--muted)" }}>"{clue.example}"</p>
        )}
      </div>

      <button
        onClick={onNext}
        disabled={saving}
        className="w-full py-4 rounded-2xl border-[2.5px] font-extrabold text-lg transition-transform active:translate-x-[3px] active:translate-y-[3px]"
        style={{
          background: "var(--lime)",
          borderColor: "var(--ink)",
          color: "var(--ink)",
          boxShadow: "4px 4px 0 var(--ink)",
          opacity: saving ? 0.7 : 1,
        }}
      >
        {saving ? "Saving..." : "Continue →"}
      </button>
    </div>
  );
}

function ResultScreen({
  total, totalXp, correctCount, closeCount, wrongCount, onPlayAgain, onBack,
}: {
  total: number;
  totalXp: number;
  correctCount: number;
  closeCount: number;
  wrongCount: number;
  onPlayAgain: () => void;
  onBack: () => void;
}) {
  return (
    <div className="w-full max-w-lg flex flex-col gap-5">
      <div
        className="rounded-2xl border-[2.5px] p-6 text-center"
        style={{ background: "var(--lime)", borderColor: "var(--ink)", boxShadow: "5px 5px 0 var(--ink)" }}
      >
        <p className="text-6xl font-extrabold" style={{ color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>
          +{totalXp}
        </p>
        <p className="text-lg font-bold mt-1" style={{ color: "var(--ink)" }}>XP earned</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Correct", value: correctCount, bg: "var(--mint-tint)", ink: "var(--mint-ink)" },
          { label: "Close", value: closeCount, bg: "var(--butter)", ink: "var(--ink)" },
          { label: "Missed", value: wrongCount, bg: "var(--coral-tint)", ink: "var(--coral-ink)" },
        ].map(({ label, value, bg, ink }) => (
          <div
            key={label}
            className="rounded-2xl border-[2.5px] p-3 text-center"
            style={{ background: bg, borderColor: "var(--ink)", boxShadow: "3px 3px 0 var(--ink)" }}
          >
            <p className="text-3xl font-extrabold" style={{ color: ink, fontVariantNumeric: "tabular-nums" }}>
              {value}
            </p>
            <p className="text-xs font-bold uppercase tracking-widest mt-0.5" style={{ color: ink }}>
              {label}
            </p>
          </div>
        ))}
      </div>

      <button
        onClick={onPlayAgain}
        className="w-full py-4 rounded-2xl border-[2.5px] font-extrabold text-lg transition-transform active:translate-x-[3px] active:translate-y-[3px]"
        style={{ background: "var(--lime)", borderColor: "var(--ink)", color: "var(--ink)", boxShadow: "4px 4px 0 var(--ink)" }}
      >
        Play again
      </button>
      <button
        onClick={onBack}
        className="w-full py-3 rounded-2xl border-[2px] font-bold"
        style={{ background: "var(--card)", borderColor: "var(--ink)", color: "var(--muted)" }}
      >
        Back to games
      </button>
    </div>
  );
}
