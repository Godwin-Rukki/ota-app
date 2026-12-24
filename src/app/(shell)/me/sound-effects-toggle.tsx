"use client";

import { useState, useTransition } from "react";

export function SoundEffectsToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [, startTransition] = useTransition();

  function toggle() {
    const next = !on;
    setOn(next);
    startTransition(async () => {
      await fetch("/api/me/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sound_effects: next }),
      });
    });
  }

  return (
    <div className="card p-4 flex items-center justify-between">
      <div>
        <div className="font-bold text-sm">Sound effects</div>
        <div className="text-xs font-semibold" style={{ color: "var(--muted)" }}>Toggle game sounds</div>
      </div>
      <button
        onClick={toggle}
        aria-pressed={on}
        className="w-11 h-6 rounded-full border-[2px] flex items-center px-1 transition-colors"
        style={{
          background: on ? "var(--ink)" : "var(--soft)",
          borderColor: "var(--ink)",
        }}
      >
        <div
          className="w-4 h-4 rounded-full transition-transform"
          style={{
            background: on ? "var(--bg)" : "var(--ink)",
            transform: on ? "translateX(18px)" : "translateX(0)",
          }}
        />
      </button>
    </div>
  );
}
