# Velum

A calm, eye-comfortable reading sanctuary for web articles, X posts, and Markdown.

Drop any link or paste text to read in a glare-free, distraction-free editorial canvas. Your library, scroll progress, highlights, and margin notes stay privately in your browser (`IndexedDB`) with zero accounts required.

## Features

- **6 Calibrated Eye-Comfort Themes:** Warm Editorial Paper, Soft E-Ink Zen, Quiet Swiss Modernist, Sage Tint, Warm Dusk, and Nocturnal Studio — auto-matching your device light/dark preference on first visit.
- **Typography & Comfort Studio:** Choose between Newsreader, Literata, Inter, and Atkinson Hyperlegible, plus text size, line spacing, column width (`56ch–74ch`), and a live Warmth / Blue-Light tint slider.
- **Focus Spotlight:** Gently dims surrounding paragraphs so your eyes stay anchored to one thought at a time.
- **Pure Editorial X Posts:** Renders X links with crisp typography, click-to-zoom image lightboxes, native video playback, and cleanly nested quote tweets — with likes, reposts, and view counts completely hidden.
- **Graceful Paywall Handling:** Detects paywalled or restricted links, displays any publicly available metadata and summary, and offers a one-click switch to paste the full text or Markdown.
- **Local Library & Interactions:** Auto-resumes scroll position, supports sentence highlights with margin notes, exports clean Markdown (`.md`), and includes keyboard-first controls (`j`/`k`, `t`, `f`, `+`/`-`, `w`, `n`, `m`, `Esc`).

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

## Tech Stack

- **Next.js (App Router, TypeScript)** & custom Vanilla CSS design system
- **`@mozilla/readability`**, **`linkedom`**, **`isomorphic-dompurify`** for server-side article extraction and HTML sanitization
- **FxTwitter API + X oEmbed fallback** for Pure Editorial X posts
- **`marked`** & **`turndown`** for Markdown input and export
- **Browser `IndexedDB`** for private local persistence
