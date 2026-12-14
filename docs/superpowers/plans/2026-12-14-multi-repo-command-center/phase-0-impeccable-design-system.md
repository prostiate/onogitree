# Phase 0: Impeccable Design System, Warm Themes & Appearance Settings

> **Parent Index:** [`README.md`](./README.md)
> **Spec:** [`docs/superpowers/specs/2026-12-14-multi-repo-command-center-design.md`](../../specs/2026-12-14-multi-repo-command-center-design.md) (§3, §4.5)

**Phase Goal:** Initialize Impeccable (`PRODUCT.md` and `DESIGN.md`) for `frontend/`, establish the warm eye-friendly Dark and Light theme token system with the Ocean Blue accent and `Inter Variable` + `Liberation Mono` typography, and refactor `settingsStore.ts` + `AppearanceSection.tsx` with preset orbs, contrast slider, word wrap, and sidebar side controls.

---

### Task 1: Initialize Impeccable Product & Design Direction

**Files:**
- Create: `frontend/PRODUCT.md`
- Create: `frontend/DESIGN.md`
- Read: `.agents/skills/impeccable/reference/init.md`, `.agents/skills/impeccable/reference/new-work-world.md`

**Interfaces:**
- Consumes: Approved spec §1-§4.5 and user visual preferences (warm dark daily driver, warm light high-focus mode, Ocean Blue accent, `Inter Variable` UI font, `Liberation Mono` code font).
- Produces: Authoritative `frontend/PRODUCT.md` and `frontend/DESIGN.md` defining the replacement visual world, semantic color tokens, typography scale, spacing rhythm, and Operate-mode component standards.

- [ ] **Step 1: Run Impeccable context targeting `frontend`**
  Run `.agents/skills/impeccable/scripts/impeccable context` from cwd `frontend/` and load `reference/init.md` + `reference/new-work-world.md`.
- [ ] **Step 2: Author `frontend/PRODUCT.md`**
  Capture OnoGitTree's product identity, audience (daily multi-repo engineer managing 10+ repos), Operate surface mode, core workflows (multi-repo history, GitHub PR review, read-only code explorer), and non-goals.
- [ ] **Step 3: Author `frontend/DESIGN.md`**
  Define the complete token system for Warm Dark (deep warm charcoal canvas, elevated slate surfaces, hairline borders, high-legibility off-white ink) and Warm Light (warm alabaster/paper canvas, crisp dark slate ink), Ocean Blue primary accent, semantic Git status tokens, preset definitions (`Ocean`, `Carbon`, `Warm Sand`, `Slate`), contrast scaling formula, and `Inter Variable` + `Liberation Mono` typography scale.
- [ ] **Step 4: Verify Impeccable context detects both files**
  Run `.agents/skills/impeccable/scripts/impeccable context` from cwd `frontend/` and confirm `productStatus` and `designStatus` are both present and clean.
- [ ] **Step 5: Commit**
  Stage `frontend/PRODUCT.md` and `frontend/DESIGN.md` and commit with message `docs(design): initialize Impeccable PRODUCT.md and DESIGN.md for frontend`.

---

### Task 2: Refactor `settingsStore.ts` for Presets, Fonts, Contrast & Sidebar Side

**Files:**
- Modify: `frontend/src/store/settingsStore.ts`
- Create: `frontend/src/store/settingsStore.test.ts`

**Interfaces:**
- Consumes: `localStorage` key `onogitree_settings_v3` (with one-time fallback migration from `onogitree_settings_v2`).
- Produces:
  - Types: `ThemeAppearance = "dark" | "light" | "system"`, `ThemePresetId = "ocean" | "carbon" | "warm-sand" | "slate"`, `SidebarSide = "right" | "left"`, `UiFontFamily`, `MonoFontFamily`, `AppSettings`.
  - Store actions: `settings()`, `updateSetting(key, value)`, `toggleThemeMode()`, `applyPreset(presetId)`, `toggleSidebarSide()`, `resetSettings()`.

- [ ] **Step 1: Write failing unit tests in `frontend/src/store/settingsStore.test.ts`**
  Assert: default settings use `themePreset: "ocean"`, `themeMode: "dark"`, `sidebarSide: "right"`, `uiFont: "Inter Variable"`, `monoFont: "Liberation Mono"`, `contrastPercent: 100`, `wordWrap: true`; `toggleThemeMode()` flips between `"dark"` and `"light"`; `toggleSidebarSide()` flips between `"right"` and `"left"`; migrating from `onogitree_settings_v2` preserves `autoFetchInterval`, `workerConcurrency`, `skipDirtyByDefault`, and `diffViewLayout` while applying new Ocean defaults.
- [ ] **Step 2: Run tests to verify failure**
  Run `cd frontend && pnpm test src/store/settingsStore.test.ts` and confirm FAIL (missing new fields/actions).
