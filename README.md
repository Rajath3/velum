# Velum

A calm, eye-comfortable reading sanctuary for web articles, X posts, and Markdown.

Drop any link or paste text to read in a glare-free, distraction-free editorial canvas. Velum supports **Private Cloud Mode** on Google Cloud (Google Sign-In locked to the owner + real-time Firestore sync across phone and desktop) and falls back cleanly to **Local-Only Mode** (`IndexedDB` in your browser) when run locally without Firebase configuration.

---

## Demo

![Velum Demo Walkthrough](docs/velum-demo.gif)

*[Watch / download the full 1280×720 HD walkthrough (MP4)](docs/velum-demo.mp4)*

---

## Features

- **6 Calibrated Eye-Comfort Themes:** Warm Editorial Paper, Soft E-Ink Zen, Quiet Swiss Modernist, Sage Tint, Warm Dusk, and Nocturnal Studio — auto-matching your device light/dark preference on first visit.
- **Typography & Comfort Studio:** Choose between *Newsreader*, *Literata*, *Inter*, and *Atkinson Hyperlegible*, plus text size, line spacing, column width (`56ch–74ch`), and a live Warmth / Blue-Light tint slider.
- **Focus Spotlight:** Gently dims surrounding paragraphs so your eyes stay anchored to one thought at a time.
- **Pure Editorial X Posts:** Renders X links with crisp typography, click-to-zoom image lightboxes, native video playback, and cleanly nested quote tweets — with likes, reposts, and view counts completely hidden.
- **Graceful Paywall Handling:** Detects paywalled or restricted links, displays any publicly available metadata and summary, and offers a one-click switch to paste the full text or Markdown.
- **Synced Library & Reading Interactions:** Auto-resumes scroll position, supports sentence highlights with margin notes, exports clean Markdown (`.md`), and includes keyboard-first controls (`j`/`k`, `t`, `f`, `+`/`-`, `w`, `n`, `m`, `Esc`).

---

## Google Cloud Architecture

```mermaid
flowchart TD
  User["User Browser (Phone & Desktop)"]

  subgraph GCP["Google Cloud (Starter Tier / Single Region)"]
    subgraph CR["Cloud Run (Node.js 24 · Next.js App)"]
      UI["React Reader UI & Private Gate"]
      API["POST /api/extract"]
      Admin["Firebase Admin SDK Token Verifier"]
      SSRF["SSRF Guard & Redirect Validator"]
      Article["Web Extractor (Readability + linkedom + DOMPurify)"]
      XExt["X Post Adapter (FxTwitter + X oEmbed Fallback)"]
    end

    Auth["Firebase Authentication (Google Sign-In)"]
    FS[("Cloud Firestore Enterprise (Named DB)")]
    Rules["Firestore Security Rules (Admin + Allowlist + UID Isolation)"]
  end

  ExtWeb["External Web Articles"]
  ExtX["X / FxTwitter Endpoints"]

  User -- "1. Sign in with Google" --> Auth
  Auth -- "ID Token" --> User
  User -- "2. Load UI & Reader" --> UI
  User -- "3. Drop Link + Bearer ID Token" --> API
  API --> Admin
  Admin -- "Verify signature & allowlist" --> Auth
  Admin -- "Check /allowed_users" --> FS
  Admin --> SSRF
  SSRF -- "Article URL" --> Article
  SSRF -- "X Status URL" --> XExt
  Article --> ExtWeb
  XExt --> ExtX
  User -- "4. Real-time sync (/reads, /preferences, /allowed_users)" --> Rules
  Rules --> FS
```

---

## How It Is Designed & Why

### 1. Single Full-Stack Next.js Service on Cloud Run
- **Why:** Browsers block cross-origin requests (CORS) to external websites, so extracting articles and X posts requires a server-side endpoint (`/api/extract`). Hosting both the React frontend and `/api/extract` inside one Next.js service on **Google Cloud Run** keeps deployment simple, eliminates extra proxy hops, and scales down to zero when idle — fitting comfortably within Google Cloud’s no-cost **Starter Tier**.
- **Runtime:** Runs on a lightweight `server.js` entrypoint listening on `$PORT` (`0.0.0.0` on Cloud Run, `127.0.0.1` locally) with `nodejs24` and zero custom container maintenance required.

