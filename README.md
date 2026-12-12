# LCARS 47 Skin (TNG) (`lms-lcars-skin`)

A standalone, drop-in **Lyrion Music Server (LMS 8.x / 9.x)** 3rd-party web skin plugin styled after the 24th-century **Star Trek: The Next Generation LCARS 47** (*Library Computer Access / Retrieval System*) mainframe terminal.

![LCARS 47 Skin (TNG) Bridge Deck running live on Lyrion Music Server](docs/screenshot-bridge-deck.jpg)

Once installed on LMS, open **`http://<lms-host>:9000/lcars/`** from any desktop, tablet, or mobile browser on your LAN — or choose **LCARS 47 (TNG)** in **LMS Server Settings → Interface → Web Interface** as your default skin without disrupting LMS's stock `Default`, `Classic`, or `Material` skins.

---

## Features & Architecture

### Star Trek: The Next Generation LCARS 47 Mainframe
- **Selectable Starfleet Color Palettes**: Switch cleanly between **TNG Classic** (1987–1994 *Enterprise-D* warm apricot, peach, gold, lilac, and periwinkle Okuda tokens), **Sovereign** (*First Contact* cool steel-blue, ice, and amber bridge panels), and **Red Alert** (tactical crimson & amber emergency deck state).
- **Sweeping Okuda Elbows & Numeric Telemetry Cascades**: Authentic curved LCARS structural elbows, stadium pill navigation rails, live TNG Stardate clock, deterministic 5-digit Okuda numeric data cascades, and optional desktop bulkhead console framing.
- **32-Band Warp Harmonic Spectrum Analyzer + Subspace Waveform**: Real-time animated audio display supporting **Hybrid** (32-band harmonic bars + subspace phase waveform), **Spectrum**, and **Waveform** modes tied to live playback state.
- **Pulsing Dilithium Warp Core Conduit**: Animated vertical matter/antimatter intermix chamber conduit that breathes in sync with transport activity (respecting the motion-effects toggle and reduced-motion preferences).
- **Galaxy-Class *Enterprise-D* MSD Acoustic Deck Routing Matrix**: Master Systems Display-inspired multi-room sync group matrix with leader-preserving sync handoff, proportional master group volume, quick Group All / Ungroup All controls, and saved Room Presets.
- **Optional Web Audio LCARS Console Chirps**: Pure Web Audio API tactile Starfleet keypad synthesizer (`tap`, `nav`, `confirm`, `alert`, `engage`) with gentle low-gain sine envelopes — opt-in via Console Settings so audio stays silent until enabled.
- **Ambient Bridge Wall Display Screensaver**: Idle-triggered or on-demand full-viewport LCARS bridge wall display featuring oversized Now Playing telemetry, Stardate readout, and live harmonic visuals.

