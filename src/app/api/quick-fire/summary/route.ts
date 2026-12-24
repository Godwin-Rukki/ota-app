import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";

const SummarySchema = z.object({
  line: z.string().max(160),
});

type Summary = z.infer<typeof SummarySchema>;

const FALLBACK: Summary = { line: "Good effort. Speed comes with practice." };

type AnswerStat = {
  question: string;
  transcript: string;
  start_latency_ms: number;
  word_count: number;
  filler_count: number;
  bridge_used: boolean;
};

async function callGroq(prompt: string, apiKey: string): Promise<Summary | null> {
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "qwen/qwen3.8-27b",
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const text = json.choices?.[0]?.message?.content ?? "";
    return SummarySchema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

async function callGemini(prompt: string, apiKey: string): Promise<Summary | null> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, responseMimeType: "application/json" },
        }),
      }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    return SummarySchema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!checkRateLimit(user.id + ":ai", 10)) return NextResponse.json(FALLBACK);

  const { answers } = await req.json() as { answers: AnswerStat[] };
  if (!Array.isArray(answers) || !answers.length) return NextResponse.json(FALLBACK);

  const aiPrompt = `You are Ota, a speaking coach. A learner just completed 6 Quick Fire questions — short answers under pressure. Give ONE line of encouraging, specific coaching. Max 20 words. JSON only.

Answers with stats: ${JSON.stringify(answers.map(a => ({
  question: a.question,
  transcript: a.transcript.slice(0, 120),
  start_latency_ms: a.start_latency_ms,
  word_count: a.word_count,
  filler_count: a.filler_count,
  bridge_used: a.bridge_used,
})))}

Return: { "line": string }`;

  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;

  let result: Summary | null = null;
  if (geminiKey) result = await callGemini(aiPrompt, geminiKey);
  if (!result && groqKey) result = await callGroq(aiPrompt, groqKey);

  return NextResponse.json(result ?? FALLBACK);
}
