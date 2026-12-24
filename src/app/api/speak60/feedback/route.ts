import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";

const FeedbackSchema = z.object({
  headline: z.string().max(80),
  summary: z.string().max(300),
  structure_score: z.number().int().min(0).max(100),
  grammar_notes: z.array(
    z.object({
      said: z.string(),
      better: z.string(),
      why: z.string().max(160),
    })
  ).max(3),
  best_rewrite: z.string().max(500),
  one_tip: z.string().max(250),
});

type Feedback = z.infer<typeof FeedbackSchema>;

const FALLBACK: Feedback = {
  headline: "Good effort.",
  summary: "Could not fully evaluate this time. Keep speaking.",
  structure_score: 50,
  grammar_notes: [],
  best_rewrite: "",
  one_tip: "Try again and focus on making one clear point.",
};

async function callGroq(prompt: string, apiKey: string): Promise<Feedback | null> {
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "qwen/qwen3.8-27b",
        temperature: 0.3,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const text = json.choices?.[0]?.message?.content ?? "";
    return FeedbackSchema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

async function callGemini(prompt: string, apiKey: string): Promise<Feedback | null> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, responseMimeType: "application/json" },
        }),
      }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    return FeedbackSchema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!checkRateLimit(user.id + ":ai", 10)) {
    return NextResponse.json(FALLBACK);
  }

  const body = await req.json() as {
    prompt_text: string;
    transcript: string;
    prep_words: string[];
    duration_sec: number;
    filler_count: number;
    fillers: string[];
    target_words_used: string[];
    wpm: number;
  };

  if (!body.transcript?.trim()) {
    return NextResponse.json(FALLBACK);
  }

  const aiPrompt = `You are Ota, an English speaking coach. The learner spoke on a prompt. You get the transcript and stats computed by code. Do not recount fillers or pace. Judge structure, word choice and clarity only. Never comment on accent. Be encouraging and specific. Reply with JSON only.

Prompt: ${body.prompt_text}
Target words: ${(body.prep_words ?? []).join(", ")}
Transcript: """${body.transcript}"""
Stats: ${JSON.stringify({ duration_sec: body.duration_sec, wpm: body.wpm, filler_count: body.filler_count, fillers: body.fillers, target_words_used: body.target_words_used })}

Return:
{
  "headline": string (max 6 words, e.g. "Clear and confident."),
  "summary": string (max 25 words, overall impression),
  "structure_score": integer 0-100 (did it have a clear point, logical order, clean close),
  "grammar_notes": [ { "said": string, "better": string, "why": string (max 15 words) } ] (max 3, only real errors, empty array if none),
  "best_rewrite": string (rewrite their best 2-3 sentences: more natural and precise, keep their meaning and voice),
  "one_tip": string (max 25 words, single most useful next step)
}`;

  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;

  let feedback: Feedback | null = null;
  if (geminiKey) feedback = await callGemini(aiPrompt, geminiKey);
  if (!feedback && groqKey) feedback = await callGroq(aiPrompt, groqKey);

  return NextResponse.json(feedback ?? FALLBACK);
}
