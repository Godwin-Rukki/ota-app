"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";

type Prompt = {
  id: string;
  text: string;
  type: string;
  topic: string;
  prep_words: string[] | null;
  level: number;
  duration_sec: number;
};

type GrammarNote = { said: string; better: string; why: string };

type AiFeedback = {
  headline: string;
  summary: string;
  structure_score: number;
  grammar_notes: GrammarNote[];
  best_rewrite: string;
  one_tip: string;
};

type Stats = {
  wpm: number;
  filler_count: number;
  fillers: string[];
  target_words_used: string[];
  overall_score: number;
  xp_earned: number;
  unique_words: number;
  word_count: number;
};

type Phase = "loading" | "pick" | "prep" | "recording" | "processing" | "report" | "error";

const FILLER_WORDS = ["um", "uh", "like", "basically", "literally", "you know", "kind of", "sort of", "right", "anyway"];
const DURATIONS = [30, 60, 90];

function computeStats(transcript: string, durationSec: number, prepWords: string[]): Stats {
  const words = transcript.trim().split(/\s+/).filter(Boolean);
  const word_count = words.length;
  const wpm = durationSec > 0 ? Math.round((word_count / durationSec) * 60) : 0;

  const lc = transcript.toLowerCase();
  const fillerHits: string[] = [];
  for (const f of FILLER_WORDS) {
    const regex = new RegExp(`\\b${f.replace(" ", "\\s+")}\\b`, "gi");
    const hits = lc.match(regex) ?? [];
    for (let i = 0; i < hits.length; i++) fillerHits.push(f);
  }
  const filler_count = fillerHits.length;
  const fillers = [...new Set(fillerHits)];

  const unique_words = new Set(
    words.map(w => w.toLowerCase().replace(/[^a-z]/g, "")).filter(w => w.length > 2)
  ).size;

  const target_words_used = (prepWords ?? []).filter(w =>
    new RegExp(`\\b${w.toLowerCase()}\\b`).test(lc)
  );

  // score formula from spec
  const filler_per_min = durationSec > 0 ? (filler_count / durationSec) * 60 : 0;
  const filler_score = Math.max(0, 100 - filler_per_min * 15);
  const pace_score = wpm >= 120 && wpm <= 160 ? 100 : Math.max(0, 100 - Math.abs(wpm - 140) * 2);
  const range_score = word_count > 0 ? Math.min(100, (unique_words / word_count) * 160) : 0;
  const target_score = Math.min(100, target_words_used.length * 50);

  // structure_score comes from AI; placeholder 60 for initial compute, replaced after AI returns
  const overall_score = Math.round(
    0.25 * filler_score + 0.15 * pace_score + 0.15 * range_score + 0.10 * target_score + 0.35 * 60
  );

  const xp_earned = 25 + Math.round(overall_score / 5);

  return { wpm, filler_count, fillers, target_words_used, overall_score, xp_earned, unique_words, word_count };
}

function computeFinalScore(stats: Stats, structure_score: number): { overall: number; xp: number } {
  const filler_per_min = stats.wpm > 0 && stats.word_count > 0
    ? (stats.filler_count / (stats.word_count / stats.wpm)) * 60 : 0;
  const filler_score = Math.max(0, 100 - filler_per_min * 15);
  const pace_score = stats.wpm >= 120 && stats.wpm <= 160 ? 100 : Math.max(0, 100 - Math.abs(stats.wpm - 140) * 2);
  const range_score = stats.word_count > 0 ? Math.min(100, (stats.unique_words / stats.word_count) * 160) : 0;
  const target_score = Math.min(100, stats.target_words_used.length * 50);
  const overall = Math.round(0.35 * structure_score + 0.25 * filler_score + 0.15 * pace_score + 0.15 * range_score + 0.10 * target_score);
  const xp = 25 + Math.round(overall / 5);
  return { overall, xp };
}

function PaceBar({ wpm }: { wpm: number }) {
  const pct = Math.min(100, Math.max(0, (wpm / 220) * 100));
  const inZone = wpm >= 120 && wpm <= 160;
  return (
    <div className="w-full">
      <div className="flex justify-between text-xs mb-1" style={{ color: "var(--ink)", opacity: 0.5 }}>
        <span>120 wpm</span><span>160 wpm</span>
      </div>
      <div className="relative h-3 rounded-full overflow-hidden" style={{ background: "var(--soft)" }}>
        <div className="absolute top-0 left-0 h-full"
          style={{
            width: `${pct}%`,
            background: inZone ? "var(--mint)" : "var(--coral)",
            transition: "width 0.5s ease",
          }} />
        <div className="absolute top-0 h-full w-1" style={{ left: "54.5%", background: "var(--ink)", opacity: 0.3 }} />
        <div className="absolute top-0 h-full w-1" style={{ left: "72.7%", background: "var(--ink)", opacity: 0.3 }} />
      </div>
      <p className="text-center text-xs mt-1 font-semibold" style={{ color: inZone ? "var(--mint-ink)" : "var(--coral)", opacity: wpm > 0 ? 1 : 0.4 }}>
        {wpm > 0 ? `${wpm} wpm` : "speak to track pace"}
      </p>
    </div>
  );
}

