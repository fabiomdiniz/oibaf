<p align="center">
  <img src="./public/mascot.png" alt="Oibaf mascot listening to a Walkman" width="220" />
</p>

<h1 align="center">Oibaf</h1>

<p align="center">
  Pass-and-play reverse-audio party game styled as a Sony Walkman TPS-L2 with an interactive Three.js 3D K7 cassette deck.
</p>

<p align="center">
  <a href="https://oibaf.vercel.app"><strong>Play Live at oibaf.vercel.app</strong></a>
</p>

---

## How It Works

1. **Add players** (2–12) onto the J-card and pick a prompt category.
2. **Side A (Speaker):** Record a word or phrase (or tap **IDEA** to pull a prompt), preview it forward or reversed, then pass the phone.
3. **Side B (Guesser):** The 3D cassette flips to Side B so Side A stays hidden. Replay the reversed audio (with an optional `0.8×` speed toggle) and record your reverse imitation.
4. **Reverse & Guess:** Play Side B backwards so it flips back into a mangled version of the original word. Guess aloud, optionally reveal Side A to compare, and mark **Got It (+1)** or **Missed (0)**.
5. **Oibaf Wrapped:** End the game anytime to open a Spotify Wrapped-style recap with standings, awards, a full playable J-card tracklist (**Original** vs **Final Audio**), continuous mixtape playback, and stitched `.wav` downloads.

## Screenshots

| Lobby & Cast J-Card | Record Side A + Categories | Guess & Score Verdict | Oibaf Wrapped J-Card |
| :---: | :---: | :---: | :---: |
| <img src="./docs/screenshots/lobby.png" alt="Lobby Walkman and J-Card" width="200" /> | <img src="./docs/screenshots/record.png" alt="Record Side A with 3D K7 and Category Picker" width="200" /> | <img src="./docs/screenshots/verdict.png" alt="Play Final Reversed Audio and Score" width="200" /> | <img src="./docs/screenshots/wrapped.png" alt="Oibaf Wrapped Tracklist" width="200" /> |

## AI Prompt Categories

The orange **IDEA** key pulls prompts from `/api/prompts` (Vercel Serverless Function powered by **Gemini 3.5 Flash Lite** via the Vercel AI SDK) with client-side batch prefetching and session deduplication, plus a built-in curated offline fallback bank:

- `Brazilian Celebrity` (e.g., *Hebe Camargo*, *Silvio Santos*, *Ivete Sangalo*)
- `[pt-br] Phrase with 3 words`
- `[eng] Phrase with 3 words`
- `[pt-br] Everyday Proverbs`
- `[eng] Everyday Proverbs`

### Enabling Live AI Generation on Vercel

Add a single environment variable in your Vercel project settings (or via CLI):

```bash
vercel env add GOOGLE_GENERATIVE_AI_API_KEY
```

Without this variable, Oibaf automatically uses the built-in curated prompt bank for all five categories.

## Local Development

```bash
npm install
npm run dev
```

To test `/api/prompts` locally alongside Vite, run `vercel dev` with `GOOGLE_GENERATIVE_AI_API_KEY` in `.env.local`.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4
- **3D Walkman Deck:** Three.js (`WalkmanDeck3D`) rendering the full Sony Walkman TPS-L2 with depressing 3D top buttons, hinged acrylic door, dynamic `<canvas>` K7 labels, spinning 6-tooth hubs, tape-pack transfer, and 180° mid-air Side A/B flip
- **Audio:** Browser `MediaRecorder` + Web Audio API buffer reversal, live VU metering, synthesized mechanical Walkman switch SFX, and 16-bit PCM WAV export
- **AI Endpoint:** Vercel Serverless Function (`api/prompts.ts`) with `ai`, `@ai-sdk/google` (`gemini-3.5-flash-lite`), and `zod`
