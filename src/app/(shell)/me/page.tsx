import { createClient } from "@/lib/supabase/server";
import { SignOutButton } from "./sign-out-button";
import { CalmModeToggle } from "./calm-mode-toggle";
import { SoundEffectsToggle } from "./sound-effects-toggle";
import { SpellingToggle } from "./spelling-toggle";
import { getTier, computeLevel } from "@/lib/daily-set-helper";

export default async function MePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const initial = (user?.email?.[0] ?? "?").toUpperCase();

  const { data: profile } = await supabase
    .from("profiles")
    .select("xp, level, calm_mode, sound_effects, spelling")
    .eq("id", user?.id ?? "")
    .maybeSingle();

  const level = profile?.level ?? computeLevel(profile?.xp ?? 0);
  const tier = getTier(level);
  const calmMode = profile?.calm_mode ?? false;
  const soundEffects = profile?.sound_effects ?? true;
  const spelling = (profile?.spelling as "british" | "american") ?? "british";

  return (
    <div className="p-5 md:p-10 max-w-2xl">
      <h1 className="text-3xl font-extrabold mb-6" style={{ color: "var(--ink)" }}>
        Me
      </h1>

      <div className="flex items-center gap-4 mb-8">
        <div
          className="w-16 h-16 rounded-full border-[2.5px] flex items-center justify-center text-2xl font-extrabold"
          style={{ background: "var(--lime)", borderColor: "var(--ink)", boxShadow: "3px 3px 0 var(--ink)" }}
        >
          {initial}
        </div>
        <div>
          <div className="font-extrabold text-lg">{user?.email}</div>
          <div className="text-sm font-semibold" style={{ color: "var(--muted)" }}>{tier} · Level {level}</div>
        </div>
      </div>

      <div className="space-y-3">
        <CalmModeToggle initial={calmMode} />
        <SoundEffectsToggle initial={soundEffects} />
        <SpellingToggle initial={spelling} />
      </div>

      <div className="mt-8">
        <SignOutButton />
      </div>
    </div>
  );
}