export default function Speak60Game() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("loading");
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [shufflesLeft, setShufflesLeft] = useState(2);
  const [chosen, setChosen] = useState<Prompt | null>(null);
  const [duration, setDuration] = useState(60);
  const [timeLeft, setTimeLeft] = useState(10);
  const [liveText, setLiveText] = useState("");
  const [transcript, setTranscript] = useState("");
  const [livePace, setLivePace] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [aiFeedback, setAiFeedback] = useState<AiFeedback | null>(null);
  const [finalScore, setFinalScore] = useState(0);
  const [finalXp, setFinalXp] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const srRef = useRef<{ stop(): void } | null>(null);
  const liveWordsRef = useRef<string>("");
  const recordStartRef = useRef(0);

  useEffect(() => {
    fetch("/api/speak60/round")
      .then(r => r.json())
      .then(d => {
        if (d.error) { setErrorMsg(d.error); setPhase("error"); return; }
        setPrompts(d.prompts);
        setPhase("pick");
      })
      .catch(() => { setErrorMsg("Could not load prompts"); setPhase("error"); });
  }, []);

  async function shuffle() {
    if (shufflesLeft <= 0) return;
    setShufflesLeft(s => s - 1);
    try {
      const r = await fetch("/api/speak60/round");
      const d = await r.json();
      if (!d.error) setPrompts(d.prompts);
    } catch {}
  }

  function surpriseMe() {
    if (!prompts.length) return;
    const p = prompts[Math.floor(Math.random() * prompts.length)];
    pickPrompt(p);
  }

  function pickPrompt(p: Prompt) {
    setChosen(p);
    setDuration(p.duration_sec ?? 60);
    setTimeLeft(10);
    setPhase("prep");
  }

  // 10s prep countdown
  useEffect(() => {
    if (phase !== "prep") return;
    setTimeLeft(10);
    const id = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) { clearInterval(id); startRecording(); return 0; }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const stopRecording = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (srRef.current) { try { srRef.current.stop(); } catch {} srRef.current = null; }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  async function startRecording() {
    setPhase("recording");
    setLiveText("");
    liveWordsRef.current = "";
    chunksRef.current = [];
    recordStartRef.current = Date.now();
    setTimeLeft(duration);

    // Web Speech for live preview + pace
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
        let full = "";
        for (let i = 0; i < e.results.length; i++) {
          full += e.results[i][0].transcript + " ";
        }
        liveWordsRef.current = full.trim();
        setLiveText(full.trim());
        const elapsed = (Date.now() - recordStartRef.current) / 60000;
        const wc = full.trim().split(/\s+/).filter(Boolean).length;
        if (elapsed > 0.1) setLivePace(Math.round(wc / elapsed));
      };
      try { sr.start(); } catch {}
      srRef.current = sr as { stop(): void };
    }

    // MediaRecorder for Whisper
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const mr = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
      mr.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        await processRecording();
      };
      mr.start(250);
      mediaRecorderRef.current = mr;
    } catch (e) {
      setErrorMsg("Microphone not available: " + String(e));
      setPhase("error");
      return;
    }

    // countdown timer
    const id = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) { clearInterval(id); timerRef.current = null; stopRecording(); return 0; }
        return t - 1;
      });
    }, 1000);
    timerRef.current = id;
  }

  async function processRecording() {
    setPhase("processing");
    const blob = new Blob(chunksRef.current, { type: "audio/webm" });
    const durationSec = Math.round((Date.now() - recordStartRef.current) / 1000);

    // transcribe via Whisper
    let finalTranscript = liveWordsRef.current;
    try {
      const form = new FormData();
      form.append("audio", blob, "audio.webm");
      const tr = await fetch("/api/transcribe", { method: "POST", body: form });
      const tj = await tr.json();
      if (tj.text) finalTranscript = tj.text;
    } catch {}

    setTranscript(finalTranscript);
    const prepWords = chosen?.prep_words ?? [];
    const s = computeStats(finalTranscript, durationSec, prepWords);
    setStats(s);

    // AI feedback
    let ai: AiFeedback | null = null;
    try {
      const fr = await fetch("/api/speak60/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt_text: chosen?.text ?? "",
          transcript: finalTranscript,
          prep_words: prepWords,
          duration_sec: durationSec,
          filler_count: s.filler_count,
          fillers: s.fillers,
          target_words_used: s.target_words_used,
          wpm: s.wpm,
        }),
      });
      ai = await fr.json();
    } catch {}

    setAiFeedback(ai);

    const sc = ai?.structure_score ?? 60;
    const { overall, xp } = computeFinalScore(s, sc);
    setFinalScore(overall);
    setFinalXp(xp);

    // save async
    try {
      await fetch("/api/speak60/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt_id: chosen?.id ?? "",
          transcript: finalTranscript,
          duration_sec: durationSec,
          overall_score: overall,
          xp_earned: xp,
        }),
      });
    } catch {}

    setPhase("report");
  }

  // cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (srRef.current) { try { srRef.current.stop(); } catch {} }
      if (mediaRecorderRef.current?.state !== "inactive") {
        try { mediaRecorderRef.current?.stop(); } catch {}
      }
    };
  }, []);

  // ── loading ──────────────────────────────────────────────────────────────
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
        <p className="font-bold text-lg mb-2" style={{ color: "var(--coral)" }}>Something went wrong</p>
        <p className="text-sm mb-6" style={{ color: "var(--ink)", opacity: 0.6 }}>{errorMsg}</p>
        <button onClick={() => router.back()}
          className="px-6 py-3 rounded-xl font-bold border-[2px]"
          style={{ background: "var(--butter)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
          Go back
        </button>
      </div>
    );
  }

  // ── pick prompt ──────────────────────────────────────────────────────────
  if (phase === "pick") {
    return (
      <div className="flex flex-col min-h-screen">
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          <button onClick={() => router.back()} className="text-xl font-bold" style={{ color: "var(--ink)" }} aria-label="close">✕</button>
          <h1 className="text-lg font-extrabold flex-1" style={{ color: "var(--ink)" }}>Speak 60</h1>
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full">
          <p className="text-sm mb-1 font-semibold" style={{ color: "var(--ink)", opacity: 0.6 }}>Pick a prompt to speak on</p>
          <p className="text-xs mb-4" style={{ color: "var(--ink)", opacity: 0.45 }}>
            10 seconds to think, then speak for up to 90 seconds. You will get a score, filler count, pace, and tips.
          </p>
          <div className="flex flex-col gap-3 mb-6">
            {prompts.map(p => (
              <button key={p.id} onClick={() => pickPrompt(p)}
                className="w-full text-left rounded-2xl border-[2.5px] p-5"
                style={{ background: "var(--card)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
                <span className="inline-block text-xs font-bold px-2 py-0.5 rounded-full mb-2 capitalize"
                  style={{ background: "var(--aqua)", color: "var(--ink)" }}>
                  {p.type?.replace("_", " ") ?? "speak"}
                </span>
                <p className="font-semibold leading-snug" style={{ color: "var(--ink)" }}>{p.text}</p>
                {p.prep_words?.length ? (
                  <p className="text-xs mt-2 opacity-50" style={{ color: "var(--ink)" }}>
                    Words to try: {p.prep_words.join(", ")}
                  </p>
                ) : null}
              </button>
            ))}
          </div>
          <div className="flex gap-3">
            <button onClick={shuffle} disabled={shufflesLeft <= 0}
              className="flex-1 py-3 rounded-2xl font-bold border-[2px] disabled:opacity-30"
              style={{ background: "var(--butter)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
              Shuffle {shufflesLeft > 0 ? `(${shufflesLeft})` : ""}
            </button>
            <button onClick={surpriseMe}
              className="flex-1 py-3 rounded-2xl font-bold border-[2px]"
              style={{ background: "var(--pink)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
              Surprise me
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── prep ─────────────────────────────────────────────────────────────────
  if (phase === "prep") {
    return (
      <div className="flex flex-col min-h-screen">
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          <button onClick={() => setPhase("pick")} className="text-xl font-bold" style={{ color: "var(--ink)" }}>✕</button>
          <h1 className="text-lg font-extrabold flex-1" style={{ color: "var(--ink)" }}>Get ready</h1>
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col items-center justify-center gap-6">
          <div className="text-7xl font-extrabold tabular-nums" style={{ color: "var(--ink)" }}>{timeLeft}</div>
          <div className="rounded-2xl border-[2.5px] p-6 w-full text-center"
            style={{ background: "var(--lilac)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            <p className="font-semibold text-lg leading-snug mb-4" style={{ color: "var(--ink)" }}>{chosen?.text}</p>
            {chosen?.prep_words?.length ? (
              <>
                <p className="text-xs font-bold mb-2" style={{ color: "var(--ink)", opacity: 0.6 }}>Try using these words:</p>
                <div className="flex justify-center gap-2 flex-wrap">
                  {chosen.prep_words.map(w => (
                    <span key={w} className="px-3 py-1 rounded-full font-bold border-[2px] text-sm"
                      style={{ background: "var(--lime)", borderColor: "var(--ink)" }}>
                      {w}
                    </span>
                  ))}
                </div>
              </>
            ) : null}
          </div>
          {/* duration picker */}
          <div className="flex gap-2">
            {DURATIONS.map(d => (
              <button key={d} onClick={() => setDuration(d)}
                className="px-4 py-2 rounded-xl font-bold border-[2px] text-sm"
                style={{
                  background: duration === d ? "var(--ink)" : "transparent",
                  color: duration === d ? "var(--page, #fff)" : "var(--ink)",
                  borderColor: "var(--ink)",
                }}>
                {d}s
              </button>
            ))}
          </div>
          <p className="text-sm" style={{ color: "var(--ink)", opacity: 0.5 }}>
            Recording starts automatically
          </p>
        </div>
      </div>
    );
  }

  // ── recording ────────────────────────────────────────────────────────────
  if (phase === "recording") {
    const pct = timeLeft / duration;
    return (
      <div className="flex flex-col min-h-screen">
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          <div className="flex-1" />
          <span className="text-sm font-bold" style={{ color: "var(--ink)", opacity: 0.5 }}>
            {timeLeft}s
          </span>
        </div>
        {/* progress ring replacement: bar */}
        <div className="mx-4 h-2 rounded-full overflow-hidden" style={{ background: "var(--soft)" }}>
          <div className="h-full rounded-full transition-all"
            style={{ width: `${pct * 100}%`, background: "var(--aqua)" }} />
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col gap-4">
          <div className="rounded-2xl border-[2.5px] p-4"
            style={{ background: "var(--lilac)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>{chosen?.text}</p>
          </div>

          <div className="rounded-2xl border-[2.5px] p-4 flex-1 min-h-[120px]"
            style={{ background: "var(--card)", borderColor: "var(--ink)" }}>
            <p className="text-sm" style={{ color: "var(--ink)", opacity: liveText ? 1 : 0.4, minHeight: 80 }}>
              {liveText || "Start speaking…"}
            </p>
          </div>

          <PaceBar wpm={livePace} />

          <button onClick={stopRecording}
            className="w-full py-4 rounded-2xl font-extrabold text-base border-[2.5px]"
            style={{ background: "var(--coral)", borderColor: "var(--ink)", boxShadow: "var(--shadow)", color: "var(--ink)" }}>
            Done early
          </button>
        </div>
      </div>
    );
  }

  // ── processing ───────────────────────────────────────────────────────────
  if (phase === "processing") {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <span className="w-12 h-12 rounded-full border-4 animate-spin block"
          style={{ borderColor: "var(--lilac)", borderTopColor: "var(--ink)" }} />
        <p className="text-sm font-semibold" style={{ color: "var(--ink)", opacity: 0.6 }}>
          Ota is reading your speech…
        </p>
      </div>
    );
  }

  // ── report ───────────────────────────────────────────────────────────────
  if (phase === "report") {
    const pace_label = stats && stats.wpm >= 120 && stats.wpm <= 160 ? "Great pace" :
      stats && stats.wpm < 120 ? "A little slow" : "A little fast";

    return (
      <div className="flex flex-col min-h-screen pb-8">
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          <button onClick={() => router.push("/play")} className="text-xl font-bold" style={{ color: "var(--ink)" }}>✕</button>
          <h1 className="text-lg font-extrabold flex-1" style={{ color: "var(--ink)" }}>Your report</h1>
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col gap-4">

          {/* score + headline */}
          <div className="rounded-2xl border-[2.5px] p-6 text-center"
            style={{ background: "var(--lilac)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            <div className="text-5xl font-extrabold mb-1" style={{ color: "var(--ink)" }}>{finalScore}</div>
            <div className="text-xs font-bold opacity-50 mb-3" style={{ color: "var(--ink)" }}>out of 100</div>
            <div className="text-xl font-extrabold mb-2" style={{ color: "var(--ink)" }}>
              {aiFeedback?.headline ?? "Good effort."}
            </div>
            {aiFeedback?.summary && (
              <p className="text-sm" style={{ color: "var(--ink)", opacity: 0.75 }}>{aiFeedback.summary}</p>
            )}
            <div className="mt-4 text-2xl font-extrabold" style={{ color: "var(--lime-tint, var(--lime))" }}>
              +{finalXp} XP
            </div>
          </div>

          {/* stats bar */}
          {stats && (
            <div className="rounded-2xl border-[2px] p-4"
              style={{ background: "var(--card)", borderColor: "var(--ink)" }}>
              <div className="grid grid-cols-3 gap-3 text-center mb-3">
                <div>
                  <div className="text-xl font-extrabold" style={{ color: "var(--ink)" }}>{stats.wpm}</div>
                  <div className="text-xs opacity-50" style={{ color: "var(--ink)" }}>wpm</div>
                  <div className="text-xs font-semibold mt-0.5"
                    style={{ color: stats.wpm >= 120 && stats.wpm <= 160 ? "var(--mint-ink)" : "var(--coral)" }}>
                    {pace_label}
                  </div>
                </div>
                <div>
                  <div className="text-xl font-extrabold" style={{ color: "var(--ink)" }}>{stats.filler_count}</div>
                  <div className="text-xs opacity-50" style={{ color: "var(--ink)" }}>fillers</div>
                  {stats.fillers.length > 0 && (
                    <div className="text-xs font-semibold mt-0.5" style={{ color: "var(--muted)" }}>
                      {stats.fillers.slice(0, 3).join(", ")}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-xl font-extrabold" style={{ color: "var(--ink)" }}>{stats.unique_words}</div>
                  <div className="text-xs opacity-50" style={{ color: "var(--ink)" }}>unique words</div>
                </div>
              </div>
              {stats.target_words_used.length > 0 && (
                <div className="pt-3 border-t" style={{ borderColor: "var(--soft)" }}>
                  <p className="text-xs font-bold mb-1" style={{ color: "var(--ink)", opacity: 0.6 }}>Target words used:</p>
                  <div className="flex flex-wrap gap-1">
                    {stats.target_words_used.map(w => (
                      <span key={w} className="px-2 py-0.5 rounded-full text-xs font-bold border"
                        style={{ background: "var(--mint)", borderColor: "var(--ink)" }}>{w}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* grammar notes */}
          {aiFeedback?.grammar_notes?.length ? (
            <div className="rounded-2xl border-[2px] p-4"
              style={{ background: "var(--butter)", borderColor: "var(--ink)" }}>
              <p className="text-xs font-bold mb-3" style={{ color: "var(--ink)", opacity: 0.6 }}>Grammar tips</p>
              {aiFeedback.grammar_notes.map((n, i) => (
                <div key={i} className="mb-3 last:mb-0">
                  <p className="text-sm mb-0.5" style={{ color: "var(--ink)" }}>
                    <span className="line-through opacity-50">{n.said}</span>
                    {" "}<span className="font-bold">{n.better}</span>
                  </p>
                  <p className="text-xs" style={{ color: "var(--ink)", opacity: 0.6 }}>{n.why}</p>
                </div>
              ))}
            </div>
          ) : null}

          {/* best rewrite */}
          {aiFeedback?.best_rewrite && (
            <div className="rounded-2xl border-[2px] p-4"
              style={{ background: "var(--card)", borderColor: "var(--ink)" }}>
              <p className="text-xs font-bold mb-2" style={{ color: "var(--ink)", opacity: 0.6 }}>How it could sound</p>
              <p className="text-sm italic" style={{ color: "var(--ink)" }}>"{aiFeedback.best_rewrite}"</p>
            </div>
          )}

          {/* tip */}
          {aiFeedback?.one_tip && (
            <div className="rounded-2xl border-[2px] p-4"
              style={{ background: "var(--mint)", borderColor: "var(--ink)" }}>
              <p className="text-xs font-bold mb-1" style={{ color: "var(--mint-ink)" }}>One thing to work on</p>
              <p className="text-sm font-semibold" style={{ color: "var(--mint-ink)" }}>{aiFeedback.one_tip}</p>
            </div>
          )}

          {/* transcript (collapsed) */}
          {transcript && (
            <details className="rounded-2xl border-[2px] p-4" style={{ borderColor: "var(--soft)" }}>
              <summary className="text-xs font-bold cursor-pointer" style={{ color: "var(--ink)", opacity: 0.5 }}>
                Your transcript
              </summary>
              <p className="text-sm mt-3" style={{ color: "var(--ink)", opacity: 0.75 }}>{transcript}</p>
            </details>
          )}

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
