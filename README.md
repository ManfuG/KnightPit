# KnightPit

KnightPit is an offline-first chess application for Android and the browser, built with React/TypeScript and a bundled Stockfish 19.0.1 WebAssembly worker. The original CPU-only Python AI remains a separate, reproducible research project in `KnightPitAI/`; it no longer controls application games.

[![PitVerse](https://img.shields.io/badge/PitVerse-suite-75dbca)](https://giacomo-manfucci.pages.dev/pitverse/)
[![Release](https://img.shields.io/github/v/release/ManfuG/KnightPit)](https://github.com/ManfuG/KnightPit/releases/latest)

## Try and download

**[Download KnightPit for Android — KnightPit-Android.apk](https://github.com/ManfuG/KnightPit/releases/latest/download/KnightPit-Android.apk)**

[Play the web demo](https://giacomo-manfucci.pages.dev/projects/knightpit/) · [Latest release and checksums](https://github.com/ManfuG/KnightPit/releases/latest)

Current release: **[1.0.2](https://github.com/ManfuG/KnightPit/releases/tag/v1.0.2)** (Android version code 3). This APK retains the orbital icon. The website and Android source use the new [gold chess knight](public/favicon.svg). Android bundles offline startup assets; the website needs network access to load initially.

## Demo

[![KnightPit desktop demo: actual Stockfish play and completed-game replay](media/knightpit-demo.webp)](https://github.com/ManfuG/KnightPit/raw/refs/heads/main/media/knightpit-demo.mp4)

**[Watch or download the desktop demo (MP4, 32 seconds, no audio)](https://github.com/ManfuG/KnightPit/raw/refs/heads/main/media/knightpit-demo.mp4)**

Recorded before the website palette refresh at 1440×1000: Home → Play, Stockfish as White plays e2-e4, human Black replies e7-e5, and Stockfish responds g1-f3. Black resigns; History opens the completed game for clocked move replay. This remains a demonstration of the bundled Stockfish opponent, not the Python research model or the current website appearance. The thumbnail is a frame from the same session.

Current Play uses the unmodified Stockfish.js **lite single-thread** build with embedded NNUE: one worker, a 16 MiB hash table and clock-aware thinking capped at 1.2 seconds per move. No Python, backend, runtime download, account, SharedArrayBuffer or cross-origin isolation is required. KnightPit's own rules validate every returned move. Reset, navigation and backgrounding cancel work; obsolete responses cannot move a new game. No device-specific Elo rating is claimed.

## Features

- Play against bundled Stockfish on Android or in a modern browser.
- Review completed games with engine-based move-quality symbols and each mover's remaining clock time after increment; older games without recorded times show `—`.
- Project-owned chess rules with legal-move validation, castling, en passant, promotion, checkmate, stalemate, and draw handling.
- Custom-position training and continuation with a synchronized evaluation bar and up to three principal variations in standard chess notation.
- Optional **Analysis** during Play shows the same bar/lines and enables **Take back**: undo your last move and its AI reply, or cancel a pending reply. Board, history and clocks return to that decision.
- Filled white/black Cburnett SVG pieces, independent of system chess fonts.
- Portfolio-style swipe-to-open Android entry in KnightPit's navy, gold and mineral palette.
- Single-screen mobile gameplay: board, clocks, actions and internally scrolling move history; landscape uses side-by-side controls.
- Separate Python research tools: CPU self-play, training, evaluation and local FastAPI inference.

## Technology

- **Frontend:** React, TypeScript, React Router, Tailwind CSS, and Vite.
- **Website visual identity:** burgundy navigation, rose-tinted paper surfaces, self-hosted Syne display/Sora interface headings and system reading text. Flat panels, restrained borders and full-width Home links follow the portfolio/PitVerse design language without changing chess rules, training controls or stored-game formats.
  The former web ornaments, route/card entrance animations and unused Motion dependency have been removed. Native focus/pressed states, visible board-state markers and compact mobile gameplay remain. The published Android 1.0.2 APK and its entry artwork are unchanged; this website refresh is not a new APK release.
- **Analysis:** bounded local Stockfish MultiPV searches, coherent completed-depth lines, debounced position changes and a 64-position in-memory cache. Scores are pawns from White's perspective (`+` favors White); `M` indicates mate distance. The bar flips with the board and clamps its visual range; pending/unavailable analysis never shows the preceding position's score. Fewer than three legal moves produce fewer lines. Play analysis uses a separate bounded worker so it cannot cancel the opponent's search.
- **Review symbols:** Blunder `??`, Mistake `?`, Inaccuracy `?!`, Good `✓`, Very good `!`, Excellent `★`, Brilliant `!!`. These are bounded-engine heuristics, not Chess.com classifications; shallow or interrupted analysis stays unlabelled. Review runs locally, incrementally and only for completed games; it does not modify saved history.
- **Android:** Capacitor 8.5.3, native system/cutout/keyboard insets, stable app-private `https://localhost` origin.
- **Research:** Python 3.10–3.13, NumPy, FastAPI, Uvicorn and pytest.

## Repository layout

```text
src/                       React application and chess UI
KnightPitAI/src/           Python chess environment, model, MCTS, training, and API
KnightPitAI/tests/         Backend and AI tests
android/                   Native Android application and release signing config
public/engine/             Stockfish binaries, corresponding source, network and GPL
public/pieces/cburnett/    Filled SVG sources, license and attribution
scripts/dev.mjs            Optional research API launcher (dev:research)
scripts/engine-smoke.mjs   Real-WASM legal play, MultiPV, score orientation, mate and cancellation checks
.github/workflows/         Continuous integration
```
## Install Android

**[Download KnightPit-Android.apk](https://github.com/ManfuG/KnightPit/releases/latest/download/KnightPit-Android.apk)**

Open the APK on Android and allow installation from your browser/file manager when prompted. Requires **Android 8/API 26+** and **System WebView 119+**. All chess engine, font, piece, artwork, source and license files are bundled: first launch and play work in airplane mode. Swipe upward or activate the arrow to enter; the opening appears once per app document, not on ordinary resume.

Completed games stay on the device. Browser and Android storage are separate; uninstalling/clearing app data removes local history. Android backup/device transfer are disabled. No unfinished-game persistence or cloud synchronization is added. Install same-key updates over the existing app to retain completed history.

## Run the browser app

Requires Node.js **22.23.4+ (22.x)**, **24.22.1+ (24.x)**, or **26.12.1+ (26.x)**, following `package.json`/`.nvmrc`. Install dependencies once:

```sh
npm ci
npm run dev
```

Open **http://localhost:5173**, select Play and Start game. Ctrl+C stops Vite. Python/checkpoints are not needed. `npm run build` produces `dist/`; serve it with `npm run preview` or any static server. Assets honor Vite's base path for embedded deployments. A static website needs its files available/cached to load; Android guarantees bundled offline startup without a service worker.

The browser sidebar and mobile header link back to [PitVerse](https://giacomo-manfucci.pages.dev/pitverse/); Android hides these website links. Integrated production build and browser layout checks passed at 320/390/980/1280px without horizontal overflow. No engine, stored-game or APK change.

**[Play on the portfolio website](https://giacomo-manfucci.pages.dev/projects/knightpit/)** — the same bundled Stockfish engine runs in the browser, with no Python/API connection. Loading the website initially needs network access; Android bundles its startup assets. Old `VITE_AI_URL` / `VITE_AI_MODE` settings no longer configure application play.

## Build Android

Use JDK **21**, Android SDK **36**, build-tools **36.0.0**, and set `ANDROID_HOME` or ignored `android/local.properties`. The Gradle wrapper is included.

```sh
npm ci
npm run android:sync
cd android
./gradlew assembleDebug
```

For a signed release, set `KNIGHTPIT_KEYSTORE_PATH`, `KNIGHTPIT_KEYSTORE_PASSWORD`, `KNIGHTPIT_KEY_ALIAS` and `KNIGHTPIT_KEY_PASSWORD`, then run `npm run android:build` from the repository root. Release signing fails if any value is missing. Never commit a private key, password or local SDK path; preserve the release key for future upgrades.

The `v<package-version>` release workflow publishes the signed `KnightPit-Android.apk`, SHA-256 checksum and public signing-certificate details. GitHub secrets: `KNIGHTPIT_KEYSTORE_BASE64`, `KNIGHTPIT_KEYSTORE_PASSWORD`, `KNIGHTPIT_KEY_PASSWORD`; alias `knightpit`. CI checks the real engine, native lint/debug build and byte-for-byte bundled assets. No Play Store or website deployment is configured.

## Optional Python research

Python **3.10–3.13**, `venv` and `pip` are required only for `KnightPitAI/`. `npm run bootstrap` prepares locked dependencies and a deterministic untrained development checkpoint; `npm run dev:research` also launches its health-checked API at `127.0.0.1:8000` and Vite. The browser still plays Stockfish; exercise research predictions directly through the API. Existing checkpoints are reused, never silently replaced.

`KNIGHTPIT_CHECKPOINT` selects an existing research `.npz`; `KNIGHTPIT_API_PORT` changes its API port. The research launcher's optional `VITE_AI_URL` skips local bootstrap and health-checks an externally started API. These settings do not switch the browser opponent.

For research tests, activate `KnightPitAI/.venv` (Windows: `KnightPitAI\\.venv\\Scripts\\Activate.ps1`; POSIX: `. KnightPitAI/.venv/bin/activate`) and install `python -m pip install --require-hashes -r KnightPitAI/requirements-test.lock`. See [KnightPitAI/README.md](KnightPitAI/README.md) for model, campaign and recovery details.


## AI commands

Run these commands from `KnightPitAI` after activating the Python environment:

```powershell
$env:PYTHONPATH = "$PWD/src"
python -m knightpit_ai self-play --games 8 --simulations 4 --max-ply 80 --seed 42 --output data/generated/smoke.jsonl
python -m knightpit_ai train --epochs 2 --batch-size 32 --data data/generated/smoke.jsonl
python -m knightpit_ai evaluate --games 20 --seed 42 --checkpoint checkpoints/knightpit-epoch-0001.npz
python -m knightpit_ai inspect-checkpoint --checkpoint checkpoints/knightpit-epoch-0001.npz
```

On POSIX, use `export PYTHONPATH="$PWD/src"` instead of the PowerShell assignment. The integrated launcher sets this path automatically.

The service can also be started directly:

```powershell
$env:KNIGHTPIT_CHECKPOINT = "data/generated/campaign-60m/champion.npz"
python -m knightpit_ai.api
```

The API provides `GET /health` and `POST /predict`. The prediction request accepts `fen`, a UCI move list, and `time_budget_ms`. Invalid positions, illegal histories, terminal positions, and missing checkpoints return explicit HTTP errors.

## Verification

```powershell
cd KnightPitAI
python -m pytest
python tools/check_publication.py
cd ..
npm run build
```

CI retains Python tests/self-play and isolated Ubuntu/Windows research-startup checks, alongside the Android jobs. `npm run test:engine` exercises the actual bundled WASM: legal White/Black histories, coherent MultiPV lines, score/mate orientation, limited legal options, terminal positions and cancellation/restart. No downloaded/reference engine is used.

Website UI verification (2026-11-21): Home, Play, Training Board and History were exercised in isolated Chromium at desktop, tablet and narrow-phone sizes. Live play fit 320×640, 390×844, 844×390 and 1440×900 without document scrolling. Keyboard pawn selection/movement, real Stockfish replies, resignation, persisted history after reload, keyboard replay opening, invalid-FEN feedback and two-sided training continuation passed. Mobile history uses larger text and explicit column proportions. Reduced motion was verified at page load, and forced-colors selection retained a visible outline. This is scoped browser evidence, not a complete screen-reader audit or a new native release.

Analysis verification (2026-11-28): production TypeScript/Vite build, real-WASM MultiPV/orientation/mate/cancellation checks and deterministic move-quality edge cases passed. Isolated Chromium exercised three-line training, flipped/mate/terminal scores, invalid and unavailable-engine states, actual Stockfish play, takeback for both player colors and cancellation of a pending AI reply, historical review/reload/keyboard replay, and custom Black-to-move numbering. Play/continuation fit 390×844, 320×640 and 844×390 without document overflow; analysis controls scroll internally when needed. The existing [Cloudflare website](https://giacomo-manfucci.pages.dev/projects/knightpit/) is updated; live mobile training/Play analysis and keyboard toggling passed. No new Android APK or full accessibility audit is claimed.

```sh
npm run test:engine
npm run test:startup
python3 scripts/check-android.py android/app/build/outputs/apk/release/app-release.apk
```

Historical **[1.0.1](https://github.com/ManfuG/KnightPit/releases/tag/v1.0.1)** verification: source CI and signed Android release checks passed. The downloaded public APK was installed and exercised in airplane mode on an API 36 emulator: entry/swipe, filled board and actual Stockfish moves. All 30 public assets and 34 build files matched byte-for-byte, including engine source/licenses. Mobile portrait/landscape gameplay and production browser history/replay were exercised. These are historical checks, not hosted CI results for 1.0.2; the current release's scoped evidence is recorded below. Physical-device performance and a full accessibility audit are not claimed.

## Licensing and attribution

Original application/research code remains MIT. Stockfish.js is GPLv3; Cburnett SVG pieces are GPLv2-or-later; bundled fonts are SIL OFL 1.1; adapted Taurus artwork is CC BY 4.0. Complete corresponding engine source, exact evaluation network, editable SVG sources, licenses, copyright notices and provenance ship in every build/APK. Keep those assets together when redistributing. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), [runtime notices](public/THIRD_PARTY_LICENSES.txt) and [LICENSE](LICENSE).

This project was developed with **GPT-5.6-Luna** using **Oh My Pi** as the coding harness. This disclosure describes the development workflow and does not change the copyright, license, or ownership of the repository contents.

## Scope and limitations

Stockfish's lite single-thread flavor deliberately trades the full engine's larger network/multithread throughput for mobile memory use and deployment compatibility. Strength depends on hardware and the bounded thinking time; there is no certified app Elo. The independent NumPy/MCTS project remains research software, not the application opponent.

## [1.0.2](https://github.com/ManfuG/KnightPit/releases/tag/v1.0.2) — suite alignment and security

Adds a tilted orbital ring to the existing favicon/native launcher glyphs, including adaptive, monochrome and legacy variants. Updated affected Vite/source-map-js development tooling and Node floors for the [October security releases](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases). Clean install/npm audit reports zero known findings. Production/embedded builds, real WASM legality/cancellation smoke, signed Android assembly and the 30-source/34-build asset audit passed. Chromium played e2e4/e7e5; the same-key API 36 update displays the orbital knight. Engine, rules and storage remain unchanged. The locally verified APK is published directly without duplicate hosted CI.
