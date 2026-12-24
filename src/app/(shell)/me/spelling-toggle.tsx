"use client";

import { useState, useTransition } from "react";

export function SpellingToggle({ initial }: { initial: "british" | "american" }) {
  const [british, setBritish] = useState(initial === "british");
  const [, startTransition] = useTransition();

  function toggle() {
    const next = !british;
    setBritish(next);
    startTransition(async () => {
      await fetch("/api/me/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spelling: next ? "british" : "american" }),
      });
    });
  }

  return (
    <div className="card p-4 flex items-center justify-between">
      <div>
        <div className="font-bold text-sm">British spelling</div>
        <div className="text-xs font-semibold" style={{ color: "var(--muted)" }}>Accepted as correct by default</div>
      </div>
      <button
        onClick={toggle}
        aria-pressed={british}
        className="w-11 h-6 rounded-full border-[2px] flex items-center px-1 transition-colors"
        style={{
          background: british ? "var(--ink)" : "var(--soft)",
          borderColor: "var(--ink)",
        }}
      >
        <div
          className="w-4 h-4 rounded-full transition-transform"
          style={{
            background: british ? "var(--bg)" : "var(--ink)",
            transform: british ? "translateX(18px)" : "translateX(0)",
          }}
        />
      </button>
    </div>
  );
}
