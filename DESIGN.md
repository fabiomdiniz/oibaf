---
name: Oibaf — Ink & Cel Matinee
description: A 1920s hand-inked animation cel and gouache design system for a pass-and-play reverse-audio party game.
colors:
  cel-paper: "#F3E7CC"
  cel-sunlit: "#FAF2DF"
  cel-edge: "#E5D3AD"
  glove-white: "#FAF6EC"
  glove-bright: "#FFFDF7"
  india-ink: "#15141A"
  ink-muted: "#4E4742"
  captain-cobalt: "#1F6DB2"
  captain-cobalt-deep: "#185A94"
  sweater-crimson: "#C9352B"
  sweater-crimson-deep: "#A92820"
  brass-cuff: "#E5B83B"
  brass-cuff-deep: "#CFA023"
  turf-green: "#2E7D3E"
  turf-green-deep: "#246632"
  navy-reel: "#1A2238"
  leather-rust: "#B85A34"
typography:
  display:
    fontFamily: "Bungee, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 400
    lineHeight: 1.05
    letterSpacing: "0.01em"
  headline:
    fontFamily: "Bungee, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "0.01em"
  body:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5
  label:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 800
    lineHeight: 1.25
  reel-mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.2
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  pill: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "24px"
components:
  cel-card:
    backgroundColor: "{colors.glove-white}"
    textColor: "{colors.india-ink}"
    rounded: "{rounded.lg}"
    padding: "16px"
  cel-banner:
    backgroundColor: "{colors.captain-cobalt}"
    textColor: "{colors.glove-white}"
    rounded: "{rounded.lg}"
    padding: "14px 16px"
  button-primary:
    backgroundColor: "{colors.turf-green}"
    textColor: "{colors.glove-white}"
    typography: "{typography.headline}"
    rounded: "{rounded.lg}"
    padding: "16px 24px"
  button-record:
    backgroundColor: "{colors.sweater-crimson}"
    textColor: "{colors.glove-white}"
    rounded: "{rounded.pill}"
    size: "84px"
  button-reverse:
    backgroundColor: "{colors.captain-cobalt}"
    textColor: "{colors.glove-white}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  chip-brass:
    backgroundColor: "{colors.brass-cuff}"
    textColor: "{colors.india-ink}"
    typography: "{typography.reel-mono}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
  voice-reel:
    backgroundColor: "{colors.navy-reel}"
    textColor: "{colors.glove-white}"
    rounded: "{rounded.md}"
    padding: "12px 14px"
---

# Design System: Oibaf — Ink & Cel Matinee

## Overview

**Creative North Star: "Ink & Cel Matinee"**

Oibaf draws its visual world from 1920s hand-inked animation cels painted over sunlit gouache backgrounds—bold black ink outlines, crisp print-block offset shadows, warm aged parchment, and a classic nautical cartoon palette of Captain Cobalt, Sweater Crimson, Brass Cuff Gold, and Riverbank Turf Green. The system is built for a single smartphone passed hand-to-hand in a lively room: every turn state, audio reel, and scoring button reads in under a second without sacrificing vintage cartoon charm.

We explicitly refuse generic dark-mode neon party app templates, frosted-glass blur layers, thin hairline ghost buttons, and muted gray-on-gray states. Every surface looks hand-inked, high-contrast, and physically pressable.

**Key Characteristics:**
- Sunlit cel parchment ground with soft radial warmth framing crisp white-glove cards.
- Heavy 2.5px–3px India ink outlines paired with solid print-block offset shadows (`4px 4px 0 #15141A`) that physically compress on press.
- Captain Cobalt turn banners trimmed with double Brass Gold cuff stripes separating header identity from the active control stage.
- Deep Trouser-Navy audio reel wells whose live waveform bars sweep forward in crimson and backward (right-to-left) in brass gold during reversed playback.
- Full-bleed Technicolor story slides for the end-of-game Oibaf Wrapped recap.

## Colors

A committed 1920s gouache cartoon palette anchored in warm cel paper and heavy India ink, where every saturated pigment carries a distinct gameplay job.

