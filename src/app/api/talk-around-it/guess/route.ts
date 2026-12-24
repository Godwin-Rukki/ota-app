import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";

const GuessSchema = z.object({
  guesses: z.array(z.string()).max(3),
  confident: z.boolean(),
});

type GuessResult = z.infer<typeof GuessSchema>;

const FALLBACK: GuessResult = { guesses: [], confident: false };

async function callGroq(transcript: string, previous: string[], apiKey: string): Promise<GuessResult | null> {
  try {
    const prompt = `You are playing a word-guessing game. The player is describing a secret English word without saying it. Guess what the word is from their description so far. Reply with JSON only.

Description so far: """${transcript}"""
Already guessed (do not repeat these): ${previous.length ? previous.join(", ") : "none"}

Return: { "guesses": [up to 3 single words, best first], "confident": boolean }`;

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "qwen/qwen3.8-27b",
        temperature: 0.3,
        max_tokens: 80,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const text = json.choices?.[0]?.message?.content ?? "";
    return GuessSchema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

async function callGemini(transcript: string, previous: string[], apiKey: string): Promise<GuessResult | null> {
  try {
    const prompt = `You are playing a word-guessing game. The player is describing a secret English word without saying it. Guess what the word is from their description so far. JSON only.

Description so far: """${transcript}"""
Already guessed (do not repeat): ${previous.length ? previous.join(", ") : "none"}

Return: { "guesses": [up to 3 single words, best first], "confident": boolean }`;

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
    return GuessSchema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!checkRateLimit(user.id + ":ai", 10)) return NextResponse.json(FALLBACK);

  const { transcript, previous_guesses } = await req.json() as {
    transcript: string;
    previous_guesses: string[];
  };

  if (!transcript?.trim()) return NextResponse.json(FALLBACK);

  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;

  let result: GuessResult | null = null;
  if (geminiKey) result = await callGemini(transcript, previous_guesses ?? [], geminiKey);
  if (!result && groqKey) result = await callGroq(transcript, previous_guesses ?? [], groqKey);

  return NextResponse.json(result ?? FALLBACK);
}
