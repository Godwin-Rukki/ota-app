"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MicButton } from "@/components/mic-button";

type Card = {
  id: string;
  topic: string;
  title: string;
  body: string;
  new_words: string[] | null;
  level: number;
};

type AiFeedback = {
  main_idea_right: boolean;
  missing_point: string;
  clarity_score: number;
  new_words_used: string[];
  one_tip: string;
};

type Phase = "spin" | "read" | "speak" | "processing" | "report" | "error";

const TOPICS = [
  { key: "health",      label: "Health",        emoji: "🧬" },
  { key: "psychology",  label: "Psychology",    emoji: "🧠" },
  { key: "space",       label: "Space",         emoji: "🚀" },
  { key: "animals",     label: "Animals",       emoji: "🐙" },
  { key: "food",        label: "Food",          emoji: "🍯" },
  { key: "tech",        label: "Tech",          emoji: "💡" },
  { key: "nigeria",     label: "Nigeria",       emoji: "🇳🇬" },
  { key: "astrology",   label: "Astrology",     emoji: "✨" },
  { key: "random",      label: "Surprise me",   emoji: "🎲" },
];

const SPEAK_DURATION = 45;

export default function TopicRouletteGame() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("spin");
  const [card, setCard] = useState<Card | null>(null);
  const [transcript, setTranscript] = useState("");
  const [livePreview, setLivePreview] = useState("");
  const [addOpinion, setAddOpinion] = useState(false);
  const [timeLeft, setTimeLeft] = useState(SPEAK_DURATION);
  const [feedback, setFeedback] = useState<AiFeedback | null>(null);
  const [xpEarned, setXpEarned] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  async function pickTopic(topicKey: string) {
    try {
      const r = await fetch(`/api/topic-roulette/round?topic=${topicKey}`);
      const d = await r.json();
      if (d.error) { setErrorMsg(d.error); setPhase("error"); return; }
      setCard(d.card);
      setTranscript("");
      setLivePreview("");
      setAddOpinion(false);
      setTimeLeft(SPEAK_DURATION);
      setFeedback(null);
      setPhase("read");
    } catch {
      setErrorMsg("Could not load topic card");
      setPhase("error");
    }
  }

  function startSpeaking() {
    setPhase("speak");
    setTimeLeft(SPEAK_DURATION);
    const id = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) { clearInterval(id); timerRef.current = null; return 0; }
        return t - 1;
      });
    }, 1000);
    timerRef.current = id;
  }

  async function handleVoiceResult(text: string) {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    setTranscript(text);
    await evaluate(text);
  }

  async function evaluate(text: string) {
    if (!card) return;
    setPhase("processing");
    const finalText = addOpinion ? text + " [added opinion]" : text;

    try {
      const r = await fetch("/api/topic-roulette/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          card_body: card.body,
          new_words: card.new_words ?? [],
          transcript: finalText,
        }),
      });
      const fb: AiFeedback = await r.json();
      setFeedback(fb);

      const xp = 20
        + Math.round(fb.clarity_score / 10)
        + (fb.new_words_used?.length ?? 0) * 5
        + (addOpinion ? 10 : 0);
      setXpEarned(xp);

      await fetch("/api/topic-roulette/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ card_id: card.id, transcript: finalText, clarity_score: fb.clarity_score, xp_earned: xp }),
      });
    } catch {
      setFeedback({ main_idea_right: true, missing_point: "", clarity_score: 60, new_words_used: [], one_tip: "" });
      setXpEarned(25);
    }
    setPhase("report");
  }

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  if (phase === "error") {
    return (
      <div className="p-8 text-center">
        <p className="font-bold text-lg mb-2" style={{ color: "var(--coral)" }}>Something went wrong</p>
        <p className="text-sm mb-6" style={{ color: "var(--ink)", opacity: 0.6 }}>{errorMsg}</p>
        <button onClick={() => setPhase("spin")}
          className="px-6 py-3 rounded-xl font-bold border-[2px]"
          style={{ background: "var(--butter)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
          Try again
        </button>
      </div>
    );
  }

  if (phase === "spin") {
    return (
      <div className="flex flex-col min-h-screen">
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          <button onClick={() => router.back()} className="text-xl font-bold" style={{ color: "var(--ink)" }}>✕</button>
          <h1 className="text-lg font-extrabold flex-1" style={{ color: "var(--ink)" }}>Topic Roulette</h1>
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full">
          <p className="text-sm mb-5 font-semibold" style={{ color: "var(--ink)", opacity: 0.6 }}>
            Pick a topic. Get a fact card. Explain it back.
          </p>
          <div className="grid grid-cols-3 gap-3">
            {TOPICS.map(t => (
              <button key={t.key} onClick={() => pickTopic(t.key)}
                className="rounded-2xl border-[2.5px] p-4 flex flex-col items-center gap-1"
                style={{ background: "var(--card)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
                <span className="text-2xl">{t.emoji}</span>
                <span className="text-xs font-bold text-center leading-tight" style={{ color: "var(--ink)" }}>{t.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (phase === "read") {
    return (
      <div className="flex flex-col min-h-screen">
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          <button onClick={() => setPhase("spin")} className="text-xl font-bold" style={{ color: "var(--ink)" }}>✕</button>
          <h1 className="text-lg font-extrabold flex-1" style={{ color: "var(--ink)" }}>Read the card</h1>
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col gap-4">
          <div className="rounded-2xl border-[2.5px] p-6"
            style={{ background: "var(--lilac)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            <div className="text-xs font-bold uppercase mb-2 opacity-50" style={{ color: "var(--ink)" }}>{card?.topic}</div>
            <div className="text-xl font-extrabold mb-3" style={{ color: "var(--ink)" }}>{card?.title}</div>
            <p className="text-sm leading-relaxed" style={{ color: "var(--ink)" }}>{card?.body}</p>
            {card?.new_words?.length ? (
              <div className="mt-4 pt-3 border-t" style={{ borderColor: "rgba(0,0,0,0.1)" }}>
                <p className="text-xs font-bold mb-2" style={{ color: "var(--ink)", opacity: 0.6 }}>Words to use:</p>
                <div className="flex gap-2 flex-wrap">
                  {card.new_words.map(w => (
                    <span key={w} className="px-2 py-0.5 rounded-full text-xs font-bold border-[2px]"
                      style={{ background: "var(--lime)", borderColor: "var(--ink)" }}>{w}</span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <label className="flex items-center gap-3 cursor-pointer">
            <div className="relative w-10 h-6 rounded-full border-[2px] transition-colors"
              style={{ background: addOpinion ? "var(--lime)" : "var(--soft)", borderColor: "var(--ink)" }}>
              <div className="absolute top-0.5 w-4 h-4 rounded-full border-[2px] transition-all"
                style={{ background: "var(--ink)", borderColor: "var(--ink)", left: addOpinion ? "calc(100% - 1.1rem)" : "0.1rem" }} />
            </div>
            <span className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
              Add my opinion <span className="opacity-50">+10 XP</span>
            </span>
            <input type="checkbox" className="sr-only" checked={addOpinion} onChange={e => setAddOpinion(e.target.checked)} />
          </label>

          <div className="mt-auto">
            <p className="text-sm text-center mb-3" style={{ color: "var(--ink)", opacity: 0.5 }}>
              Explain it back to a friend in {SPEAK_DURATION}s
            </p>
            <button onClick={startSpeaking}
              className="w-full py-5 rounded-2xl font-extrabold text-lg border-[2.5px]"
              style={{ background: "var(--lime)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
              I'm ready
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "speak") {
    return (
      <div className="flex flex-col min-h-screen">
        <div className="flex items-center gap-2 px-4 pt-4 pb-2">
          <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: "var(--soft)" }}>
            <div className="h-full rounded-full transition-all"
              style={{ width: `${(timeLeft / SPEAK_DURATION) * 100}%`, background: "var(--aqua)" }} />
          </div>
          <span className="text-sm font-extrabold tabular-nums w-8 text-right" style={{ color: "var(--ink)" }}>{timeLeft}s</span>
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col gap-4">
          <div className="rounded-xl border-[2px] p-4"
            style={{ background: "var(--lilac)", borderColor: "var(--ink)" }}>
            <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
              Explain: <strong>{card?.title}</strong>
            </p>
            {card?.new_words?.length ? (
              <div className="flex gap-2 mt-2 flex-wrap">
                {card.new_words.map(w => (
                  <span key={w} className="text-xs font-bold px-2 py-0.5 rounded-full border"
                    style={{ background: "var(--lime)", borderColor: "var(--ink)" }}>{w}</span>
                ))}
              </div>
            ) : null}
          </div>

          {livePreview && (
            <div className="rounded-xl border-[2px] p-3 flex-1" style={{ background: "var(--card)", borderColor: "var(--soft)" }}>
              <p className="text-sm" style={{ color: "var(--ink)", opacity: 0.7 }}>{livePreview}</p>
            </div>
          )}

          <div className="flex flex-col items-center gap-3 mt-auto">
            <MicButton onResult={handleVoiceResult} onLivePreview={setLivePreview} />
            <p className="text-xs" style={{ color: "var(--ink)", opacity: 0.5 }}>Hold to speak</p>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "processing") {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <span className="w-12 h-12 rounded-full border-4 animate-spin block"
          style={{ borderColor: "var(--lilac)", borderTopColor: "var(--ink)" }} />
        <p className="text-sm font-semibold" style={{ color: "var(--ink)", opacity: 0.6 }}>Ota is reading your explanation…</p>
      </div>
    );
  }

  if (phase === "report" && feedback) {
    return (
      <div className="flex flex-col min-h-screen pb-8">
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          <button onClick={() => router.push("/play")} className="text-xl font-bold" style={{ color: "var(--ink)" }}>✕</button>
          <h1 className="text-lg font-extrabold flex-1" style={{ color: "var(--ink)" }}>Your explanation</h1>
        </div>
        <div className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col gap-4">
          {/* score card */}
          <div className="rounded-2xl border-[2.5px] p-6 text-center"
            style={{
              background: feedback.main_idea_right ? "var(--mint)" : "var(--butter)",
              borderColor: "var(--ink)", boxShadow: "var(--shadow)"
            }}>
            <div className="text-5xl font-extrabold mb-1" style={{ color: "var(--ink)" }}>{feedback.clarity_score}</div>
            <div className="text-xs font-bold opacity-50 mb-3" style={{ color: "var(--ink)" }}>clarity score</div>
            <div className="text-base font-extrabold mb-1" style={{ color: "var(--ink)" }}>
              {feedback.main_idea_right ? "Main idea: got it ✓" : "Main idea: missed"}
            </div>
            <div className="text-2xl font-extrabold mt-3" style={{ color: "var(--ink)" }}>+{xpEarned} XP</div>
          </div>

          {/* missing point */}
          {feedback.missing_point && (
            <div className="rounded-2xl border-[2px] p-4"
              style={{ background: "var(--butter)", borderColor: "var(--ink)" }}>
              <p className="text-xs font-bold mb-1" style={{ color: "var(--ink)", opacity: 0.6 }}>Worth mentioning</p>
              <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>{feedback.missing_point}</p>
            </div>
          )}

          {/* new words used */}
          {feedback.new_words_used?.length > 0 && (
            <div className="rounded-2xl border-[2px] p-4"
              style={{ background: "var(--mint)", borderColor: "var(--ink)" }}>
              <p className="text-xs font-bold mb-2" style={{ color: "var(--mint-ink)" }}>New words used:</p>
              <div className="flex flex-wrap gap-2">
                {feedback.new_words_used.map(w => (
                  <span key={w} className="text-sm font-bold" style={{ color: "var(--mint-ink)" }}>{w}</span>
                ))}
              </div>
            </div>
          )}

          {/* tip */}
          {feedback.one_tip && (
            <div className="rounded-2xl border-[2px] p-4"
              style={{ background: "var(--card)", borderColor: "var(--ink)" }}>
              <p className="text-xs font-bold mb-1" style={{ color: "var(--ink)", opacity: 0.5 }}>One tip</p>
              <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>{feedback.one_tip}</p>
            </div>
          )}

          <div className="flex gap-3 mt-auto">
            <button onClick={() => setPhase("spin")}
              className="flex-1 py-4 rounded-2xl font-extrabold border-[2.5px]"
              style={{ background: "var(--aqua)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
              New topic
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
