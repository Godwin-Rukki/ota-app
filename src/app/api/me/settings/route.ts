import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function PATCH(req: NextRequest) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const body = await req.json() as { calm_mode?: boolean; sound_effects?: boolean; spelling?: "british" | "american" };

  const patch: Record<string, unknown> = {};
  if (typeof body.calm_mode === "boolean") patch.calm_mode = body.calm_mode;
  if (typeof body.sound_effects === "boolean") patch.sound_effects = body.sound_effects;
  if (body.spelling === "british" || body.spelling === "american") patch.spelling = body.spelling;

  if (!Object.keys(patch).length) {
    return NextResponse.json({ error: "No valid fields" }, { status: 400 });
  }

  const { error } = await sb.from("profiles").update(patch).eq("id", user.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}