### Primary
- **Captain Cobalt** (`#1F6DB2`): Active turn banners, brand header crests, reversed-audio playback buttons, and revealed word highlights.
- **Captain Cobalt Deep** (`#185A94`): Hover and active state reinforcement on cobalt surfaces.

### Secondary
- **Sweater Crimson** (`#C9352B`): Live microphone record button, original-audio waveform bars, "Missed (0)" verdict button, and mid-game End action chip.
- **Brass Cuff Gold** (`#E5B83B`): Double-stripe captain's cuff trim, round badges (`R1`), live leader strip, "Idea" word randomizer, and reversed-playback waveform sweep.

### Tertiary
- **Riverbank Turf Green** (`#2E7D3E`): Forward progression CTAs ("Start Game", "Pass Phone", "Next Round") and the "+1 Got It!" scoring verdict button.
- **Trouser Navy Reel** (`#1A2238`): Recessed high-contrast audio waveform monitor wells and the 4-beat reel sequence bar.
- **Leather Rust** (`#B85A34`): Player avatar pigment swatch in multi-player rosters.

### Neutral
- **Cel Paper** (`#F3E7CC`), **Cel Sunlit** (`#FAF2DF`), **Cel Edge** (`#E5D3AD`): Radial parchment page backdrop.
- **Glove White** (`#FAF6EC`): Primary card surfaces and tactile neutral chips.
- **Glove Bright** (`#FFFDF7`): Text inputs, select controls, and leaderboard row wells.
- **India Ink** (`#15141A`): Primary typography, all structural outlines, and print-block offset shadows.
- **Sepia Ink Muted** (`#4E4742`): Secondary helper captions and metadata labels (maintains >7:1 contrast on Cel Paper and Glove White).

### Named Rules
**The One-Job Pigment Rule.** Crimson always means record, stop, or missed; Cobalt means turn identity or reverse playback; Turf Green means advance or point scored; Brass Gold marks measurements, cuff trim, and rewind progress. Never swap pigment jobs between screens.

**The Ink-On-Paper Contrast Rule.** Never lower opacity below `0.85` on disabled controls; swap to muted parchment (`#DFD0B1`) with dark sepia ink (`#3F3832`) so labels remain effortlessly legible in dim pub or living-room light.

## Typography

**Display Font:** `Bungee` (fallback `ui-sans-serif, system-ui, sans-serif`) delivers authentic 1920s hand-painted poster block weight for titles, turn banners, and primary CTAs.
**Body Font:** `Plus Jakarta Sans` (weights 500–800) keeps player names, instructions, and mobile button labels crisp and fast to scan at arm's length.
**Measurement Font:** `JetBrains Mono` (weights 600–700, `tabular-nums`) anchors audio timers (`00:02.4`), round numbers (`R1`), replay counters (`3×`), and point totals.

### Hierarchy
- **Display** (`Bungee`, 400, 2.25rem–3rem, line-height 1.05, tracking `+0.01em`): Brand crest (`OIBAF`) and Wrapped slide headlines.
- **Headline** (`Bungee`, 400, 1.125rem–1.5rem, line-height 1.15): Active turn banners, revealed secret words, and primary CTA buttons.
- **Body** (`Plus Jakarta Sans`, 600–700, 0.875rem–1rem, line-height 1.5): Round instructions, input fields, and player roster names.
- **Label** (`Plus Jakarta Sans`, 800, 0.75rem, line-height 1.25): Compact action chips, verdict pills, and field labels.
- **Reel Mono** (`JetBrains Mono`, 700, 0.75rem, line-height 1.2, tabular numerals): Timers, round badges, and scoreboard tallies.

## Layout

Mobile-first single-column stage centered inside `max-w-lg` (`512px`) with `16px` horizontal padding on phones (`24px` at `sm` `640px+`). Content stacks vertically with a consistent `16px` (`gap-4`) card rhythm and zero horizontal overflow at `390px` viewport width. Primary thumb actions sit at the bottom of the stage while persistent Scores and End chips stay anchored in the top header bar.

## Elevation & Depth

Depth uses crisp, zero-blur solid print-block offset shadows in India Ink (`#15141A`) paired with `2.5px–3px` solid ink borders, evoking 1920s hand-inked animation cels lifted slightly off painted backgrounds.

