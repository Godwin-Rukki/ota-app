# Ota Design System, MASTER (v2 "Pop Sticker")

**Feel:** a bright, friendly game you want to open. Thick ink outlines, chunky offset shadows, candy colours on a cool white base, one clear thing per screen. Fresh, not a copy of any other app, and nothing shared with CHUKO.
**Built for focus:** made for busy, ADHD brains first, which makes it calmer for everyone.
**Frames:** `frames/` (index `frames/FRAMES.md`): phone frames + web frames. Live canvas: https://claude.ai/artifact/QqjsMjWfsKP4caN35ftE5R

---

## 1. Colours

```css
:root {
  --bg:        #F3F5FA;  /* cool off-white app background */
  --card:      #FFFFFF;
  --soft:      #DCE1EE;  /* tracks, empty states, quiet dividers */
  --ink:       #15172B;  /* text, outlines, shadows, dark stage */
  --muted:     #545A72;  /* secondary text (6.8:1 on white) */
  --on-ink:    #F3F5FA;
  --on-ink-muted: #A9B0C7;

  --lime:   #C8F55A;  /* PRIMARY: main buttons, Word Hunt, "do this now" */
  --pink:   #FF8FCB;  /* streak, Quick Fire, celebration */
  --aqua:   #5CE1E6;  /* voice + mic, Topic Roulette */
  --lilac:  #B7A4FF;  /* levels, path, words, Talk Around It */
  --mint:   #7CF0B0;  /* correct, done */
  --coral:  #FF6B5B;  /* wrong, fillers, recording */
  --butter: #FFF3C4;  /* "close", gentle tips */

  /* tints for result sheets and highlights */
  --mint-tint: #E2FBEE;  --mint-ink: #0E6B3E;
  --coral-tint: #FFE1DD; --coral-ink: #A3271A;
  --aqua-tint: #D6F7F8;  --aqua-ink: #0E5F66;
  --lilac-tint: #ECE6FF; --lime-tint: #EEFCD0;
}
```
**Rule:** every colour fill uses **ink text**. All pass contrast (ink on lime 14:1, pink 8.4:1, aqua 11.2:1, lilac 8.2:1, coral 6.3:1, mint 12.6:1). No white text on colours.
**Colour has meaning and never changes:** lime = act now, mint = correct/done, coral = wrong/filler/recording, butter = close, aqua = voice, pink = streak/fire, lilac = progress/words.
Correct vs wrong never relies on colour alone: always a ✓/✗ icon and a word.

## 2. Type

One family: **Lexend** (Google Fonts). Lexend was designed for readability and is widely used in education tech. Set `font-variant-numeric: tabular-nums` on numbers so timers don't jiggle.

| Role | Weight | Size |
|---|---|---|
| Hero / welcome | 800 | 38–44 phone, 44–56 web |
| Screen title | 800 | 30–32 phone, 40–44 web |
| Clue / prompt | 800 | 28–34 phone, 38–40 web |
| Card title | 700 | 19–26 |
| Body | 400–600 | 15–17 (never below 15 for reading text) |
| Label / chip | 700, letter-spacing 0.08–0.1em, uppercase | 12–14 |
| Big numbers / timers | 800 | 26–96 |

Line height 1.5 for body. Left aligned, never justified. Max ~65 characters per line on web.

## 3. Shape, outline, shadow (the signature)

- **Outline:** 2.5px solid ink on buttons, cards, inputs, tiles. Quiet info cards may drop to 2px.
- **Offset shadow:** `4px 4px 0 var(--ink)` on anything you can press or that's the main thing on screen. Big hero tiles `5px 5px 0`. On the dark stage the shadow flips to `var(--on-ink)` or lime.
- **Press:** move `translate(3px, 3px)` and shadow to `1px 1px 0` for 80ms. Hover (web): `translate(-2px,-2px)` and shadow `6px 6px 0`.
- **Radius:** 14–18px buttons and inputs, 20–28px cards, 999px pills, round for timers and mic.
- No gradients, no glass, no blur, no soft drop shadows.
- Spacing on a 4px grid. Phone padding 20px, web 32–40px.

