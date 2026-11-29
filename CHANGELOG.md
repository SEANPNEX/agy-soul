# Changelog

All notable changes to `agy-soul` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-11-29

Initial public release of **agy-soul (Soul Studio)** for Google Antigravity.

### Added

#### Phase 1 — Core Persona Engine & Soul Studio Aux Pane
- **Pure Free-Form Markdown Cards**: Character cards (`characters/<id>.md`), user cards (`users/<id>.md`), and character × user relationship notes (`pairs/<char>__<user>.md`) stored with JSON-escaped YAML frontmatter that safely preserves horizontal rules (`---`) and supports `{{char}}` / `{{user}}` macro expansion.
- **Minimal Neutral First-Run Seeding**: Automatically seeds 2 neutral, editable, deletable example cards (`example-character` / `示例角色` and `example-user` / `示例用户`) once without respawning after deletion.
- **3-Tier Tri-State Inheritance**: Deterministic resolution across `conversation > workspace > global` scopes with inherit (`undefined`), explicit vanilla override (`null`), and card binding (`<id>`), plus missing-card degradation warnings.
- **KV-Cache-Friendly Differential Injection (`PreInvocation`)**: Computes SHA-256 content fingerprints (excluding timestamps and anchor counters), injects only on first turn, binding/card edit, `/compact` checkpoint recovery, or manual re-anchor, and performs zero injection / zero disk writes during steady-state same-turn tool loops.
- **Artifact Purity Shield (`companion` vs `immersive`)**: Default `companion` mode keeps natural-language dialogue in character while enforcing clean, professional, persona-free code, comments, docs, commits, and tool arguments; `immersive` mode enables full in-character roleplay with on-demand OOC pause.
- **Temporal & Reunion Whispers**: Appends subtle local time-of-day context on full injection and a lightweight one-line reunion whisper after configurable inactivity gaps (`reunionGapMinutes`, default `240` min) without polluting cache fingerprints.
- **Subagent & Swarm Worker Guard**: Protects child/subagent sessions from inheriting global personas by default (`applyToSubagents: false`) via fast read-only `node:sqlite` metadata inspection.
- **Single-Writer Concurrency Isolation & Fail-Open Safety**: Separates `bindings.json` (UI/CLI writer) from per-conversation `runtime/<convId>.json` (Hook writer), uses atomic writes, and guarantees Fail-Open `{}` exit `0` behavior in hooks.
- **Soul Studio Aux Pane (`/`)**: Zero-bundler, zero-token Sidecar Web UI synced to host theme tokens and active conversation, featuring live token estimation, full prompt preview, favorites bar (up to 12 presets), pure Markdown card editor, avatar upload (`<= 2MB`), pause/resume, and re-anchor controls.

#### Phase 2 — Three-Layer Pure-Markdown Soul Memory & First-Person Journal
- **3-Layer Pure-Markdown Memory Store**:
  - Shared user facts (`memories/shared/<userId>.md`) shared across characters.
  - Pair core impressions (`memories/pairs/<char>__<user>/core.md`) isolated per character × user pair.
  - First-person character journal (`memories/pairs/<char>__<user>/journal.md`) with structured HTML comment headers (`id`, `date`, `pinned`, `tags`, `conv`).
- **Hard Budget Trimming & Single-Shot Flashback**: Enforces `memoryMaxChars` (default `3200`) along entry boundaries (pinned entries first, then most recent `K` entries) and triggers deduplicated single-shot keyword/tag flashback (`<soul_flashback>`) on steady-state turns without breaking KV cache.
- **Zero-API-Key Reflection Loop**: Lightweight `Stop` hook (`hooks/reflect-signal.mjs`, `<20ms`) increments turn counters and raises a subtle panel reflection badge after `reflectionSuggestTurns` (default `10`), paired with `scripts/memory-cli.mjs` and `skills/soul/SKILL.md` for natural in-chat first-person journaling.
- **Soul Studio「记忆手账」UI**: Three dedicated views for shared facts, core impressions, and first-person journal entries with pin/unpin, tag filtering, inline editing, creation, and deletion.

#### Sidebar Full-Pane Studio & Optional Composer Status-Bar Pill
- **Native Left Sidebar Full-Pane Entry**: Registers `SIDECAR_UI_ENTRYPOINT_SIDEBAR` at `/studio` alongside the Aux Pane (`/`) and inline chat badge `[Soul Studio](sidecar://agy-soul/soul_studio/)`.
- **Optional Composer Status-Bar Persona Pill (Experimental)**: Zero-Enable Ephemeral CDP + loopback-only HTTP/SSE bridge mounting an isolated Shadow DOM persona pill into `.agy-composer-footer`, tracking live `[data-cascade-id]`, providing a quick-switch popover (favorites, cards, mode, pause/resume, re-anchor), and deep-linking directly to Soul Studio for adding or editing cards.
- **Fail-Open Standby & Clean Teardown**: Silently stays on standby with zero errors when CDP is unavailable, never modifies `app.asar` or holds persistent CDP WebSockets, and supports one-click disable with full DOM teardown in Settings.

#### Packaging, Tooling & Quality
- **Zero-Dependency Local Installer (`scripts/install.mjs`)**: Supports `--link`, `--copy`, `--status`, `--uninstall`, `--plugins-dir`, and `--force`, always preserving user data under `~/.gemini/config/agy-soul/`.
- **Strict Validation & Built-In Test Suite**: Passes `agy plugin validate . --strict --json` with zero findings and ships comprehensive `node:test` coverage across core, hooks, memory, sidecar API, and pill bridge.
