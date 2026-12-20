"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { OtaLogo } from "@/components/ota-logo";

export default function SignupPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const supabase = createClient();
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${location.origin}/auth/callback` },
    });
    if (error) { setError(error.message); setLoading(false); return; }
    setDone(true);
  }

  if (done) {
    return (
      <div className="card p-8 w-full max-w-sm text-center">
        <div className="text-4xl mb-3">📬</div>
        <div className="font-extrabold text-xl mb-2">Check your email</div>
        <div className="text-sm font-semibold" style={{ color: "var(--muted)" }}>
          We sent a confirmation link to {email}. Click it to activate your account.
        </div>
      </div>
    );
  }

  return (
    <div className="card p-8 w-full max-w-sm">
      <div className="mb-5">
        <OtaLogo width={110} />
      </div>
      <div className="text-sm font-semibold mb-6" style={{ color: "var(--muted)" }}>
        Create your account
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
          placeholder="Password (8+ characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          className="w-full px-4 py-3 rounded-2xl border-[2.5px] text-sm font-semibold outline-none"
          style={{ borderColor: "var(--ink)", background: "var(--card)", color: "var(--ink)" }}
        />
        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full py-3 text-sm"
        >
          {loading ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="text-center text-xs font-semibold mt-5" style={{ color: "var(--muted)" }}>
        Already have one?{" "}
        <Link href="/login" className="font-bold" style={{ color: "var(--ink)" }}>
          Sign in
        </Link>
      </p>
    </div>
  );
}
