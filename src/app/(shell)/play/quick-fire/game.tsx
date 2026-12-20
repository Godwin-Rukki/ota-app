"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Prompt = {
  id: string;
  text: string;
  topic: string;
  bridge_phrase: string | null;
  level: number;
};

type Answer = {
  prompt_id: string;
  question: string;
  transcript: string;
  start_latency_ms: number;
  word_count: number;
  filler_count: number;
  bridge_used: boolean;
  xp: number;
};

type Phase = "loading" | "intro" | "ready" | "speaking" | "between" | "summarising" | "done" | "error";

const FILLER_WORDS = ["um", "uh", "like", "basically", "you know", "literally", "kind of", "sort of", "right"];
const QUESTION_SEC = 12;
const START_WINDOW_MS = 3000;

function countFillers(text: string): number {
  const lc = text.toLowerCase();
  return FILLER_WORDS.reduce((n, f) => {
    const hits = lc.match(new RegExp(`\\b${f.replace(" ", "\\s+")}\\b`, "gi"));
    return n + (hits?.length ?? 0);
  }, 0);
}

function countFillersInFirst(text: string, nWords: number): number {
  const words = text.trim().split(/\s+/).slice(0, nWords).join(" ");
  return countFillers(words);
}

function xpForAnswer(latencyMs: number, wordCount: number, bridgeUsed: boolean): number {
  let xp = 5;
  if (latencyMs > 0 && latencyMs < START_WINDOW_MS) xp += 5;
  if (wordCount >= 20) xp += 3;
  if (bridgeUsed) xp += 3;
  return xp;
}

