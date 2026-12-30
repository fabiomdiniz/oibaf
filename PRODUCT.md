# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Friends and family playing together in person in a living room, pub, or party setting, passing a single smartphone around the group (with full support for desktop/tablet browsers as well).

## Product Purpose

Oibaf is a pass-and-play reverse-audio party game. Each round, a Speaker records a word or phrase and can play it backwards before handing the phone to a Guesser. The Guesser listens to the reversed clip, records their own backwards imitation, reverses their imitation again, and tries to guess the original word aloud. The group marks whether the guess was right or wrong, tracks points per player across rounds, and ends the game with a Spotify Wrapped-style recap showcasing scores, highlights, and playable before-and-after audio (Original Recording alongside the Final Audio the Guesser tried to decode).

## Positioning

A zero-account, instant-launch, single-phone reverse-speech party game whose end-of-game Wrapped reel turns every round's original recording and doubly-reversed mimic into a playable, shareable keepsake of the night.

## Operating Context

- Primary device: a single smartphone passed hand-to-hand in person; secondary: desktop/laptop browser.
- Fast, friction-free party pace: players speak guesses aloud rather than typing guesses into the app.
- All audio recording, reversing, playback, and WAV export run 100% locally in the browser via Web Audio API and MediaRecorder (no server audio storage).
- Hosted via GitHub (`fabiomdiniz`) and deployed on Vercel.

## Capabilities and Constraints

- Track named players (2 to 12) and rotate Speaker/Guesser pairs across rounds, with optional manual pair swap.
- Record original audio, play original, play reversed, hand off phone privately to Guesser, replay reversed audio, record mimic, play doubly-reversed final audio, reveal original for comparison.
- Scoring: Guesser earns +1 point when marked correct; 0 points when missed. No guess text-entry field—only clear buttons to mark whether the guess was right or wrong.
- Optional secret word label (never required) so players can optionally tag a round's word for the Wrapped recap.
- End Game action available after at least one completed round, generating a Spotify Wrapped-style recap featuring scores, awards, and playable Original Recording + Final Audio per round.

## Brand Commitments

- Name: **Oibaf** ("Fabio" backwards).
- Binding visual theme: Inspired by the visual aesthetic of classic 1920s vintage cartoons and the attached reference image (steamboat-era cartoon captain villain aesthetic and palette—without naming or referencing the character or franchise).
- Must establish a documented, cohesive 1920s vintage cartoon design system (`DESIGN.md`).

## Evidence on Hand

- Visual theme reference image saved at `.impeccable/reference/theme-reference.jpg`.
- Working React + TypeScript + Vite + Web Audio API recording/reversing engine already implemented in `src/`.

## Product Principles

1. **Pass-the-phone speed:** Every turn takes seconds to understand and operate with one thumb; zero unnecessary typing or forms mid-round.
2. **Audio clarity first:** Recording state, waveform feedback, forward vs. reversed playback, and before-and-after comparisons must always be unmistakable.
3. **Privacy across handoffs:** If the Speaker tags a secret word, it stays hidden until reveal so passing the phone never spoils the round.
4. **Payoff at the wrap:** Every round builds toward the Wrapped finale where the room relives the funniest original-vs-final audio clips together.
