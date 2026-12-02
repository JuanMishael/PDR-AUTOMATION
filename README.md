# PDR-AUTOMATION

Visual QA automation runner for non-technical testers, powered by Playwright and Electron.

Build and run browser automation scripts through a point-and-click UI — no coding required.

> **Guiding idea:** *demonstrate, don't declare.* A tester should perform the test once,
> naturally, and the tool handles the techy translation (selectors, waits). The human only
> owns the part they're good at — what counts as "passed."

## Features

- **Projects & profiles** — a **project** groups related profiles and is the landing screen. A **profile** holds one environment's URL, browser, timeout, headless and mobile-view settings
- **🔌 API profiles (beta)** — a second profile type that swaps the browser step-cards for a Postman/SoapUI-style **request collection** for testing **SOAP & REST** APIs. Send requests, a profile-wide **variable store** (`{{token}}`) shared across requests, **click-to-extract** values from a response tree into variables, a token **auth policy** (inject + auto re-fetch on 401), and **WSDL import** that follows the schema imports and scaffolds one SOAP request per operation (envelope + `SOAPAction` + `ServiceHeader`). Re-sync a WSDL in place when the service changes, run a request once per test-data row, and export the collection to Postman. *Still in progress — SOAP-fault token refresh and API-shaped reports are pending.*
- **🗂 Tabs** — every page opens in a tab and keeps its place, so you can edit a scenario while another one runs. Each project and each profile's Scenarios get one tab apiece, each run gets its own, and **Pop out** puts a Help page in its own window beside the app.
- **Scenario builder** — assemble test steps from 40+ action types (click, fill, assert, screenshot, etc.) across Navigation, Interaction, Mouse, Assertions, Waits, Flow, Variables, and Util, with collapsible step cards for a clean overview
- **🔀 If / Else conditional blocks** — wrap a step range so it runs **only when a live condition holds** (element visible/hidden/exists/enabled/checked, or text/value/url/title compare — with NOT + contains/equals + optional wait). Binary by design (1/0, never a third branch), evaluated at run time. Great for "if the cookie banner shows, dismiss it." Added as block step types on the existing group model — no node-graph canvas
- **📌 Capture Value → `{{var.name}}`** — read something off the page mid-run (order number, generated ID, a computed total) and reuse it in any later step, condition, or assertion. Sources: element text, input value, an attribute, the URL, or a JS expression. It's the copy/paste a tester does by hand, minus the hand. Run-scoped on purpose — a value scraped off the UI is only true for *this* run, so it's never saved (unlike the API profile's persistent variable store)
- **⚡ Custom Code (advanced)** — an escape hatch for the one step the palette can't express: your own Playwright code with `page`, `context`, `expect`, and `vars` in scope, in a syntax-tinted editor. Write `vars.orderId = …` and `{{var.orderId}}` works everywhere downstream. It runs in the *runner* (unlike **Execute JS**, which is sandboxed to the page), so downloads, extra tabs and `context.request` are reachable. Keep it rare — steps that stay real step cards are the ones your non-technical testers can maintain
- **🩹 Self-healing selectors** — when you Pick an element, the tool also stores a few *validated* alternative selectors; at run time the primary is tried alongside them, so if a class gets renamed or a wrapper div is added the step still finds the element. Works on clicks **and** fill/type/select. When a fallback rescues a step, the run log says so (`🩹 … healed via fallback`) so the stale selector gets fixed. Zero AI — it just keeps more of what the picker already computed
- **🎯 Element picker** — click "Pick", then click the real element in a live browser; a robust selector is generated for you (no CSS knowledge needed)
- **● Recorder** — open the site, hit Start, and just *use it* — your clicks, typing, and dropdowns become step cards live. Recording survives navigations (e.g. a login redirect). **Pause/Resume** to navigate without recording, and an **✓ Assert ▾** menu: check an element is visible, or pick one of nine boxes to watch on a map or panel (captures a reference image on the spot). Map clicks are recorded as coordinates, not pixels
- **Selector tester (from the top)** — test a selector after replaying the steps above it, so mid-flow elements (modals, post-login content) actually match instead of misreporting "0 found"
- **🗂 Test Data Library** — define a form once as a **collection** (fields + types), then store reusable **data sets** grouped by intent (positive / negative / edge). Reference values in steps with `{{Collection.field}}` tokens, plus `{{faker.*}}` and `{{unique.*}}` for fresh-per-run values. Capture data straight from a scenario's fill steps, **import** rows from CSV/Excel, and **export** a collection (.json/.csv) to share with other QA. A plain `{{Collection.field}}` step fills the collection's **first positive set** by default (so it types real data, not a blank), and an **⚠ unresolved-token warning** names any `{{token}}` pointing at a missing collection/field before the run starts
- **🧪 Run-against data set** — a picker beside each Run button chooses which data set that run uses (scoped to the scenario's collections; **Auto** = first positive). Flip it to a negative set for a quick negative pass without wrapping anything in a repeating group. The Run All and Run scenario pickers are independent
- **✎ Inline data editing** — click the ✎ on a `{{Collection.field}}` value to edit that field across **all** its sets (positive + negative) in a popover — change what a step types without a trip to Test Data
- **▦ Fill form / { } token insert** — drop a whole mapped form in as pre-wired fill cards, or insert a `{{token}}` into any value field from a dropdown — no need to remember the syntax
- **🔁 Step groups & loops** — select steps → group them into a named, collapsible (and **nestable**) block; flip a group to **repeat for each data set** and it runs once per credential/row, resolving that row's tokens — login → logout → login again falls out naturally. This repeating group is now the **single** way to drive data-driven runs (the old top-level "Run across" shortcut was removed)
- **☑ Group-aware selection** — ticking a group's checkbox selects the **whole block** — its inner steps and any nested groups — so you can group/copy/delete a unit in one click
- **⧉ Copy steps to scenario** — select steps and append them into **another scenario** (same or different profile), source order preserved, as independent copies — reuse a login or setup block without rebuilding it
- **Reorder & arrange** — move steps and whole groups with ↑↓ (block-aware) or **drag-and-drop** (drop a step *into* a group to make it a member). **Multi-select** several steps (checkboxes) and **drag any one to move the whole selection together**. **Drag scenarios** to reorder them, with a per-scenario **⋯ menu** (rename / duplicate / delete) keeping the list clean; copy scenarios across profiles
- **🔍 Search everywhere** — quick filter boxes for scenarios (in the builder), Test Data collections, and Dashboard profiles, so big suites stay navigable. A project's page also floats the **most-recently-run** profile to the top
- **⊘ Skip / disable** — temporarily turn off a **step**, a whole **group**, or a **scenario** without deleting it (dimmed + struck-through). Skipped steps/groups are dropped from the generated script; skipped scenarios are excluded from **Run All** (an explicit single-scenario ▶ run still runs them) — handy for isolating or parking a flaky case
- **Continuous runs** — "Run All" runs every scenario in order in **one browser session**; state carries over (stay logged in, keep created records). A failing scenario doesn't stop the rest — each gets its **own pass/fail** (see [How a run works](#how-a-run-works))
- **Per-scenario isolated run** — run a single scenario in a fresh browser, optionally re-running a prerequisite (e.g. Login) first, for debugging
- **⚡ Parallel runs** — kick off several **profiles at once**, each as an independent run (own Playwright process + browser + temp dir), with a live card per profile. For getting through many environments/suites faster — unlike "Run All", these don't share a browser session, so they're independent, not state-carrying
- **🐢 Calm playback** — before each step the runner waits for the page's network to go quiet (bounded best-effort, never fails the step) so actions don't fire mid-load. Toggle it (and the settle cap) in **Settings**. Opt a **single step** out with **"Skip calm-playback wait"** (`_noSettle`) — for polling/streaming screens, or to start an assertion polling *immediately* so it catches a transient toast before it auto-dismisses (pair it with **Assert Text → Max wait** to span a slow async chain; see [docs/SELECTOR-RECIPES.md](docs/SELECTOR-RECIPES.md))
- **🌐 Network trace** — capture each step's requests/responses and review them in the results via **View Network Log**. Lets you confirm an API actually returned the right status/body, instead of trusting a UI message that may be hardcoded on the success path
- **🎥 Run recording** — every run is recorded to a video, opened from the results via **Watch Recording**. Recording can't be started *after* a step fails, so it records passes and failures alike — attach the clip to a bug ticket instead of describing what you saw. Turn it off in **Settings**; the file is deleted with the run's history row (see History Retention)
- **🗺 Map testing** — **Pin Coordinate** and **Map Zoom** drive the live OpenLayers map instead of guessing pixels. Three checks for what a selector can't see: **Assert Map Layer** (is the layer actually *drawing* — a layer that's ticked but transparent, outside its zoom range, or sitting under a switched-off group fails with the reason; name it by layer, by tree group, or by the service name in its endpoint URL, and a wrong name lists every name the map answers to), **Assert Map Changed** (did a box of the map repaint, against the previous capture or a dropped-in reference image), and **Assert Request Succeeded** (the tile or data call returned the right response type, which also catches errors sent with status 200). Recording a layer toggle **suggests the Assert Map Layer step for you**, already named — it diffs what the map draws across the click, which is the only moment that name can be captured without hunting for it; and **Assert ▾ → a map layer** on the recorder bar names it from what the map is painting right then, for the layers that only draw past a certain zoom
- **🔎 Find & replace, 🔒 Lock** — Ctrl+F finds across a scenario's steps and can replace all; lock a finished scenario so it stays read-only but still runs
- **📱 Android apps (beta)** — a third profile type that drives a real phone through Appium, with native steps and **Pick from screen**. There is no recorder for Android yet
- **📖 In-app Help** — a task-based manual inside the app: a first-test walkthrough, one topic per page, and search that understands plain phrases. The step list reads from `actionDefs.js`, so a new step shows up with its description
- **Replicate environments** — duplicate a whole profile (e.g. staging → prebau) or copy scenarios into another profile; just change the Base URL
- **📤 Share a profile (export / import)** — there's no central server, so export a whole profile to a single `.automation-profile.json` file (its scenarios + steps **and** the Test Data Library collections it references, including any used only by an If condition) and another QA imports it into a project. A whole project exports the same way as `.automation-project.json`. The bundle is self-contained: referenced collections travel with it, and on import any name clashes are suffixed and the references inside the steps (`{{Collection.field}}` tokens **and** repeating-group bindings) are rewritten so it runs immediately
- **Project page** — a card per profile showing scenario count, last-run time and the last run's "X/Y scenarios passed" breakdown, with **✎** to edit the profile itself (name, URL, browser, timeout) without going through New Profile
- **Live run view** — real-time step-by-step log with pass/fail status
- **Reports** — export results as HTML, CSV, or Word (.docx)
- **Run history** — browse past runs and re-open results at any time
- **Health check** — verifies Node.js and Playwright browser installations

## Tech Stack

- **Electron + Vite + React** — desktop shell and UI
- **Playwright** — browser automation engine
- **sql.js** — embedded SQLite (WASM, no native compilation needed)

## Design

The UI follows a hand-drawn **"Sketchbook"** theme (warm paper, soft-ink borders,
solid offset shadows, hand-drawn headings). Before adding or changing any UI, read
[**docs/DESIGN.md**](docs/DESIGN.md) — it documents the tokens, component classes,
icons, and do/don'ts that keep the look uniform.

## Keeping Help current

Help content is in `src/renderer/src/components/helpTopics.jsx`. A new step needs a `help:` line in
`actionDefs.js`, and `node scripts/test-help.mjs` fails if one is missing or a Help link points nowhere.
Other self-checks live beside it as `scripts/test-*.mjs`.

## Prerequisites

- [Node.js](https://nodejs.org/) 18+
- Playwright browsers (one-time install, see below)

## Setup

```bash
# Install dependencies
npm install

# Install Playwright browser (run once per machine)
# Chromium is the default; add `firefox webkit` only if you select those in a profile.
npx playwright install chromium

# Start in development mode
npm run dev
```

## Build

```bash
# Package for distribution (Windows NSIS installer)
npm run dist
```

Output goes to `release/`. `npm run dist` builds the app, downloads Chromium into
`pw-browsers/`, and bundles it into the installer — so end users just run the
installer and use the app. No Node.js and no `playwright install` on their machine:
runs execute with the Electron-bundled Node and the bundled Chromium.

> Installs ship Chromium only. Firefox/WebKit are opt-in per profile and not bundled;
> a profile that selects them on a machine without them will report the engine missing.

## Project Structure

```
src/
  main/
    core/       # db, scriptGenerator, webRunner, nativeRunner (Android via Appium), stepReplay,
                #   groupExpand (group/loop → steps), healChain (self-healing selector fallback chain),
                #   injectedScripts, tokenResolver, windowFocus, browserSession (shared login profile),
                #   portability (profile/project export + import), mapHelpers, imageRegion (map box compare),
                #   apiEngine (HTTP + {{var}}/extract/token engine), wsdlImport (WSDL → SOAP collection),
                #   postmanExport
    ipc/        # IPC handlers: storage, runner, apiRunner (API send/run/WSDL-import), reporter,
                #   health, selectorTester, elementPicker, nativePicker, recorder, dataLibrary,
                #   transfer, baselines (reference images)
  renderer/
    src/
      screens/  # Projects, Dashboard (one project's profiles), ProfileConfig, ScenarioBuilder,
                #   ApiWorkspace (API profiles), ActiveRun, ParallelRun, Results, History, Settings,
                #   HealthCheck, TestData, Help
      components/ # Sidebar, StepCard, actionDefs (every step + its help text), helpTopics (Help content)
      lib/      # confirm (in-app dialog used instead of native confirm/prompt)
  preload/      # Context bridge
```

Key shared modules:

- `core/stepReplay.js` — replays existing steps against a live page (used by the picker, recorder, and selector tester to reach mid-flow state); resolves `{{tokens}}` and tolerates SPA `ERR_ABORTED` navigations like a real run
- `core/groupExpand.js` — expands group/loop blocks into a flat step list; a repeating group unrolls once per data set for a run, or once against its **first set** for replay (`firstSetOnly`). Shared by `runner.js` and the replay handlers
- `core/injectedScripts.js` — in-page scripts injected into the picker/recorder browser; **single source of truth** for selector generation (`id → data-testid → name/aria → text → CSS path`)
- `core/scriptGenerator.js` — turns one or more scenarios into a single Playwright script (one browser per run)
- `core/tokenResolver.js` — resolves `{{Collection.field}}` / `{{faker.*}}` / `{{unique.*}}` tokens to concrete values at generate-time, so the emitted script stays plain JS; seeds each collection with its representative (first-positive) set and flags unresolved tokens
- `core/healChain.js` — assembles a step's self-healing selector fallbacks (manual Alt + auto-captured chain), `.or()`'d into the locator by `scriptGenerator`/`stepReplay`
- `ipc/dataLibrary.js` — CRUD for the Test Data Library (collections, fields, data sets) + collection export/import
- `core/portability.js` — serialize a profile (+ its scenarios/steps + referenced collections) into a shareable bundle and recreate it on import, remapping collection ids/names and prerequisite links so the copy is self-consistent
- `ipc/transfer.js` — `transfer:exportProfile` / `transfer:importProfile` (file write + open dialog around `portability.js`)

## How a run works

- **Run All** generates **one** script for the whole profile and runs every scenario in order, in a single browser — so login and created state carry from one scenario to the next.
- **Per-scenario ▶ Run** runs just that scenario (plus an optional prerequisite) in a fresh browser.
- **⚡ Parallel Run** fires several profiles at the same time — each is a *separate* Run All (own browser process), so they finish faster but **don't** share state with each other.
- **🐢 Calm playback** sits *inside* the generated script: each step `await _settle(cap)`s for the prior step's network to quiet before acting (skipped per-step via `_noSettle`). It's a bounded best-effort wait — a never-idle app just proceeds at the cap.
- **Groups & loops** are expanded *before* the script is generated (`core/groupExpand.js`, called from `runner.js`): a repeating group's body is unrolled once per data set in its collection+group, each iteration's `{{tokens}}` resolved from that set (labels prefixed with the set name so per-row pass/fail is readable). Non-repeating groups are purely organizational and just inline their steps. Group markers never reach the generated script.
- **Record / Pick / Test replay mirrors a run.** Before you record, pick an element, or test a selector, the pre-interaction replay (`stepReplay.js`) now does what a run does: replays the scenario's prerequisite **Login** chain first (best-effort), resolves `{{tokens}}` to real values, expands a repeating group to its **first set** (`groupExpand.js` `firstSetOnly`), and navigates with the step's *Wait until*/*Nav timeout* while tolerating `ERR_ABORTED` — so you land on the gated page instead of stuck at login.

### Pass/fail (per scenario)

A run records **a pass/fail verdict for each scenario**, not just one verdict for the whole run:

- **Within a scenario**, execution stops at the **first failed step** (the rest of that scenario is meaningless) and the scenario is marked **failed**.
- **Between scenarios**, the run **continues** — a failing scenario does *not* abort the ones after it. Each scenario gets its own pass/fail, stored as `scenarios_total / scenarios_passed / scenarios_failed` on the run's history row.
- The overall run is **passed** only if every scenario passed. A run you stop before anything has failed is saved as **stopped**, never passed.

> **Heads-up on shared state:** because Run All uses one browser session, scenarios depend
> on each other's state (e.g. a Login scenario logs everything in). If an early scenario like
> Login fails, later scenarios that rely on it will likely fail too — so one root cause can
> show as several red scenarios. That cascade is intentional (honest signal); a future
> refinement may mark dependent scenarios as "blocked" using each scenario's `prerequisite_id`.

## Phase 2 (planned)

- Mobile automation via Appium (native Android has landed in beta)
- Tag-based step filtering
- Negative/"expected-to-fail" data-driven testing (assert a login is *rejected* per row)
- **Retries + flaky-test surfacing** — re-run a failing step/test N times; flag tests that don't pass consistently
- Teardown / cleanup hooks so data-creating tests stay re-runnable
- "Blocked" scenario marking — skip/flag scenarios whose prerequisite already failed

**Recently shipped** (was Phase 2): **projects** (a level above profiles, with whole-project export/import and parallel Run all), **map testing** (Pin Coordinate, Map Zoom, Assert Map Layer / Map Changed / Request Succeeded, nine-box region check while recording), **WSDL re-sync**, **Postman export**, **Android beta with Pick from screen**, **`healed via fallback` run-log line**, **📌 Capture Value + ⚡ Custom Code** (run-scoped `{{var.name}}`), **🔀 If/Else conditional blocks**, **🩹 self-healing selector chain** (auto-captured fallbacks, on clicks + fill/type/select), **🧪 per-run data-set picker** (independent per Run button) + representative-set resolution + ✎ inline data editing + unresolved-token warning, assert-mode recording, smart waits, Test Data Library + data-driven loops, step groups, drag-and-drop reordering, inline scenario rename, copy steps between scenarios, group-aware selection, **calm-playback network settle** (+ per-step `_noSettle` opt-out), **per-step network trace** in results, **🎥 run video recording** (+ artifact cleanup on retention), **parallel profile runs**, **Set Checkbox** action, a per-step **Max wait** on Assert Text, **replay parity for record/pick/test** (prereq Login chain + `{{token}}` resolution + first-set groups + `ERR_ABORTED`-tolerant navigate), **enforced history retention**, and **clean-shutdown browser reaping**.

**In progress:** 🔌 **API profiles (beta)** — SOAP/REST request collections with a shared `{{token}}` store, click-to-extract, an auth/token policy, and WSDL import. Remaining: SOAP-fault token auto-refresh and API-shaped report formatting.
