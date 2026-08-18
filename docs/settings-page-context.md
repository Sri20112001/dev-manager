# DevDock — Settings Page Context

> Self-contained engineering context for working on the **Settings page** of DevDock
> (Tauri 2 + React 19 + TypeScript, package name `dev-manager`).
> Paste this into ChatGPT (or keep as a reference) to get the full picture of the page:
> routing, state, data model, IPC surface, every section/component, styling, and gotchas.

---

## 1. What the page does

The Settings page (`/settings`) is a **configuration workspace** — styled like a developer-tool
console (VS Code / Docker Desktop / Raycast) rather than a generic SaaS form. It manages four areas,
grouped into a hierarchical nav rail:

- **WORKSPACE**
  - **Scanning** — where DevDock discovers projects (roots + per-folder include/exclude).
  - **Ports** — hardcoded "runtime overrides" that replace auto-detected ports.
- **RUNTIME**
  - **Auto-start** — services DevDock launches automatically on app startup.
- **SYSTEM**
  - **Appearance** — theme, accent, OS auto-launch, logs folder.

The page is an **explicit-save form**: all edits mutate one in-memory `AppSettings` draft, and the
footer **Save Changes** persists it. Theme/accent are the exception (auto-persisted by the theme
store). Dirty-state, reset, saving, and error/status messages are all driven by a single editor hook.

---

## 2. File map

```
src/pages/Settings.tsx                     page shell: nav rail, active section, keyboard, footer
src/hooks/useSettingsEditor.ts             core editing model (draft/persisted/dirty/save/reset)
src/context/ThemeContext.tsx               theme store (dark/light + accent, auto-persist)
src/context/ProjectsContext.tsx            project list (used for counts, names, running status)
src/types.ts                               AppSettings / Project / ProjectOverride
src/components/settings/
├─ SettingsTabs.tsx        grouped nav rail (WORKSPACE/RUNTIME/SYSTEM) with live metadata
├─ SettingsSection.tsx     compact block header (icon chip + title + description + optional right)
├─ ScanningSection.tsx     discovery workspace: summary, collapsible roots, exclude chips
├─ PortMappingsSection.tsx runtime override table with running/stopped status
├─ AutoStartSection.tsx    startup services list
├─ AppearanceSection.tsx   compact theme/accent + system rows
├─ SettingsFooter.tsx      fixed status bar (dirty/saving/error) + Reset + Save Changes
├─ TextField.tsx           input (Enter submits), type/min/max passthrough
├─ ListItem.tsx            removable list row
├─ SettingsButton.tsx      tone: "primary" | "surface", optional icon
└─ EmptyHint.tsx           dashed "nothing here yet" placeholder
```

Related backend: `src-tauri/src/scanner.rs` (AppSettings struct, load/save, scanning),
`src-tauri/src/lib.rs` (IPC commands).

---

## 3. Editing model — `useSettingsEditor` (the important piece)

`src/hooks/useSettingsEditor.ts` replaces per-section `useState` pairs with one editor store per page.

```ts
const {
  settings,        // draft — what the UI edits
  persisted,       // last-saved snapshot
  isDirty,         // boolean (deepEqual(settings, persisted))
  saving,          // boolean
  message,         // { type: "error" | "success" | "info"; text } | null
  autostart,       // OS auto-launch state (boolean)
  setAutostart,
  reload,          // re-fetch settings + autostart from backend
  update,          // (Partial<AppSettings> | (s) => AppSettings) => void
  save,            // invoke save_settings, sets persisted on success
  reset,           // restore draft = persisted, shows "Changes discarded."
  notify,          // (text, type?) => show a footer status message
} = useSettingsEditor();
```

Key behaviors:

- On mount `reload()` fetches `get_settings` (→ draft + persisted) and `is_autostart_enabled`.
- `update()` accepts either a **partial patch** or a **functional updater** (same shapes the old
  `setSettings` accepted), and **clears** the status `message` so the dirty state takes over.
- `isDirty` uses a field-by-field `deepEqual` (arrays are order-sensitive, object keys are not) so
  key order in JSON serialization never causes a false "dirty".
