import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";

const FeedbackSchema = z.object({
  verdict: z.enum(["correct", "almost", "wrong"]),
  reason: z.string().max(240),
  better_sentence: z.string().max(240),
  tip: z.string().max(160),
});

type Feedback = z.infer<typeof FeedbackSchema>;

const FALLBACK: Feedback = {
  verdict: "almost",
  reason: "Could not evaluate this time.",
  better_sentence: "",
  tip: "Try again with a clearer sentence.",
};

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

export async function POST(req: NextRequest) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!checkRateLimit(user.id + ":ai", 10)) return NextResponse.json(FALLBACK);

  const { word, part_of_speech, definition, sentence, spelling } =
    await req.json() as { word: string; part_of_speech: string; definition: string; sentence: string; spelling?: string };

  if (!word || !sentence?.trim()) {
    return NextResponse.json({ error: "Missing word or sentence" }, { status: 400 });
  }

  const prompt = `You are Ota, a warm, sharp English speaking coach. Judge whether a learner used a target word correctly. Be brief and specific. Never comment on accent. Never mock. Use simple words. Reply with JSON only.

Target word: ${word} (${part_of_speech})
Meaning: ${definition}
Prompt given to the learner: Use the word "${word}" in a sentence.
Learner's sentence: """${sentence}"""
Spelling preference: ${spelling ?? "british"}

Return:
{
  "verdict": "correct" | "almost" | "wrong",
  "reason": string (max 30 words, why),
  "better_sentence": string (one natural sentence using the target word, close to the learner's idea; empty string if the learner's sentence was already perfect),
  "tip": string (max 20 words, the single most useful next step; empty string if none)
}
Rules: "correct" = right meaning and natural. "almost" = right meaning but awkward or wrong form. "wrong" = wrong meaning or word not used.`;

  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;

  let feedback: Feedback | null = null;

  if (geminiKey) feedback = await callGemini(prompt, geminiKey);
  if (!feedback && groqKey) feedback = await callGroq(prompt, groqKey);

  return NextResponse.json(feedback ?? FALLBACK);
}