## 4. Mascot and logo

The mark is a **lime speech bubble with a face** (two dot eyes, a smile), ink outline. It's the app icon, the loader and the friendly face of feedback.
- Expressions (to draw later): happy (default), thinking (eyes up, for AI checking), wow (open mouth, for combos), sleepy (for Calm mode), cheering (streaks). Keep it simple: only eyes and mouth change.
- Files in `logo/`: `ota-mascot.svg`, `ota-mascot-on-dark.svg`, `ota-mascot-mono.svg`, `ota-lockup.svg`, `ota-lockup-on-dark.svg`, `ota-wordmark.svg`, `ota-app-icon.svg` (lilac tile), `ota-app-icon-dark.svg`, `favicon.svg`, `favicon.ico`, `png/` sizes.
- Wordmark: lowercase "ota", Lexend ExtraBold, outlined in the SVGs.

## 5. Layout

**Phone (under 768px):** bottom bar with Home, Path, **Play** (raised square in the centre), Words, Me. Game screens hide the bar and show quit (X), progress bar and one big action at the bottom.
**Web (768px and up):** left sidebar 248px (white, ink right border) with mascot logo, Home, Play, Path, My words, Me, and a pink streak card at the bottom. Content max-width 1120px.
**Web game screens = Focus mode:** no sidebar. Top bar (quit, progress, combo), content centred at max 720px. Keyboard: Enter to check, hold Space to talk, H for hint.
**Speak 60 on web:** dark ink stage, three columns (prompt and tips · timer and mic · live transcript). Stacks to one column under 1024px.

## 6. Game feedback

| Result | Sheet | Title | Mascot |
|---|---|---|---|
| Correct | mint-tint, ink outline, offset shadow | "Nailed it! +15 XP" (mint-ink) | happy |
| Close | butter | "So close! Check the spelling" | thinking |
| Wrong / time | coral-tint | "Not quite. The word is…" (coral-ink) | gentle, never sad |

Always show the word, part of speech, a hear button and one example. Buttons: "+ My words" and "Continue".
Transcripts: fillers highlighted coral-tint, target words used highlighted mint-tint.

## 7. Focus-friendly rules (ADHD first)

- One main action per screen. Max 3 choices at a time.
- Tasks under 2 minutes. Progress always visible.
- Instant feedback. AI feedback shows the transcript first, then the rest.
- No shame copy, ever: "Not quite", "Welcome back", "Your streak is safe, we used a freeze".
- **Calm mode:** hides timers, combos and countdown rings; mascot goes sleepy; sounds off. Still counts for the streak.
- Every text card has a hear button. Short sentences.
- Motion is short (under 300ms) and optional. Respect reduced-motion: keep colour changes, drop movement and confetti.

## 8. Voice UI

- Mic button is always aqua with ink outline. Listening = coral with a gentle pulse and the word "Listening…".
- Live words appear as you talk, then are replaced by the final transcript.
- Mic blocked: card "Turn on your mic in browser settings" + "Type instead". Never a dead end.
- iOS Safari: no live words, show "Recording…" then the transcript.

## 9. Sound and haptics

Short and soft, toggle in Me: correct (bright pop), close (soft blip), wrong (low bump), combo, level up, streak. 10ms vibration on correct where supported. Nothing plays while recording.

## 10. States

- Loading under 300ms: nothing. AI checking: mascot "thinking" + three bouncing lime dots.
- Empty: mascot + one sentence + one button ("Your words land here as you play" → Play).
- Error: plain words, what's safe, one action ("Couldn't check that. Your answer is saved. Try again").
- Offline: Word Hunt plays a cached round; voice and AI show "Needs internet".

## 11. Age bands (later)

Same system. Little and Kid: 64px tap targets, picture clues, no timers by default, mascot does more talking, "Let's try again" in butter instead of coral.