### Technical Architecture
- **100% Standalone Browser SPA**: Built with React 19, TypeScript, Vite 6, and Tailwind CSS v4 — zero Electron dependencies and zero external CDN requests (all `Antonio`, `IBM Plex Sans`, and `IBM Plex Mono` fonts are bundled offline via `@fontsource`).
- **Same-Origin LMS JSON-RPC**: Communicates exclusively with `/jsonrpc.js` (`credentials: 'same-origin'`) and loads album artwork via relative paths (`/music/...`, `/imageproxy/...`), so HTTP Basic Auth, reverse proxies, and LAN devices work cleanly without CORS issues.
- **LMS 3rd-Party Plugin Shell (`plugin/LcarsSkin/`)**:
  - `install.xml` — Standard LMS plugin manifest (`Plugins::LcarsSkin::Plugin`, `SlimServer` `8.0.0`–`*`).
  - `Plugin.pm` — Clean `Slim::Plugin::Base` module registering `300x300_f` / `600x600_f` artwork precache specs, query-preserving `301` `/lcars` → `/lcars/` redirects, and binary-safe static asset fallbacks with ETag/`304` caching and path-traversal protection for `/lcars/assets/*`, top-level `/lcars/*.{svg,png,ico,webmanifest,json}`, and root `/assets/*`.
  - `strings.txt` — UTF-8 LF (no BOM) tab-separated LMS localization tokens (`PLUGIN_LCARSSKIN`, `PLUGIN_LCARSSKIN_DESC`, and `LCARS_SKIN` = `LCARS 47 (TNG)` for LMS's Web Interface dropdown).
  - `custom-types.conf` — Registers MIME content types for `.woff2`, `.woff`, `.ttf`, `.eot`, `.svg`, `.png`, `.jpg`, `.webp`, `.json`, and `.webmanifest` (auto-loaded by `Slim::Music::Info`).
  - `HTML/lcars/skinconfig.yml` — Inherits `Classic` (`preprocess: cmdwrappers_Classic`, `skinparents: [Classic]`) so LMS Server Settings pages render properly when **LCARS 47 (TNG)** is selected as the default LMS skin.

---

## Development Mode (Against Local LMS)

```powershell
cd lms-lcars-skin

# Install dependencies
npm.cmd install

# Start Vite dev server on http://localhost:5176
# Proxies /jsonrpc.js, /music, /imageproxy, /html, /plugins, /status to LMS
npm.cmd run dev
```

To point the Vite dev proxy at a remote or non-default LMS server:

```powershell
$env:LMS_URL = "http://192.168.1.50:9000"
npm.cmd run dev
```

### Offline Simulation / Demo Mode (`?demo=1`)

Live same-origin `/jsonrpc.js` is always the default. If LMS is not running locally, open **`http://localhost:5176/?demo=1`** (or click the simulation toggle on the offline banner) to explore the full LCARS 47 terminal backed by the **USS Enterprise NCC-1701-D Simulation Core** with simulated ship decks, hi-res audiophile albums, queues, XMLBrowser radio apps, and raw CLI diagnostics.

---

## Building, Testing & Packaging

```powershell
# TypeScript type-check
npm.cmd run typecheck

# Unit tests (Vitest)
npm.cmd test

# Production SPA build -> dist/
npm.cmd run build

# Package LMS plugin ZIP + repo.xml with SHA-1 -> dist-plugin/
npm.cmd run package:plugin
```

### Custom Release URL for `repo.xml`

`scripts/package-plugin.mjs` is a zero-dependency Node ESM packager that guards `dist/index.html` against LMS Template Toolkit delimiters (`[%` / `%]`), stages `plugin/LcarsSkin/` + `dist/` into `dist-plugin/LcarsSkin/`, builds a deterministic POSIX-path PKZIP archive with Unix `0644`/`0755` permissions and IEEE CRC-32 + DEFLATE/STORE self-verification, and writes `dist-plugin/repo.xml` with its computed SHA-1 digest:

```powershell
node scripts/package-plugin.mjs --base-url "https://github.com/monkinblue/lms-lcars-skin/releases/download/v1.0.0"
```

Supported CLI flags: `--base-url <url>`, `--version <ver>`, `--dist-dir <dir>`, `--out-dir <dir>`, `-h` / `--help`.

Generated artifacts in `dist-plugin/`:

| Artifact | Description |
| --- | --- |
| `dist-plugin/LcarsSkin/` | Staged unpacked plugin directory ready to drop into an LMS `Plugins/` folder |
| `dist-plugin/LcarsSkin-<version>.zip` | Deterministic ZIP archive rooted at `LcarsSkin/` with POSIX `/` paths |
| `dist-plugin/repo.xml` | LMS Additional Repositories manifest containing the download `<url>` and `<sha>` (SHA-1) |

---

## Local Windows LMS Installation

Run the included Windows PowerShell 5.1 helper script from `lms-lcars-skin/`:

```powershell
# Build, package, and install into auto-detected local LMS Plugins folder
.\scripts\install-local-lms.ps1

# Install from an already-built dist-plugin/LcarsSkin/ and restart the squeezesvc Windows service (elevated shell)
.\scripts\install-local-lms.ps1 -SkipBuild -RestartService

# Install into a custom LMS Plugins directory
.\scripts\install-local-lms.ps1 -PluginsDir "C:\ProgramData\Lyrion\Cache\InstalledPlugins\Plugins"
```

Auto-detected Windows LMS third-party plugin directories (including custom `DataPath` registry entries):

- **Lyrion Music Server 9.x**: `C:\ProgramData\Lyrion\Cache\InstalledPlugins\Plugins\LcarsSkin`
- **Logitech Media Server 8.x**: `C:\ProgramData\Squeezebox\Cache\InstalledPlugins\Plugins\LcarsSkin`

After restarting LMS, open **`http://localhost:9000/lcars/`** in your browser.

### Manual Installation (Linux / Raspberry Pi / macOS)

Extract `LcarsSkin-<version>.zip` into your LMS `InstalledPlugins/Plugins/` directory (so `install.xml` lives at `.../Plugins/LcarsSkin/install.xml`) and restart LMS:

- **Debian / Ubuntu / Raspberry Pi (LMS 9.x / 8.x)**: `/var/lib/lyrion/cache/InstalledPlugins/Plugins/` or `/var/lib/squeezeboxserver/cache/InstalledPlugins/Plugins/`
- **macOS**: `~/Library/Caches/Lyrion/InstalledPlugins/Plugins/` or `~/Library/Caches/Squeezebox/InstalledPlugins/Plugins/`

---

## Installing via LMS Additional Repositories (`repo.xml`)

1. In Lyrion Music Server, open **Server Settings → Manage Plugins** (LMS 9.x) or **Settings → Plugins** (LMS 8.x).
2. Scroll to **Additional Repositories**, paste the repository URL below, and click **Apply**:
   ```text
   https://raw.githubusercontent.com/monkinblue/lms-lcars-skin/main/repo.xml
   ```
3. Enable **LCARS 47 Skin (TNG)** in the plugin list, click **Apply**, and restart LMS when prompted.
4. Visit **`http://<lms-host>:9000/lcars/`**.

To cut a release and publish `repo.xml`:

```powershell
npm.cmd run build
node scripts/package-plugin.mjs --base-url "https://github.com/monkinblue/lms-lcars-skin/releases/download/v1.0.0"
Copy-Item dist-plugin/repo.xml repo.xml -Force
```
