export default function PathPage() {
  return (
    <div className="p-5 md:p-10 max-w-2xl">
      <h1 className="text-3xl font-extrabold mb-2" style={{ color: "var(--ink)" }}>
        Your path
      </h1>
      <p className="text-sm font-semibold mb-8" style={{ color: "var(--muted)" }}>
        Levels, XP, and progress — coming in Phase 8.
      </p>
      <div
        className="rounded-2xl border-[2.5px] p-8 text-center"
        style={{ background: "var(--lilac)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}
      >
        <div className="text-5xl mb-3">🌱</div>
        <div className="font-extrabold text-xl mb-1">Level 1 · Seedling</div>
        <div className="text-sm font-semibold" style={{ color: "var(--ink)", opacity: 0.75 }}>
          0 XP · Play to grow
        </div>
      </div>
    </div>
  );
}