export default function QuickFireGame() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("loading");
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [index, setIndex] = useState(0);
  const [liveText, setLiveText] = useState("");
  const [timeLeft, setTimeLeft] = useState(QUESTION_SEC);
  const [startLatency, setStartLatency] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [aiLine, setAiLine] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const srRef = useRef<{ stop(): void } | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const questionShownAt = useRef(0);
  const firstWordAt = useRef(0);
  const liveRef = useRef("");
  const indexRef = useRef(0);

  useEffect(() => { indexRef.current = index; }, [index]);

  useEffect(() => {
    fetch("/api/quick-fire/round")
      .then(r => r.json())
      .then(d => {
        if (d.error) { setErrorMsg(d.error); setPhase("error"); return; }
        setPrompts(d.prompts);
        setPhase("intro");
      })
      .catch(() => { setErrorMsg("Could not load questions"); setPhase("error"); });
  }, []);

  const stopRound = useCallback((currentTranscript: string) => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (srRef.current) { try { srRef.current.stop(); } catch {} srRef.current = null; }

    const latency = firstWordAt.current > 0
      ? firstWordAt.current - questionShownAt.current
      : START_WINDOW_MS + 1;

    const wc = currentTranscript.trim().split(/\s+/).filter(Boolean).length;
    const filler_count = countFillers(currentTranscript);
    const early_fillers = countFillersInFirst(currentTranscript, 5);
    const prompt = prompts[indexRef.current];
    const bridge = prompt?.bridge_phrase ?? "";
    const bridge_used = bridge
      ? currentTranscript.toLowerCase().includes(bridge.toLowerCase().split("…")[0].trim().toLowerCase())
      : false;
    const xp = xpForAnswer(latency, wc, bridge_used);

    const answer: Answer = {
      prompt_id: prompt?.id ?? "",
      question: prompt?.text ?? "",
      transcript: currentTranscript,
      start_latency_ms: latency,
      word_count: wc,
      filler_count: filler_count + early_fillers,
      bridge_used,
      xp,
    };

    setAnswers(prev => {
      const updated = [...prev, answer];
      const nextIndex = indexRef.current + 1;
      if (nextIndex >= prompts.length) {
        finishRound(updated);
      } else {
        setIndex(nextIndex);
        setPhase("between");
      }
      return updated;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompts]);

  function startQuestion() {
    setLiveText("");
    liveRef.current = "";
    firstWordAt.current = 0;
    setStartLatency(null);
    setTimeLeft(QUESTION_SEC);
    questionShownAt.current = Date.now();
    setPhase("speaking");

    type SRResult = { [j: number]: { transcript: string }; length: number };
    type SRList = { [i: number]: SRResult; length: number };
    type AnySR = { continuous: boolean; interimResults: boolean; lang: string; onresult: ((e: { resultIndex: number; results: SRList }) => void) | null; start(): void; stop(): void };
    type WinSR = { SpeechRecognition?: new () => AnySR; webkitSpeechRecognition?: new () => AnySR };
    const w = window as unknown as WinSR;
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (SR) {
      const sr = new SR();
      sr.continuous = true;
      sr.interimResults = true;
      sr.lang = "en-US";
      sr.onresult = (e) => {
        if (firstWordAt.current === 0) {
          firstWordAt.current = Date.now();
          setStartLatency(firstWordAt.current - questionShownAt.current);
        }
        let full = "";
        for (let i = 0; i < e.results.length; i++) full += e.results[i][0].transcript + " ";
        liveRef.current = full.trim();
        setLiveText(full.trim());
      };
      try { sr.start(); } catch {}
      srRef.current = sr as { stop(): void };
    }

    const id = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) {
          clearInterval(id);
          timerRef.current = null;
          stopRound(liveRef.current);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    timerRef.current = id;
  }

  async function finishRound(allAnswers: Answer[]) {
    setPhase("summarising");
    const total_xp = allAnswers.reduce((s, a) => s + a.xp, 0);

    try {
      const [sumRes] = await Promise.all([
        fetch("/api/quick-fire/summary", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answers: allAnswers }),
        }),
        fetch("/api/quick-fire/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answers: allAnswers, total_xp }),
        }),
      ]);
      const sum = await sumRes.json();
      setAiLine(sum.line ?? "");
    } catch {}

    setPhase("done");
  }

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (srRef.current) { try { srRef.current.stop(); } catch {} }
  }, []);

  const prompt = prompts[index];
  const totalXp = answers.reduce((s, a) => s + a.xp, 0);

  if (phase === "loading") {
    return (
      <div className="flex items-center justify-center h-64">
        <span className="w-10 h-10 rounded-full border-4 animate-spin block"
          style={{ borderColor: "var(--ink)", borderTopColor: "transparent" }} />
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="p-8 text-center">
        <p className="font-bold text-lg mb-2" style={{ color: "var(--coral)" }}>Could not load questions</p>
        <p className="text-sm mb-6" style={{ color: "var(--ink)", opacity: 0.6 }}>{errorMsg}</p>
        <button onClick={() => router.back()}
          className="px-6 py-3 rounded-xl font-bold border-[2px]"
          style={{ background: "var(--butter)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
          Go back
        </button>
      </div>
    );
  }

  if (phase === "intro") {
    return (
      <div className="flex flex-col min-h-screen">
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          <button onClick={() => router.back()} className="text-xl font-bold" style={{ color: "var(--ink)" }}>✕</button>
          <h1 className="text-lg font-extrabold flex-1" style={{ color: "var(--ink)" }}>Quick Fire</h1>
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col items-center justify-center gap-6 text-center">
          <div className="text-5xl">⚡</div>
          <div>
            <p className="text-xl font-extrabold mb-2" style={{ color: "var(--ink)" }}>6 questions. 12 seconds each.</p>
            <p className="text-sm" style={{ color: "var(--ink)", opacity: 0.6 }}>
              Start speaking within 3 seconds. The point is starting, not perfection.
            </p>
          </div>
          <div className="rounded-2xl border-[2.5px] p-4 w-full text-left"
            style={{ background: "var(--butter)", borderColor: "var(--ink)" }}>
            <p className="text-xs font-bold mb-1" style={{ color: "var(--ink)", opacity: 0.6 }}>Bridge phrase this round:</p>
            <p className="font-semibold italic" style={{ color: "var(--ink)" }}>
              "{prompts[0]?.bridge_phrase ?? "The first thing that comes to mind is…"}"
            </p>
            <p className="text-xs mt-1" style={{ color: "var(--ink)", opacity: 0.5 }}>Use it for +3 XP</p>
          </div>
          <button onClick={startQuestion}
            className="w-full py-5 rounded-2xl font-extrabold text-lg border-[2.5px]"
            style={{ background: "var(--lime)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            Start
          </button>
        </div>
      </div>
    );
  }

  if (phase === "between") {
    return (
      <div className="flex flex-col min-h-screen">
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: "var(--soft)" }}>
            <div className="h-full rounded-full"
              style={{ width: `${(index / prompts.length) * 100}%`, background: "var(--aqua)" }} />
          </div>
          <span className="text-xs font-bold" style={{ color: "var(--ink)", opacity: 0.5 }}>{index}/{prompts.length}</span>
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col items-center justify-center gap-6 text-center">
          {answers[index - 1] && (
            <div className="rounded-2xl border-[2px] p-4 w-full"
              style={{ background: startLatency && startLatency < START_WINDOW_MS ? "var(--mint)" : "var(--butter)", borderColor: "var(--ink)" }}>
              <p className="text-xs font-bold mb-1" style={{ color: "var(--ink)", opacity: 0.6 }}>Start time</p>
              <p className="text-2xl font-extrabold" style={{ color: "var(--ink)" }}>
                {answers[index - 1].start_latency_ms > START_WINDOW_MS
                  ? "slow start"
                  : `${(answers[index - 1].start_latency_ms / 1000).toFixed(1)}s`}
              </p>
            </div>
          )}
          {prompt?.bridge_phrase && (
            <div className="rounded-2xl border-[2px] p-4 w-full text-left"
              style={{ background: "var(--butter)", borderColor: "var(--ink)" }}>
              <p className="text-xs font-bold mb-1" style={{ color: "var(--ink)", opacity: 0.6 }}>Bridge phrase:</p>
              <p className="font-semibold italic" style={{ color: "var(--ink)" }}>"{prompt.bridge_phrase}"</p>
            </div>
          )}
          <button onClick={startQuestion}
            className="w-full py-5 rounded-2xl font-extrabold text-lg border-[2.5px]"
            style={{ background: "var(--aqua)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            Next question
          </button>
        </div>
      </div>
    );
  }

  if (phase === "speaking") {
    const startGood = startLatency !== null && startLatency < START_WINDOW_MS;
    const startBad = startLatency !== null && startLatency >= START_WINDOW_MS;
    return (
      <div className="flex flex-col min-h-screen">
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: "var(--soft)" }}>
            <div className="h-full rounded-full"
              style={{ width: `${((timeLeft) / QUESTION_SEC) * 100}%`, background: "var(--aqua)", transition: "width 1s linear" }} />
          </div>
          <span className="text-sm font-extrabold tabular-nums" style={{ color: "var(--ink)" }}>{timeLeft}s</span>
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col gap-4">
          {/* question */}
          <div className="rounded-2xl border-[2.5px] p-5"
            style={{ background: "var(--lilac)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            <p className="text-lg font-extrabold leading-snug" style={{ color: "var(--ink)" }}>{prompt?.text}</p>
          </div>

          {/* start latency indicator */}
          {startLatency === null && (
            <div className="text-center">
              <span className="text-xs font-bold px-3 py-1 rounded-full"
                style={{ background: "var(--butter)", color: "var(--ink)" }}>
                Start speaking within 3s
              </span>
            </div>
          )}
          {startGood && (
            <div className="text-center">
              <span className="text-xs font-bold px-3 py-1 rounded-full"
                style={{ background: "var(--mint)", color: "var(--mint-ink)" }}>
                Fast start: {(startLatency! / 1000).toFixed(1)}s
              </span>
            </div>
          )}
          {startBad && (
            <div className="text-center">
              <span className="text-xs font-bold px-3 py-1 rounded-full"
                style={{ background: "var(--coral-tint)", color: "var(--coral-ink)" }}>
                Slow start
              </span>
            </div>
          )}

          {/* live text */}
          <div className="rounded-2xl border-[2px] flex-1 p-4 min-h-[100px]"
            style={{ background: "var(--card)", borderColor: "var(--soft)" }}>
            <p className="text-sm" style={{ color: "var(--ink)", opacity: liveText ? 1 : 0.4 }}>
              {liveText || "Listening…"}
            </p>
          </div>

          {/* bridge phrase hint */}
          {prompt?.bridge_phrase && (
            <p className="text-xs text-center" style={{ color: "var(--ink)", opacity: 0.5 }}>
              Try: <em>"{prompt.bridge_phrase}"</em>
            </p>
          )}

          <button onClick={() => stopRound(liveRef.current)}
            className="w-full py-3 rounded-2xl font-bold border-[2px] text-sm"
            style={{ background: "transparent", borderColor: "var(--ink)", color: "var(--ink)" }}>
            Done early
          </button>
        </div>
      </div>
    );
  }

  if (phase === "summarising") {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <span className="w-12 h-12 rounded-full border-4 animate-spin block"
          style={{ borderColor: "var(--lilac)", borderTopColor: "var(--ink)" }} />
        <p className="text-sm font-semibold" style={{ color: "var(--ink)", opacity: 0.6 }}>Ota is reviewing your round…</p>
      </div>
    );
  }

  if (phase === "done") {
    const avgLatency = answers.reduce((s, a) => s + a.start_latency_ms, 0) / answers.length;
    const fastStarts = answers.filter(a => a.start_latency_ms < START_WINDOW_MS).length;
    const bridgeCount = answers.filter(a => a.bridge_used).length;
    const totalFillers = answers.reduce((s, a) => s + a.filler_count, 0);

    return (
      <div className="flex flex-col min-h-screen pb-8">
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          <button onClick={() => router.push("/play")} className="text-xl font-bold" style={{ color: "var(--ink)" }}>✕</button>
          <h1 className="text-lg font-extrabold flex-1" style={{ color: "var(--ink)" }}>Round done</h1>
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col gap-4">
          {/* XP + headline */}
          <div className="rounded-2xl border-[2.5px] p-6 text-center"
            style={{ background: "var(--lilac)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            <div className="text-5xl font-extrabold mb-1" style={{ color: "var(--ink)" }}>+{totalXp} XP</div>
            <div className="text-xs font-bold mb-4" style={{ color: "var(--ink)", opacity: 0.5 }}>Quick Fire complete</div>
            {aiLine && <p className="text-base font-semibold" style={{ color: "var(--ink)" }}>{aiLine}</p>}
          </div>

          {/* stats */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border-[2px] p-4 text-center"
              style={{ background: avgLatency < START_WINDOW_MS ? "var(--mint)" : "var(--butter)", borderColor: "var(--ink)" }}>
              <div className="text-2xl font-extrabold" style={{ color: "var(--ink)" }}>
                {avgLatency < START_WINDOW_MS ? `${(avgLatency / 1000).toFixed(1)}s` : "slow"}
              </div>
              <div className="text-xs opacity-60" style={{ color: "var(--ink)" }}>avg start time</div>
            </div>
            <div className="rounded-2xl border-[2px] p-4 text-center"
              style={{ background: "var(--card)", borderColor: "var(--ink)" }}>
              <div className="text-2xl font-extrabold" style={{ color: "var(--ink)" }}>{fastStarts}/6</div>
              <div className="text-xs opacity-60" style={{ color: "var(--ink)" }}>fast starts</div>
            </div>
            <div className="rounded-2xl border-[2px] p-4 text-center"
              style={{ background: "var(--card)", borderColor: "var(--ink)" }}>
              <div className="text-2xl font-extrabold" style={{ color: "var(--ink)" }}>{totalFillers}</div>
              <div className="text-xs opacity-60" style={{ color: "var(--ink)" }}>fillers total</div>
            </div>
            <div className="rounded-2xl border-[2px] p-4 text-center"
              style={{ background: bridgeCount > 0 ? "var(--aqua)" : "var(--card)", borderColor: "var(--ink)" }}>
              <div className="text-2xl font-extrabold" style={{ color: "var(--ink)" }}>{bridgeCount}x</div>
              <div className="text-xs opacity-60" style={{ color: "var(--ink)" }}>bridge phrase used</div>
            </div>
          </div>

          {/* per-answer latency strip */}
          <div className="rounded-2xl border-[2px] p-4"
            style={{ background: "var(--card)", borderColor: "var(--ink)" }}>
            <p className="text-xs font-bold mb-3" style={{ color: "var(--ink)", opacity: 0.5 }}>Start times per question</p>
            <div className="flex gap-1">
              {answers.map((a, i) => (
                <div key={i} className="flex-1 flex flex-col items-center gap-1">
                  <div className="text-xs font-bold"
                    style={{ color: a.start_latency_ms < START_WINDOW_MS ? "var(--mint-ink)" : "var(--coral)" }}>
                    {a.start_latency_ms < START_WINDOW_MS
                      ? `${(a.start_latency_ms / 1000).toFixed(1)}s`
                      : "slow"}
                  </div>
                  <div className="w-full h-2 rounded-full"
                    style={{ background: a.start_latency_ms < START_WINDOW_MS ? "var(--mint)" : "var(--coral-tint)" }} />
                  <div className="text-xs" style={{ color: "var(--ink)", opacity: 0.4 }}>Q{i + 1}</div>
                </div>
              ))}
            </div>
          </div>

          <button onClick={() => router.push("/play")}
            className="w-full py-4 rounded-2xl font-extrabold text-base border-[2.5px]"
            style={{ background: "var(--lime)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            Back to games
          </button>
        </div>
      </div>
    );
  }

  return null;
}
