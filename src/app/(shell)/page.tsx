export default function HomePage() {
  return (
    <div className="p-5 md:p-10 max-w-2xl">
      <h1 className="text-4xl font-extrabold mb-2" style={{ color: "var(--ink)" }}>
        Good morning.
      </h1>
      <p className="text-base font-semibold mb-8" style={{ color: "var(--muted)" }}>
        Your words are ready.
      </p>

      {/* daily set placeholder */}
      <div className="card p-6 mb-4">
        <div className="text-xs font-bold uppercase tracking-widest mb-1" style={{ color: "var(--muted)" }}>
          Today&apos;s set
        </div>
        <div className="text-xl font-bold mb-4">3 games · ~5 min</div>
        <button className="btn-primary px-6 py-3 w-full text-base">
          Start daily set
        </button>
      </div>

      {/* streak placeholder */}
      <div
        className="rounded-2xl border-[2.5px] p-5 flex items-center gap-4"
        style={{ background: "var(--pink)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}
      >
        <span className="text-4xl">🔥</span>
        <div>
          <div className="font-extrabold text-lg">0-day streak</div>
          <div className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
            Play today to start one.
          </div>
        </div>
      </div>
    </div>
  );
}