- [ ] **Step 3: Refactor `frontend/src/store/settingsStore.ts`**
  Remove legacy custom hex color-picker profiles and OLED mode; implement the 4 preset definitions, contrast CSS variable scaling, font family/size CSS variables, `sidebarSide`, `wordWrap`, and `onogitree_settings_v2` migration. Keep file under 300 lines.
- [ ] **Step 4: Run tests and typecheck to verify pass**
  Run `cd frontend && pnpm test src/store/settingsStore.test.ts && pnpm check` and confirm PASS with zero errors.
- [ ] **Step 5: Commit**
  Stage `frontend/src/store/settingsStore.ts` and `frontend/src/store/settingsStore.test.ts` and commit with message `refactor(settings): adopt Ocean presets, typography, contrast, and sidebar side`.

---

### Task 3: Apply Warm Dark/Light CSS Tokens & Typography to `index.css` and `tailwind.config.js`

**Files:**
- Modify: `frontend/src/index.css`
- Modify: `frontend/tailwind.config.js`
- Modify: `frontend/index.html`

**Interfaces:**
- Consumes: Token definitions from `frontend/DESIGN.md` and CSS variables applied by `settingsStore.ts` (`--ui-font`, `--mono-font`, `--ui-font-size`, `--mono-font-size`, `--contrast-scale`, `html.theme-light`, `data-preset="ocean|carbon|warm-sand|slate"`).
- Produces: Complete warm dark and warm light token sheets, smooth theme transition rules, and PrismJS syntax highlighting tokens tuned for both warm dark and warm light readability.

- [ ] **Step 1: Load Impeccable craft floor before UI edits**
  Read `.agents/skills/impeccable/reference/craft-floor.md`.
- [ ] **Step 2: Update `frontend/src/index.css` and `frontend/tailwind.config.js`**
  Define warm dark base/surface/elevated/border/text tokens and warm paper light tokens per `frontend/DESIGN.md` for all 4 presets (`ocean`, `carbon`, `warm-sand`, `slate`), wire `--ui-font` (`Inter Variable`) and `--mono-font` (`Liberation Mono`), and ensure PrismJS diff/code token contrast passes AA in both modes.
- [ ] **Step 3: Update `frontend/index.html`**
  Add clean font-family fallback setup and prevent flash-of-unstyled-theme on initial mount by reading `onogitree_settings_v3` synchronously before SolidJS hydrates.
- [ ] **Step 4: Verify build, lint, and typecheck**
  Run `cd frontend && pnpm check && pnpm lint && pnpm build` and confirm PASS.
- [ ] **Step 5: Commit**
  Stage `frontend/src/index.css`, `frontend/tailwind.config.js`, and `frontend/index.html` and commit with message `feat(theme): implement warm dark/light Ocean Blue tokens and typography`.

---

### Task 4: Redesign `AppearanceSection.tsx` & Add 1-Click Theme Toggle

**Files:**
- Create: `frontend/src/components/modals/settings/ThemePresetGrid.tsx`
- Create: `frontend/src/components/modals/settings/TypographyControls.tsx`
- Modify: `frontend/src/components/modals/settings/AppearanceSection.tsx`
- Modify: `frontend/src/components/layout/TopToolbar.tsx`

**Interfaces:**
- Consumes: `settings`, `updateSetting`, `applyPreset`, `toggleThemeMode`, `toggleSidebarSide` from `settingsStore.ts`.
- Produces: Modular `AppearanceSection.tsx` (under 250 lines) with dual-orb preset cards (`Ocean`, `Carbon`, `Warm Sand`, `Slate`), contrast slider, UI/Monospace font pickers with live diff preview, word wrap toggle, sidebar side selector, and an instant Dark/Light toggle button (+ `Ctrl+Shift+L` shortcut) in `TopToolbar.tsx`.

- [ ] **Step 1: Create `ThemePresetGrid.tsx` and `TypographyControls.tsx`**
  Build the dual-orb light/dark preset selector cards (highlighting the active preset with Ocean accent ring) and the typography section with live UI + monospace diff preview and word-wrap switch. Keep each component under 200 lines.
- [ ] **Step 2: Simplify `AppearanceSection.tsx`**
  Replace the legacy 413-line custom color picker form with `ThemePresetGrid`, contrast slider, `TypographyControls`, and Sidebar Position (`Right` / `Left`) segmented control.
- [ ] **Step 3: Add 1-click Warm Dark / Focus Light toggle to `TopToolbar.tsx`**
  Add a crisp sun/moon toggle button with tooltip ("Switch to Focus Light / Warm Dark — Ctrl+Shift+L") and register the keyboard listener with `onCleanup`.
- [ ] **Step 4: Verify typecheck, lint, and tests**
  Run `cd frontend && pnpm check && pnpm lint && pnpm test` and confirm PASS.
- [ ] **Step 5: Commit**
  Stage the 4 frontend files and commit with message `feat(ui): redesign appearance settings with preset orbs and focus light toggle`.
