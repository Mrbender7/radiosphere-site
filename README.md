# 🌍 RadioSphere.be

> **The ultimate gateway to global radio waves.**

[![Platform](https://img.shields.io/badge/platform-Web%20%7C%20Android-green.svg)]()
[![License](https://img.shields.io/badge/license-MIT-lightgrey.svg)]()
[![Tests](https://img.shields.io/badge/tests-131%20passing-brightgreen.svg)]()

Discover **Radio Sphere**, the free app to explore radio frequencies from all over the world. From the streets of **Liège** to the neon lights of **Tokyo** or the energy of **New York**, experience radio without borders — no account, no added ads.

🔗 **Live:** [radiosphere.be](https://radiosphere.be)
📱 **Android:** [Google Play](https://play.google.com/store/apps/dev?id=7736924092420981832)

---

## ✨ Features

- **🌐 Global Access** — Listen to 70,000+ stations across 230+ countries via the [Radio Browser](https://www.radio-browser.info/) API, with smart mirror failover and a static fallback after 5 s.
- **🗣️ Multilingual** — 21 interface languages: 🇫🇷 French, 🇬🇧 English, 🇪🇸 Spanish, 🇩🇪 German, 🇮🇹 Italian, 🇳🇱 Dutch, 🇸🇪 Swedish, 🇵🇹 Portuguese, 🇧🇷 Portuguese (Brasil), 🇮🇳 Hindi, 🇵🇱 Polish, 🇨🇳 Simplified Chinese, 🇹🇼 Traditional Chinese, 🇯🇵 Japanese, 🇹🇷 Turkish, 🇷🇺 Russian, 🇺🇦 Ukrainian, 🇮🇩 Indonesian, 🇲🇾 Malay, 🇹🇭 Thai, 🇸🇦 Arabic.
- **🔍 Advanced Search** — Filter by name, country, genre, language & codec with searchable multi-select dropdowns.
- **🎛️ Display Modes** — Grid, list, small and large views with fade-in transitions.
- **⭐ Favorites** — Save and organize your go-to stations (persisted in `localStorage`).
- **📻 Weekly Discoveries** — Curated station suggestions refreshed every week.
- **🎵 Now Playing** — The current song title shows under the station name, on stations that allow a web page to ask for it.
- **🎨 Modern Interface** — Dark-mode-first design, Framer Motion animations, collapsible desktop sidebar, adaptive bottom footer, SVG flag icons, and a discreet Hiro watermark behind every section.

---

## 💎 Pro Sphere (Premium Features)

- **🚗 Android Auto** — Fully optimized dashboard interface for safe in-car listening.
- **📺 Google Cast (Chromecast)** — Stream audio to smart speakers or TV with one tap, on a custom Radio Sphere receiver.
- **⏳ Sleep Timer** — Auto-stop playback after a set duration.
- **⏪ TimeBack Machine** — Rewind live radio and record it. 5 minutes of rolling buffer, up to 10 minutes of recording, 10 minutes per day on mobile.

---

## 📣 The Radio Sphere message

On Android only, after **9 minutes** of real listening, a short audio message (12 s) plays in the listener's language, then playback resumes **exactly where it stopped** through continuous delayed playback (Media Source Extensions) — never a jump back to live. A card then offers the free Android app, with the Google Play badge.

- One message per day per device, never during Chromecast playback, a TimeBack Machine replay, or the last minute of a sleep timer.
- 20 recordings in `public/audio/radiosphere-<lang>.mp3`, texts in `src/i18n/spotTranslations.ts`.
- Test mode: append `?spot-test=1` to the URL (works on desktop too, with an on-screen status pill).

---

## 📱 Lite page

`public/lite.html` is a standalone, dependency-free interactive preview of the Android app, built for in-app browsers (Facebook, Instagram, TikTok): a handful of stations really play, and the app-only features open a Google Play prompt. It is translated into the 21 languages of the site. Opened in a real browser it redirects to the full app automatically; `?keeplite=1` forces it to stay. The previous plain player is archived as `public/lite-legacy.html`, and `public/lite2.html` only redirects to `lite.html`.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | React 18 + TypeScript |
| **Build** | Vite 5 + `vite-react-ssg` (pre-rendered routes) |
| **Styling** | Tailwind CSS + shadcn/ui |
| **Animations** | Framer Motion |
| **Routing** | React Router v6 |
| **State** | React Context + TanStack Query |
| **PWA** | `vite-plugin-pwa` + Workbox (no HTML precache, no `navigateFallback`) |
| **Native bridge** | Capacitor (Android) |
| **Radio API** | Radio Browser (multi-mirror + static fallback) |
| **Cast** | Google Cast SDK v3, custom receiver (App ID `65257ADB`) |
| **Analytics** | Umami (cookie-less, `data-umami-event`) |

---

## 🧠 Architecture notes

- **SSG** — `/`, `/search`, `/library`, `/settings`, `/about` and `/privacy` are pre-rendered. `ssgOptions.script` must never be `async`: an async module script runs before the pre-rendered markup is parsed and breaks hydration (#418/#423).
- **PWA** — only hashed code and fonts are precached; navigations use NetworkFirst. HTML is never precached and there is no `navigateFallback`, because each route has its own pre-rendered page.
- **Audio** — a single global `<audio>` element, synced with the URL state, with a 10 s heartbeat for network recovery.
- **Stream startup** (`src/utils/streamStartup.ts`) — a stream that is still loading is never torn down: slow Chromium/Edge versions can take over a minute before `canplay`. Checks at 5 s, retry after 10 s only when no longer loading, and give up at 70 s with a `N{networkState} R{readyState} E{error.code}` diagnostic. A localized notice appears after 10 s of buffering and disappears when buffering ends.
- **No hover prefetch** — live streams are endless, so preloading one per hovered card saturates Chromium's connection pool and stalls real playback.
- **TimeBack Machine** — the recording connection and the playback connection stay separate; the song title is read over a short third connection opened after playback started.

---

## 🔒 Security

- **Content Security Policy (CSP)** — served from `public/_headers`, allowing Cast, Umami and media streams while blocking frames and `object`.
- **Security headers** — `X-Content-Type-Options`, `X-Frame-Options`, `X-XSS-Protection`, `Referrer-Policy`, `Permissions-Policy`.
- **Station logos** — every logo URL passes through `sanitizeStationLogo` (`src/utils/stationLogo.ts`) so broken-SSL third-party domains never trigger browser or antivirus alerts.
- **External links** — all `target="_blank"` links include `rel="noopener noreferrer"`.
- **No secrets in code** — no private API keys or tokens stored in the codebase.

---

## 🛡️ Modération de contenu (pare-feu de stations)

`src/services/contentFilter.ts` est un pare-feu **côté client** qui écarte
silencieusement les stations liées à l'extrémisme violent / au terrorisme
(politique Google Play). Il est identique à celui de l'application Android.

**Points d'application** (aucun chemin de données ne doit atteindre l'UI sans passer par le filtre) :

- Couche API : `src/services/RadioService.ts` (recherche, top, pays, tag, station par URL) et le fallback GitHub.
- Suggestions locales : `src/components/SuggestedLocalStations.tsx`.
- Garde de lecture : `src/contexts/PlayerContext.tsx` (une station bloquée n'est jamais jouée).
- Stockage local : favoris / récents (`src/hooks/useFavorites.ts`), découvertes hebdomadaires
  (`src/hooks/useWeeklyDiscoveries.ts`), export CSV (`src/pages/SettingsPage.tsx`).

**Ajouter une station** : privilégier **toujours** son UUID Radio Browser exact dans
`stationIds` (zéro faux positif). N'utiliser `names` / `keywords` que pour des libellés
sans ambiguïté, et `nameByCountry` pour les homonymes (ex. « Sam FM », bloqué uniquement en `YE`).

**Faux positifs à ne jamais bloquer** : « SAM FM Hampshire » (GB), « Sam FM » (NL/NG),
« Tamil_Murasam FM » (IN). Ne jamais bannir un pays entier.

**Règles** : filtrage silencieux (pas de toast/badge/log nommant une station, seulement un
compteur `console.debug`), tests dans `src/test/contentFilter.test.ts` (`bunx vitest run`),
audit périodique via `python3 scripts/scan-radiobrowser.py`.

---

## 🚀 Getting Started

```bash
# Clone the repo
git clone https://github.com/Mrbender7/remix-of-radio-sphere.git
cd remix-of-radio-sphere

# Install dependencies
npm install

# Start dev server
npm run dev
```

The app runs at `http://localhost:8080` by default.

### Build for production

```bash
npm run build
# vite-react-ssg build, then scripts/postbuild.mjs
# Output in /dist
```

### Tests and lint

```bash
npm test        # vitest run — 8 suites, 131 tests
npm run lint    # eslint
```

### Android (Capacitor)

The native Android shell lives in its own Capacitor project (Radio Sphere on Google Play). This repository only ships the web player it wraps.

---

## 🚢 Deployment

GitHub Pages, via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): push to `main` builds the site and publishes `dist/`. `CNAME` points the domain at `radiosphere.be`.

`scripts/postbuild.mjs` then copies `index.html` → `404.html` (GitHub Pages SPA fallback), copies `.well-known/`, and regenerates `sitemap.xml`.

---

## 📁 Project Structure

```
src/
├── components/     # UI: player bar, sidebar, station cards, promo spot, Hiro background…
├── contexts/       # Player, StreamBuffer (TimeBack Machine), Favorites, Language, NowPlaying, SleepTimer
├── hooks/          # useCast, useFavorites, useTBMQuota, useWeeklyDiscoveries, useSEO…
├── i18n/           # translations.ts (21 languages) + spotTranslations.ts
├── pages/          # Home, Search, Library, Settings, About, Privacy
├── services/       # RadioService (API + mirrors + fallback), contentFilter
├── utils/          # streamStartup, promoSpot, icyTitle, songTitle, stationLogo, purgeCaches…
├── test/           # Vitest suites
├── types/          # TypeScript interfaces
└── assets/         # Images & genre artwork

public/
├── audio/          # 20 message recordings (radiosphere-<lang>.mp3)
├── cast-receiver.html / cast-ps-receiver.html   # Custom Chromecast receivers
├── lite.html       # Interactive app preview for in-app browsers
├── privacy-policy.html / app-privacy.html       # Web and app privacy policies
└── _headers        # CSP and security headers for GitHub Pages

docs/               # receiver.html (copy of the Cast receiver), privacy-policy.html
scripts/            # postbuild.mjs (404, sitemap, .well-known), scan-radiobrowser.py
```

---

## 📄 License

This project is licensed under the **MIT License**.
