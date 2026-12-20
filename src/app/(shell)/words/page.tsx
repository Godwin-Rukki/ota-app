export default function WordsPage() {
  return (
    <div className="p-5 md:p-10 max-w-2xl">
      <h1 className="text-3xl font-extrabold mb-2" style={{ color: "var(--ink)" }}>
        My words
      </h1>
      <p className="text-sm font-semibold mb-8" style={{ color: "var(--muted)" }}>
        Words you&apos;ve collected — review and practice them here.
      </p>
      <div
        className="rounded-2xl border-[2.5px] p-8 text-center"
        style={{ background: "var(--soft)", borderColor: "var(--ink)" }}
      >
        <div className="text-4xl mb-3">📚</div>
        <div className="font-bold text-base" style={{ color: "var(--muted)" }}>
          Your words land here as you play.
        </div>
        <button className="btn-primary px-6 py-3 mt-5 text-sm">
          Go play
        </button>
      </div>
    </div>
  );
}
