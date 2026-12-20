# Ota frames index

Live canvas (clickable, most frames work): https://claude.ai/artifact/QqjsMjWfsKP4caN35ftE5R

Phone frames are 390px wide. Web frames (`Web*.dc.html`) are full-width desktop pages. These are design mockups, not code to paste. Rebuild them as React components with Tailwind using `../MASTER.md` tokens.

| Frame | Screen | Route (suggested) | Notes |
|---|---|---|---|
| `Main.dc.html` | Welcome | `/` (signed out) | |
| `Onboard.dc.html` | Goal + daily minutes | `/onboarding` | Then placement test (Word Hunt format, 12 questions) |
| `Home.dc.html` | Home, today's set | `/home` | |
| `Path.dc.html` | Levels and tiers | `/path` | |
| `Words.dc.html` | My Words | `/words` | |
| `Me.dc.html` | Profile, stats, settings | `/me` | |
| `Hunt.dc.html` | Word Hunt (playable) | `/play/word-hunt` | Shows timer, hints, type or mic, result sheets |
| `UseIt.dc.html` | Use It (playable) | `/play/use-it` | AI feedback states |
| `Speak.dc.html` | Speak 60 (playable) | `/play/speak` | Ready → prep 10s → record 60s → done |
| `SpeakReport.dc.html` | Speak 60 feedback | `/play/speak/[attemptId]` | |
| `RoundDone.dc.html` | Set complete | shown after the last task of the daily set | |
| `Games.dc.html` | Play hub: all 6 games, Surprise me, calm mode | `/play` | Center Play button opens this |
| `PromptPick.dc.html` | Speak 60: pick 1 of 3 random prompts, shuffle (max 2), length | `/play/speak/pick` | Prompts from the library, see spec §3.8 |
| `TalkAround.dc.html` | Talk Around It (playable) | `/play/talk-around` | Live AI guesses, banned words, rescue moves |
| `QuickFire.dc.html` | Quick Fire (playable) | `/play/quick-fire` | 3s start ring, bridge phrase, 6 questions, summary |
| `Roulette.dc.html` | Topic Roulette (playable) | `/play/topic-roulette` | Spin, fact card, explain it back |
| `BottomNav.dc.html` | Phone bottom bar component | shared, under 768px | |
| `WebNav.dc.html` | Web sidebar component | shared, 768px and up | |
| `WebHome.dc.html` | Web home | `/home` | Same route as phone Home, desktop layout |
| `WebPlay.dc.html` | Web games hub | `/play` | |
| `WebHunt.dc.html` | Web Word Hunt, focus mode | `/play/word-hunt` | No sidebar during games, keyboard shortcuts |
| `WebSpeak.dc.html` | Web Speak 60 stage | `/play/speak` | 3 columns, stacks under 1024px |

Screens without a web frame (Path, Words, Me, Talk Around It, Quick Fire, Topic Roulette, Use It, reports) use the phone layout centred at max 720px inside the web shell, following MASTER §5.

How to read the template syntax: `{{x}}` = data, `<sc-for>` = map, `<sc-if>` = conditional, `<dc-import>` = child component, the `class Component` script = sample data and demo logic only.
All words, numbers and the user name in frames are sample data.
