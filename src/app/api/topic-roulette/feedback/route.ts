import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";

const FeedbackSchema = z.object({
  main_idea_right: z.boolean(),
  missing_point: z.string().max(200),
  clarity_score: z.number().int().min(0).max(100),
  new_words_used: z.array(z.string()),
  one_tip: z.string().max(200),
});

type Feedback = z.infer<typeof FeedbackSchema>;

const FALLBACK: Feedback = {
  main_idea_right: true,
  missing_point: "",
  clarity_score: 60,
  new_words_used: [],
  one_tip: "Try to include the key idea in your first sentence.",
};

async function callGroq(prompt: string, apiKey: string): Promise<Feedback | null> {
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "qwen/qwen3.8-27b",
        temperature: 0.3,
        max_tokens: 200,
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
  if (!checkRateLimit(user.id + ":ai", 10)) return NextResponse.json(FALLBACK);

  const { card_body, new_words, transcript } = await req.json() as {
    card_body: string;
    new_words: string[];
    transcript: string;
  };

  if (!transcript?.trim()) return NextResponse.json(FALLBACK);

  const aiPrompt = `You are Ota, a friendly speaking coach. The learner read a short fact card, then explained it back out loud. Check if they got the main idea, without being picky. No accent comments. JSON only.

Card: """${card_body}"""
New words on the card: ${new_words?.join(", ") || "none"}
Learner said: """${transcript}"""

Return: { "main_idea_right": boolean, "missing_point": string ("" if none, max 20 words), "clarity_score": integer 0-100, "new_words_used": [strings from the new_words list that appear in what they said], "one_tip": string (max 20 words) }`;

  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;

  let result: Feedback | null = null;
  if (geminiKey) result = await callGemini(aiPrompt, geminiKey);
  if (!result && groqKey) result = await callGroq(aiPrompt, groqKey);

  return NextResponse.json(result ?? FALLBACK);
}
