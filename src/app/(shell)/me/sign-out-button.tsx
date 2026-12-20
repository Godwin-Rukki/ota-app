"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <button
      onClick={handleSignOut}
      className="w-full py-3 rounded-2xl border-[2.5px] text-sm font-bold"
      style={{ borderColor: "var(--ink)", background: "var(--card)", boxShadow: "var(--shadow)" }}
    >
      Sign out
    </button>
  );
}
