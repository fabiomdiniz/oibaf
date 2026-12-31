---
name: Oibaf — Walkman TPS-O1 & K7 Deck
description: A tactile Sony Walkman TPS-L2 and interactive Three.js 3D K7 cassette design system for a pass-and-play reverse-audio party game.
colors:
  desk-dark: "#11151D"
  chassis-dark: "#1A1F2B"
  walkman-blue: "#1F4E8C"
  walkman-blue-hi: "#275A9E"
  walkman-blue-lo: "#13315B"
  alu-light: "#E2E7EE"
  alu-mid: "#CDD5E0"
  alu-dark: "#B8C2CF"
  hotline-orange: "#F25C22"
  rec-red: "#E03131"
  led-green: "#22A055"
  led-amber: "#F59E0B"
  jcard-paper: "#F6F1E3"
  ink-pen: "#1C2B4B"
typography:
  display:
    fontFamily: "Chakra Petch, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "0.02em"
  body:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.45
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.2
  hand:
    fontFamily: "Caveat, cursive"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.1
rounded:
  sm: "6px"
  md: "10px"
  lg: "16px"
  chassis: "26px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
components:
  walkman-shell:
    backgroundColor: "{colors.walkman-blue}"
    textColor: "{colors.alu-light}"
    rounded: "{rounded.chassis}"
    padding: "16px"
  faceplate:
    backgroundColor: "{colors.alu-mid}"
    textColor: "{colors.ink-pen}"
    rounded: "{rounded.lg}"
    padding: "10px 14px"
  piano-key-primary:
    backgroundColor: "{colors.hotline-orange}"
    textColor: "#FFFFFF"
    typography: "{typography.display}"
    rounded: "{rounded.md}"
    padding: "14px 20px"
  piano-key-rec:
    backgroundColor: "{colors.rec-red}"
    textColor: "#FFFFFF"
    typography: "{typography.display}"
    rounded: "{rounded.md}"
    padding: "16px 20px"
  jcard:
    backgroundColor: "{colors.jcard-paper}"
    textColor: "{colors.ink-pen}"
    rounded: "{rounded.md}"
    padding: "14px"
---

# Design System: Oibaf — Walkman TPS-O1 & K7 Deck

## Overview

**Creative North Star: "1979 Walkman TPS-L2 Hardware Instrument"**

Oibaf is designed as a physical portable cassette player held in one hand. An anodized metallic cobalt housing frames a vertically brushed silver aluminum faceplate, a smoky acrylic viewing bay hosting a live Three.js 3D K7 cassette, a mechanical 3-digit tape counter, a 14-segment LED VU peak meter, and chunky latching piano-key transport controls.

Player rosters, round standings, and the end-of-game Wrapped tracklist live on ruled cream J-card inlay paper annotated in blue-black ballpoint handwriting (`Caveat`). Copy stays hardware-terse with zero filler subtitles.

**Key Characteristics:**
- Anodized Walkman Cobalt shell (`#1F4E8C`) with corner Philips screws and vertically brushed silver aluminum faceplate (`#CDD5E0`).
- Real Three.js 3D K7 cassette with dynamic `<canvas>` paper labels, 6-tooth spinning white sprocket hubs, magnetic tape-pack volume transfer, and 180° mid-air Side A/B flip animation.
- Mechanical piano-key switches (`● REC`, `▶ PLAY`, `◀◀ REV`, `PASS`) that physically latch downward on activation and trigger synthesized Web Audio switch clicks.
- Iconic Sony HOT LINE Orange (`#F25C22`) reserved for reversed playback, AI Idea triggers, and primary progression.
- Ruled cream J-card paper (`#F6F1E3`) for handwritten player names, final standings, and Side A / Side B Wrapped playback.

## Colors

### Primary
- **Walkman Cobalt** (`#1F4E8C`, gradient `#275A9E` → `#13315B`): Outer anodized hardware chassis and secondary action keys.
- **HOT LINE Orange** (`#F25C22`): Reverse playback (`REV PLAY`), AI prompt `IDEA` button, and primary start/advance controls.

### Secondary
- **Record Crimson** (`#E03131`): Microphone recording keys (`REC SIDE A`, `REC SIDE B`), `END` switch, and `MISSED (0)` verdict key.
- **LED Emerald** (`#22A055`): `GOT IT (+1)` verdict key, pass-the-Walkman progression, and healthy `BATT` / VU LEDs.

### Neutral
- **Desk Dark** (`#11151D`): Deep matte backdrop isolating the physical Walkman chassis.
- **Brushed Aluminum** (`#E2E7EE` → `#B8C2CF`): Silk-screened faceplate and metallic secondary keys.
- **Machined Slate** (`#1A1F2B`): Recessed transport panels and VU/counter housing.
- **J-Card Paper** (`#F6F1E3`) & **Ballpoint Ink** (`#1C2B4B`): Analog cassette liner notes, player names, and Wrapped tracklist.

## Typography

- **Hardware Silk-Screen (`Chakra Petch`, 600–700):** Brand mark (`OIBAF`), transport key labels, and compact headers.
- **Technical UI (`IBM Plex Sans`, 400–700):** Inputs, dropdowns, and crisp controls.
- **Counter & Specs (`JetBrains Mono`, 600–700, `tabular-nums`):** Mechanical tape timer (`00:02.4`), round tags (`R1`), replay counts (`3×`), and score pills.
- **J-Card Handwriting (`Caveat`, 700):** Player names, handwritten K7 cassette labels, and revealed round cues.

## Layout

Single handheld Walkman chassis centered inside `max-w-md` (`448px`) with compact `12px–16px` padding so the brushed faceplate, 3D K7 bay, VU/counter strip, and mechanical transport keys all fit cleanly inside a single mobile viewport (`390x844`).

## Elevation & Depth

Physical hardware layering: recessed dark acrylic cassette bay (`inset 0 8px 22px rgba(0,0,0,0.85)`), protruding beveled piano keys (`0 5px 0 #0D111A` resting; `translateY(4px)` + `0 1px 0 #0D111A` when pressed or latched), and brushed metallic top highlights.

## Components

- **3D Cassette Bay (`CassetteDeck3D`):** WebGL Three.js scene rendering a polycarbonate K7 tape whose hubs spin clockwise on record/play, counter-clockwise fast on reverse, and flip 180° in 3D between Side A and Side B.
- **LED VU Meter & Tape Counter (`LedVuMeter`):** 14-segment Green/Amber/Red peak bar beside a recessed digital-mechanical timer.
- **Mechanical Piano Key (`.piano-key`):** Beveled switch supporting `data-latched="true"` depressed lock state while audio rolls.
- **J-Card Liner Note (`.jcard-paper`):** Blue-ruled cream paper block holding player lists, standings, and Side A / Side B tracklists.

## Do's and Don'ts

### Do:
- **Do** keep UI labels hardware-terse (`OIBAF`, `R1`, `PTS`, `END`, `REC SIDE A`, `REV PLAY`, `GOT IT (+1)`).
- **Do** sync 3D cassette reel spin direction, speed, and Side A/B orientation directly to live audio transport state.
- **Do** keep `Caveat` handwriting exclusively on J-card paper and the K7 cassette sticker.

### Don't:
- **Don't** add AI-sounding marketing taglines, explanatory subtitles, or decorative fluff sentences.
- **Don't** use flat generic SaaS buttons inside the Walkman chassis; transport controls must feel mechanical and pressable.
