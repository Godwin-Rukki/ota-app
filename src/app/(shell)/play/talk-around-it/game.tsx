"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Word = {
  id: string;
  lemma: string;
  part_of_speech: string;
  definition: string;
  example: string;
  level: number;
  accepted_answers: string[];
};

type Phase = "loading" | "ready" | "playing" | "won" | "timeout" | "error";

const DURATION = 30;
const GUESS_INTERVAL_MS = 4000;

const MOVES = [
  { key: "category",    label: "Category",    patterns: [/\b(type of|kind of|category|belongs to|it's a)\b/i] },
  { key: "opposite",    label: "Opposite",    patterns: [/\b(not|opposite|unlike|different from|contrary)\b/i] },
  { key: "example",     label: "Example",     patterns: [/\b(for example|like when|think of|such as|imagine)\b/i] },
  { key: "description", label: "Description", patterns: [/\b(it's what you call|someone who|describes|the word for|when you)\b/i] },
];

function detectMoves(transcript: string): string[] {
  return MOVES.filter(m => m.patterns.some(p => p.test(transcript))).map(m => m.key);
}

function containsBanned(transcript: string, lemma: string): boolean {
  const root = lemma.slice(0, Math.max(4, lemma.length - 2));
  return new RegExp(`\\b${root}`, "i").test(transcript);
}

function isMatch(guess: string, accepted: string[]): boolean {
  const g = guess.toLowerCase().trim();
  return accepted.some(a => a.toLowerCase().trim() === g);
}

function xpForTime(elapsedMs: number): number {
  if (elapsedMs < 10000) return 40;
  if (elapsedMs < 20000) return 25;
  return 15;
}

export default function TalkAroundItGame() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("loading");
  const [word, setWord] = useState<Word | null>(null);
  const [timeLeft, setTimeLeft] = useState(DURATION);
  const [liveText, setLiveText] = useState("");
  const [guesses, setGuesses] = useState<string[]>([]);
  const [latestGuesses, setLatestGuesses] = useState<string[]>([]);
  const [banned, setBanned] = useState(false);
  const [movesUsed, setMovesUsed] = useState<string[]>([]);
  const [wonAt, setWonAt] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const srRef = useRef<{ stop(): void } | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const guessTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const liveRef = useRef("");
  const guessesRef = useRef<string[]>([]);
  const startAtRef = useRef(0);
  const wordRef = useRef<Word | null>(null);
  const phaseRef = useRef<Phase>("loading");

  useEffect(() => { guessesRef.current = guesses; }, [guesses]);
  useEffect(() => { wordRef.current = word; }, [word]);
  useEffect(() => { phaseRef.current = phase; }, [phase]);

  useEffect(() => {
    fetch("/api/talk-around-it/round")
      .then(r => r.json())
      .then(d => {
        if (d.error) { setErrorMsg(d.error); setPhase("error"); return; }
        setWord(d.word);
        setPhase("ready");
      })
      .catch(() => { setErrorMsg("Could not load word"); setPhase("error"); });
  }, []);

  const stopAll = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (guessTimerRef.current) { clearInterval(guessTimerRef.current); guessTimerRef.current = null; }
    if (srRef.current) { try { srRef.current.stop(); } catch {} srRef.current = null; }
  }, []);

  const handleWin = useCallback((allGuesses: string[]) => {
    stopAll();
    const elapsed = Date.now() - startAtRef.current;
    setWonAt(elapsed);
    setGuesses(allGuesses);
    setPhase("won");
    const xp = xpForTime(elapsed);
    const moves = detectMoves(liveRef.current);
    setMovesUsed(moves);
    fetch("/api/talk-around-it/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        word_id: wordRef.current?.id ?? "",
        transcript: liveRef.current,
        guessed: true,
        guessed_in_ms: elapsed,
        xp_earned: xp,
      }),
    }).catch(() => {});
  }, [stopAll]);

  async function askGuess() {
    if (phaseRef.current !== "playing") return;
    const transcript = liveRef.current;
    if (!transcript.trim() || transcript.length < 10) return;
    try {
      const res = await fetch("/api/talk-around-it/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript, previous_guesses: guessesRef.current }),
      });
      const data = await res.json();
      const newGuesses: string[] = data.guesses ?? [];
      if (!newGuesses.length) return;

      setLatestGuesses(newGuesses);
      setGuesses(prev => {
        const updated = [...new Set([...prev, ...newGuesses])];
        guessesRef.current = updated;

        const accepted = wordRef.current?.accepted_answers ?? [];
        const matched = newGuesses.find(g => isMatch(g, accepted));
        if (matched) handleWin(updated);
        return updated;
      });
    } catch {}
  }

  function startPlaying() {
    setPhase("playing");
    phaseRef.current = "playing";
    setTimeLeft(DURATION);
    setLiveText("");
    liveRef.current = "";
    setGuesses([]);
    guessesRef.current = [];
    setLatestGuesses([]);
    setBanned(false);
    setMovesUsed([]);
    startAtRef.current = Date.now();

    // Web Speech
    type SRResult = { [j: number]: { transcript: string }; length: number };
    type SRList = { [i: number]: SRResult; length: number };
    type AnySR = { continuous: boolean; interimResults: boolean; lang: string; onresult: ((e: { resultIndex: number; results: SRList }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start(): void; stop(): void };
    type WinSR = { SpeechRecognition?: new () => AnySR; webkitSpeechRecognition?: new () => AnySR };
    const w = window as unknown as WinSR;
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (SR) {
      const sr = new SR();
      sr.continuous = true;
      sr.interimResults = true;
      sr.lang = "en-US";
      sr.onresult = (e) => {
        let full = "";
        for (let i = 0; i < e.results.length; i++) full += e.results[i][0].transcript + " ";
        const text = full.trim();
        liveRef.current = text;
        setLiveText(text);
        const isBanned = containsBanned(text, wordRef.current?.lemma ?? "");
        setBanned(isBanned);
        setMovesUsed(detectMoves(text));
      };
      function restartSr() {
        if (phaseRef.current !== "playing") return;
        try { sr.start(); } catch {}
      }
      sr.onerror = restartSr;
      sr.onend = restartSr;
      try { sr.start(); } catch {}
      srRef.current = sr as { stop(): void };
    }

    // countdown
    const tid = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) {
          clearInterval(tid);
          timerRef.current = null;
          stopAll();
          if (phaseRef.current === "playing") {
            const moves = detectMoves(liveRef.current);
            setMovesUsed(moves);
            setPhase("timeout");
            fetch("/api/talk-around-it/save", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                word_id: wordRef.current?.id ?? "",
                transcript: liveRef.current,
                guessed: false,
                guessed_in_ms: 30000,
                xp_earned: 5,
              }),
            }).catch(() => {});
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    timerRef.current = tid;

    // periodic AI guessing
    const gid = setInterval(askGuess, GUESS_INTERVAL_MS);
    guessTimerRef.current = gid;
  }

  useEffect(() => () => stopAll(), [stopAll]);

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
        <p className="font-bold text-lg mb-2" style={{ color: "var(--coral)" }}>Could not load word</p>
        <p className="text-sm mb-6" style={{ color: "var(--ink)", opacity: 0.6 }}>{errorMsg}</p>
        <button onClick={() => router.back()}
          className="px-6 py-3 rounded-xl font-bold border-[2px]"
          style={{ background: "var(--butter)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
          Go back
        </button>
      </div>
    );
  }

  if (phase === "ready") {
    return (
      <div className="flex flex-col min-h-screen">
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          <button onClick={() => router.back()} className="text-xl font-bold" style={{ color: "var(--ink)" }}>✕</button>
          <h1 className="text-lg font-extrabold flex-1" style={{ color: "var(--ink)" }}>Talk Around It</h1>
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col items-center justify-center gap-6 text-center">
          <div className="text-5xl">🧩</div>
          <div>
            <p className="text-xl font-extrabold mb-2" style={{ color: "var(--ink)" }}>Make Ota guess the word.</p>
            <p className="text-sm" style={{ color: "var(--ink)", opacity: 0.6 }}>
              30 seconds. Don't say the word or its root. Use category, opposites, examples or descriptions.
            </p>
          </div>
          <div className="rounded-2xl border-[2.5px] p-5 w-full text-left"
            style={{ background: "var(--lilac)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            <div className="text-2xl font-extrabold mb-1" style={{ color: "var(--ink)" }}>{word?.lemma}</div>
            <div className="text-xs mb-2" style={{ color: "var(--ink)", opacity: 0.6 }}>{word?.part_of_speech}</div>
            <p className="text-sm" style={{ color: "var(--ink)" }}>{word?.definition}</p>
            <p className="text-xs italic mt-2" style={{ color: "var(--ink)", opacity: 0.5 }}>"{word?.example}"</p>
          </div>
          <button onClick={startPlaying}
            className="w-full py-5 rounded-2xl font-extrabold text-lg border-[2.5px]"
            style={{ background: "var(--lime)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            Start
          </button>
        </div>
      </div>
    );
  }

  if (phase === "playing") {
    const pct = timeLeft / DURATION;
    return (
      <div className="flex flex-col min-h-screen">
        <div className="flex items-center gap-2 px-4 pt-4 pb-2">
          <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: "var(--soft)" }}>
            <div className="h-full rounded-full transition-all"
              style={{ width: `${pct * 100}%`, background: pct > 0.4 ? "var(--aqua)" : "var(--coral)" }} />
          </div>
          <span className="text-sm font-extrabold tabular-nums w-8 text-right" style={{ color: "var(--ink)" }}>{timeLeft}</span>
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col gap-3">
          {/* word reminder */}
          <div className="flex items-center justify-between rounded-xl border-[2px] px-4 py-3"
            style={{ background: "var(--lilac)", borderColor: "var(--ink)" }}>
            <span className="text-lg font-extrabold" style={{ color: "var(--ink)" }}>{word?.lemma}</span>
            {banned && (
              <span className="text-xs font-bold px-2 py-0.5 rounded-full"
                style={{ background: "var(--coral)", color: "var(--ink)" }}>
                BANNED WORD SAID
              </span>
            )}
          </div>

          {/* AI latest guesses */}
          <div className="rounded-2xl border-[2px] p-4 min-h-[80px]"
            style={{ background: "var(--card)", borderColor: "var(--soft)" }}>
            <p className="text-xs font-bold mb-2" style={{ color: "var(--ink)", opacity: 0.5 }}>Ota guesses:</p>
            {latestGuesses.length ? (
              <div className="flex flex-wrap gap-2">
                {latestGuesses.map((g, i) => (
                  <span key={i} className="px-3 py-1 rounded-full font-bold border-[2px] text-sm"
                    style={{ background: i === 0 ? "var(--aqua)" : "var(--soft)", borderColor: "var(--ink)" }}>
                    {g}?
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm" style={{ color: "var(--ink)", opacity: 0.3 }}>Listening…</p>
            )}
          </div>

          {/* live transcript */}
          <div className="rounded-2xl border-[2px] flex-1 p-4 min-h-[100px]"
            style={{ background: "var(--card)", borderColor: "var(--soft)" }}>
            <p className="text-sm" style={{ color: "var(--ink)", opacity: liveText ? 1 : 0.4 }}>
              {liveText || "Start describing…"}
            </p>
          </div>

          {/* moves */}
          {movesUsed.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {movesUsed.map(m => (
                <span key={m} className="text-xs font-bold px-2 py-0.5 rounded-full border"
                  style={{ background: "var(--mint)", borderColor: "var(--ink)", color: "var(--mint-ink)" }}>
                  {MOVES.find(x => x.key === m)?.label}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (phase === "won" || phase === "timeout") {
    const won = phase === "won";
    const xp = won ? xpForTime(wonAt ?? 30000) : 5;
    const allMoves = MOVES.map(m => ({ ...m, used: movesUsed.includes(m.key) }));
    const unusedMove = allMoves.find(m => !m.used);

    return (
      <div className="flex flex-col min-h-screen pb-8">
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          <button onClick={() => router.push("/play")} className="text-xl font-bold" style={{ color: "var(--ink)" }}>✕</button>
          <h1 className="text-lg font-extrabold flex-1" style={{ color: "var(--ink)" }}>
            {won ? "Ota got it!" : "Time's up"}
          </h1>
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col gap-4">
          <div className="rounded-2xl border-[2.5px] p-6 text-center"
            style={{ background: won ? "var(--mint)" : "var(--butter)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            <div className="text-4xl font-extrabold mb-1" style={{ color: "var(--ink)" }}>
              {won ? `+${xp} XP` : "5 XP"}
            </div>
            <div className="text-xl font-extrabold mb-2" style={{ color: "var(--ink)" }}>{word?.lemma}</div>
            {won && wonAt && (
              <div className="text-sm" style={{ color: "var(--mint-ink)" }}>
                Ota guessed in {(wonAt / 1000).toFixed(1)}s
              </div>
            )}
            {!won && (
              <p className="text-sm" style={{ color: "var(--ink)", opacity: 0.7 }}>
                The word was <strong>{word?.lemma}</strong>
              </p>
            )}
          </div>

          {/* moves used */}
          <div className="rounded-2xl border-[2px] p-4"
            style={{ background: "var(--card)", borderColor: "var(--ink)" }}>
            <p className="text-xs font-bold mb-3" style={{ color: "var(--ink)", opacity: 0.5 }}>Rescue moves</p>
            <div className="grid grid-cols-2 gap-2">
              {allMoves.map(m => (
                <div key={m.key} className="flex items-center gap-2 rounded-xl px-3 py-2"
                  style={{ background: m.used ? "var(--mint)" : "var(--soft)" }}>
                  <span className="text-sm">{m.used ? "✓" : "○"}</span>
                  <span className="text-sm font-semibold" style={{ color: "var(--ink)" }}>{m.label}</span>
                </div>
              ))}
            </div>
            {unusedMove && (
              <p className="text-xs mt-3" style={{ color: "var(--ink)", opacity: 0.5 }}>
                Try <strong>{unusedMove.label}</strong> next time: use it when you're stuck.
              </p>
            )}
          </div>

          {/* all guesses */}
          {guesses.length > 0 && (
            <div className="rounded-2xl border-[2px] p-4"
              style={{ background: "var(--card)", borderColor: "var(--soft)" }}>
              <p className="text-xs font-bold mb-2" style={{ color: "var(--ink)", opacity: 0.5 }}>All guesses</p>
              <p className="text-sm" style={{ color: "var(--ink)" }}>{guesses.join(" · ")}</p>
            </div>
          )}

          <div className="flex gap-3">
            <button onClick={() => { setPhase("ready"); setWord(w => w); startPlaying(); }}
              className="flex-1 py-4 rounded-2xl font-extrabold border-[2.5px]"
              style={{ background: "var(--aqua)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
              New word
            </button>
            <button onClick={() => router.push("/play")}
              className="flex-1 py-4 rounded-2xl font-extrabold border-[2.5px]"
              style={{ background: "var(--lime)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
              Done
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
