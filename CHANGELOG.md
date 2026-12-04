# Changelog

All notable changes to the **SyncNode** plugin will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.5.1] - 2026-12-04

### Changed
- **Daily Notes Links:** Updated `formatDailyLink` in `src/engine/daily-note.ts` to insert wikilinks (`[[image.jpg]]`) instead of inline embeds (`![[image.jpg]]`) for images and media files.
- **Documentation:** Synchronized the Russian section of `README.md` with the English section (Mermaid diagram, template variables, optional upload, full settings table, compatible servers), with zero emojis or images.

---

## [1.5.0] - 2026-12-04

### Added
- **Daily Notes Integration (`src/engine/daily-note.ts`):**
  - Added two modes: `last_24h_local` (scans local notes & media created/modified in the last 24 hours) and `all_new_items` (links all newly downloaded items during sync).
  - Added `dailySourceFolder` setting to scan either a specific folder or the entire vault (excluding `dailyFolder`).
  - Added scheduled auto-creation (`dailyScheduleTime` using a native `HH:MM` time picker) when more than 24 hours have passed since the previous Daily Note.
  - Added a conditional sidebar ribbon button (`calendar-plus`, visible only when `enableDailyAppend` is enabled) and `build-daily-note` Command Palette action.
  - Idempotent link insertion at the end of today's Daily Note or under an optional `dailyHeading`.
- **Documentation:** Updated `README.md` with Daily Notes, Status Bar, and 1.13.0+ Settings Search documentation (plain text, no emojis or embedded images).

---

## [1.4.2] - 2026-12-02

### Fixed
- **Attachments Folder Sync with Target Folder:** Changing `targetFolder` (e.g., `Notes` → `Notes2`) now automatically updates `attachmentsFolder` (`Notes2/attachments`) and resolves default/relative attachment paths inside the active `targetFolder` for both downloads and uploads.

---

## [1.4.1] - 2026-12-02

### Changed
- Raised `minAppVersion` to `1.13.0` to natively support the declarative settings API (`getSettingDefinitions()`, `update()`).
- Removed the deprecated imperative `display()` fallback from `SyncNodeSettingTab` to eliminate code duplication.

---

## [1.4.0] - 2026-12-02

### Added
- **Status Bar Indicator:** Displays live sync status (`SyncNode`, `SyncNode: syncing...`, `SyncNode: HH:MM ✓`, `SyncNode: error`) with detailed tooltip counts and 1-click sync trigger.
- **Declarative Settings API (Obsidian 1.13.0+):** Implemented `getSettingDefinitions()`, `getControlValue()`, and `setControlValue()` so all SyncNode settings appear in Obsidian's global Settings Search, while keeping `display()` as a fallback for older Obsidian versions.
- **Automated CI/CD Release Workflow:** Added `.github/workflows/release.yml` to automatically build `main.js`, generate GitHub Artifact Attestations, and publish GitHub Releases on version tag pushes.

---

## [1.3.1] - 2026-12-02

### Changed
- **Obsidian Community Directory Compliance:**
  - Extracted all inline styles into [`styles.css`](styles.css) using semantic CSS classes.
  - Updated `minAppVersion` to `1.5.0` in `manifest.json` and `versions.json`.
  - Removed plugin ID prefix from command IDs (`pull-now`, `open-wizard`, `upload-active-note`).
  - Replaced `document.createElement` / `setTimeout` with Obsidian `createDiv` / `window.setTimeout` helpers.
  - Replaced `builtin-modules` with Node's `node:module` (`builtinModules`), removed Node `Buffer` usage in Base64 utilities, and improved TypeScript strict error typing.

---

## [1.3.0] - 2026-11-19

### Added
- **Optional WebDAV Note Upload:** Users can now optionally enable uploading notes and media to their WebDAV server.
  - **Strictly Opt-In:** Disabled by default (`enableUpload: false`) guaranteeing zero unsolicited uploads.
  - **Target Folder Security Scope:** Upload is strictly confined to the designated Target Vault Folder and Attachments Folder (`isPathInsideTarget`). Any attempt to upload notes outside this scope is blocked with a security notice.
  - **Conflict Strategies:** Configurable handling for existing remote files:
    - `keep_newer`: Overwrites remote files only if the local copy has a newer modification timestamp (> 2000ms delta).
    - `rename_conflict`: Preserves both versions by creating a timestamped local backup `(local conflict YYYY-MM-DD...)` before uploading.
    - `skip`: Skips upload if the remote file exists.
  - **Upload Modes:**
    - `Manual Only`: Upload on-demand via the file context menu (right-click -> "SyncNode: Upload to server") or Command Palette (`SyncNode: Upload active note to server`).
    - `Auto Sync`: Uploads modified local notes in 5 parallel streams during scheduled sync.
  - **WebDAV Primitives (`PUT`, `MKCOL`, `HEAD`):** Implemented recursive remote collection creation (`MKCOL`) and auto-handling of HTTP 409 parent conflicts without third-party dependencies.
  - **Zero Remote Deletions:** Remote file deletion (`DELETE`) is never performed, ensuring server safety.
  - **UI Settings & Warning Callout:** Added a dedicated "Upload to Server" section in settings with an explicit warning callout and conditional controls.
  - **1-Click Token Support:** Configuration token (`syncnode://...`) safely serializes and restores upload preferences.
  - **Bilingual Localization:** Complete English and Russian translations for all new upload settings, commands, and notices.

---

## [1.2.0] - 2026-10-30