### 2. Three-Layer Private Access Control & Owner Invite Allowlist
- **Why:** A client-side login screen alone is never enough — someone could still call `/api/extract` or query Firestore directly. Velum enforces privacy at every boundary while letting the owner invite or revoke people anytime from an in-app **Manage Access** panel:
  1. **UI Gate & Live Revocation (`PrivateGate` + `AccessDrawer`):** Prompts for Google Sign-In via `signInWithPopup`. Only the owner sees the **Manage Access** drawer to add/remove Google emails in `/allowed_users/{emailKey}`. Invited users hold a live listener on their own allowlist doc — removing their email immediately signs them out.
  2. **Backend Token Verification (`firebase-admin`):** Every `POST /api/extract` request requires an `Authorization: Bearer <ID_TOKEN>` header verified cryptographically by Firebase Admin SDK against either `VELUM_OWNER_EMAIL` or `/allowed_users/{emailKey}`, preventing unauthorized proxy use.
  3. **Database Security Rules (`firestore.rules`):** Every read/write on `/reads/{readId}` (with UID-prefixed IDs `<uid>_<slug>`) and `/preferences/{userId}` requires an authorized verified member AND strict UID ownership (`ownerId == request.auth.uid`), so invited users get their own completely isolated libraries and can never view the owner's or each other's reads. Only the owner can list, invite, or revoke entries in `/allowed_users`.

### 3. Named Cloud Firestore Enterprise with Flat Collections
- **Why:** Keeping two flat top-level collections — `/reads/{readId}` (filtered by `where("ownerId", "==", uid)`) and `/preferences/{userId}` — makes real-time cross-device sync (`onSnapshot`) fast and predictable while aligning cleanly with Firestore security rules. Your saved articles, exact scroll progress, highlights, margin notes, and theme settings stay in sync between phone and desktop without custom sync code.
- **Local-Only Fallback:** If `firebase-applet-config.json` and Firebase env vars are omitted (e.g., when cloning this repository to run locally), Velum automatically runs in private browser-only mode using `IndexedDB`.

### 4. Hardened Server-Side Extraction Pipeline
- **SSRF Protection:** Before fetching any link — and on every HTTP redirect hop (up to 5 hops) — `src/lib/extract/ssrf.ts` resolves DNS and blocks loopback, link-local, private RFC 1918 ranges, IPv6 private ranges, and cloud metadata IPs (`169.254.169.254`).
- **Article Cleaning & Sanitization:** Pages are parsed with `@mozilla/readability` + `linkedom`, lazy-loaded images and relative URLs are normalized, and output HTML is sanitized through `isomorphic-dompurify` with a strict editorial tag allowlist to eliminate scripts, trackers, and XSS vectors.
- **Paywall Detection:** HTTP `401`/`402`/`403`/`429`/`451`, bot challenges, Schema.org `isAccessibleForFree: false`, and truncated paywall bodies return a calm paywall notice displaying publicly available metadata/summary alongside a one-click switch to paste Markdown/text.
- **Pure Editorial X Posts:** Parses `x.com` and `twitter.com` status URLs via FxTwitter with X’s official oEmbed API as fallback — preserving crisp copy, media galleries, and nested quote tweets while stripping engagement counts.

### 5. Private Deployment Config Separated from Public Source
- **Why:** Project bindings (`.firebaserc`), Firebase web config (`firebase-applet-config.json`), personal `firestore.rules`, and runtime env vars (`VELUM_OWNER_EMAIL`) are intentionally excluded via `.gitignore`. This keeps the codebase clean and open-source while ensuring each deployed site URL and owner identity remain private.

---

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. Without Firebase configuration, Velum automatically stores your reading library locally in `IndexedDB`.

## Tech Stack

- **Next.js (App Router, TypeScript)** & custom Vanilla CSS design system
- **Google Cloud Run**, **Firebase Authentication**, and **Cloud Firestore Enterprise** (with `IndexedDB` local fallback)
- **`@mozilla/readability`**, **`linkedom`**, **`isomorphic-dompurify`** for server-side article extraction and HTML sanitization
- **FxTwitter API + X oEmbed fallback** for Pure Editorial X posts
- **`marked`** & **`turndown`** for Markdown input and export
