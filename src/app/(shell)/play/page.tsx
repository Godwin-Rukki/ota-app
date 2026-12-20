import Link from "next/link";

const GAMES = [
  {
    href: "/play/word-hunt",
    label: "Word Hunt",
    desc: "Guess the word from a clue and its first letter.",
    color: "var(--lime)",
  },
  {
    href: "/play/use-it",
    label: "Use It",
    desc: "Use a word naturally in a sentence.",
    color: "var(--lilac)",
  },
  {
    href: "/play/speak-60",
    label: "Speak 60",
    desc: "Speak for 60 seconds on a random prompt.",
    color: "var(--aqua)",
  },
  {
    href: "/play/talk-around-it",
    label: "Talk Around It",
    desc: "Describe the word without saying it.",
    color: "var(--pink)",
  },
  {
    href: "/play/quick-fire",
    label: "Quick Fire",
    desc: "Name things in a category — fast.",
    color: "var(--butter)",
  },
  {
    href: "/play/topic-roulette",
    label: "Topic Roulette",
    desc: "Spin, pick a topic, speak, get feedback.",
    color: "var(--mint)",
  },
];

export default function PlayPage() {
  return (
    <div className="p-5 md:p-10 max-w-2xl">
      <h1 className="text-3xl font-extrabold mb-6" style={{ color: "var(--ink)" }}>
        Choose a game
      </h1>
      <div className="grid gap-4">
        {GAMES.map(({ href, label, desc, color }) => (
          <Link key={href} href={href}>
            <div
              className="rounded-2xl border-[2.5px] p-5 cursor-pointer transition-transform active:translate-x-[3px] active:translate-y-[3px]"
              style={{
                background: color,
                borderColor: "var(--ink)",
                boxShadow: "var(--shadow)",
              }}
            >
              <div className="font-extrabold text-lg mb-1" style={{ color: "var(--ink)" }}>
                {label}
              </div>
              <div className="text-sm font-semibold" style={{ color: "var(--ink)", opacity: 0.75 }}>
                {desc}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
