import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

type UserWord = {
  word_id: string;
  status: string;
  box: number;
  next_review_at: string | null;
  times_correct: number;
  times_wrong: number;
  words: {
    lemma: string;
    part_of_speech: string | null;
    definition: string | null;
    level: number;
  } | null;
};

const STATUS_LABEL: Record<string, string> = {
  seen: "Seen",
  recalled: "Recalled",
  used: "Used",
  spoken: "Spoken",
};

const STATUS_BG: Record<string, string> = {
  seen: "var(--soft)",
  recalled: "var(--butter)",
  used: "var(--aqua)",
  spoken: "var(--mint)",
};

function groupByMastery(words: UserWord[]) {
  return {
    learning: words.filter(w => w.box <= 2),
    practising: words.filter(w => w.box === 3),
    mastered: words.filter(w => w.box >= 4),
  };
}

function WordCard({ uw }: { uw: UserWord }) {
  const word = uw.words;
  if (!word) return null;
  const totalAttempts = uw.times_correct + uw.times_wrong;
  const accuracy = totalAttempts > 0 ? Math.round((uw.times_correct / totalAttempts) * 100) : 0;

  return (
    <div className="rounded-2xl border-[2px] p-4"
      style={{ background: "var(--card)", borderColor: "var(--ink)" }}>
      <div className="flex items-start gap-2 mb-1">
        <span className="font-extrabold text-base flex-1" style={{ color: "var(--ink)" }}>
          {word.lemma}
        </span>
        <span className="text-xs font-bold px-2 py-0.5 rounded-full border"
          style={{ background: STATUS_BG[uw.status] ?? "var(--soft)", borderColor: "var(--ink)" }}>
          {STATUS_LABEL[uw.status] ?? uw.status}
        </span>
      </div>
      {word.part_of_speech && (
        <div className="text-xs font-semibold mb-1" style={{ color: "var(--muted)" }}>
          {word.part_of_speech}
        </div>
      )}
      {word.definition && (
        <p className="text-sm mb-2" style={{ color: "var(--ink)", opacity: 0.7 }}>
          {word.definition.length > 100 ? word.definition.slice(0, 100) + "…" : word.definition}
        </p>
      )}
      <div className="flex gap-3 text-xs font-semibold" style={{ color: "var(--muted)" }}>
        <span>Box {uw.box}/5</span>
        {totalAttempts > 0 && <span>{accuracy}% accuracy</span>}
        {uw.next_review_at && <span>Review {uw.next_review_at}</span>}
      </div>
    </div>
  );
}

function WordGroup({ title, words, emoji }: { title: string; words: UserWord[]; emoji: string }) {
  if (!words.length) return null;
  return (
    <div className="mb-6">
      <div className="text-xs font-bold uppercase tracking-widest mb-3 flex items-center gap-2"
        style={{ color: "var(--muted)" }}>
        <span>{emoji}</span> {title} ({words.length})
      </div>
      <div className="flex flex-col gap-3">
        {words.map(uw => <WordCard key={uw.word_id} uw={uw} />)}
      </div>
    </div>
  );
}

export default async function WordsPage() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");

  const { data: rows } = await sb
    .from("user_words")
    .select(`
      word_id, status, box, next_review_at, times_correct, times_wrong,
      words (lemma, part_of_speech, definition, level)
    `)
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  const words = (rows ?? []) as unknown as UserWord[];
  const groups = groupByMastery(words);

  if (!words.length) {
    return (
      <div className="p-5 md:p-10 max-w-2xl">
        <h1 className="text-3xl font-extrabold mb-2" style={{ color: "var(--ink)" }}>My words</h1>
        <p className="text-sm font-semibold mb-8" style={{ color: "var(--muted)" }}>
          Words you have collected. Review and practise them here.
        </p>
        <div className="rounded-2xl border-[2.5px] p-8 text-center"
          style={{ background: "var(--soft)", borderColor: "var(--ink)" }}>
          <div className="text-4xl mb-3">📚</div>
          <div className="font-bold text-base mb-5" style={{ color: "var(--muted)" }}>
            Your words land here as you play.
          </div>
          <Link href="/play"
            className="inline-block px-6 py-3 rounded-xl font-bold border-[2px]"
            style={{ background: "var(--lime)", borderColor: "var(--ink)", boxShadow: "var(--shadow)" }}>
            Go play
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 md:p-10 max-w-2xl pb-28">
      <h1 className="text-3xl font-extrabold mb-1" style={{ color: "var(--ink)" }}>My words</h1>
      <p className="text-sm font-semibold mb-6" style={{ color: "var(--muted)" }}>
        {words.length} word{words.length !== 1 ? "s" : ""} collected
      </p>

      <WordGroup title="Learning" words={groups.learning} emoji="🌱" />
      <WordGroup title="Practising" words={groups.practising} emoji="📖" />
      <WordGroup title="Mastered" words={groups.mastered} emoji="⭐" />
    </div>
  );
}
