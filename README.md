<img width="150" height="150" alt="moon" src="https://github.com/user-attachments/assets/e17fdd80-0d90-4a94-87a9-fdad973efd24" /><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14" shape-rendering="crispEdges">
  <path fill="#e0b86b" d="M 6 1 H 11 V 3 H 9 V 5 H 8 V 9 H 9 V 11 H 11 V 13 H 6 V 12 H 4 V 11 H 3 V 9 H 2 V 5 H 3 V 3 H 4 V 2 H 6 Z" />
</svg>


# Salem 1692 · Game Master

A mobile-first, gamified **Game Master** web application for running tabletop **Salem 1692** sessions from a single phone placed in the center of the table.

## Features

- **Player Registration & Character Cards:** Register 4–12 players with unique portraits inspired by the 12 classic Salem 1692 Town Hall character cards.
- **Animated Miniature Village:** Twilight, dawn, day, and night atmosphere with animated character sprites, public Black Cat badge, and eliminated/ghost states.
- **Secret Dawn & Night Flows:**
  - **Dawn:** Witches wake up in silence and place the **Black Cat** on the table; roles remain hidden throughout the game.
  - **Night:** Guided by localized Town Crier narration, Witches select their target and hide it, then the **Constable** places the **Gavel** to protect another alive player, followed by a **Reveal** resolution.
- **Multilingual UI & Narration (EN / DE / ES):** Selects from browser language preferences (falling back to English) and supports instant manual switching from the header gear menu.
- **ElevenLabs Voice & 1692 Ambience:** Pre-generated Town Crier narration cues (`public/audio/*.mp3` for Spanish, `public/audio/en/*.mp3` for English, `public/audio/de/*.mp3` for German) and looping colonial day/night ambient audio with automatic volume ducking and `speechSynthesis` fallback.
- **Screen Wake Lock:** Keeps the phone screen awake during active gameplay so the table never loses the flow.
- **In-Game Rules Guide:** Quick-access info modal summarizing the [official Salem 1692 rules](docs/salem-1692-rules.md).
- **Sal UI (`src/components/sal-ui/`):** Reusable design system primitives built with Vue 3 `<script setup lang="ts">` and `defineModel`.
- **Installable & Offline:** The production build ships a web app manifest and a service worker that precaches all three localized pages, bundled assets, icons and audio. Open the built site online once, then use the browser's install action to add Salem to your home screen. After the first successful setup, the app launches and plays fully offline, including narration and music.

## Install & Offline Use

Install from the browser UI (for example **Install app** in Chrome or **Add to Home Screen** in Safari) while the production site is open online. The service worker registers only in production builds and downloads the complete release before becoming ready; a failed or incomplete download leaves the previously installed release usable offline.

When a new release is ready, Salem offers a **New version · Refresh** action at a safe point instead of reloading during a game. To try the production build locally, run `bun run build` and serve `dist/` over `localhost` or HTTPS.

## Commands

```sh
# Install dependencies
bun install --frozen-lockfile

# Start dev server (use --host to test from a phone on the same Wi-Fi)
bun dev --host

# Type-check, lint, test, and build
bun run type-check
bun lint
bun test:unit --run
bun run build
```

### Regenerate ElevenLabs Audio

Set `ELEVENLABS_API_KEY` in `.env` or `.env.local` (never commit keys) and run:

```sh
# Generate English and German narration (Eleven v4 via /v1/text-to-dialogue)
bun scripts/generate-audio.ts --locale=en,de

# Optional flags: --locale=en | --locale=de, --only=dawn-village,victory-witches, --force
```

## Documentation

- [Salem 1692 Rules Summary (ES)](docs/salem-1692-rules.md)
- [Sal UI components](docs/sal-ui.md)
