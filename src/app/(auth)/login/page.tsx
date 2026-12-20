"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { OtaLogo } from "@/components/ota-logo";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) { setError(error.message); setLoading(false); return; }
    router.push("/");
    router.refresh();
  }

  return (
    <div className="card p-8 w-full max-w-sm">
      <div className="mb-5">
        <OtaLogo width={110} />
      </div>
      <div className="text-sm font-semibold mb-6" style={{ color: "var(--muted)" }}>
        Sign in to continue
      </div>

      {error && (
        <div
          className="rounded-xl border-[2px] p-3 text-sm font-semibold mb-4"
          style={{ background: "var(--coral-tint)", borderColor: "var(--coral)", color: "var(--coral-ink)" }}
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="w-full px-4 py-3 rounded-2xl border-[2.5px] text-sm font-semibold outline-none"
          style={{ borderColor: "var(--ink)", background: "var(--card)", color: "var(--ink)" }}
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="w-full px-4 py-3 rounded-2xl border-[2.5px] text-sm font-semibold outline-none"
          style={{ borderColor: "var(--ink)", background: "var(--card)", color: "var(--ink)" }}
        />
        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full py-3 text-sm"
        >
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="text-center text-xs font-semibold mt-5" style={{ color: "var(--muted)" }}>
        No account?{" "}
        <Link href="/signup" className="font-bold" style={{ color: "var(--ink)" }}>
          Sign up
        </Link>
      </p>
    </div>
  );
}