### Added
- **Ingestion Template Engine (`applyIngestionTemplate`):** Automatically formats newly downloaded Markdown notes using customizable templates.
  - **Dynamic Placeholders:** Supports `{{title}}`, `{{date}}`, `{{time}}`, `{{mtime_date}}`, `{{mtime_time}}`, `{{source_url}}`, and `{{content}}`.
  - **URL Auto-Extraction:** Automatically detects source URLs from incoming YAML frontmatter (`url`, `source`), Markdown links (`[text](url)`), or plaintext URLs.
  - **Smart Frontmatter Merging:** Preserves existing YAML frontmatter in incoming notes while seamlessly injecting template metadata and Callouts without syntax corruption.
  - **New File Isolation:** Applies strictly to newly ingested `.md` files (`!exists`), preserving updates and ignoring binary attachments or canvas files.
  - **Dedicated Settings Section:** Toggle to enable/disable, full-width template editor, and 1-click "Reset to Default" button supporting English and Russian default templates.
  - **Configuration Token Transfer:** Preserves template preferences across 1-click token export/import (`syncnode://...`).

### Refactored
- **TypeScript & Modular Architecture:** Re-engineered entire codebase from a monolithic JavaScript script into strict, modular TypeScript (`src/`):
  - `src/types.ts`: Strict typings for settings, WebDAV entities, and template structures.
  - `src/constants.ts`: System defaults and localized templates.
  - `src/utils/`: Safe Base64 (`TextEncoder`/`TextDecoder`), date formatters, and path sanitization.
  - `src/i18n/`: Modular dictionaries for English and Russian.
  - `src/engine/`: Template parser and YAML frontmatter merging with fallback error handling.
  - `src/api/`: RFC 4918 namespace-agnostic WebDAV client.
  - `src/ui/`: Dedicated setting tab and onboarding modal components.
- **Obsidian Lifecycle Compliance:** Replaced manual `setInterval` with `this.registerInterval()`, guaranteeing memory leak prevention on plugin unload.
- **Worker Pool Parallel Ingestion (`asyncPool`):** Implemented a high-performance, zero-dependency concurrency queue processing downloads in 5 parallel streams (`CONCURRENCY_LIMIT = 5`). Drastically reduces synchronization time for hundreds of notes and attachments with per-file error isolation.
- **Strict UI Type Safety:** Refactored `ISyncNodePlugin` to inherit from `Plugin`, eliminating all `as any` typecasts in `PluginSettingTab` and ensuring complete compile-time type verification.
- **Modern Build Pipeline:** Integrated `esbuild` and `tsc` for sub-second production builds and developer watch mode (`npm run build`, `npm run dev`).

---

## [1.1.0] - 2026-10-30

### Added
- **Interactive Onboarding Wizard (`OnboardingModal`):** 4-step guided setup wizard that automatically opens on first install or via command/settings.
  - **Step 1: Provider Presets:** Interactive cards for **SFTPGo**, **Nextcloud / ownCloud**, **Synology NAS**, and **Custom WebDAV** with automatic URL template insertion.
  - **Step 2: Smart Credentials & URL Normalization:** Automatically sanitizes input by prepending `https://` and ensuring trailing slashes `/`. Includes an integrated 1-click token import option.
  - **Step 3: Real-Time Connection Diagnostics:** Built-in connection tester with immediate success/failure banners and diagnostic explanations before saving.
  - **Step 4: Target Vault Folder & Dedicated Attachments:** Selection of target folder and optional dedicated attachments folder, with an automatic initial sync trigger on finish.
- **Setup Wizard Command & Settings Button:** Added "Open Setup Wizard" command (`syncnode-open-wizard`) and a prominent "Launch Setup Wizard" button at the top of plugin settings.

---

## [1.0.0] - 2026-10-25

### Added
- **Connection Diagnostics (`testConnection`):** Interactive "Test Connection" button in settings. Performs non-destructive `PROPFIND` (`Depth: 0`) requests with exact diagnostic feedback for HTTP `200/207` (OK), `401` (Unauthorized), `403` (Forbidden), `404` (Not Found), `405` (Method Not Allowed), and network/SSL exceptions.
- **1-Click Configuration Transfer (Token Setup):** Secure Base64 token serialization (`syncnode://...`) to export and import complete configurations between Desktop and Mobile Obsidian vaults without manual typing.
- **Dedicated Attachments Folder:** Setting to redirect all downloaded media files (images, audio, video, documents, archives) into a designated attachments folder (default: `Notes/attachments`), keeping note folders clean while maintaining native Obsidian `![[photo.jpg]]` link resolution.
- **Bilingual Interface (EN / RU):** Multi-language support with an instant in-app selector in the settings tab. Defaults to English with complete Russian localization.
- **Automatic Directory Creation:** Recursive folder creation (`ensureDirectory`) ensuring all target vault and attachment directories exist before binary writes.

### Changed
- **Default Target Folder:** Set default target vault folder to `Notes`.
- **Default Language:** Interface default set to English (`en`).
- **Clean Default Settings:** Cleared pre-filled WebDAV endpoint URLs (`''`) in `DEFAULT_SETTINGS` to guarantee zero exposure of private server addresses.
- **Community Manifest Description:** Standardized `manifest.json` description to English for Obsidian Community Plugins registry compliance.
- **Author Metadata:** Set author to `EugeneDwarf` with repository URL.

### Fixed
- **Cross-Platform UTF-8 Base64 Encoding:** Implemented universal encoding/decoding supporting special characters and Cyrillic text across both Desktop (Node.js `Buffer`) and Mobile (Capacitor/Webview `btoa`/`atob`).
- **Sync Race Conditions:** Added an atomic `isSyncing` guard preventing concurrent duplicate download jobs.
- **Filesystem Timestamp Delta:** Added 2000 ms modification time delta tolerance to eliminate false-positive file updates caused by filesystem timestamp precision differences (FAT/NTFS/ext4).
