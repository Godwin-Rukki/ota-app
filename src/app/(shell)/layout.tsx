"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { OtaLogo } from "@/components/ota-logo";

const NAV = [
  { href: "/",       label: "Home",  icon: HomeIcon },
  { href: "/path",   label: "Path",  icon: PathIcon },
  { href: "/play",   label: "Play",  icon: PlayIcon,  raised: true },
  { href: "/words",  label: "Words", icon: WordsIcon },
  { href: "/me",     label: "Me",    icon: MeIcon },
];

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hideNav = pathname === "/onboarding";

  if (hideNav) {
    return <div style={{ background: "var(--bg)", minHeight: "100dvh" }}>{children}</div>;
  }

  return (
    <div className="flex h-full min-h-dvh" style={{ background: "var(--bg)" }}>
      {/* sidebar — web only (≥768px) */}
      <aside
        className="hidden md:flex flex-col w-[248px] shrink-0 border-r-[2.5px] h-screen sticky top-0"
        style={{ background: "var(--card)", borderColor: "var(--ink)" }}
      >
        {/* wordmark */}
        <div className="p-6 pb-4">
          <OtaLogo width={100} />
        </div>

        <nav className="flex-1 px-3 space-y-1">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-3 px-4 py-3 rounded-xl font-semibold text-sm transition-colors"
                style={
                  active
                    ? { background: "var(--lime)", color: "var(--ink)", border: "2px solid var(--ink)" }
                    : { color: "var(--muted)" }
                }
              >
                <Icon size={20} />
                {label}
              </Link>
            );
          })}
        </nav>

        {/* streak card */}
        <div
          className="m-3 p-4 rounded-2xl border-[2.5px] text-sm font-semibold"
          style={{ background: "var(--pink)", borderColor: "var(--ink)", color: "var(--ink)", boxShadow: "3px 3px 0 var(--ink)" }}
        >
          🔥 Start your streak today
        </div>
      </aside>

      {/* main content */}
      <main className="flex-1 pb-20 md:pb-0 overflow-y-auto">
        {children}
      </main>

      {/* bottom nav — phone only (<768px) */}
      <nav
        className="fixed bottom-0 left-0 right-0 md:hidden flex items-end border-t-[2.5px] z-40"
        style={{ background: "var(--card)", borderColor: "var(--ink)" }}
      >
        {NAV.map(({ href, label, icon: Icon, raised }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className="flex-1 flex flex-col items-center justify-end pb-2 pt-1 relative"
            >
              {raised ? (
                <span
                  className="flex items-center justify-center w-14 h-14 rounded-2xl border-[2.5px] -mt-5 mb-1"
                  style={{
                    background: active ? "var(--lime)" : "var(--ink)",
                    borderColor: "var(--ink)",
                    boxShadow: "3px 3px 0 var(--ink)",
                    color: active ? "var(--ink)" : "var(--on-ink)",
                  }}
                >
                  <Icon size={28} />
                </span>
              ) : (
                <span
                  className="flex items-center justify-center w-10 h-10"
                  style={{ color: active ? "var(--ink)" : "var(--muted)" }}
                >
                  <Icon size={22} />
                </span>
              )}
              <span
                className="text-[10px] font-bold uppercase tracking-widest"
                style={{ color: active ? "var(--ink)" : "var(--muted)" }}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

/* inline SVG icons — no extra dep */
function HomeIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  );
}
function PathIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}
function PlayIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <polygon points="5 3 19 12 5 21 5 3" />
    </svg>
  );
}
function WordsIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 6h16M4 12h16M4 18h7" />
    </svg>
  );
}
function MeIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}
