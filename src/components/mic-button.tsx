"use client";

import { useRef, useState } from "react";

type MicState = "idle" | "listening" | "processing";

interface MicButtonProps {
  onResult: (text: string) => void;
  onLivePreview?: (text: string) => void;
  disabled?: boolean;
}

export function MicButton({ onResult, onLivePreview, disabled }: MicButtonProps) {
  const [state, setState] = useState<MicState>("idle");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<{ stop(): void } | null>(null);
  const activeRef = useRef(false);

  async function startListening() {
    if (disabled || state !== "idle" || activeRef.current) return;
    activeRef.current = true;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      activeRef.current = false;
      return;
    }

    streamRef.current = stream;
    chunksRef.current = [];

    const recorder = new MediaRecorder(stream);
    recorderRef.current = recorder;
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.start(100);

    // Web Speech live preview — Chrome/Edge/Android only
    type SRResult = { [j: number]: { transcript: string }; length: number };
    type SRList = { [i: number]: SRResult; length: number };
    type AnySR = { continuous: boolean; interimResults: boolean; lang: string; onresult: ((e: { resultIndex: number; results: SRList }) => void) | null; start(): void; stop(): void };
    type WinSR = { SpeechRecognition?: new () => AnySR; webkitSpeechRecognition?: new () => AnySR };
    const w = window as unknown as WinSR;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (SR && onLivePreview) {
      const rec = new SR();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      rec.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          interim += e.results[i][0].transcript;
        }
        onLivePreview(interim);
      };
      try { rec.start(); } catch {}
      recognitionRef.current = rec;
    }

    setState("listening");
  }

  async function stopListening() {
    if (!activeRef.current) return;
    activeRef.current = false;
    setState("processing");

    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
      recognitionRef.current = null;
    }

    const recorder = recorderRef.current;
    const stream = streamRef.current;
    if (!recorder) { setState("idle"); return; }

    const blob = await new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" }));
      };
      recorder.stop();
    });

    stream?.getTracks().forEach((t) => t.stop());

    if (blob.size < 500) {
      setState("idle");
      return;
    }

    try {
      const form = new FormData();
      form.append("audio", blob, "audio.webm");
      const res = await fetch("/api/transcribe", { method: "POST", body: form });
      const { text } = await res.json();
      if (text?.trim()) onResult(text.trim());
    } catch {}

    setState("idle");
  }

  const isListening = state === "listening";
  const isProcessing = state === "processing";

  return (
    <button
      type="button"
      disabled={disabled || isProcessing}
      onPointerDown={startListening}
      onPointerUp={stopListening}
      onPointerLeave={stopListening}
      onPointerCancel={stopListening}
      className="flex items-center justify-center w-24 h-24 rounded-full border-[2.5px] transition-all select-none touch-none"
      style={{
        background: isListening ? "var(--coral)" : "var(--aqua)",
        borderColor: "var(--ink)",
        color: "var(--ink)",
        boxShadow: isListening ? "1px 1px 0 var(--ink)" : "4px 4px 0 var(--ink)",
        transform: isListening ? "translate(3px,3px)" : undefined,
        cursor: isProcessing ? "wait" : "pointer",
      }}
      aria-label={isListening ? "Release to submit" : isProcessing ? "Processing…" : "Hold to speak"}
    >
      {isProcessing ? (
        <span
          className="w-7 h-7 rounded-full border-[3px] border-t-transparent animate-spin block"
          style={{ borderColor: "var(--ink)", borderTopColor: "transparent" }}
        />
      ) : (
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="2" width="6" height="11" rx="3" />
          <path d="M5 10a7 7 0 0 0 14 0" />
          <line x1="12" y1="17" x2="12" y2="21" />
          <line x1="8" y1="21" x2="16" y2="21" />
        </svg>
      )}
    </button>
  );
}
