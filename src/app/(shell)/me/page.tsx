import { createClient } from "@/lib/supabase/server";
import { SignOutButton } from "./sign-out-button";

export default async function MePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const initial = (user?.email?.[0] ?? "?").toUpperCase();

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
          <div className="text-sm font-semibold" style={{ color: "var(--muted)" }}>Seedling · Level 1</div>
        </div>
      </div>

      <div className="space-y-3">
        {[
          { label: "Calm mode", desc: "Hides timers and combos" },
          { label: "Sound effects", desc: "Toggle game sounds" },
          { label: "British spelling", desc: "Accepted as correct by default" },
        ].map(({ label, desc }) => (
          <div key={label} className="card p-4 flex items-center justify-between">
            <div>
              <div className="font-bold text-sm">{label}</div>
              <div className="text-xs font-semibold" style={{ color: "var(--muted)" }}>{desc}</div>
            </div>
            <div
              className="w-11 h-6 rounded-full border-[2px] flex items-center px-1"
              style={{ background: "var(--soft)", borderColor: "var(--ink)" }}
            >
              <div className="w-4 h-4 rounded-full" style={{ background: "var(--ink)" }} />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8">
        <SignOutButton />
      </div>
    </div>
  );
}