**Shadow Vocabulary:**
- **Card / Banner Lift (`4px 4px 0 #15141A`):** Standard resting elevation for `.cel-card`, `.cel-banner`, and primary `.cel-btn` controls.
- **Hover Lift (`5px 5px 0 #15141A` + `translate(-1px, -1px)`):** Subtle upward cock on pointer hover.
- **Mechanical Press (`1px 1px 0 #15141A` + `translate(3px, 3px)`):** Physical depression on `:active`, mimicking a cartoon lever or stamp.
- **Chip / Badge Shadow (`2px 2px 0 #15141A` to `2.5px 2.5px 0 #15141A`):** Compact offset for header chips, round tags, and avatar coins.
- **Crest Drop (`text-shadow: 2.5px 2.5px 0 #15141A`):** Display wordmark legibility over bright gouache banners.

## Shapes

Generously rounded cel-frame corners paired with bold ink strokes: `16px` (`rounded-2xl`) for main cards, turn banners, and primary buttons; `12px` (`rounded-xl`) for inner inputs, secondary buttons, and audio reel wells; `8px` (`rounded-lg`) for mono badges; and full pills (`9999px`) for player roster tokens, header chips, and the `84px` circular Record button.

## Components

- **Captain Turn Banner (`.cel-banner` + `.cuff-trim`):** Signature header pairing Captain Cobalt (`#1F6DB2`) with a `10px` double Brass Gold (`#E5B83B`) ink-ruled cuff trim along its lower edge, framing player avatars and round badges.
- **Voice Reel Waveform Monitor (`.cel-reel` + `WaveformBars`):** Recessed Trouser Navy (`#1A2238`) enclosure with `3px` ink border displaying live mic levels or decoded PCM peaks; bars sweep left-to-right in Crimson (`#C9352B`) for original audio and right-to-left in Brass Gold (`#E5B83B`) for reversed playback.
- **Tactile Record Button (`RecordButton`):** `84px` circular Sweater Crimson button (`#C9352B`) with `3px` ink outline, `4px 4px 0` print shadow, and a concentric crimson pulse ring while live recording.
- **Primary Action Button (`.cel-btn`):** Full-width `16px`-radius Turf Green (`#2E7D3E`) or Brass Gold (`#E5B83B`) button in `Bungee` display type with mechanical press translation on `:active` and `3px` cobalt focus outline on `:focus-visible`.
- **White-Glove Card (`.cel-card`):** Glove White (`#FAF6EC`) container with `3px` India Ink border, `4px 4px 0` shadow, and `16px` internal padding holding one turn stage or Wrapped round tape.
- **Inked Text Input:** Glove Bright (`#FFFDF7`) input with `2.5px` India Ink border transitioning to Captain Cobalt (`#1F6DB2`) on focus.
- **Inked Player Coin (`PlayerAvatar`):** Circular pigment swatch with `2px–3px` ink border, `2px 2px 0` shadow, and contrast-matched `Bungee` initials.

## Do's and Don'ts

### Do:
- **Do** keep heavy `2.5px–3px` `#15141A` outlines and crisp zero-blur ink offset shadows on every interactive card and button.
- **Do** reverse waveform playhead direction (`right-to-left` in `#E5B83B`) whenever reversed audio is playing so direction is visible at a glance.
- **Do** keep the Captain's double Brass Gold cuff trim (`cuff-trim`) exclusively on primary banners and Wrapped headers so it remains a signature motif.
- **Do** preserve zero-typing verdict buttons ("Missed (0)" and "Got It! (+1)") so pass-and-play rounds stay instant.

### Don't:
- **Don't** introduce dark-mode neon backgrounds, soft blurred drop shadows, or translucent frosted glass anywhere in the system.
- **Don't** name or reference copyrighted cartoon characters in copy or labels—let the 1920s ink-and-cel palette and craft carry the theme alone.
- **Don't** dilute disabled buttons with low opacity (`<0.85`) or gray text on parchment; always use darkened parchment with `#3F3832` ink text.
- **Don't** nest bordered `.cel-card` boxes inside other `.cel-card` boxes; use recessed `.cel-reel` wells or `#FFFDF7` row tiles inside cards instead.