- `save()` is a no-op guard if `settings` is null; on success updates `persisted` so `isDirty` drops.
- `reset()` restores the last-persisted snapshot — **not** factory defaults.

Types exported: `SettingsUpdater = Partial<AppSettings> | ((s: AppSettings) => AppSettings)` and
`SettingsUpdateFn = (updater: SettingsUpdater) => void`. **Sections take `update: SettingsUpdateFn`.**

---

## 4. Data model (`AppSettings`, persisted to `settings.json`)

All fields live on one object; the frontend mirrors it 1:1 in `src/types.ts`.

| Field | Type | Default | Purpose |
|---|---|---|---|
| `scan_directories` | `string[]` | `[]` | Root folders to scan. Empty → backend derives a default (parent of the app's current dir, else home/current). |
| `port_mappings` | `Record<projectId, number>` | `{}` | Static port per project (**keyed by project ID**, not name). |
| `auto_start` | `string[]` | `[]` | Project **IDs** started automatically on app launch. |
| `overrides` | `Record<projectId, ProjectOverride>` | `{}` | Per-project overrides (script/port/env/entry/command). |
| `theme` | `"dark" \| "light"` | `"dark"` (backend) | UI theme. |
| `accent` | string | `"cyan"` (backend) | Accent id; frontend supports cyan/teal/sky/blue/violet/rose/slate. |
| `exclude_directories` | `string[]` | `[]` | Subfolder paths to skip during scanning. |
| `schema_version` | number | `2` | `1` = legacy name-keyed, `2` = id-keyed (current). |

`ProjectOverride`: `dev_script?`, `port?`, `env?`, `entry_file?`, `start_command?`.

> ⚠️ **Keys are project IDs.** `port_mappings`, `auto_start`, and `overrides` are keyed by
> `project.id`. Dropdowns show project names but store IDs.

---

## 5. Page shell (`Settings.tsx`)

- Wires `useSettingsEditor`, `useTheme` (for the Appearance nav meta), `useProjects` (project count).
- `activeTab` is local `useState<SettingsTab>` — not persisted / not in URL.
- Computes `navGroups` in a `useMemo` from `settings`, `projects`, `theme`, `accent`:

```ts
WORKSPACE   Scanning    "3 roots · 24 projects"
            Ports       "5 overrides"
RUNTIME     Auto-start  "3 services"
SYSTEM      Appearance  "Dark · Cyan"
```

- Renders: header → `grid md:grid-cols-[220px_1fr]` (nav rail + active section) → fixed footer.
- If `settings` is null (still loading) shows a spinner and renders no section.
- **Keyboard:** `Ctrl/Cmd+S` → save (preventDefault); `Escape` → reset **only when dirty and the
  focus target isn't INPUT/SELECT/TEXTAREA**.
- `toggleAutostart()` calls `set_autostart` (OS-level) and reports failures through `notify`.

---

## 6. IPC commands used by this page

| Command | Args | Returns | Used by |
|---|---|---|---|
| `get_settings` | — | `AppSettings` | useSettingsEditor, ThemeContext |
| `save_settings` | `settings` | `Ok/Err` | hook save, ThemeContext persist; emits `settings-changed` → Shell reloads projects |
| `list_subdirectories` | `path` | `string[]` | ScanningSection (one level of subfolders; skips dot-dirs + `node_modules` only) |
| `set_autostart` | `enabled` | `Ok/Err` | AppearanceSection switch (Tauri autolaunch plugin) |
| `is_autostart_enabled` | — | `bool` | hook reload |
| `open_logs_folder` | — | `Ok/Err` | AppearanceSection "Open Folder" |
| `get_logs_dir` | — | `string` | AppearanceSection (shows the resolved logs path) |
| `open` (plugin-dialog) | `{ directory: true }` | `string \| null` | ScanningSection "Browse" (native folder picker) |

---

## 7. ThemeContext (important interplay)

`src/context/ThemeContext.tsx` is a Zustand store (`useTheme` / `useThemeStore`).

```ts
type Theme = "dark" | "light";
type Accent = "cyan" | "teal" | "sky" | "blue" | "violet" | "rose" | "slate";
```

- **Cyan is canonical** — default accent is `"cyan"`, matching the backend default. Unknown saved
  accents fall back to `cyan` in `initTheme`.
- `setTheme`/`setAccent` immediately: apply DOM classes, update the store, then `persist()`.
- `persist()` calls `get_settings` → merges `{ theme, accent }` → `save_settings`. Theme changes
  bypass the footer Save (auto-persist).
- DOM mapping: `document.documentElement` gets `.light`/`.dark` class and `data-accent` attribute.
- The Appearance nav metadata (`Dark · Cyan`) is read from this store in Settings.tsx.

---

## 8. Section deep-dive

### 8.1 SettingsTabs (`SettingsTabs.tsx`)
- Exports `SettingsTab`, `SettingsNavItem { id, label, icon, meta }`, `SettingsNavGroup { label, items }`.
- Receives fully-formed `groups` + `active` + `onChange` (no internal settings knowledge).
- Renders group label (uppercase `label-caps`) + items; active item = `bg-primary/10 border-primary/30`
  with primary icon and a secondary **meta line** (`font-code-sm`) showing live counts.
- Layout: vertical stack, `sticky top-4 self-start`.

### 8.2 ScanningSection (`ScanningSection.tsx`) — the Discovery workspace
- `SettingsSection` titled "Project Discovery"; the header `right` slot holds a 3-stat **summary strip**:
  `projects · scan roots · excluded`.
- Each scan root renders as a **collapsed row by default**: basename, secondary line
  `N projects · M folders · K included`, chevron, toggle-all pill (`All included` / `K/M`), remove (✕).
  Clicking the row expands/collapses the per-folder checkbox list (only rendered when open).
- Subfolder listing is loaded in the background on mount (cached via `loadedRef` per root, never
  refetched) so collapsed rows can show accurate counts.
- Checkbox semantics: **checked = included**; `exclude_directories` stores full subfolder paths.
- **Excluded directories** chip section at the bottom: each excluded folder as a removable chip
  (re-include on ✕). Shown only when exclusions exist.
- Add controls: `TextField` (path, Enter adds) + **Browse** (native dialog) + **Add**.
- Removing a root also strips its exclusions (`startsWith(root)` filter).
- Empty state: "No scan directories configured. Using app default parent path."

### 8.3 PortMappingsSection (`PortMappingsSection.tsx`) — Runtime Overrides
- Options from `useProjects()` filtered to `kind === "service" && service_type === "web_server"`.
- Each override row (`ListItem`): status dot (running → pulsing tertiary, else outline), project name,
  `:port` mono badge, "active"/"stopped" label (hidden on small screens).
- Add: `<select>` of projects + number `TextField` (1–65535, Enter submits) + **Add Override**.
- Every entry here **is** an override (takes precedence over detected ports); no AUTO rows shown.

### 8.4 AutoStartSection (`AutoStartSection.tsx`) — Startup Services
- Description clarifies semantics: *"Projects DevDock launches automatically when the application starts."*
- Rows: status dot + name + detail line (`:8000 · FastAPI`, `:5173 · Vite`, or `background process`) +
  remove (✕).
- Add: `<select>` of services (`kind === "service"`) + **Add Service**; deduped.
- Distinct from the OS "Launch at startup" switch in Appearance.

### 8.5 AppearanceSection (`AppearanceSection.tsx`) — compact
Two `SettingsSection` blocks:

1. **Interface**
   - **Theme** — segmented control (Dark/Light) with Moon/Sun icons; calls `setTheme`.
   - **Accent** — row of circular swatches (cyan/teal/sky/blue/violet/rose/slate), check-marked when
     selected; calls `setAccent`. `ACCENTS` const (with swatch colors) lives here.
2. **System**
   - **Launch at startup** — `role="switch"` bound to `autostart` prop + `onToggleAutostart`.
   - **Application logs** — shows resolved logs path (fetched via `get_logs_dir` on mount) + **Open
     Folder** button; errors routed through `onError`.

### 8.6 SettingsFooter (`SettingsFooter.tsx`) — editor status bar
Fixed `bottom-0 left-0 right-0 z-20`, translucent blur. Priority for the left status:

1. `saving` → spinner + "Saving configuration..."
2. `message` → error (rose, `AlertCircle`) / info (muted, `TriangleAlert`) / success (tertiary, `CheckCircle2`)
3. `isDirty` → amber dot + "Unsaved changes"
4. else → "All changes saved"

Right side: **Reset** (only when dirty; `RefreshCw`) + **Save Changes** (primary; disabled when clean
or saving). Message block uses `pl-16` to clear the app sidebar.

---

## 9. Shared UI primitives

- `SettingsSection` — compact block: icon chip (`w-7 h-7 bg-surface-container-high`), `label-caps`
  uppercase title, optional description, optional `right` node; `flex-wrap` header. No card chrome.
- `TextField` — `input`, Enter triggers `onEnter`, forwards `type/min/max`.
- `ListItem` — removable row (`hoverTone` configurable); ✕ remove button in the corner.
- `SettingsButton` — tones `primary` (accent bg) / `surface` (elevated), optional `icon`.
- `EmptyHint` — centered dashed-border placeholder.
- Icons: **always import from `src/components/ui/icons.ts`** (lucide-react barrel). New icons must be
  added there (e.g. `Plus` was added for this redesign).
- Fonts/utilities used: `font-headline-md`, `font-label-caps` (uppercase headings), `font-label-md`,
  `font-body-md/sm`, `font-code-sm` (paths, ports, counts, metadata), tokens `text-primary`,
  `text-tertiary`, `text-secondary`, `text-error`, `text-on-surface(-variant)`, surfaces
  `bg-surface-container-low(-est/high/highest)`, borders `border-outline-variant`.

---

## 10. Key behaviors & gotchas

1. **Explicit save model.** Four sections edit one draft; only the footer **Save Changes** writes
   `settings.json`. Navigating away without saving discards edits. Theme/accent auto-persist instead.
2. **Dirty tracking.** `isDirty = !deepEqual(settings, persisted)`. `update()` clears the status
   message; Save is disabled when clean. Key-order-insensitive comparison avoids false positives.
3. **Reset = last saved, not factory.** `reset()` restores `persisted`. There is no "factory reset"
   UI yet.
4. **Keyboard.** `Ctrl/Cmd+S` saves. `Escape` resets only when dirty and focus isn't in an input.
5. **ID-keyed data.** `port_mappings`, `auto_start`, `overrides` keyed by project **id**; names
   resolved through maps built from `useProjects()` (fallback: raw id).
6. **Cyan is canonical.** Frontend default and backend default both `"cyan"`; unknown accents fall
   back to `cyan`. `teal` remains a supported option (CSS token exists).
7. **Subfolder listing is cached** per root via `loadedRef` — no refetch within a session.
8. **Checkboxes are inverted logic** — checked = included; exclusions stored as full subfolder paths.
9. **Two "auto-start" concepts.** `auto_start` (project services) vs OS-level `Launch at startup`
   (autostart plugin). Kept visually separate (Auto-start section vs Appearance → System).
10. **`list_subdirectories` only skips** dot-directories and `node_modules` (not the full backend
    `SKIP_DIRS` list).
11. **`settings-changed`** emitted by `save_settings`; Shell reloads projects, refreshing dropdown
    options and nav metadata.
12. **Sections no longer own their state.** They receive `settings` + `update(SettingsUpdateFn)`;
    never `setSettings`/`useState` for settings. Appearance stays theme-store-driven.

---

## 11. Quick mental model for editing

- Adding a new setting → add field to `AppSettings` (backend `scanner.rs`) **and** `src/types.ts`
  (serde names must match, snake_case). Render a control in a new/existing section using
  `update((s) => ({ ...s, newField }))`. It flows through the existing whole-object save — no extra
  plumbing.
- If the control needs backend help, add a `#[tauri::command]` in `lib.rs`, register it in the
  `invoke_handler`, and call it via `invoke("name", { args })`.
- To add a nav item: extend `SettingsTab`, add a `SettingsNavItem` to the matching group in
  `Settings.tsx`, and render its section conditionally.
- Keep icons in `icons.ts` and styling on the M3 design tokens.