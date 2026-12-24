"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MicButton } from "@/components/mic-button";

type Word = {
  id: string;
  lemma: string;
  part_of_speech: string;
  definition: string;
  example: string;
  level: number;
};

type Verdict = "correct" | "almost" | "wrong";

type Feedback = {
  verdict: Verdict;
  reason: string;
  better_sentence: string;
  tip: string;
};

type Result = {
  word_id: string;
  sentence: string;
  verdict: Verdict;
  xpEarned: number;
  timeTakenMs: number;
};

const XP: Record<Verdict, number> = { correct: 20, almost: 10, wrong: 2 };

const VERDICT_STYLE: Record<Verdict, { bg: string; label: string }> = {
  correct: { bg: "var(--mint)", label: "Correct" },
  almost:  { bg: "var(--butter)", label: "Almost" },
  wrong:   { bg: "var(--coral)", label: "Not quite" },
};

type Phase = "intro" | "loading" | "playing" | "evaluating" | "feedback" | "done" | "error";

export default function UseItGame() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("intro");
  const [words, setWords] = useState<Word[]>([]);
  const [index, setIndex] = useState(0);
  const [inputMode, setInputMode] = useState<"text" | "voice">("text");
  const [sentence, setSentence] = useState("");
  const [livePreview, setLivePreview] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [errorMsg, setErrorMsg] = useState("");
  const startMsRef = useRef(Date.now());

  function startGame() {
    setPhase("loading");
    fetch("/api/use-it/round")
      .then(r => r.json())
      .then(d => {
        if (d.error) { setErrorMsg(d.error); setPhase("error"); return; }
        setWords(d.words);
        setPhase("playing");
        startMsRef.current = Date.now();
      })
      .catch(() => { setErrorMsg("Could not load words"); setPhase("error"); });
  }

  useEffect(() => {
    if (phase === "playing") {
      setSentence("");
      setLivePreview("");
      startMsRef.current = Date.now();
    }
  }, [phase, index]);

  const word = words[index];
  const totalXp = results.reduce((s, r) => s + r.xpEarned, 0);

  async function evaluate(text: string) {
    if (!text.trim() || !word) return;
    setPhase("evaluating");
    const timeTakenMs = Date.now() - startMsRef.current;
    try {
      const res = await fetch("/api/use-it/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          word: word.lemma,
          part_of_speech: word.part_of_speech,
          definition: word.definition,
          sentence: text,
        }),
      });
      const fb: Feedback = await res.json();
      const xpEarned = XP[fb.verdict] ?? 2;
      setFeedback(fb);
      setResults(prev => [...prev, { word_id: word.id, sentence: text, verdict: fb.verdict, xpEarned, timeTakenMs }]);
      setPhase("feedback");
    } catch {
      setPhase("playing");
    }
  }

  async function next() {
    const nextIndex = index + 1;
    if (nextIndex >= words.length) {
      await saveResults();
      setPhase("done");
    } else {
      setIndex(nextIndex);
      setFeedback(null);
      setPhase("playing");
    }
  }

  async function saveResults() {
    const all = results;
    const total = all.reduce((s, r) => s + r.xpEarned, 0);
    try {
      await fetch("/api/use-it/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ results: all, totalXp: total }),
      });
    } catch {}
  }

  if (phase === "intro") {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen px-6" style={{ background: "var(--bg)" }}>
        <div className="w-full max-w-sm flex flex-col gap-6">
          <div className="text-center">
            <div className="text-5xl mb-3">✍️</div>
            <h1 className="text-2xl font-extrabold mb-2" style={{ color: "var(--ink)" }}>Use It</h1>
            <p className="text-sm font-semibold" style={{ color: "var(--muted)" }}>
              Learn a word. Use it in a sentence.
            </p>
          </div>
          <div className="space-y-3">
            {[
              { icon: "📖", text: "Read the word and its definition" },
              { icon: "💬", text: "Write or speak a sentence using it" },
              { icon: "🤖", text: "AI scores whether you used it correctly" },
            ].map(({ icon, text }) => (
              <div key={text} className="card p-3 flex items-center gap-3">
                <span className="text-xl">{icon}</span>
                <span className="text-sm font-semibold" style={{ color: "var(--ink)" }}>{text}</span>
              </div>
            ))}
          </div>
          <button
            onClick={startGame}
            className="w-full py-5 rounded-2xl font-extrabold text-lg border-[2.5px]"
            style={{ background: "var(--lilac)", borderColor: "var(--ink)", color: "var(--ink)", boxShadow: "var(--shadow)" }}
          >
            Start
          </button>
          <button onClick={() => router.back()} className="text-sm font-semibold text-center" style={{ color: "var(--muted)" }}>
            Back
          </button>
        </div>
      </div>
    );
  }

  if (phase === "loading") {
    return (
      <div className="flex items-center justify-center h-64">
        <span className="w-10 h-10 rounded-full border-4 border-t-transparent animate-spin block"
          style={{ borderColor: "var(--ink)", borderTopColor: "transparent" }} />
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="p-8 text-center">
        <p className="font-bold text-lg mb-2" style={{ color: "var(--coral)" }}>Could not load words</p>
        <p className="text-sm mb-6" style={{ color: "var(--ink)", opacity: 0.6 }}>{errorMsg}</p>
        <button onClick={() => router.back()}
          className="px-6 py-3 rounded-xl font-bold border-[2px]"
          style={{ background: "var(--butter)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
          Go back
        </button>
      </div>
    );
  }

  if (phase === "done") {
    const correct = results.filter(r => r.verdict === "correct").length;
    const almost = results.filter(r => r.verdict === "almost").length;
    return (
      <div className="p-6 max-w-md mx-auto text-center">
        <div className="rounded-2xl border-[2.5px] p-8 mb-6"
          style={{ background: "var(--lilac)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
          <div className="text-5xl font-extrabold mb-2" style={{ color: "var(--ink)" }}>+{totalXp} XP</div>
          <div className="text-sm font-semibold mb-6" style={{ color: "var(--ink)", opacity: 0.7 }}>Use It complete</div>
          <div className="flex justify-center gap-6 text-sm font-bold">
            <div><span className="text-2xl">{correct}</span><br />correct</div>
            <div><span className="text-2xl">{almost}</span><br />almost</div>
            <div><span className="text-2xl">{results.length - correct - almost}</span><br />not quite</div>
          </div>
        </div>
        <button onClick={() => router.push("/play")}
          className="w-full py-4 rounded-2xl font-extrabold text-lg border-[2.5px]"
          style={{ background: "var(--lime)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
          Back to games
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen">
      {/* header */}
      <div className="flex items-center gap-3 px-4 pt-4 pb-2">
        <button onClick={() => router.back()} className="text-xl font-bold leading-none" style={{ color: "var(--ink)" }} aria-label="close">✕</button>
        <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: "var(--ink)", opacity: 0.1 }}>
          <div className="h-full rounded-full transition-all"
            style={{ background: "var(--lilac)", width: `${((index) / words.length) * 100}%`, border: "none" }} />
        </div>
        <span className="text-xs font-bold" style={{ color: "var(--ink)", opacity: 0.5 }}>{index + 1}/{words.length}</span>
      </div>

      <div className="flex-1 p-4 max-w-md mx-auto w-full">
        {/* word card */}
        {word && (
          <div className="rounded-2xl border-[2.5px] p-5 mb-5"
            style={{ background: "var(--lilac)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            <div className="flex items-baseline gap-2 mb-1">
              <span className="text-2xl font-extrabold" style={{ color: "var(--ink)" }}>{word.lemma}</span>
              <span className="text-xs font-semibold opacity-60" style={{ color: "var(--ink)" }}>{word.part_of_speech}</span>
            </div>
            <p className="text-sm mb-2" style={{ color: "var(--ink)" }}>{word.definition}</p>
            <p className="text-xs italic opacity-60" style={{ color: "var(--ink)" }}>"{word.example}"</p>
          </div>
        )}

        {/* prompt */}
        <p className="text-base font-semibold mb-5" style={{ color: "var(--ink)" }}>
          Use <strong>{word?.lemma}</strong> in a sentence.
        </p>

        {/* feedback card */}
        {phase === "feedback" && feedback && (
          <div className="rounded-2xl border-[2.5px] p-5 mb-5"
            style={{ background: VERDICT_STYLE[feedback.verdict].bg, borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            <div className="font-extrabold text-lg mb-2" style={{ color: "var(--ink)" }}>
              {VERDICT_STYLE[feedback.verdict].label} · +{XP[feedback.verdict]} XP
            </div>
            <p className="text-sm mb-3" style={{ color: "var(--ink)" }}>{feedback.reason}</p>
            {feedback.better_sentence && (
              <div className="text-xs font-semibold mb-2" style={{ color: "var(--ink)", opacity: 0.75 }}>
                Try: "{feedback.better_sentence}"
              </div>
            )}
            {feedback.tip && (
              <p className="text-xs" style={{ color: "var(--ink)", opacity: 0.6 }}>{feedback.tip}</p>
            )}
          </div>
        )}

        {/* input area */}
        {(phase === "playing" || phase === "evaluating") && (
          <>
            {/* mode toggle */}
            <div className="flex rounded-xl overflow-hidden border-[2px] mb-4 w-fit"
              style={{ borderColor: "var(--ink)" }}>
              {(["text", "voice"] as const).map(m => (
                <button key={m} onClick={() => setInputMode(m)}
                  className="px-4 py-1.5 text-sm font-bold capitalize transition-colors"
                  style={{
                    background: inputMode === m ? "var(--ink)" : "transparent",
                    color: inputMode === m ? "var(--page)" : "var(--ink)",
                  }}>
                  {m === "text" ? "Type" : "Speak"}
                </button>
              ))}
            </div>

            {inputMode === "text" ? (
              <form onSubmit={e => { e.preventDefault(); evaluate(sentence); }} className="flex flex-col gap-3">
                <textarea
                  value={sentence}
                  onChange={e => setSentence(e.target.value)}
                  placeholder={`Write a sentence using "${word?.lemma}"…`}
                  rows={3}
                  disabled={phase === "evaluating"}
                  className="w-full rounded-xl border-[2px] p-3 text-sm font-semibold resize-none focus:outline-none"
                  style={{ borderColor: "var(--ink)", background: "var(--page)", color: "var(--ink)", boxShadow: "var(--shadow)" }}
                />
                <button type="submit"
                  disabled={!sentence.trim() || phase === "evaluating"}
                  className="w-full py-4 rounded-2xl font-extrabold text-base border-[2.5px] transition-all disabled:opacity-40"
                  style={{ background: "var(--lilac)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
                  {phase === "evaluating" ? "Checking…" : "Submit"}
                </button>
              </form>
            ) : (
              <div className="flex flex-col items-center gap-3">
                {livePreview && (
                  <p className="text-sm italic text-center px-2" style={{ color: "var(--ink)", opacity: 0.6 }}>
                    {livePreview}
                  </p>
                )}
                <MicButton
                  disabled={phase === "evaluating"}
                  onResult={text => evaluate(text)}
                  onLivePreview={setLivePreview}
                />
                <p className="text-xs" style={{ color: "var(--ink)", opacity: 0.5 }}>
                  {phase === "evaluating" ? "Checking…" : "Hold to speak"}
                </p>
              </div>
            )}
          </>
        )}

        {/* next button */}
        {phase === "feedback" && (
          <button onClick={next}
            className="w-full py-4 rounded-2xl font-extrabold text-base border-[2.5px] mt-2"
            style={{ background: "var(--lime)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            {index + 1 >= words.length ? "See results" : "Next word"}
          </button>
        )}
      </div>
    </div>
  );
}
